import * as z from 'zod/v4';

const label = z.string().max(63).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/);
const identity = z.string().max(200).regex(/^[A-Za-z0-9][A-Za-z0-9._:@/-]*$/);

const target = {
  cluster: label,
  namespace: label,
  application: label,
};
export const targetsSchema = z.array(z.strictObject({
  ...target,
  classes: z.array(label).min(1).max(20),
})).min(1).max(100);
export const findingSchema = z.strictObject({
  ...target,
  failureClass: label,
  observedAt: z.iso.datetime(),
  eventId: identity,
  state: z.enum(['firing', 'recovered']),
});
export const resolutionSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('attach'), incidentId: z.uuid(), taskId: identity }),
  z.strictObject({ action: z.literal('abandon'), incidentId: z.uuid() }),
]);

export function privateEndpoint(raw) {
  const url = new URL(raw);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:'))) {
    throw new Error('Use a private HTTPS endpoint or loopback HTTP for a local rehearsal');
  }
  return url;
}
