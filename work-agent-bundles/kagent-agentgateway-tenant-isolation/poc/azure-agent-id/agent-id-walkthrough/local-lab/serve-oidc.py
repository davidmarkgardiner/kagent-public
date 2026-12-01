from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path

PUBLIC = Path(os.environ["LAB_STATE_DIR"]).resolve() / "public"

FILES = {
    "/.well-known/openid-configuration": "discovery.json",
    "/openid/v1/jwks": "jwks.json",
}

class DiscoveryHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        filename = FILES.get(self.path)
        if filename is None:
            self.send_error(404)
            return
        path = PUBLIC / filename
        if not path.is_file():
            self.send_error(503)
            return
        payload = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

ThreadingHTTPServer(("127.0.0.1", 18762), DiscoveryHandler).serve_forever()
