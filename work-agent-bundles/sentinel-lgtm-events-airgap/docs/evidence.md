# Proxmox evidence

## 29 December 2026 · persistent queue proof

- **Lab delivery.** The existing Whisky fixture entered `CrashLoopBackOff`. A local Sentinel scanner produced one finding. Two runs through the MCP Events adapter updated the same queued incident while the A2A relay was disabled. The SQLite queue retained that incident across a forced process restart.
- **Agent receipt.** When the local relay was enabled, the queue sent one accepted task through the existing authenticated agentgateway route. kagent `GetTask` returned the matching incident ID, source event ID, workload, and failure class while the task was working. The fixture was restored to zero and its pod was removed.
- **Local checks.** Five queue tests passed, including daily caps, explicit retry, single active task, persisted task state, ambiguous acknowledgement recovery, and the MCP Events adapter. A separate test replaced the non-root Linux image's container with its data volume attached and read back the same queued incident. The original one-shot Events fixture also passed.

The queue process ran on the lab operator's machine for live delivery. The workplace PVC, private ingress, and ticket upsert remain target-side checks. No ticket was created in this run.

## 29 December 2026 · live delivery proof

The existing lab ran kagent 1.0.0-alpha17 and agentgateway 1.7.0. The bridge ran on the operator's machine and sent A2A through the lab's authenticated gateway Service using a local relay.

| Check | Observed result |
| --- | --- |
| Live workload and detector | The disposable Whisky Deployment entered `CrashLoopBackOff`. The detector found one matching Deployment. |
| MCP Events | The stdio publisher fed one detector-backed finding, its duplicate, and an out-of-scope event. The subscriber reported `matches: 1`. |
| A2A delivery | One accepted `SendMessage` returned `TASK_STATE_SUBMITTED`. `GetTask` returned the named Sentinel investigator's task in `TASK_STATE_WORKING` with the exact inbound finding JSON, including the original event ID, namespace, kind, workload name, and finding type. |
| Access and cleanup | Missing and incorrect credentials each returned HTTP 403. The Whisky Deployment was scaled to zero and its fixture pod was removed. |

The first attempt after startup reached the event subscriber, then got HTTP 503 because agentgateway had no healthy backend. After the API became reachable, a second attempt got `KAGENT_SEND_NOT_ACCEPTED` while the actor route reported gRPC unavailable. Recycling the lab's default worker restored task intake. The successful re-run exercised delivery and read-back. The Kubernetes Job, cross-cluster ingress, and triage outcome remain separate checks. Raw task receipts remain in the lab operator's environment.

## 22 December 2026 · event delivery and investigation

Recorded on 22 December 2026 in the isolated Proxmox lab. The agent was the original `sentinel-investigator` on kagent 1.0.0-alpha17. Agentgateway was 1.7.0. Grafana was 12.3.0 and Prometheus was 3.5.0. The dedicated gateway was ClusterIP, with a narrow ingress allowance to the controller.

| Check | Observed result |
| --- | --- |
| Detector | Found one restarting deliberately broken Whisky deployment. |
| Events publisher | Official TypeScript SDK discovery and push over stdio. One matching event reached the subscriber. The duplicate and another cluster's event produced no extra dispatch. |
| Sentinel | Original agent returned `TASK_STATE_COMPLETED`. Its task recorded six read-only Kubernetes MCP calls and an evaluator handoff. The report named `WHISKY_DB_URL`. |
| LGTM | Prometheus returned zero available replicas. The real Grafana alert fired. The asynchronous gateway transform returned HTTP 200 and `TASK_STATE_SUBMITTED`; a separate `GetTask` read-back returned `TASK_STATE_COMPLETED` with six Kubernetes MCP calls and the same fault. |
| Startup and recovery | The lab controller and worker needed to recover after boot. The worker rollout restored intake. The first blocking Grafana request timed out. An asynchronous A2A request fixed the webhook acknowledgement. |
| Containment | The lab gateway rejected a missing credential. The Grafana rule was paused and the fault workload scaled to zero afterwards. |

The lab tested the gateway Service directly with a temporary check on the Authorization header. The work templates use route-scoped Secret-backed authentication, a private registry and an optional Istio VirtualService. The workplace must prove those settings, secret handling, TLS, model connectivity and the named real agent against its own target. The optional Job uses the same events flow and adds image packaging and a deployment manifest.

The [lab manifest](files/lab/gateway.yaml), [lab rule](files/lab/grafana-rule.json), [lab network policy](files/lab/controller-access.yaml) and [lab fixture](files/lab/whisky.yaml) are preserved for reference. Use the workplace templates for the deployment walkthrough. Runtime logs and raw A2A receipts stay in the originating environment.
