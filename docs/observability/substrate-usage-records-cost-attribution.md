# Map Agent Substrate usage records to cost centres

Use a platform-owned cost-centre label on each team's Kubernetes Namespace. Join Substrate's `ate.atespace` field to that namespace and write the cost centre into the billing record. kagent names an ordinary agent's atespace after the agent's namespace, so the mapping survives a move between workers. Use the WorkerPool fields to track which pool supplied capacity. This guide covers Agent Substrate v1.0.0, the version pinned by kagent v1.0.1. [Shared AKS billing summary](shared-aks-agent-billing.md) · [kagent atespaces](https://kagent.dev/docs/kagent/latest/about/architecture/agent-substrate/) · [Version support](https://kagent.dev/docs/kagent/latest/reference/versions/)

## Proposed nightly reporting job

Platform Engineering would build and operate a small reporting job. Substrate supplies the measurements. The job joins them to cost centres and produces a daily internal usage report for review. The first version would report observed usage and attribution gaps. Finance-approved rates and reconciled costs can be added after the pilot.

Run it as a Kubernetes `CronJob` in a platform-owned reporting namespace outside `ate-system`. For the pilot, run at 02:00 UTC and report the previous UTC day. Give the job read access to its inputs and write access to its report destination. Keep the job image, inputs, and output inside the approved network boundary. Use `concurrencyPolicy: Forbid` to prevent overlapping scheduled runs of that CronJob. Make the write idempotent because Kubernetes can create more than one Job for a schedule or miss one. [Kubernetes CronJob scheduling and limitations](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/)

### Sources of truth

| Question | Authoritative input |
| --- | --- |
| What Actor usage did we observe? | The internal log store's Substrate `ate.actor.usage_sampled` events. The tagged schema defines the fields, units, and sampling behaviour. [Substrate v1.0.0 usage event contract](https://github.com/kagent-dev/substrate/blob/v1.0.0/docs/guides/observability.md#per-actor-usage-events) |
| Which cost centre owns it? | A platform-owned, effective-dated namespace-to-cost-centre registry in GitOps. Join the event's `ate.atespace` to the namespace using the mapping effective at the time of usage. [kagent atespace naming](https://kagent.dev/docs/kagent/latest/about/architecture/agent-substrate/#atespaces) |
| Who initiated the work? | The authenticated invocation record from the service that accepted the request. Use the kagent Session ID as the correlation key where the caller record includes it. [kagent Actor identity](https://kagent.dev/docs/kagent/latest/observability/substrate-telemetry/#actor-identity) |
| What did capacity or model usage cost? | Use Finance-approved Azure Cost Management exports for infrastructure reconciliation. Use approved model rates and gateway usage records for inference estimates. Publish estimates and any unreconciled amounts explicitly. [Azure Cost Management exports](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-improved-exports) · [agentgateway model cost tracking](https://agentgateway.dev/docs/kubernetes/latest/documentation/llm/cost-controls/cost-tracking/) |

### What the job produces

1. Read the day's events plus adjacent samples needed to calculate usage at the edges of the day. Deduplicate replayed records before grouping by cluster, Actor UID, and activation epoch. Calculate observed CPU usage from counter deltas and estimate memory GiB-hours from time-weighted samples. Flag intervals without sufficient data.
2. Apply the effective-dated cost-centre mapping and keep its version in the report metadata. Give unmapped usage and snapshot builds their own rows.
3. Write a CSV or internal table with one row per day, cluster, cost centre, and WorkerPool. Include observed CPU-seconds, estimated memory GiB-hours, activation count, and data-quality flags. Keep idle capacity and other platform costs on separate lines when adding cost data.
4. Publish a complete replacement for that day and cluster in one atomic write, or replace the reporting partition in a database transaction. Allow a backfill for a specified date so delayed events can be included without appending a duplicate report.

This section specifies proposed behaviour for the reporting job. The current guide defines the design and references. Implementation and workplace validation are still pending.

## Read the usage records

Workers emit `ate.actor.usage_sampled` as an OTLP log event. The stdout equivalent is `Actor usage sampled`. An activation can emit an initial sample, periodic samples, and a final sample. A crash can leave an activation without a final sample. An absent measurement means usage was unmeasured. [Tagged usage record contract](https://github.com/kagent-dev/substrate/blob/v1.0.0/docs/guides/observability.md#per-actor-usage-events)

| Field | Use |
| --- | --- |
| `ate.atespace` | Resolve the team namespace for an ordinary kagent session. |
| `ate.actor.uid`, `ate.actor.epoch` | Identify an activation. An Actor can keep its UID across resumes, and each activation has its own epoch. Include the cluster ID when collecting from multiple clusters. |
| `ate.template.atespace`, `ate.template.name` | Identify the exact compiled ActorTemplate for agent-level attribution. |
| `ate.workerpool.namespace`, `ate.workerpool.name` | Identify the pool that supplied capacity and reconcile usage against pool costs. |
| `ate.stats.cpu.time` | Read cumulative CPU seconds within an activation. Use the highest measured value per epoch for its observed total. |
| `ate.stats.memory.working_set` | Read memory bytes at the sample time. Weight samples by time to estimate GiB-hours and flag gaps. |

For example, samples of 0.2, 1.4, and 2.1 CPU-seconds in one epoch contribute 2.1 CPU-seconds. If the next epoch reaches 0.9, the two observed epochs contribute 3.0 CPU-seconds. For monthly windows, use deltas between valid samples within each epoch and define how to allocate intervals that cross month-end. Retain the quality of the estimate alongside the total. [Tagged CPU and memory semantics](https://github.com/kagent-dev/substrate/blob/v1.0.0/docs/guides/observability.md#per-actor-usage-events)

## Identify who used which resource

| Question | Evidence |
| --- | --- |
| Which Actor used CPU and memory? | Use its Actor UID, activation epoch, and the CPU and working-set fields in the usage event. |
| Which team or agent ran the workload? | Map the Actor's atespace to the namespace and cost centre. Use the exact ActorTemplate reference for agent-level attribution. |
| Which pool provided the compute? | Use the WorkerPool namespace and name from the same event. Use pool capacity and cost data to account for idle workers. |
| Which person or service initiated the work? | Correlate the Session ID with authenticated invocation records from the service that accepted the request. For shared sessions, keep who invoked each turn as a separate field from the session owner. |
| Which model, external tool, or object store was used? | Use the model gateway, tool audit, or object-store records for the relevant resource. Join through the verified workload or request identity available in each system. |

Substrate supplies the Actor and resource measurement. A platform-owned mapping supplies the billing owner. Authenticated request records supply the caller. Keep these fields available so shared sessions and background work can be attributed correctly. [Substrate usage records](https://github.com/kagent-dev/substrate/blob/v1.0.0/docs/guides/observability.md#per-actor-usage-events) · [kagent Actor-to-Session identity](https://kagent.dev/docs/kagent/latest/observability/substrate-telemetry/)

## Attach cost-centre metadata

Keep the label and optional ownership reference in platform-managed GitOps. The following values are illustrative. [Kubernetes labels](https://kubernetes.io/docs/concepts/overview/working-with-objects/labels/) · [Kubernetes annotations](https://kubernetes.io/docs/concepts/overview/working-with-objects/annotations/)

```yaml
apiVersion: v1
kind: Namespace
metadata:
  name: team-payments
  labels:
    finops.example.com/cost-centre: "CC-042"
  annotations:
    finops.example.com/owner-ref: "finance-register/payments"
```

For an event with `ate.atespace=team-payments`, the billing job looks up the namespace in the approved registry and adds `CC-042` to the billing row. The usage event carries Substrate's fields. The billing job performs the Kubernetes metadata join. Use an effective-dated mapping or store the mapping version and resolved cost centre with each row so later label changes preserve historical attribution. Report `ate-golden` snapshot builds and unmapped records on explicit lines. [Tagged usage fields](https://github.com/kagent-dev/substrate/blob/v1.0.0/docs/guides/observability.md#per-actor-usage-events) · [kagent telemetry identity](https://kagent.dev/docs/kagent/latest/observability/substrate-telemetry/)

If multiple cost centres share a namespace, use an Agent-level billing label. Keep the exact ActorTemplate reference mapped to the Agent UID, runtime revision, and effective cost centre. kagent records the reference and UID in its runtime revision record. Compiled template names can contain a truncated Agent name and a shortened revision, so use the recorded reference for the join. For live API calls, `ResolveAgentIdentity` can return the Agent's current metadata when called with a correctly scoped Actor token. Snapshot the resolved billing attribution when recording usage. [Tagged revision mapping](https://github.com/kagent-dev/kagent/blob/v1.0.1/go/core/internal/controller/reconciler.go#L411-L419) · [Tagged template naming](https://github.com/kagent-dev/kagent/blob/v1.0.1/go/core/internal/substrate/actor_template.go#L213-L219) · [Agent identity API](https://kagent.dev/docs/kagent/latest/about/substrate-runtime/identity/)

## Verify the attribution before charging

1. Collect usage logs through the internal logging pipeline. Choose one ingestion path or deduplicate stdout and OTLP copies.
2. Run one session for each of two teams and suspend and resume one session. Confirm both activations land on the expected cost centre, including after a worker change if one occurs.
3. Check for duplicate records, missing samples, and unknown mappings. Reconcile worker capacity and idle cost separately from active Actor usage.

The tagged source documents best-effort delivery. This design uses the published field contract. Workplace collection and billing accuracy remain unverified. [Tagged delivery behaviour](https://github.com/kagent-dev/substrate/blob/v1.0.0/docs/guides/observability.md#per-actor-usage-events)
