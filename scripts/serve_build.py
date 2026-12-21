#!/usr/bin/env python3
"""Serve build/ locally the way GitHub Pages serves the deployed site.

Plain `python3 -m http.server` lists a folder's files for routes such as
/projects/memento (its assets folder exists) and shows its own error page for
other client-side routes, so opening or reloading those URLs never reaches the
app. GitHub Pages instead answers any path without a file with 404.html, which
hands the path to the React router. This server does the same, and marks every
response no-cache so a reload after `npm run build` always shows the new build.

Usage: python3 scripts/serve_build.py [port]   (default 5050, localhost only)
"""
import functools
import http.server
import io
import os
import sys
from http import HTTPStatus

BUILD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'build')


class PagesHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Without this header the browser may reuse a cached index.html (and the old bundle) after a rebuild.
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def send_head(self):
        path = self.translate_path(self.path)
        if os.path.isfile(path) or os.path.isfile(os.path.join(path, 'index.html')):
            return super().send_head()
        return self.send_not_found_page()

    def send_not_found_page(self):
        try:
            with open(os.path.join(self.directory, '404.html'), 'rb') as page:
                body = page.read()
        except OSError:
            self.send_error(HTTPStatus.NOT_FOUND, 'File not found')
            return None
        self.send_response(HTTPStatus.NOT_FOUND)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        return io.BytesIO(body)


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5050
    if not os.path.isfile(os.path.join(BUILD_DIR, 'index.html')):
        sys.exit(f'No build at {BUILD_DIR}; run `npm run build` first.')
    handler = functools.partial(PagesHandler, directory=BUILD_DIR)
    with http.server.ThreadingHTTPServer(('127.0.0.1', port), handler) as server:
        print(f'Serving {BUILD_DIR} at http://localhost:{port}', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
