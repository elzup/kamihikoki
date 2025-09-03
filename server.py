#!/usr/bin/env python3
import os
import sys
import json
import shutil
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse

# NOTE: The cgi module is deprecated in newer Python versions but
# remains widely available in Python 3.11/3.12. It is sufficient
# for a tiny, dependency-free multipart/form-data handler.
try:
    import cgi  # type: ignore
except Exception:
    cgi = None


UPLOAD_DIR = os.environ.get("UPLOAD_DIR", "uploads")


def ensure_upload_dir() -> None:
    os.makedirs(UPLOAD_DIR, exist_ok=True)


class UploadHandler(BaseHTTPRequestHandler):
    server_version = "MinimalFileServer/0.1"

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/":
            self._serve_index()
        else:
            self._not_found()

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path in ("/", "/upload"):
            self._handle_upload()
        else:
            self._not_found()

    # ---- Helpers ----
    def _serve_index(self):
        html = f"""
        <!doctype html>
        <meta charset="utf-8" />
        <title>Minimal File Uploader</title>
        <style>
            body {{ font-family: -apple-system, system-ui, sans-serif; padding: 2rem; }}
            form {{ display: grid; gap: .75rem; max-width: 480px; }}
            .muted {{ color: #666; }}
            .box {{ padding: 1rem; border: 1px solid #ddd; border-radius: .5rem; }}
        </style>
        <h1>Upload Files</h1>
        <div class="box">
            <form action="/upload" method="post" enctype="multipart/form-data">
                <input type="file" name="file" multiple />
                <button type="submit">Upload</button>
            </form>
            <p class="muted">Saves to: <code>{UPLOAD_DIR}</code></p>
        </div>
        <h2>cURL</h2>
        <pre>curl -F file=@path/to/file http://localhost:{self.server.server_port}/upload</pre>
        """
        self._send_response(200, html.encode("utf-8"), content_type="text/html; charset=utf-8")

    def _handle_upload(self):
        if cgi is None:
            self._send_json(500, {"error": "Python cgi module not available"})
            return

        ctype = self.headers.get("Content-Type", "")
        length = int(self.headers.get("Content-Length", 0))

        if not ctype:
            self._send_json(400, {"error": "Missing Content-Type"})
            return

        # Only handle multipart/form-data in this minimal server
        content_type, pdict = cgi.parse_header(ctype)
        if content_type != "multipart/form-data":
            self._send_json(415, {"error": "Unsupported Media Type (expected multipart/form-data)"})
            return

        pdict = dict(pdict)
        environ = {
            "REQUEST_METHOD": "POST",
            "CONTENT_TYPE": ctype,
            "CONTENT_LENGTH": str(length),
        }

        try:
            form = cgi.FieldStorage(fp=self.rfile, headers=self.headers, environ=environ, keep_blank_values=True)
        except Exception as e:
            self._send_json(400, {"error": f"Failed to parse form: {e}"})
            return

        # Accept files from field name 'file' or any other file fields
        saved = []

        def save_item(item):
            filename = getattr(item, "filename", None)
            if not filename:
                return None
            basename = os.path.basename(filename)
            if not basename:
                return None
            ensure_upload_dir()
            target = self._unique_path(os.path.join(UPLOAD_DIR, basename))
            with open(target, "wb") as out:
                shutil.copyfileobj(item.file, out)
            return os.path.relpath(target)

        if isinstance(form, list):
            # Very rare for FieldStorage root to be a list
            for item in form:
                path = save_item(item)
                if path:
                    saved.append(path)
        else:
            # Iterate all fields and collect file items
            if "file" in form:
                field = form["file"]
                if isinstance(field, list):
                    for item in field:
                        path = save_item(item)
                        if path:
                            saved.append(path)
                else:
                    path = save_item(field)
                    if path:
                        saved.append(path)

            # Also scan any other file fields
            for key in getattr(form, "keys", lambda: [])():
                if key == "file":
                    continue
                field = form[key]
                if isinstance(field, list):
                    for item in field:
                        path = save_item(item)
                        if path:
                            saved.append(path)
                else:
                    path = save_item(field)
                    if path:
                        saved.append(path)

        if not saved:
            self._send_json(400, {"error": "No files received"})
            return

        self._send_json(201, {"saved": saved})

    # ---- Utilities ----
    def _unique_path(self, path: str) -> str:
        if not os.path.exists(path):
            return path
        root, ext = os.path.splitext(path)
        i = 1
        while True:
            candidate = f"{root} ({i}){ext}"
            if not os.path.exists(candidate):
                return candidate
            i += 1

    def _send_json(self, status: int, payload):
        data = json.dumps(payload).encode("utf-8")
        self._send_response(status, data, content_type="application/json; charset=utf-8")

    def _send_response(self, status: int, body: bytes, content_type: str):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _not_found(self):
        self._send_json(404, {"error": "Not Found"})


def run(host: str = "0.0.0.0", port: int = 8000):
    ensure_upload_dir()
    httpd = HTTPServer((host, port), UploadHandler)
    sa = httpd.socket.getsockname()
    print(f"Listening on http://{sa[0]}:{sa[1]}  -> saving to '{UPLOAD_DIR}'")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    port_env = os.environ.get("PORT")
    port = int(port_env) if port_env else 8000
    run(port=port)

