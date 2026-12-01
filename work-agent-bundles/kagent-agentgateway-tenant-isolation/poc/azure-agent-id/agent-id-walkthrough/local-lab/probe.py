import base64
import json
import os
import pathlib
import re
import time
import urllib.error
import urllib.parse
import urllib.request

cfg = json.loads(pathlib.Path("/lab/runtime.json").read_text())
assertion_file = pathlib.Path("/var/run/entra/assertion")
exchange_aud = "api://AzureADTokenExchange"
assertion_type = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer"
token_endpoint = f"https://login.microsoftonline.com/{cfg['tenantId']}/oauth2/v2.0/token"

def token_claims(token):
    encoded = token.split(".")[1]
    return json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))

def request_token(client, scope, assertion, **extra):
    form = dict(client_id=client, scope=scope, grant_type="client_credentials",
                client_assertion_type=assertion_type, client_assertion=assertion, **extra)
    request = urllib.request.Request(token_endpoint, urllib.parse.urlencode(form).encode())
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return json.load(response)["access_token"]
    except urllib.error.HTTPError as error:
        body = json.load(error)
        codes = re.findall(r"AADSTS\d+", body.get("error_description", ""))
        raise RuntimeError(f"Entra HTTP {error.code} {codes[0] if codes else body.get('error', 'unknown')}") from None

def mint(*, sibling=False):
    app = cfg["siblingAppId" if sibling else "agentAppId"]
    oid = cfg["siblingObjectId" if sibling else "agentObjectId"]
    assertion = assertion_file.read_text().strip()
    claims = token_claims(assertion)
    assert claims["iss"] == cfg["localIssuer"]
    assert claims["sub"] == "system:serviceaccount:team-event:entra-token-holder"
    assert exchange_aud in claims["aud"]
    first = request_token(cfg["blueprintAppId"], exchange_aud + "/.default", assertion,
                          fmi_path=app)
    final = request_token(app, "api://" + cfg["apiAppId"] + "/.default", first)
    claims = token_claims(final)
    assert claims["aud"] == cfg["apiAppId"]
    assert claims["oid"] == oid and claims["azp"] == app
    assert cfg["roleValue"] in claims["roles"] and claims["exp"] > time.time()
    print("PASS: projected Kubernetes assertion → Blueprint exchange → child access token. Expected audience, exact child and API role.", flush=True)
    return final

def mcp(method, params, access=None, session=None, ident=1):
    url = "http://agentgateway:3000/mcp"
    body = {"jsonrpc":"2.0", "method":method, "params":params}
    if ident is not None:
        body["id"] = ident
    headers = {"Content-Type":"application/json", "Accept":"application/json, text/event-stream"}
    if access:
        headers["Authorization"] = " ".join(("Bearer", access))
    if session:
        headers["Mcp-Session-Id"] = session
    try:
        with urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode(), headers), timeout=12) as response:
            raw = response.read().decode()
            payload = next((line[6:] for line in raw.splitlines() if line.startswith("data: ")), raw)
            return response.status, response.headers.get("Mcp-Session-Id"), json.loads(payload) if payload else {}
    except urllib.error.HTTPError as error:
        return error.code, None, {}

token = mint()
if os.getenv("MODE") == "gateway":
    init = {"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"entra-lab","version":"1"}}
    status, _, _ = mcp("initialize", init)
    assert status == 401, f"missing token should return 401, got {status}"
    print("PASS: missing token rejected (401).", flush=True)
    status, session, result = mcp("initialize", init, token)
    assert status == 200 and "result" in result, f"initialize failed: {status}"
    mcp("notifications/initialized", {}, token, session, ident=None)
    status, _, result = mcp("tools/list", {}, token, session, ident=2)
    tools = [tool["name"] for tool in result.get("result", {}).get("tools", [])]
    allowed, = (tool for tool in tools if tool.endswith("lookup_incident"))
    assert not any(tool.endswith("delete_everything") for tool in tools)
    status, _, result = mcp("tools/call", {"name":allowed,"arguments":{"id":"INC-1001"}}, token, session, ident=3)
    assert status == 200 and "INC-1001" in json.dumps(result.get("result", {})), f"allowed call failed: {status}"
    print("PASS: exact child can call lookup_incident; fixture INC-1001 returned.", flush=True)
    forbidden = allowed.removesuffix("lookup_incident") + "delete_everything"
    status, _, result = mcp("tools/call", {"name":forbidden,"arguments":{}}, token, session, ident=4)
    assert status >= 400 or "error" in result or result.get("result", {}).get("isError"), f"forbidden tool unexpected response: {status}"
    print("PASS: forbidden tool denied.", flush=True)

    if "siblingAppId" in cfg:
        sibling_token = mint(sibling=True)
        status, _, _ = mcp("initialize", init, sibling_token)
        assert status == 403, f"same-role sibling should return 403, got {status}"
        print("PASS: same-role sibling rejected (403).", flush=True)
