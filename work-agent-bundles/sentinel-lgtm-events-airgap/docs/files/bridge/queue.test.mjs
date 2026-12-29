import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';
import { openQueue } from './queue/store.mjs';

const pilot = { cluster: 'sentinel-lab', namespace: 'pilot', application: 'whisky' };
const sender = 'test-sender-credential';
const operator = 'test-operator-credential';
const agent = 'test-agent-credential';
const authorize = credential => ({ Authorization: ['Bearer', credential].join(' ') });
const launch = promisify(execFile);

function finding(eventId, observedAt, changes = {}) {
  return { ...pilot, failureClass: 'restart-loop', state: 'firing', eventId, observedAt, ...changes };
}

test('UTC caps survive restart, independent apps can be admitted, and nothing reopens on stale input', async t => {
  const scratch = await mkdtemp(join(tmpdir(), 'queue-policy-'));
  t.after(() => rm(scratch, { recursive: true, force: true }));
  const path = join(scratch, 'queue.sqlite');
  const caps = { application: 2, failureClass: 1 };
  const firstDay = new Date('2026-01-01T23:55:00.000Z');
  const secondDay = new Date('2026-01-02T00:05:00.000Z');
  let store = openQueue(path, caps);
  let time = Date.parse('2026-01-01T22:00:00.000Z');
  const send = (eventId, changes) => store.report(finding(eventId, new Date(time++).toISOString(), changes), firstDay);
  const original = send('first');
  assert.equal(original.disposition, 'queued');
  assert.equal(send('repeat').incidentId, original.incidentId);
  assert.deepEqual(store.status().counts.map(row => ({ ...row })), [{ state: 'queued', count: 1 }]);
  assert.equal(send('recovery', { state: 'recovered' }).disposition, 'recovered');
  assert.equal(send('recurrence').disposition, 'capped');
  assert.equal(send('another-class', { failureClass: 'image-pull' }).disposition, 'queued');
  assert.equal(send('over-app-cap', { failureClass: 'no-endpoints' }).disposition, 'capped');
  assert.equal(send('other-app', { application: 'other' }).disposition, 'queued');
  store.close();

  store = openQueue(path, caps);
  t.after(() => store.close());
  assert.equal(send('still-over-budget', { failureClass: 'no-endpoints' }).disposition, 'capped');
  store.promote(secondDay);
  assert.equal(store.status().counts.some(row => row.state === 'capped'), false);
  assert.equal(store.report(finding('old-finding', '2026-01-01T21:00:00.000Z'), secondDay).disposition, 'already_observed');
  assert.equal(store.claim(original.incidentId), false);
});

async function waitFor(check) {
  const until = Date.now() + 6000;
  while (Date.now() < until) {
    const result = await check();
    if (result) return result;
    await pause(40);
  }
  throw new Error('Timed out waiting for the queue');
}

