# Work-agent start here

**For the persistent queue pilot, start with [the queue runbook](docs/queued-sentinel.md).** Build the updated bridge image once, stage one persistent worker, connect one approved Sentinel app, and prove the cap and restart behaviour before enabling a ticket destination. The optional MCP Events adapter feeds the same queue.

For the **Sentinel delivery-only pilot**, use [the delivery runbook](docs/delivery-pilot.md). For a walk-through you can present, download and open [the HTML presentation](docs/sentinel-event-presentation.html).

**Task for the work agent.** On one named non-production cluster, use the existing read-only Sentinel agent and a deliberately failing pilot Deployment. Build and import the pinned bridge image, stage a private route through the sanctioned front door, and deliver one detector finding. Capture the exact input from the kagent task and match it to the source event ID and workload. Report the fixture state, sender authorization checks, task receipt, and cleanup. Keep credentials and raw task histories inside work. Use the same proof sequence from a second cluster only after the first run passes and the target route and scope are approved.

## Broader run with Grafana

For the protocol and image context, read [the focused Sentinel guide](docs/mcp-events.md). Use the steps below if you are also proving the separate Grafana webhook or the completed investigation.

Goal: prove that a single firing Grafana alert and a single MCP Events finding can invoke the existing read-only Sentinel agent on a named non-production cluster. Preserve the sanctioned agent entry point, network boundaries, model route and tool policy.

1. **Inventory first.** Follow [Air-gap import](docs/airgap.md). Return the context, installed release/API versions, named agent and A2A card, evidence MCP tools, Grafana datasource query, auth ownership and image/digest delta. Render Helm dependencies only if something must be installed. Keep private mappings and receipts inside work.
2. **Stage the two gateway routes.** Follow [Deploy and configure](docs/setup.md). Render private YAML. Run server dry-run, confirm admission and review the exact delta before applying through the approved deployment path. If the existing front door enforces a facade, adapt the route to it.
3. **Prove the simplest route first.** Reject missing and wrong credentials on each path, check valid caller access to the fixed agent, and prove one Grafana alert gives a submitted A2A task and a later terminal report. Check the actual evidence tool calls.
4. **Prove MCP Events separately.** Import the built optional bridge image and run the one-shot Job on one detector finding. Show delivery, filtering and a terminal Sentinel receipt. Reuse the installed read-only evidence MCP. If the workplace has its own Events-capable application service, identify its supported delivery method and test it explicitly before replacing the stdio pilot.
5. **Wrap up.** Record the [acceptance checks](docs/verify.md), pause the pilot rule and leave the temporary workload stopped. Provide the reviewed commit, rendered-delta summary, image transfer checks, negative cases, terminal A2A state, tool traces, and what still requires an owner decision.

Use the [Proxmox evidence](docs/evidence.md) as a comparison. It exercised a lab gateway directly. It grants no authority to install a replacement runtime, alter model egress, send tickets, or promote to production.
