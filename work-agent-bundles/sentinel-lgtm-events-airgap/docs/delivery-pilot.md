# Prove that kagent receives one Sentinel finding

Use this runbook to prove delivery from a running workload. Start with a single cluster and the existing read-only Sentinel investigator.

## 1. Pick the workload and the destination

- Name the approved non-production context, pilot namespace, Deployment, destination agent, and its A2A endpoint. Confirm the endpoint's A2A 1.0 `SendMessage` and `GetTask` support and whether it records input history. Use the platform's sanctioned front door and installed CRDs. [Target discovery](setup.md#1-discover-the-existing-target)
- Use the existing agent's read-only configuration. Keep mutation tools and external notifications disabled for this test. The delivery check uses the inbound task message, so model output and tool activity are optional.
- Use the [bundled Whisky fixture](files/deploy/fixture.yaml) as the first workload. Its container exits when `WHISKY_DB_URL` is absent. Apply it in the pilot namespace after server dry-run. Check the live pod's restart count before collecting a report. This detector accepts `restarting` and `crashloop` for this pilot.

## 2. Build the bridge and stage one route

If you use the Kubernetes Job, build [the bridge image](airgap.md#optional-bridge-image) from this revision and import its immutable digest to the approved registry. It contains the publisher, subscriber, and A2A sender. Verify the target can pull it. Reuse the existing Sentinel detector, agentgateway, and kagent deployments.

If you are running the bridge locally, use Node 22 or later with the pinned lockfile. Run `npm ci --ignore-scripts` in `docs/files/bridge`. The local rehearsal can use a loopback port-forward to the approved gateway Service.

For the Job, use a reachable private `https://<pilot-host>/sentinel` endpoint and its trusted CA. The samples assume an Authorization header and one fixed agent. Use the workplace identity standard at the approved front door. If that standard uses a different sender credential mechanism, adapt the sender and re-run the identity checks. The route must reject missing and incorrect credentials before reaching the agent. Verify this with an inert request.

After a cold start, use the approved sender identity to run `GetTask` against a known absent test ID before enabling the fixture. A kagent JSON-RPC `TASK_NOT_FOUND` confirms the request reached the API. An accepted `SendMessage` still depends on the session worker being ready to receive input.

Render with `--delivery-only` and `--publisher` together. Add `--fixture` when you need the disposable Deployment. Add `--istio` when you need the optional VirtualService and already have an approved private Istio Gateway.

```bash
umask 077
CTX='<approved-nonproduction-context>'
EVENT_NS='<pilot-event-namespace>'
FIXTURE_NS='<pilot-workload-namespace>'
WORKLOAD='<pilot-deployment-name>'
VALUES='/path/to/private/values.json'
OUT='/path/to/private/new-output-directory'
python3 docs/files/deploy/render.py "$VALUES" "$OUT" --publisher --delivery-only --fixture
kubectl --context "$CTX" apply --dry-run=server -f "$OUT/fixture.yaml"
```

The renderer also emits optional Grafana setup inputs and requires a syntactically valid `PROMETHEUS_UID`. Use a reserved placeholder identifier such as `unused-pilot` for an MCP Events-only run. Review the generated route manifests before staging any delta. The example gateway includes two HTTPRoutes. When only `/sentinel` is needed, stage that route and its auth policy plus the supporting resources needed by the chosen ingress. Keep `/lgtm` unconfigured. [Route and policy setup](setup.md#3-create-separate-ingress-credentials-and-stage-the-gateway)

## 3. Turn the live failure into one event

Apply the reviewed fixture through the approved path, then wait for a `CrashLoopBackOff` or qualifying restart count. For the included fixture, use its label. Change the selector to the precise scope if you use a different approved test workload.

```bash
kubectl --context "$CTX" -n "$FIXTURE_NS" get pods -l app=whisky-event-fixture -o json \
  > "$OUT/pods.private.json"
status=0
python3 docs/files/bridge/sentinel_check.py --cluster sentinel-lab \
  --pods "$OUT/pods.private.json" --out "$OUT/report.private.json" || status=$?
test "$status" -eq 1
jq -e --arg ns "$FIXTURE_NS" --arg name "$WORKLOAD" '
  (.findings | length) == 1 and
  any(.findings[]; .namespace == $ns and .kind == "Deployment" and .name == $name and
    (.finding_type == "restarting" or .finding_type == "crashloop"))
' "$OUT/report.private.json"
```

Stop if the detector exit code or finding validation differs. Keep the report inside the test environment and include only the pilot workload. The bridge uses `sentinel-lab` as its fixture cluster value. Before onboarding real sources, bind the source cluster to an authenticated identity and enforce its namespace and resource scope server-side.

**Job path.** Use the [publisher Job inputs](setup.md#5-run-one-mcp-events-publisher-job) to stage the sender Secret, report, and trusted CA under the expected names. Confirm the generated Job uses `SENTINEL_DELIVERY_ONLY: "1"` in its environment. Use explicit contexts and save the Job log before its TTL elapses.

```bash
kubectl --context "$CTX" -n "$EVENT_NS" create --dry-run=server -f "$OUT/publisher-job.yaml"
JOB=$(kubectl --context "$CTX" -n "$EVENT_NS" create -f "$OUT/publisher-job.yaml" -o name)
kubectl --context "$CTX" -n "$EVENT_NS" wait --for=condition=complete "$JOB" --timeout=180s
kubectl --context "$CTX" -n "$EVENT_NS" logs "$JOB" > "$OUT/bridge.private.log"
```

**Local path.** On an authorized shell, open the port-forward in one terminal. In a second terminal, inject the approved bridge sender credential into `LAB_EVENT_TOKEN` via the secret provider. Run from the bundle root and choose an unused local port. The task and finding files stay private.

```bash
GATEWAY_SVC='<gateway-service>'
GATEWAY_PORT='<service-port>'
kubectl --context "$CTX" -n "$EVENT_NS" port-forward --address 127.0.0.1 "svc/$GATEWAY_SVC" "18080:$GATEWAY_PORT"
```

```bash
(
  set -o pipefail
  cd docs/files/bridge
  SENTINEL_DELIVERY_ONLY=1 SENTINEL_EVENT_URL=http://127.0.0.1:18080/sentinel \
    SENTINEL_TARGET_NAMESPACE="$FIXTURE_NS" SENTINEL_TARGET_DEPLOYMENT="$WORKLOAD" \
    SENTINEL_FINDING_FILE="$OUT/report.private.json" \
    SENTINEL_RECEIPT_FILE="$OUT/dispatch.private.json" \
    node events.mjs ./dispatch.mjs | tee "$OUT/bridge.private.log"
)
```

## 4. Read back what the agent received

1. From `bridge.private.log`, record the one `mcp-events-push` proof with `source: detector-report` and `matches: 1`. The proof emitter sends one duplicate and one out-of-scope event as controls.
2. Record the `gateway-to-sentinel` task ID. Use the sanctioned evidence path to read back the actual kagent task. The [A2A example](verify.md#a2a-read-back) includes `GetTask`. For delivery-only, save the result even while the task is submitted or working. If input history has not appeared yet, repeat the read-back with the same task ID.
3. In the task's inbound user history, match the `source_event_id` to the bridge event ID, and match `namespace`, `kind`, `name`, and `finding_type` to the detector report. The dispatcher embeds a JSON object in the A2A text part. Compare that JSON and the actual task ID. When a facade hides history, request an approved server-side input audit with the same correlation fields.
4. Record state and evidence separately. A matching task input proves delivery. A submitted state without visible input proves acknowledgement only. A terminal investigation and actual Kubernetes MCP calls are a separate result. A JSON-RPC `error` can accompany HTTP 200. If a send times out after dispatch, correlate the existing task before considering another submission.

Return the destination agent and route, fixture observation, event ID, task ID, matched JSON fields, credential rejection result, and cleanup status. Keep the raw request and receipt in the originating environment. Pause the test source and remove or scale down only the disposable fixture and temporary resources. Verify the fixture is stopped.

## 5. Add a second signal or cluster

- **Second app signal.** Use an isolated test Certificate and read `status.conditions` with cert-manager, or use an approved ExternalDNS warning source. Keep certificate and DNS writes out of the test. Add a detector mapping for the selected resource kind and signal, then repeat the receipt check. The bundled Deployment bridge filters out these resource kinds until you deliberately extend the contract. [cert-manager troubleshooting](https://cert-manager.io/docs/troubleshooting/) · [ExternalDNS Events](https://kubernetes-sigs.github.io/external-dns/latest/docs/advanced/events/)
- **Second cluster.** Run the sender from the actual source cluster. Verify private DNS, CA trust, identity, exact path routing and denial from an unauthorized source. Send one test event to the intended agent in the destination cluster. A VirtualService routes HTTP within the Istio configuration. The ingress Gateway and network route make the service reachable. [Istio VirtualService](https://istio.io/latest/docs/reference/config/networking/virtual-service/)
- **Continuous delivery.** Connect a real detector to an Events publisher. Keep the subscriber running or integrate an existing Events-capable source. Before enabling a live feed, add persistent source identity, event ID and task ID correlation, restart recovery, replay or gap handling, and rate limits. Use an approved per-cluster Kubernetes MCP connection for any later read-only investigation. [MCP Events extension](https://modelcontextprotocol.org/seps/3415-events-extension)
