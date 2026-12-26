"""Serves the packing page: python3 -I tools/models/serve.py, then open http://127.0.0.1:5181/ and call pack('passat') in the console (names in list.js). Results go to models/ready/."""
import http.server, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
READY = os.path.join(ROOT, 'models', 'ready')
class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = '/pack.html' if path.split('?')[0] == '/' else path
        for start, folder in (('/three/', 'node_modules/three'), ('/models/', 'models'), ('/', 'tools/models')):
            if path.startswith(start):
                self.directory = os.path.join(ROOT, folder)
                return super().translate_path('/' + path[len(start):])
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def do_PUT(self):
        data = self.rfile.read(int(self.headers['Content-Length']))
        os.makedirs(READY, exist_ok=True)
        with open(os.path.join(READY, os.path.basename(self.path)), 'wb') as f: f.write(data)
        self.send_response(200); self.end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1', 5181), Handler).serve_forever()
