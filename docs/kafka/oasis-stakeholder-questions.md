# Where could an agent help with Oasis onboarding?

## Questions to start with

- If you had an Oasis agent tomorrow, what would you expect it to do?
- What tools or systems would you expect it to connect to, and what should it be able to do on your behalf?
- Where does onboarding depend on a conversation or a judgment call? Which of those situations would you want the agent to help with?
- How do you picture someone using it? Would they start in chat, in your existing onboarding flow, or somewhere else? Is there an onboarding API the agent could call?
- Where would the agent make the biggest difference for your team or the people onboarding?

## Follow-up questions and examples

**Which parts of an Oasis onboarding request need a conversation or a judgment call today?** Please walk us through one straightforward request and one that needed clarification, a choice or an exception. At each point, who made the decision, what information did they need, and what would you want an agent to do? A redacted request, deployment definition or run summary shared internally would help.

## Possible use cases to discuss

| Where the agent might help | Question for Oasis | Capability needed |
| --- | --- | --- |
| Understand the request | When someone says “I need Kafka,” what do you ask before you can help? Which answers change the next step? | Approved onboarding guidance and a list of required inputs. |
| Help the requester choose | Where are there several valid options, such as joining a shared cluster versus requesting a new one, if you offer both? Which decisions belong with the requester, and which need an Oasis owner? | Service catalogue and decision rules. An approved read-only lookup if the options depend on live resources. |
| Formulate the request | What does a complete, valid request look like? Can we take a redacted example and turn it into the exact payload or configuration you accept? | Request schema or template, validation rules and a way to preview the result. |
| Submit the request | Once the requester confirms the details, what should the agent be allowed to submit? Can it call an onboarding API, create a configuration PR, or queue an existing pipeline? Where do approvals happen? | A supported submission interface, scoped identity and a request or run ID. |
| Follow up | Which delays or failures lead to support queries? Can the agent explain what's missing, who needs to act, and how the requester knows Kafka is ready to use? | Status and outcome lookup, including approval state, errors and verification results. |

Which one or two of these would you try first? Is there a recurring case missing from the table?

## Example journey to validate with Oasis

The agent would handle the points that need clarification or a conversation. The existing workflow would validate policy, enforce approvals, deploy and verify. Tell us where this differs from your process.

```mermaid
sequenceDiagram
    participant R as Requester
    participant A as Oasis agent
    participant W as Onboarding API or pipeline
    participant O as Oasis owner

    R->>A: Describe the Kafka need
    alt Missing information or a choice to make
        A->>R: Ask a follow-up or explain available options
        R->>A: Supply details or choose an option
    else Standard request
        A->>A: Populate the approved request template
    end
    opt Exception needs an Oasis decision
        A->>O: Share the question and request context
        O-->>A: Record the decision
    end
    A-->>R: Show the draft request
    alt Requester confirms a complete request
        R->>A: Confirm the request
        A->>W: Submit structured request
        W-->>A: Return validation result or request ID
        opt Request accepted
            opt Deployment approval required
                W->>O: Request approval
                O-->>W: Record approval decision
            end
            W->>W: If allowed, provision and verify
            A->>W: Look up request status
            W-->>A: Return current status and available evidence
        end
        A-->>R: Share validation errors, status or handover
    else Request needs revision
        A-->>R: Keep the request in draft
    end
```

## What can we prove before building an agent?

- **Deployment today.** Which repo and pipeline own the infrastructure and client configuration? What triggers a run today, and which validation and approval gates apply?
- **Interface today.** Can we take one approved non-production example and use a plain client to validate or preview it, submit it through an existing API, PR or pipeline, and read the result using its request ID? What counts as a verified handover? If an operation is missing, who owns building it?
- **Identity and reachability.** Can that client reach the interface from the intended namespace with the same permissions the future tool would use? What identity does the deployment pipeline use for Azure today? Could a tool running in the namespace use Microsoft Entra Workload ID with a user-assigned managed identity (UAMI)? How do the pipeline and application authenticate to Confluent?
- **Tool availability.** Which approved APIs or MCP servers already expose the required operations? Is Azure MCP approved from the agentic cluster, and which Azure lookups would the chosen use case actually need? Does Oasis already have a suitable onboarding API or pipeline tool, or would it need a small adapter or a new service?

**First test.** Use a plain client with an approved test identity and a redacted non-production request. Confirm it can reach the interface, get a useful error for incomplete inputs, submit a valid request through the existing approval path and retrieve the status and verification evidence. If that works with existing tools, try a small agent pilot. If it exposes a missing interface or permission, estimate that work before committing to the agent. Guidance and request drafting can be tested separately against approved documentation and sample requests.

## Is this worth doing?

- How many requests arrive per month? For a typical request, how much staff time goes into clarification and follow-up, and how much elapsed time goes into waiting for approvals or provisioning?
- What improvement would justify the work? For the selected use case, compare the same requests with the current process or an improved form. Measure time spent, clarification rounds or the share of requests that are complete on first submission.
- What would Oasis and the agent platform team each need to build, approve and support? Who would own the tools after launch?
- What timebox, success threshold and effort limit should we agree before a pilot? Who would decide whether to proceed, defer or stop?

[Oasis onboarding discussion brief](oasis-agent-onboarding.md)
