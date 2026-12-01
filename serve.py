"""
THE NOMAD - local dev server.

Identical to `python -m http.server` except it tells the browser never to cache
anything. Without this, Chrome happily re-uses the ES modules it already has and
you reload the page onto yesterday's code.
"""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

    def log_message(self, fmt, *args):
        if '304' not in fmt % args:
            super().log_message(fmt, *args)


if __name__ == '__main__':
    print('')
    print('  THE NOMAD: SURVIVE THE WASTELANDS')
    print('  Serving http://localhost:%d  (caching disabled)' % PORT)
    print('  Keep this window open while you play. Ctrl+C to stop.')
    print('')
    ThreadingHTTPServer(('', PORT), NoCacheHandler).serve_forever()
