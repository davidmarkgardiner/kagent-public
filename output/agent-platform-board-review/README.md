# Agent Platform review front sheet

Start with the [Agent-as-a-Service SAD](source/work-agent-bundles/agent-platform-mkdocs/docs/agent-as-a-service-sad.md). The documents and code below open directly on GitHub.

## Architecture and onboarding

- [Solution architecture document](source/work-agent-bundles/agent-platform-mkdocs/docs/agent-as-a-service-sad.md)
- [Platform architecture and KRO composition](source/work-agent-bundles/agent-platform-mkdocs/docs/architecture.md)
- [Agent deployment and onboarding](source/work-agent-bundles/agent-platform-mkdocs/docs/deploy.md)
- [Calling an agent from an application or workflow](source/work-agent-bundles/agent-platform-mkdocs/docs/consume.md)
- [Fieldnotes handbook index](source/work-agent-bundles/agent-platform-mkdocs/docs/index.md)

## Code and contracts

- [Full public-safe codebase at the review pack's source revision](https://github.com/davidmarkgardiner/kagent-public/tree/a196b93e36a7a9550270fa2ddbd0fe06726229b8)
- [Gateway and Istio reference manifests](source/platform/agentgateway)
- [Proposed tool-grant design](source/work-agent-bundles/agent-platform-four-crds/tool-grants-design/README.md)
- [Tool operation contract](source/work-agent-bundles/agent-platform-four-crds/tool-grants-design/operation-contract.json) and [runtime record schema](source/work-agent-bundles/agent-platform-four-crds/tool-grants-design/runtime-record.schema.json)

## Authentication and authorisation

- [Entra identity design](source/work-agent-bundles/agent-platform-mkdocs/docs/identity.md)
- [Gateway authentication guide](source/platform/agentgateway/AUTHENTICATION.md)
- [Gateway authentication policy](source/platform/agentgateway/authentication-policy.yaml) and [Istio authorisation policy](source/platform/agentgateway/istio-authorization-policy.yaml)
- [Tenant isolation and policy](source/work-agent-bundles/agent-platform-mkdocs/docs/isolation.md)

## Encryption and verification

- [Identity and encryption sequence diagrams (PDF)](source/work-agent-bundles/agent-traffic-encryption-review/agent-identity-and-encryption.pdf)
- [Encryption review overview](source/work-agent-bundles/agent-traffic-encryption-review/README.md) and [deployed-connection verification checklist](source/work-agent-bundles/agent-traffic-encryption-review/WORK-AGENT-REVIEW.md)
- [Evidence register](source/work-agent-bundles/agent-platform-mkdocs/docs/evidence.md) and [acceptance checks](source/work-agent-bundles/agent-platform-mkdocs/docs/labs.md)

The folder contains public-safe architecture, reference configuration and lab evidence. The workplace release, deployed configuration and production verification belong in the internal sign-off pack.

For offline review, keep the folder together and open `index.html` in Chrome.
