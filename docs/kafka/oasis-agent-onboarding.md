# Oasis onboarding with the agent platform

**Discussion brief.** Oasis is our name for Confluent Cloud Kafka on Azure. The proposal assumes Oasis can have a team namespace and a kagent agent on the shared agentic cluster. The current intake process, provisioning tooling and approval rules need confirming.

## Where the agent helps

Use the Oasis agent as a guided front door to the provisioning workflow. The agent helps a requester turn “my app needs Kafka” into a complete request, explains Oasis policy in plain language, and tells the team what is blocking progress. The pipeline validates the request, enforces approvals, applies the change and verifies the result. A form or API can submit the same request directly.

| Step | Oasis agent | Workflow and owners |
| --- | --- | --- |
| Understand the request | Ask about the application owner, environment, producer and consumer use, data classification, retention, throughput and where clients run. Clarify whether the team needs access to an existing cluster or a new one. | Oasis defines the service options, required inputs, approved defaults and exceptions. |
| Prepare and submit | Show the requester a summary. With their confirmation, submit a structured request to the approved workflow and return a request ID. | Authenticate the requester, check their authority for the target team and environment, validate inputs and deduplicate submissions. Generate a plan or a configuration PR from an approved template. |
| Approve and provision | Explain the proposed change and point to the relevant approval or pipeline run. | The designated owners approve where required. The pipeline uses scoped deployment identities to apply the approved change and owns retries and partial-failure recovery. |
| Verify and hand over | Report what was provisioned, what was tested, any remaining blockers and where to get connection details and support. | Check the deployed configuration and access. Where permitted, test DNS, TLS and authentication from the intended client network, then produce and consume a synthetic record with an approved test identity and group. Record the results against the request ID. |

For example, a team asks for “Kafka in Azure for order events.” The agent can establish that their app only publishes, that its private network path needs checking, and that their request may fit an existing Oasis cluster. That avoids sending an ambiguous request for a new cluster to the provisioning team. Once those choices are explicit, the same pipeline handles the request regardless of how it arrived.

## Tools and permissions

| Capability | Proposed access |
| --- | --- |
| Read the Oasis service catalogue and runbooks | Give the agent read access to approved service options, request schemas and onboarding guidance. Look up cluster or network options through a service that filters results to the requester's scope if needed. |
| Validate, submit and track onboarding | Expose narrow MCP tools for request validation, submission and status. Back them with a service that checks requester identity and allowed targets, then routes to a fixed workflow. If the existing process is PR-based, that workflow can open a configuration PR against an approved repo and path. Return request IDs, run links and redacted results. |
| Provision Confluent Cloud | Give the pipeline identity scoped access to the Confluent provider or APIs. Depending on the request, it may manage an environment or cluster, topics, workload identities, access grants and schema subjects. Use the Oasis team's existing automation if available. [Confluent Terraform provider](https://docs.confluent.io/cloud/current/clusters/terraform-provider.html) |
| Configure Azure dependencies | Give the pipeline a separate scoped Azure identity where the workflow needs Azure resources such as private endpoints and private DNS. Confirm the Confluent tier, network design and whether Oasis uses an Azure Marketplace arrangement. [Confluent Azure Private Link](https://docs.confluent.io/cloud/current/networking/azure-privatelink-overview.html) · [Azure Native Confluent Cloud resources](https://learn.microsoft.com/en-us/azure/partner-solutions/apache-kafka-confluent-cloud/manage) |
| Handle secrets and approvals | Keep credentials in the approved secret store and return references to authorized users. Keep approval and apply permissions with the workflow and its owners. Azure DevOps is one option if Oasis already uses it. [Azure Pipelines approvals and checks](https://learn.microsoft.com/en-us/azure/devops/pipelines/process/approvals?view=azure-devops) |

Scope tool access to the Oasis agent in its namespace and enforce authorization again in the onboarding service. Give the agent only the request-level operations above. Keep Azure and Confluent write credentials, pipeline editing and approval permissions with their respective owners. The repo's [BYO-kagent design](../../infra/byo-kagent/README.md) illustrates catalogued tools and team-scoped grants.

## When it is worth adding an agent

A pipeline with a form is enough if teams know which service option they need, inputs are consistent and failures already come with clear guidance. An agent is worth trying where requests arrive as free text, the same clarifications recur, or teams regularly need help understanding approvals and failures. Compare it with the same workflow behind a form. Track the share of requests ready on first submission, clarification rounds and support time.

Start with one standard non-production request on an existing cluster, if Oasis offers shared onboarding. An example is a topic with scoped producer and consumer access, followed by a test from the application network. If Oasis only provisions new clusters, use its smallest supported non-production cluster request instead. The repo's [Kafka onboarding guide](../observability/work-confluent-onboarding-guide.md) provides sample intake fields for the shared-cluster path.

## Questions for Oasis

- What do teams receive today: access to a shared cluster, a new cluster, or either? Can we see one typical request and one that needed follow-up?
- What already provisions it, and where do requests, approvals and run status live? Which parts still need manual work?
- Who owns the Confluent organization, Azure network, access grants and cost approvals? What connectivity and Kafka access checks count as a successful handover?
