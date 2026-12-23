#!/usr/bin/env python3
"""Testserver mit HTTPS fürs lokale Netz:  python3 tools/serve.py [Port]

HTTPS ist nötig, weil Browser den Standort sonst nicht freigeben. Das Zertifikat ist
selbst erstellt, daher warnt der Browser beim ersten Aufruf. Es liegt samt Schlüssel in
~/.cache/pendelstein und wird bei geänderter IP-Adresse neu erzeugt.
"""
import http.server
import os
import socket
import ssl
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/search.worker.js": ("search.worker.js", "text/javascript; charset=utf-8"),
    "/stations.txt": ("stations.txt", "text/plain; charset=utf-8"),
    "/sw.js": ("sw.js", "text/javascript; charset=utf-8"),
    "/manifest.webmanifest": ("manifest.webmanifest", "application/manifest+json"),
    "/icons/icon.svg": ("icons/icon.svg", "image/svg+xml"),
    "/icons/icon-180.png": ("icons/icon-180.png", "image/png"),
    "/icons/icon-192.png": ("icons/icon-192.png", "image/png"),
    "/icons/icon-512.png": ("icons/icon-512.png", "image/png"),
}


def local_ip():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(("192.0.2.1", 9))  # sendet nichts, wählt nur die Netzwerkkarte
        return s.getsockname()[0]


def certificate(ip):
    folder = Path.home() / ".cache" / "pendelstein"
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    cert, key = folder / f"{ip}.crt", folder / f"{ip}.key"
    valid = cert.exists() and key.exists() and subprocess.run(
        ["openssl", "x509", "-checkend", "86400", "-noout", "-in", cert],
        capture_output=True).returncode == 0
    if not valid:
        os.umask(0o077)
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "365",
             "-subj", "/CN=PendelStein Test", "-addext", f"subjectAltName=IP:{ip},IP:127.0.0.1,DNS:localhost",
             "-addext", "extendedKeyUsage=serverAuth", "-keyout", key, "-out", cert],
            check=True, capture_output=True)
    return cert, key


class Handler(http.server.BaseHTTPRequestHandler):
    timeout = 30

    def do_GET(self):
        entry = FILES.get(self.path.split("?")[0])
        if not entry:
            self.send_error(404)
            return
        body = (ROOT / entry[0]).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", entry[1])
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(body)


class Server(http.server.ThreadingHTTPServer):
    # TLS erst im Thread der Verbindung aushandeln, damit ein hängendes Gerät nicht alle blockiert
    def finish_request(self, request, client_address):
        request.settimeout(30)
        with self.tls.wrap_socket(request, server_side=True) as secure:
            super().finish_request(secure, client_address)

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], OSError):  # abgebrochene Verbindungen sind normal
            super().handle_error(request, client_address)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8443
    ip = local_ip()
    server = Server((ip, port), Handler)
    server.tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    server.tls.load_cert_chain(*certificate(ip))
    print(f"https://{ip}:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
