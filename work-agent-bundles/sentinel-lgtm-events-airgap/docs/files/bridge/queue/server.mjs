import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import * as z from 'zod/v4';
import { findingSchema, privateEndpoint, resolutionSchema, targetsSchema } from './contract.mjs';
import { openQueue } from './store.mjs';
import { a2aClient, reconcileTask, runOnce } from './worker.mjs';

process.umask(0o077);
const secret = z.string().min(16).regex(/^[!-~]+$/);
const integer = z.coerce.number().int().min(1).max(100);
const sender = secret.parse(process.env.QUEUE_SENDER_TOKEN);
const operator = secret.parse(process.env.QUEUE_OPERATOR_TOKEN);
const agent = secret.parse(process.env.LAB_EVENT_TOKEN);
if (new Set([sender, operator, agent]).size !== 3) throw new Error('Use distinct queue and A2A credentials');

const targets = targetsSchema.parse(JSON.parse(process.env.QUEUE_TARGETS ?? '[]'));
const allowed = new Set(targets.flatMap(({ cluster, namespace, application, classes }) =>
  classes.map(failureClass => JSON.stringify([cluster, namespace, application, failureClass]))
));
const rpc = a2aClient(privateEndpoint(process.env.SENTINEL_EVENT_URL), agent);
const store = openQueue(process.env.QUEUE_DB ?? './sentinel-queue.sqlite', {
  application: integer.parse(process.env.QUEUE_CAP_APPLICATION ?? '3'),
  failureClass: integer.parse(process.env.QUEUE_CAP_CLASS ?? '1'),
});
const interrupted = store.active();
if (interrupted?.state === 'sending') {
  store.move(interrupted.id, 'sending', 'review', null, 'INTERRUPTED_SEND');
}

function authorized(request, credential) {
  const given = Buffer.from(request.headers.authorization ?? '');
  const expected = Buffer.from(['Bearer', credential].join(' '));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function respond(response, status, value) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

async function readJson(request, schema) {
  if (request.headers['content-type']?.split(';', 1)[0].trim() !== 'application/json') return;
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 8192) return;
    chunks.push(chunk);
  }
  try {
    const result = schema.safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    return result.success ? result.data : undefined;
  } catch {
    return;
  }
}

const server = createServer(async (request, response) => {
  const route = request.method + ' ' + request.url;
  try {
    if (route === 'GET /healthz') return respond(response, 200, { ready: true });
    if (route === 'POST /findings') {
      if (!authorized(request, sender)) return respond(response, 403, { error: 'forbidden' });
      const finding = await readJson(request, findingSchema);
      if (!finding || !Number.isFinite(Date.parse(finding.observedAt))) {
        return respond(response, 400, { error: 'invalid finding' });
      }
      const now = new Date();
      const time = new Date(finding.observedAt);
      if (time.getTime() > now.getTime() + 300000) return respond(response, 400, { error: 'future observation' });
      const scope = [finding.cluster, finding.namespace, finding.application, finding.failureClass];
      if (!allowed.has(JSON.stringify(scope))) return respond(response, 403, { error: 'forbidden scope' });
      return respond(response, 200, store.report({ ...finding, observedAt: time.toISOString() }, now));
    }
    if (route === 'GET /status' || route === 'POST /reconcile') {
      if (!authorized(request, operator)) return respond(response, 403, { error: 'forbidden' });
      if (route === 'GET /status') return respond(response, 200, store.status());
      const resolution = await readJson(request, resolutionSchema);
      if (!resolution) return respond(response, 400, { error: 'invalid resolution' });
      const incident = store.active();
      if (incident?.id !== resolution.incidentId || incident.state !== 'review') {
        return respond(response, 409, { error: 'incident is not awaiting reconciliation' });
      }
      const resolved = resolution.action === 'attach'
        ? await reconcileTask(store, rpc, incident, resolution.taskId)
        : store.move(incident.id, incident.state, 'done', incident.task_id, 'OPERATOR_ABANDONED');
      return respond(response, resolved ? 200 : 409, { resolved });
    }
    respond(response, 404, { error: 'not found' });
  } catch {
    respond(response, 503, { error: 'operation failed' });
  }
});

const interval = z.coerce.number().int().min(100).max(60000).parse(process.env.QUEUE_POLL_MS ?? '3000');
let timer;
let activeTick;
let stopping = false;
function schedule() {
  if (stopping) return;
  timer = setTimeout(() => {
    activeTick = runOnce(store, rpc).catch(() => console.error('Queue tick failed')).finally(schedule);
  }, interval);
}
const port = z.coerce.number().int().min(0).max(65535).parse(process.env.QUEUE_PORT ?? '8080');
server.listen(port, process.env.QUEUE_HOST ?? '127.0.0.1', () => {
  console.log(JSON.stringify({ ready: 'sentinel-queue', port: server.address().port }));
  schedule();
});

function stop() {
  if (stopping) return;
  stopping = true;
  clearTimeout(timer);
  server.close(async () => {
    await activeTick;
    store.close();
  });
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
