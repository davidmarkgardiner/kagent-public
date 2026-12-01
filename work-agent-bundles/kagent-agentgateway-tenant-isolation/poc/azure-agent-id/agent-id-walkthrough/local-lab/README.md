# Replay the direct child grant in a test lab

Use a disposable cluster and the approved test Entra tenant. This reference expects a multi-instance Blueprint, an approved child, a sibling child for the denial case, and a protected v2 MCP API. Both children need the same approved direct application role for the full probe. Use the organization’s supported Entra workflow when provisioning those objects. Record the client ID and principal object ID separately.

## Prepare trust and private state

1. Choose a private directory outside the repository and set `LAB_STATE_DIR` to its absolute path. Create a `public/` subdirectory. Keep the lab kubeconfig, rendered configurations and issuer record in that directory.
2. Set a stable HTTPS issuer, or use a temporary HTTPS endpoint for an isolated proof. If using `serve-oidc.py`, point the endpoint only at its loopback listener on port 18762. The handler reads `public/discovery.json` and `public/jwks.json` and serves only the OIDC paths. A Cloudflare Quick Tunnel was used in the recorded replay. Its address changes if it is restarted.
3. Render [kind.example.yaml](kind.example.yaml) with the exact HTTPS issuer and use it to configure the dedicated kind API server. The recorded cluster used Kubernetes v1.35.0. Write the exact issuer URL to `$LAB_STATE_DIR/issuer` and save the private kubeconfig as `$LAB_STATE_DIR/kubeconfig`. Copy the cluster's discovery response and **public** JWKS to the files above. Check them through the public HTTPS endpoint and check that unrelated paths return 404.
4. Read back the Blueprint federated credential. It must match the issuer, subject `system:serviceaccount:team-event:entra-token-holder` and exchange audience `api://AzureADTokenExchange`. Read back the Blueprint-child links and the direct role assignments for both identities.
5. Fill [runtime.example.json](runtime.example.json) and [gateway.example.json](gateway.example.json) with the corresponding test values. Write `runtime.json` and `gateway.json` into private state. Fetch the Entra v2 issuer's public signing keys into `entra-jwks.json`. This snapshot suits the lab. A sustained installation needs supported key refresh. Confirm the Entra MCP token audience matches the v2 API client ID used in the gateway template.

## Deploy the fixture, gateway and probe

Run from this directory against the dedicated cluster. The cluster's CNI must enforce Kubernetes NetworkPolicy for the direct-access denial to pass. Load the named container images into kind if your test environment cannot pull them.

```bash
kube() { kubectl --kubeconfig "$LAB_STATE_DIR/kubeconfig" "$@"; }
kube create namespace team-event --dry-run=client -o yaml | kube apply -f -
kube -n team-event create serviceaccount entra-token-holder --dry-run=client -o yaml | kube apply -f -
kube -n team-event create configmap entra-probe \
  --from-file=probe.py \
  --from-file=runtime.json="$LAB_STATE_DIR/runtime.json" \
  --dry-run=client -o yaml | kube -n team-event apply -f -
kube -n team-event create configmap agentgateway \
  --from-file=gateway.json="$LAB_STATE_DIR/gateway.json" \
  --from-file=jwks.json="$LAB_STATE_DIR/entra-jwks.json" \
  --dry-run=client -o yaml | kube -n team-event apply -f -
kube -n team-event apply -f mcp-fixture.yaml -f runtime.yaml -f mcp-network-policy.yaml
bash verify.sh
```

The verifier checks the public issuer, the three deployments, backend isolation, the allowed tool call, the missing-token and same-role sibling denials, and backend counters. The expected result is in [verification.txt](verification.txt). Run the verifier without concurrent calls to the fixture so its backend counter delta is attributable. The probe keeps access credentials in memory.

The [Entra app-only flow](https://learn.microsoft.com/en-us/entra/agent-id/agent-autonomous-app-oauth-flow) and [self-managed Kubernetes issuer guide](https://azure.github.io/azure-workload-identity/docs/installation/self-managed-clusters/oidc-issuer.html) describe the external interfaces used by the example.
