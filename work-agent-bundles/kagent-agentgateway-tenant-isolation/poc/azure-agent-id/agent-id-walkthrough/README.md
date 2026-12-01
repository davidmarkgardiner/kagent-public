# Entra Agent ID walkthrough and home-lab evidence

Start with the [work-agent handoff](../WORK-AGENT-ENTRA-PILOT-HANDOFF.md) for the workplace DEV steps. Download [index.html](index.html) and open it in Chrome to use the interactive Swagger walkthrough, Kubernetes and Denodo examples, token flow, and gateway simulator. The latest saved local-lab transcript is embedded in the HTML.

## What the home lab exercised

| Evidence | Setup | Observed outcome |
| --- | --- | --- |
| [Local kind verification, 1 December 2026](local-lab/verification.txt) | Single kind node running Kubernetes v1.35.0, agentgateway v1.3.1, real Entra multi-instance Blueprint, two child identities with the same **direct** app role, and a synthetic MCP backend. | Kubernetes discovery and signing keys matched the public issuer. The projected assertion obtained the expected Entra child token. The approved child returned `INC-1001`. Missing-token and same-role sibling calls got 401 and 403. The direct backend connection was blocked and the forbidden tool never reached the fixture. The verification run recorded exactly one new allowed call. |
| [Earlier disposable AKS proof, 25 September 2026](../AKS-FULL-E2E-EVIDENCE-2026-09-25.md) | One AKS worker, separate runtime/caller/rogue Blueprints, kagent, a deterministic model fixture and an MCP server. | The allowed caller completed A2A → kagent → MCP. Separate negative checks covered incorrect audience, role, caller and tool. A new token worked after a Secret update and restart. |
| Workplace DEV update | Management identity and private Blueprint-list API checked. | Filtered list returned HTTP 200 with zero records. Blueprint submission, child onboarding, agent runtime, inheritance and renewal remain workplace proof steps. |

## What made the local proof work

- The ServiceAccount projected its assertion for token exchange. Its issuer, subject and audience matched a federated credential on the Blueprint. The public HTTPS endpoint exposed two read-only OIDC documents. The Kubernetes API server and the MCP fixture stayed private.
- The probe used the approved child's client ID in the Blueprint exchange and requested the protected MCP API in the second token call. Entra issued the final token and the probe checked its audience, client and principal IDs, role and expiry.
- Gateway validation required a signed token with the expected issuer and audience. One policy rule required both the role and exact child. A separate tool rule permitted only `lookup_incident`. The backend counters and direct network probe verified where the denials occurred.
- The sibling shared the Blueprint and role for the gate test. That result proves route-level child filtering. Independent workloads sharing a Blueprint still need an enforced identity binding or separate credential boundaries.
- The local run used on-demand token minting, a temporary issuer, a public signing-key snapshot for the gateway, and a Kubernetes probe in place of kagent. Automatic renewal, application-role inheritance and live Kubernetes/Denodo MCP integrations need separate proof.

The [local-lab setup notes](local-lab/README.md) explain how to use the included probe, verifier and manifests with approved test identities. The interactive examples are illustrative and can be inspected independently of the lab.
