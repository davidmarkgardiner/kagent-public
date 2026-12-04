# Oasis onboarding questions

Could you walk us through one typical Oasis onboarding request, from the initial ask to the point where the application can use Confluent Cloud Kafka? A redacted example request, pipeline definition or run summary would help. Please share examples through the usual internal channels.

1. **What does a team request and receive?** Where do they submit the request today? Do you create a new Kafka cluster or onboard them to an existing one with topics, access and client configuration? Which inputs must the requester supply, and which steps take the most back-and-forth?
2. **How do you deploy changes today?** Which system and repo hold the infrastructure code, pipeline templates and any application configuration? What starts a deployment today: a PR, a pipeline run, an API call or a manual step? Can another service submit a standard request, trigger an approved pipeline or read its run status? Who approves changes in test and production?
3. **Which identities do you use?** Does the deployment pipeline use a user-assigned managed identity (UAMI), a federated service connection or another identity for Azure? If an agent-side tool needs Azure access from the Oasis namespace, can its Kubernetes service account use Microsoft Entra Workload ID with a dedicated UAMI? Who owns the identity and approves its Azure scope? Separately, how do the pipeline and application authenticate to Confluent Cloud?
4. **Which MCP tools can we use?** Is Azure MCP Server approved for use from the shared agentic cluster? Is there an approved endpoint we can call, and can it reach the required Azure services from the Oasis namespace? Which read operations would help (for example, checking resource groups, private endpoints or DNS), and are any write operations allowed? Are there approved Confluent, source-control or pipeline APIs or MCP servers we should reuse?
5. **What should the agent actually do?** Which actions would save your team time: guide requesters, validate inputs, look up approved resources, open a configuration PR, submit an approved pipeline run, or report status and blockers? Which should it be allowed to perform, and which need a person or the pipeline to act?
6. **How do you know onboarding is complete?** What evidence do you deliver today, such as topic and access verification or a test produce-and-consume from the application network? Is there a standard non-production request we could use to try the integration?


## Is this worth doing?

7. **How much work does onboarding take today?** Roughly how many requests do you handle per month? For a typical request, how much staff time goes into intake, clarification and follow-up, and how long does the requester wait? What takes longest, and how much of that time is spent waiting for approvals or provisioning?
8. **What improvement would make an agent worthwhile?** Which measurable outcome matters most to you: fewer clarification rounds, less staff time, more requests ready on first submission, or faster handover? What improvement would justify the investment? Could a better form or a small pipeline change achieve the same result?
9. **What would it cost both teams to build and own?** What can we reuse today? What new integration, identity or network approvals, testing and support would Oasis and the agent platform team each need to provide? Who could own the integration after launch, and how much time can each team commit for a pilot and ongoing support?
10. **What would make us proceed, defer or stop?** Which single request type could we try in non-production and compare with the current process or an improved form? What timebox and success threshold would we agree before starting, and who would make the decision once we have the results?

Rough estimates are fine. Please flag where we would need to sample recent requests or check with the team that owns deployment.

[Oasis onboarding discussion brief](oasis-agent-onboarding.md)