async function harness(t) {
  const scratch = await mkdtemp(join(tmpdir(), 'queue-integration-'));
  const receiver = { mode: 'offline', requests: [], tasks: new Map() };
  const mock = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const rpc = JSON.parse(body);
    assert.equal(request.headers['a2a-version'], '1.0');
    assert.equal(request.headers.authorization, authorize(agent).Authorization);
    if (receiver.mode === 'offline') {
      response.writeHead(503).end();
      return;
    }
    function reply(payload) {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, ...payload }));
    }
    if (rpc.method === 'GetTask') {
      const task = receiver.tasks.get(rpc.params.id);
      reply(task ? { result: task } : { error: { code: -32001 } });
      return;
    }
    assert.equal(rpc.method, 'SendMessage');
    assert.equal(rpc.params.configuration.returnImmediately, true);
    receiver.requests.push(rpc);
    if (receiver.mode === 'refuse-once') {
      receiver.mode = 'online';
      reply({ error: { code: -32004, data: [{ metadata: { reason: 'KAGENT_SEND_NOT_ACCEPTED' } }] } });
      return;
    }
    const task = {
      id: 'task-' + rpc.params.message.messageId,
      history: [rpc.params.message],
      status: { state: 'TASK_STATE_WORKING' },
    };
    receiver.tasks.set(task.id, task);
    if (receiver.mode === 'drop') request.socket.destroy();
    else reply({ result: { task } });
  });
  mock.listen(0, '127.0.0.1');
  await once(mock, 'listening');
  let child;
  let queue;
  const database = join(scratch, 'queue.sqlite');

  async function start() {
    child = spawn(process.execPath, ['queue/server.mjs'], {
      env: { ...process.env, QUEUE_DB: database, QUEUE_PORT: '0', QUEUE_POLL_MS: '100',
        QUEUE_SENDER_TOKEN: sender, QUEUE_OPERATOR_TOKEN: operator, LAB_EVENT_TOKEN: agent,
        QUEUE_TARGETS: JSON.stringify([{ ...pilot, classes: ['restart-loop', 'image-pull'] }]),
        SENTINEL_EVENT_URL: 'http://127.0.0.1:' + mock.address().port + '/sentinel' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const ready = createInterface({ input: child.stdout });
    const [line] = await once(ready, 'line');
    queue = 'http://127.0.0.1:' + JSON.parse(line).port;
  }

  async function stop(signal = 'SIGTERM') {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    child.kill(signal);
    await once(child, 'exit');
  }

  t.after(async () => {
    await stop();
    await new Promise(resolve => mock.close(resolve));
    await rm(scratch, { recursive: true, force: true });
  });
  await start();
  return {
    receiver, start, stop, scratch, database, endpoint: () => queue,
    async post(path, data, credential = sender) {
      return fetch(queue + path, { method: 'POST', headers: { ...authorize(credential), 'Content-Type': 'application/json' },
        body: JSON.stringify(data) });
    },
    async status() {
      const result = await fetch(queue + '/status', { headers: authorize(operator) });
      assert.equal(result.status, 200);
      return result.json();
    },
  };
}

test('offline queue survives restart, deduplicates, and waits for the prior task across worker restarts', { timeout: 20000 }, async t => {
  const service = await harness(t);
  const { receiver } = service;
  const first = finding('whisky-crash', new Date().toISOString());
  assert.equal((await service.post('/findings', first, operator)).status, 403);
  assert.equal((await service.post('/findings', { ...first, namespace: 'outside' })).status, 403);
  assert.equal((await service.post('/findings', first)).status, 200);
  const retry = await service.post('/findings', first);
  assert.equal((await retry.json()).disposition, 'already_observed');
  assert.equal((await service.post('/findings', { ...first, eventId: 'image-pull', failureClass: 'image-pull' })).status, 200);
  await pause(250);
  assert.equal(receiver.requests.length, 0);
  assert.equal((await service.status()).pending.length, 2);

  await service.stop('SIGKILL');
  await service.start();
  receiver.mode = 'refuse-once';
  const firstTask = await waitFor(async () => (await service.status()).pending.find(row => row.state === 'submitted'));
  assert.equal(receiver.requests.length, 2);
  assert.deepEqual(receiver.requests[0], receiver.requests[1]);
  assert.equal(receiver.tasks.size, 1);
  await service.stop('SIGKILL');
  await service.start();
  await pause(350);
  assert.equal(receiver.requests.length, 2);
  assert.equal((await service.status()).pending.find(row => row.state === 'submitted').task_id, firstTask.task_id);

  receiver.tasks.get(firstTask.task_id).status.state = 'TASK_STATE_COMPLETED';
  const second = await waitFor(async () => (await service.status()).pending.find(row =>
    row.state === 'submitted' && row.id !== firstTask.id));
  assert.equal(receiver.tasks.size, 2);
  assert.equal(second.failure_class, 'image-pull');
  assert.equal((await service.status()).recent[0].outcome, 'TASK_STATE_COMPLETED');
  assert.equal((await service.status()).open.find(row => row.id === firstTask.id).state, 'done');
});

test('lost acknowledgement holds the worker until an operator correlates the original task', { timeout: 15000 }, async t => {
  const service = await harness(t);
  const { receiver } = service;
  receiver.mode = 'drop';
  const item = finding('whisky-finding', new Date().toISOString());
  await service.post('/findings', item);
  await service.post('/findings', { ...item, eventId: 'pull-finding', failureClass: 'image-pull' });
  const held = await waitFor(async () => (await service.status()).pending.find(row => row.state === 'review'));
  await service.stop('SIGKILL');
  await service.start();
  await pause(300);
  assert.equal(receiver.requests.length, 1);
  const [id] = receiver.tasks.keys();
  let response = await service.post('/reconcile', { action: 'attach', incidentId: held.id, taskId: 'unknown-task' }, operator);
  assert.equal(response.status, 409);
  response = await service.post('/reconcile', { action: 'attach', incidentId: held.id, taskId: id }, operator);
  assert.equal(response.status, 200);
  assert.equal((await service.status()).pending.find(row => row.id === held.id).task_id, id);
  assert.equal(receiver.requests.length, 1);
});

test('a crash while sending is held on restart', { timeout: 10000 }, async t => {
  const service = await harness(t);
  await service.post('/findings', finding('claimed', new Date().toISOString()));
  await service.stop();
  const store = openQueue(service.database, { application: 3, failureClass: 1 });
  const incident = store.next();
  assert.equal(store.claim(incident.id), true);
  store.close();
  await service.start();
  const state = (await service.status()).pending[0];
  assert.equal(state.state, 'review');
  assert.equal(state.outcome, 'INTERRUPTED_SEND');
});

test('the MCP Events fixture publishes exactly one finding to the queue adapter', { timeout: 15000 }, async t => {
  const service = await harness(t);
  const path = join(service.scratch, 'report.json');
  await writeFile(path, JSON.stringify({ findings: [
    { namespace: 'pilot', name: 'whisky', kind: 'Deployment', finding_type: 'crashloop' },
  ] }));
  const run = await launch(process.execPath, ['events.mjs', './queue-submit.mjs'], {
    env: { ...process.env, SENTINEL_FINDING_FILE: path, SENTINEL_TARGET_NAMESPACE: 'pilot',
      SENTINEL_TARGET_DEPLOYMENT: 'whisky', SENTINEL_QUEUE_URL: service.endpoint() + '/findings',
      QUEUE_SENDER_TOKEN: sender },
  });
  const [events, queue] = run.stdout.trim().split('\n').map(JSON.parse);
  assert.equal(events.matches, 1);
  assert.equal(queue.disposition, 'queued');
  const { pending } = await service.status();
  assert.equal(pending.length, 1);
  assert.equal(pending[0].event_id, events.eventId);
  assert.equal(pending[0].failure_class, 'restart-loop');
});
