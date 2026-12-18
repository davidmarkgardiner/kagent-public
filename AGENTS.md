# kagent-public Agent Context

## What This Repo Is

This is a public/sanitized replica of platform engineering work used to develop and rehearse patterns before they are applied in a private work environment. Treat it as a working monorepo for AKS platform modernization, not as an upstream fork of any one project.

Primary themes:

- Declarative AKS fleet lifecycle with KRO ResourceGraphDefinitions and Azure Service Operator resources.
- GitOps-first delivery with Flux as the reconciliation plane.
- Argo Workflows and Argo Events for onboarding, provisioning, fleet operations, and SRE workflows.
- kagent agents for AI-assisted triage, remediation planning, and agentic platform workflows.
- agentgateway for LLM, MCP, and A2A traffic routing between kagent, tools, and model providers.
- AKS-MCP as a tool bridge for Kubernetes and Azure AKS operations.

Do not add secrets, private hostnames, private cluster IPs, subscription IDs, tenant IDs, internal URLs, or real tokens. Use `{{PLACEHOLDER}}` values for environment-specific details.

Do not identify the user's employer in public artifacts, review text, documentation, examples, commit messages, or repository metadata. Use generic terms such as 'the bank' or 'the organisation'.

## First Files To Read

- `README.md` for repository layout and quick navigation.
- `STATEMENT-OF-WORK.md` for the target architecture and six-month delivery shape.
- `CONTRIBUTING.md` for public-safety rules.
- `docs/upstreams.md` for official upstream repositories and local clone paths.
- `CLAUDE.md` only when you are operating in the user's local Claude/Symphony workflow. It contains local execution notes and should not be treated as portable public documentation unless sanitized.

## Important Local Areas

- `infra/kro-stack/` contains KRO definitions and AKS provisioning patterns. Apply instances only to a management cluster with KRO and ASO installed.
- `infra/workload-identity/` contains workload identity automation examples.
- `infra/byo-kagent/` contains Bring Your Own kagent onboarding, tool catalog, grants, and Kyverno policy examples.
- `platform/agentgateway/` contains the agentgateway deployment, backend, policy, monitoring, and kagent ModelConfig manifests.
- `platform/aks-mcp/` contains deployment manifests for AKS-MCP.
- `platform/argo-workflows/` and `platform/argo-events/` contain orchestration and eventing templates.
- `agents/` contains kagent Agent CRs, triage patterns, and agent-specific docs.
- `observability/` contains LGTM, Alertmanager, EventHub, and kagent/agentgateway observability patterns.
- `a2a/` contains A2A protocol notes and call examples.

## Official Upstreams

Prefer the official upstream repository or docs over copied examples when behavior is unclear:

- AKS: `https://github.com/Azure/AKS`
- AKS-MCP: `https://github.com/Azure/aks-mcp`
- Azure Service Operator: `https://github.com/Azure/azure-service-operator`
- KRO: `https://github.com/kubernetes-sigs/kro`
- kagent: `https://github.com/kagent-dev/kagent`
- agentgateway: `https://github.com/agentgateway/agentgateway`

Local sibling clones may exist next to this repo:

- `../AKS`
- `../aks-mcp`
- `../azure-service-operator`
- `../kro`
- `../kagent`
- `../agentgateway`

If a sibling clone is missing, use a shallow clone unless history is needed:

```bash
git clone --depth 1 https://github.com/<org>/<repo>.git ../<repo>
```

## Working Rules

