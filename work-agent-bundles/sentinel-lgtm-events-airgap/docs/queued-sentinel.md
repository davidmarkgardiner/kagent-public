# Run a persistent Sentinel queue

Put one queue in the management cluster, near the approved A2A front door. Sentinel sends a small scoped report. The queue groups repeats, applies the daily cap, and keeps qualifying incidents on disk. One worker waits for the current kagent task to finish before sending the next.

```text
Sentinel ────────────── scoped finding ──┐
MCP Events subscriber ── queue adapter ──┴→ private intake → SQLite on PVC
                                                   → one worker → agentgateway → kagent
```

Use **one rebuilt bridge image** from [the existing Dockerfile](files/bridge/Dockerfile) for both the queue and the optional publisher/subscriber Job. The queue includes SQLite through Node. Keep your existing Sentinel scanner, kagent, and agentgateway. The queue has no database or Kafka service dependency.

## 1. Build and stage

Run [the connected build and import steps](airgap.md#optional-bridge-image) using this revision. Build for the target node architecture and pin the destination registry digest. Use [the queue values example](files/deploy/queue-values.example.json) in a private file.

```bash
umask 077
CTX='<approved-nonproduction-context>'
NS='<approved-queue-namespace>'
VALUES='/path/to/private/queue-values.json'
OUT='/path/to/private/new-render-directory'
python3 docs/files/deploy/render.py "$VALUES" "$OUT" --queue-only
kubectl --context "$CTX" apply --dry-run=server -f "$OUT/queue.yaml"
```

The template creates a single-replica Deployment, a ClusterIP Service, and a `ReadWriteOncePod` PVC. Use an approved CSI StorageClass with single-pod support. Keep the same claim through restarts and use one writer. Check storage permissions, disk capacity, backups, and retained incident history before expanding the pilot. [Persistent volume access modes](https://kubernetes.io/docs/concepts/storage/persistent-volumes/#access-modes)

Stage three named inputs using your secret-sync and deployment workflow:

| Input | Required values |
| --- | --- |
| ConfigMap `sentinel-queue-settings` | `a2a-url` with the approved private HTTPS A2A endpoint for one read-only agent and `targets.json` with the enrolled apps and failure classes |
| Secret `sentinel-queue-credentials` | `sender`, `operator`, and `a2a`, each with its distinct credential. The sender belongs to the scoped detector, the operator can read or reconcile the queue, and the A2A credential reaches the approved agent. |
| ConfigMap `sentinel-queue-ca` | `ca.crt` with the trusted CA for the A2A front door |

Example `targets.json` for the bundled Whisky rehearsal:

```json
[
  {
    "cluster": "sentinel-lab",
    "namespace": "pilot",
    "application": "whisky",
    "classes": ["restart-loop", "image-pull"]
  }
]
```

Stage an authenticated private HTTPS route to **`POST /findings`** from each approved scanner. Keep `/status` and `/reconcile` on an operator-only route or a local port-forward. The Service listener uses HTTP inside the approved network boundary. Apply your mesh transport security and namespace isolation policies. This pilot uses a shared detector credential for one explicitly trusted cohort. Give independent trust boundaries separate intake and credentials.

Verify A2A 1.0 at the target. The worker first uses a read-only `GetTask` for a reserved test ID and expects `TASK_NOT_FOUND`. It sends nothing while that probe fails. A valid `SendMessage` must return a task ID. The agent task must be readable by the same worker identity until it reaches a terminal state. [A2A specification](https://a2a-protocol.org/v1.0.0/specification/)

## 2. Connect the existing Sentinel scanner

After a scanner run, map each **qualified app failure** to one observation and send it to the private queue intake. Keep the same event ID and observation timestamp on transport retries. Use a stable application or Deployment name, and map restarts and CrashLoopBackOff into the same `restart-loop` class. Send `recovered` with the same app and class after a positive resolution check. A failed or missing scan needs its own operational signal.

```json
{
  "cluster": "sentinel-lab",
  "namespace": "pilot",
  "application": "whisky",
  "failureClass": "restart-loop",
  "observedAt": "2026-12-29T12:00:00Z",
  "eventId": "scan-run-42/whisky/restart-loop",
  "state": "firing"
}
```

Replace the sample timestamp with the actual UTC observation time. The body carries the app and failure identity. Keep raw logs and secrets in their existing systems for the read-only investigation.

```bash
curl --fail-with-body -sS --max-time 15 \
  --header "@/path/to/private/sender-auth.header" \
  --header 'Content-Type: application/json' \
  --data-binary @/path/to/private/finding.json \
  'https://<approved-queue-host>/findings'
```

The credential file contains the Authorization header issued to the detector. Intake returns `queued`, `capped`, `recovered`, `already_observed`, or the existing incident's state. Treat HTTP 200 as acknowledgement of the stored observation. Treat transport failures as retryable using the same observation fields.

### Use MCP Events as the input

If you use the bundle's MCP publisher, run the subscriber with **`./queue-submit.mjs`** as its dispatch executable. It maps the selected `cluster.certification.failed` record to `POST /findings`. The queue uses the same caps and incident identity for both inputs.

```bash
cd docs/files/bridge
npm ci --ignore-scripts
# Inject QUEUE_SENDER_TOKEN through the approved secret provider.
SENTINEL_QUEUE_URL='https://<approved-queue-host>/findings' \
  SENTINEL_TARGET_NAMESPACE=pilot SENTINEL_TARGET_DEPLOYMENT=whisky \
  SENTINEL_FINDING_FILE='/path/to/private/report.json' \
  node events.mjs ./queue-submit.mjs
```

For the existing publisher Job, use the rebuilt image, set container args to `[./queue-submit.mjs]`, point `SENTINEL_QUEUE_URL` at the queue, and inject `QUEUE_SENDER_TOKEN` from the sender Secret. The Job still mounts the scoped report and the intake CA. Omit the direct A2A sender configuration for that Job. Its built-in publisher is scoped to the `sentinel-lab` rehearsal and emits only failures. Send recovery through the normal Sentinel intake. Choose direct intake or the subscriber for each detector source. The queue owns kagent delivery in both cases.

The one-shot bridge can deliver only the finding it is running with. Sentinel must retain or be able to retry a report until the queue acknowledges intake. The persistent queue covers outages after that acknowledgement.

## 3. Prove the cap and one-at-a-time processing

The defaults are **one new admission per UTC day per cluster, namespace, application and failure class**, and **three across all failure classes for that application on that cluster and namespace**. Set `QUEUE_CAP_CLASS` and `QUEUE_CAP_APPLICATION` on the Deployment if the owner chooses different limits.

The queue records later observations on the same open incident. A recovery cancels queued or capped work that has yet to start. An already submitted task keeps its slot until a terminal receipt. A capped incident stays visible and becomes eligible when a new UTC day opens capacity if the app is still failing. Every admitted incident counts against its original day. The limit applies to admissions and the worker drains retained work one task at a time.

If a submitted task needs human input or the receiver cannot read its state, the worker holds the slot. Resolve the original task using the approved kagent workflow. The intake can still accept and persist observations while dispatch is paused.

1. Use one allowlisted app and the disposable [Whisky fixture](delivery-pilot.md#1-pick-the-workload-and-the-destination). With the A2A route unavailable, send two scoped failure classes and repeat the first observation. Read `/status` with the operator credential. Expect two pending incidents.
2. Restart the queue Pod with the same PVC. Restore the A2A route. Expect the worker to store one task ID at a time. Verify its inbound task JSON and keep the second incident queued until the first task becomes terminal.
3. Verify a second failure episode in the same class on the same UTC day is capped. Check the operator's open-incident list includes it. Send an explicit recovery and check that any unsent work for that episode is cancelled.
4. In a sandbox, configure the approved output route if the workplace pilot includes ticketing. Use the queue's `incident_id` as the idempotent GitLab or ServiceNow upsert key. Read back one issue and prove that retrying updates that issue. The bundled worker asks the read-only agent for evidence and a proposed action. The ticket tool and approval workflow belong to the receiving deployment.

For a test without workload credentials, run `node --test queue.test.mjs` from `docs/files/bridge` after `npm ci --ignore-scripts`. It exercises the actual service and the MCP adapter with a local A2A test receiver.

## 4. Reconcile an uncertain send

A transport failure after sending may hide an accepted task ID. The worker holds its single slot in `review` and avoids sending again. A process crash with a recorded send in progress enters the same state on restart. A known kagent `KAGENT_SEND_NOT_ACCEPTED` is retried with the same message ID.

Use approved kagent input audit or task history to find the original task. With the operator credential, send `{"action":"attach","incidentId":"<incident-id>","taskId":"<task-id>"}` to `POST /reconcile`. The queue reads the task and matches the original inbound message before attaching it. If audit confirms there is no accepted task and the operator decides to drop the attempt, send `{"action":"abandon","incidentId":"<incident-id>"}`. The incident remains listed as open until the detector reports recovery.

Save the scoped test receipts privately. To pause the pilot, disable its sender and scale down the queue Deployment. Preserve the volume and the validated configuration so a later restart retains pending work.

[Read the recorded lab and container checks](evidence.md#29-december-2026-persistent-queue-proof).
