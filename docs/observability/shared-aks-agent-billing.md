# Agent billing on shared, air-gapped AKS

Start with monthly cost reports per team. Move to internal charges after the reports reconcile with Finance. Keep one shared `ate-system` control plane and give each team a Kubernetes namespace, a WorkerPool, and a cost centre. The team’s Harness selects its WorkerPool. Charge that team for its provisioned worker capacity, including warm workers that sit idle between sessions. [kagent multi-namespace setup](https://www.kagent.dev/docs/kagent/latest/operations/multiple-namespaces/)

## What to measure

| Cost | Source | Allocation |
| --- | --- | --- |
| Agent compute | AKS cost allocation or in-cluster OpenCost | Assign worker capacity to the team’s namespace. For a pool shared by several teams, use Substrate usage records to allocate active compute and report idle capacity separately. [AKS cost analysis](https://learn.microsoft.com/en-us/azure/aks/cost-analysis) · [Substrate telemetry](https://kagent.dev/docs/kagent/latest/observability/substrate-telemetry/) |
| Model inference | Agentgateway usage and provider billing records | Attribute calls through verified workload identity or a team-specific credential. Apply approved model rates to the applicable token categories. For a self-hosted model, allocate its serving compute and avoid charging twice for the same cost. [Agentgateway cost tracking](https://agentgateway.dev/docs/kubernetes/latest/documentation/llm/cost-controls/cost-tracking/) |
| Snapshots | Object-store inventory by team prefix | Use stored GiB-month and metered storage operations. Snapshot storage can accrue while an agent is suspended. Set the team’s snapshot location on its Harness. [kagent multi-namespace setup](https://www.kagent.dev/docs/kagent/latest/operations/multiple-namespaces/) |
| Shared platform | Substrate control plane, shared databases, gateway, and observability costs | Report these on a shared line. Finance can fund it centrally or allocate it using an agreed rule. [Azure cost allocation](https://learn.microsoft.com/en-us/azure/architecture/aws-professional/eks-to-aks/cost-management) |

## Run a two-team pilot

1. Register each team’s cost centre, namespace, WorkerPool, gateway identity, and snapshot prefix in GitOps. Use the platform-owned mapping for attribution.
2. Point both the `substrate` and `substrate-atelet` Helm releases at the internal OTLP collector. Keep usage data in the cluster or on approved internal services. Import Azure cost exports or approved rates through the existing transfer process. If using OpenCost, configure local pricing and verify the mirrored deployment. [Substrate metrics setup](https://kagent.dev/docs/kagent/latest/observability/metrics/) · [OpenCost custom pricing](https://opencost.io/docs/configuration/)
3. Run short sessions for both teams. Suspend and resume a session, make model calls through the gateway, and leave a pool idle. Check that compute, inference, storage, and idle capacity land on the expected cost lines. Reconcile the total against source costs and report any unattributed amount.

## If teams share a WorkerPool

Use per-Actor usage records and map the atespace to the owning team. For kagent v1.0.1, the supported Substrate pin is v1.0.0. That version’s aggregate CPU counter can miss much of a short activation. Use it for dashboards and reconcile per-Actor records before using them to allocate costs. [kagent version support](https://kagent.dev/docs/kagent/latest/reference/versions/) · [Tagged usage records](https://github.com/kagent-dev/substrate/blob/v1.0.0/docs/guides/observability.md#per-actor-usage-events) · [Tagged metric registry](https://github.com/kagent-dev/substrate/blob/v1.0.0/docs/metrics/registry/metrics.yaml)

The proposed nightly reporting job would join Substrate usage to team cost centres and write a daily report. [Nightly job and sources of truth](substrate-usage-records-cost-attribution.md#proposed-nightly-reporting-job)

This is a proposed billing design. The workplace telemetry, cost exports, and reconciliation remain unverified.
