#!/usr/bin/env python3
"""Minimal static file server that reads PORT from env (for Claude Preview)."""
import os, http.server, functools

port = int(os.environ.get('PORT', 8765))
handler = functools.partial(
    http.server.SimpleHTTPRequestHandler,
    directory=os.path.dirname(os.path.abspath(__file__))
)
httpd = http.server.HTTPServer(('', port), handler)
print(f'Serving on http://localhost:{port}', flush=True)
httpd.serve_forever()
