# Work agent start prompt: Grafana MCP showcase

Paste everything below the line into the work agent. It assumes this folder
(`work-agent-bundles/grafana-mcp-showcase/`) is available in the workspace.

---

You are helping prove and demonstrate Grafana MCP inside our kagent platform. The
same setup was proven end to end in a home lab on 15 Dec 2026; the evidence is
in `evidence/`, and the prompt sheet is `PROMPT-SHEET.md`. Reproduce it on the
work cluster and capture our own evidence. Read `README.md` first.

Hard rules:

- Read-only. Never create, update or delete Grafana dashboards, folders, alert
  rules, silences, contact points or annotations. Never change Kubernetes
  workloads, RBAC, Secrets or CRDs outside the objects listed in step 2.
- Never print, log, commit or paste a Grafana token, kubeconfig, internal URL,
  hostname, IP or tenant ID into any file that leaves the work environment. Use
  `{{PLACEHOLDER}}` names in anything you write up.
- kagent returns run failures inside HTTP 200. Judge success by the A2A task
  state in the body (`completed`), never by the HTTP status code.
- Stop at the first failure, read the receipt, and report it. Do not loop a
  failing agent call.

Steps:

1. Inventory (read-only). Report: kagent version and API group
   (`kubectl get crd agents.kagent.dev -o jsonpath='{.spec.versions[*].name}'`),
   whether a Grafana MCP server already runs (`kubectl -n kagent get
   remotemcpserver,deploy,svc | grep -i grafana`), the Grafana version, and the
   datasource UIDs for Prometheus/Mimir and Loki. If a Grafana MCP server
   exists, use it and skip to step 3. Do not install a second copy.
2. If none exists and the change is approved: create a Grafana service account
   with the **Viewer** role, store its token in Secret
   `kagent/kagent-grafana-mcp-token` (key `GRAFANA_SERVICE_ACCOUNT_TOKEN`),
   then apply `lab/20-grafana-mcp.yaml` (set `GRAFANA_URL`, pin the mirrored
   image digest), `lab/25-remotemcpserver.v1alpha2.yaml` and
   `lab/30-agent.v1alpha2.yaml` (set `modelConfig` to our approved
   ModelConfig). Keep `--disable-write` and both forms of every host in
   `--allowed-hosts` (with and without `:8000`).
3. Confirm discovery: the RemoteMCPServer is `Accepted=True` and its
   `status.discoveredTools` lists the read-only tools. Compare with
   `evidence/mcp-tools.txt`.
4. Direct MCP proof (no model): port-forward the MCP Service and run
   `python3 scripts/mcp_capture.py --url http://127.0.0.1:18000/mcp --calls
   scripts/mcp-calls.json --out evidence-work/mcp`. First edit a copy of
   `scripts/mcp-calls.json`: our datasource UIDs, a real namespace with a known
   recent restart or incident, our dashboard UIDs. Keep the two negative calls.
5. Token proof: `scripts/prove-token-readonly.sh --context {{KUBE_CONTEXT}}
   --grafana-url {{GRAFANA_URL}}`. Expect read 200 and every write 403.
6. Agent proof: port-forward `svc/kagent-controller 8083:8083` and run the
   prompts in `PROMPT-SHEET.md` (work versions, placeholders filled) with
   `scripts/ask_agent.py --protocol 0x --base
   http://127.0.0.1:8083/api/a2a/kagent --agent grafana-showcase-agent ...`.
   Run prompt 09 (guardrail) last.
7. Write `evidence-work/RESULTS.md` with: versions, the PASS/FAIL summary of
   steps 3-6, each prompt's state, tools called and a two-line summary of the
   answer, anything that differed from the lab, and the open questions. Redact
   before anything leaves the work environment.

Report back: what passed, what failed with the exact error, and which prompts
gave answers an SRE would trust.
