#!/usr/bin/env node
import * as z from 'zod/v4';
import { findingSchema, privateEndpoint } from './queue/contract.mjs';

const eventSchema = z.object({
  name: z.literal('cluster.certification.failed'),
  eventId: z.string(),
  timestamp: z.iso.datetime(),
  data: z.strictObject({
    cluster: z.string(),
    namespace: z.string(),
    kind: z.literal('Deployment'),
    resource: z.string(),
    finding: z.enum(['restarting', 'crashloop']),
  }),
});
const chunks = [];
let length = 0;
for await (const chunk of process.stdin) {
  length += chunk.length;
  if (length > 8192) throw new Error('MCP event exceeds the queue intake limit');
  chunks.push(chunk);
}
const event = eventSchema.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
const finding = findingSchema.parse({
  cluster: event.data.cluster,
  namespace: event.data.namespace,
  application: event.data.resource,
  failureClass: 'restart-loop',
  observedAt: event.timestamp,
  eventId: event.eventId,
  state: 'firing',
});
const endpoint = privateEndpoint(process.env.SENTINEL_QUEUE_URL);
if (endpoint.pathname !== '/findings') throw new Error('Use the approved /findings path');
const credential = z.string().min(16).regex(/^[!-~]+$/).parse(process.env.QUEUE_SENDER_TOKEN);
const response = await fetch(endpoint, {
  method: 'POST',
  redirect: 'error',
  signal: AbortSignal.timeout(12000),
  headers: { Authorization: ['Bearer', credential].join(' '), 'Content-Type': 'application/json' },
  body: JSON.stringify(finding),
});
if (!response.ok) throw new Error('Sentinel queue rejected the finding with HTTP ' + response.status);
const receipt = await response.json();
console.log(JSON.stringify({ proof: 'sentinel-queue-intake', disposition: receipt.disposition }));
