"""Local dev server that never lets the browser cache files.

`python3 -m http.server` sends no Cache-Control header, so Chrome guesses how long to keep
each file and can serve old CSS/JS next to a new index.html (a half-styled settings menu).
This sends `Cache-Control: no-store` so every reload gets the files as they are on disk.

    python3 tools/serve.py [port]      # default 5181, serves the project folder
"""
import functools
import http.server
import os
import sys


class NoCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):  # keep the terminal quiet
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5181
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    handler = functools.partial(NoCache, directory=root)
    with http.server.ThreadingHTTPServer(('127.0.0.1', port), handler) as srv:
        print(f'lakeside on http://localhost:{port}')
        srv.serve_forever()