- For new Agent Platform documentation, slides, and carousels, use the [agent-platform-design skill](.agents/skills/agent-platform-design/SKILL.md) and its red, white, and black palette.
- Preserve user work. This repo can have untracked local handover files; do not remove or rewrite them unless asked.
- Observability always goes through Grafana Alloy to LGTM (Mimir, Loki, Tempo, Grafana): that is what work runs. Anything that emits telemetry opts in from the start: label `shipto.lgtm: "true"` on PodMonitors, ServiceMonitors and PrometheusRules, `prometheus.io/scrape`, `port` and `path` annotations on pods, and OTLP to Alloy for traces. Start from `observability/managed-lgtm-integration/alloy-snippets/`, and test through a real Alloy with `work-agent-bundles/agent-release-checks/tests/lgtm-lab/`, not only a plain Prometheus.
- Keep public manifests sanitized. Replace private values with explicit placeholders.
- Prefer deterministic GitOps/Argo/KRO/ASO flows over ad hoc `kubectl` instructions for permanent changes.
- For agent permissions, separate chat/agent front doors from execution permissions. Agents should submit workflows; workflow service accounts should hold the resource-changing permissions.
- For kagent tools, distinguish read-only agents from write-capable agents. Read-only agents should not include apply/delete tools.
- For agentgateway changes, validate CRD schema and runtime behavior against the installed version before assuming examples from older docs still apply.
- For ASO changes, verify the exact CRD API version and reconcile/adoption behavior in the upstream ASO docs before changing lifecycle manifests.
- For KRO changes, validate ResourceGraphDefinition schema and CEL expressions against the KRO version in use.
- For Argo Workflow templates: a step's `when` clause that references another step's outputs breaks with a hard template error if that other step was skipped (an unresolved `{{steps...}}` reference is not a clean short-circuit). Isolate a chain of steps that may all be skipped together into its own sub-template gated by a single `when`, rather than repeating the same guard on every step in the chain. See `work-agent-bundles/evidence-first-worker-triage/next-phase-end-to-end/evidence/phase5-backend-drills.md` for a live repro and fix.
- For Vector sinks: do not assume a `buffer: {type: disk}` on a `kafka` sink works by default — on `timberio/vector:0.45.0-debian` it accepted writes into the buffer but never drained them to the broker (`vector_kafka_produced_messages_total` stayed at 0), silently stalling delivery. Verify with an actual produced/consumed message, not just buffer-accepted metrics, before relying on it. See `work-agent-bundles/evidence-first-worker-triage/next-phase-end-to-end/evidence/phase2-vector-config.md`.
- For incident/ticket fingerprint or dedupe keys derived from Kubernetes identity: a key built from the literal pod name breaks under normal pod churn (Deployment/ReplicaSet reschedules generate a new pod name each time). Prefer a stable workload identity, but note that Kubernetes Events do not reliably carry a `service`/`app` label the way pod logs do — a fix must derive the same stable string from a field both logs and events actually carry. See `work-agent-bundles/evidence-first-worker-triage/next-phase-end-to-end/evidence/phase4-payload-contract.md`.

## Shared Helper Scripts

Call these instead of hand-rolling the equivalent command sequences:

- `scripts/kagent-a2a-invoke.sh` — invoke a kagent agent (A2A JSON-RPC; owns the port-forward, trailing slash, `"kind":"text"`; the chat/session API is broken on kagent v0.8.0-beta4).
- `scripts/kagent-verify-agent.sh` — gate an Agent CR on Accepted → Ready → controller API → optional smoke.
- `scripts/kagent-e2e-fault-test.sh` — safe fault-injection e2e test with the SENSOR-SAFEGUARDS ordering and guaranteed cleanup.
- `scripts/public-safe-scan.sh` — the public-safety scan shared by bundle verifiers.
- `scripts/validate-agent-cr.py` — BYOA Agent CRD checklist as a lint.
- `scripts/check-skill-refs.sh` — reference-rot lint for `agents/skills/`; keep it green.
- `scripts/tests/smoke-helpers.sh` — offline smoke test for all of the above; run it after editing any helper.

## Platform documentation and roadmap

For agent-platform documentation, agent, MCP/skill or governance milestones, follow `work-agent-bundles/agent-platform-mkdocs/AGENTS.md`. Keep roadmap impact, dated achievement evidence and generated pages in the same reviewed change.

## Common Validation

Use the narrowest validation that proves the change:

- YAML/Kubernetes manifests: `kubectl apply --dry-run=server` against the target cluster when a compatible cluster is available.
- Kustomize overlays: `kubectl kustomize <dir>` or `kustomize build <dir>`.
- Helm charts: `helm template` and, when available, `helm lint`.
- JSON schemas: validate sample payloads against the schema in the same directory.
- Docs-only changes: check links and keep examples placeholder-safe.


## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
