#!/usr/bin/env bash
set -euo pipefail

lab="${LAB_STATE_DIR:?Set LAB_STATE_DIR to the private lab state directory}"
issuer="$(cat "$lab/issuer")"
kube() { kubectl --kubeconfig "$lab/kubeconfig" -n team-event "$@"; }

curl -fsS --max-time 12 "$issuer/.well-known/openid-configuration" |
  jq -e --arg issuer "$issuer" '.issuer == $issuer and .jwks_uri == ($issuer + "/openid/v1/jwks")' >/dev/null
curl -fsS --max-time 12 "$issuer/openid/v1/jwks" | cmp - "$lab/public/jwks.json"
[[ "$(curl -sS --max-time 12 -o /dev/null -w '%{http_code}' "$issuer/api")" == 404 ]]
printf '%s\n' 'PASS: public discovery and JWKS are correct; unrelated route returned 404.'

for deployment in incident-tools agentgateway entra-token-holder; do
  kube rollout status "deployment/$deployment" --timeout=45s
done

kube exec deploy/entra-token-holder -- python -c '
import socket
host = socket.gethostbyname("incident-tools")
try:
    with socket.create_connection((host, 8080), timeout=4):
        raise SystemExit("FAIL: the token-holder Pod can reach the backend directly.")
except TimeoutError:
    print("PASS: direct backend connection from token-holder timed out.")
'

metrics() {
  kube exec deploy/incident-tools -- python -c '
import urllib.request
with urllib.request.urlopen("http://127.0.0.1:8080/metrics", timeout=4) as response:
    print(response.read().decode(), end="")
'
}
counter() { awk -v metric="$1" '$1==metric {print $2}'; }

before="$(metrics)"
kube exec deploy/entra-token-holder -- env MODE=gateway python /lab/probe.py
after="$(metrics)"
allowed_before="$(counter tenant_mcp_tool_calls_total <<< "$before")"
allowed_after="$(counter tenant_mcp_tool_calls_total <<< "$after")"
[[ "$allowed_after" -eq "$((allowed_before + 1))" ]]
[[ "$(counter tenant_mcp_forbidden_tool_calls_total <<< "$after")" -eq 0 ]]
printf '%s\n' 'PASS: backend recorded exactly one new allowed tool call and zero forbidden tool calls.'
