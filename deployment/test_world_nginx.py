"""Loopback-only test of the rendered staging and live nginx configurations."""
from pathlib import Path
import http.server
import re
import socket
import subprocess
import tempfile
import threading
import time
import unittest

HERE = Path(__file__).resolve().parent
HOSTS = ('exams.mnemonicwords.app', 'ielts.mnemonicwords.app', 'exams.gonative.world', 'ielts.gonative.world')


def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


class Upstream(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(400 if self.headers.get('Authorization') else 200)
        self.end_headers()
        self.wfile.write(self.headers['Host'].encode())

    def log_message(self, *args):
        pass


class WorldNginxTest(unittest.TestCase):
    def test_preview(self):
        with tempfile.TemporaryDirectory() as temp, http.server.HTTPServer(('127.0.0.1', 0), Upstream) as backend:
            root = Path(temp)
            thread = threading.Thread(target=backend.serve_forever)
            thread.start()
            try:
                self.check_hosts(root, backend.server_port)
            finally:
                backend.shutdown()
                thread.join()

    def check_hosts(self, root, upstream):
        http_port, tls_port = port(), port()
        subprocess.run(['openssl', 'req', '-newkey', 'rsa:2048', '-nodes', '-x509', '-days', '1',
                        '-subj', '/CN=localhost', '-keyout', root / 'key', '-out', root / 'cert'],
                       stderr=subprocess.DEVNULL, check=True)
        password = subprocess.check_output(['openssl', 'passwd', '-apr1', 'fixture'], text=True)
        (root / 'passwd').write_text('test:' + password)
        gate = (HERE / 'nginx/gonative-preview-auth.conf').read_text()
        # Simulate a user outside the server's IP allowlist.
        (root / 'gate').write_text(gate.replace('allow 127.0.0.1;', '').replace(
            '/etc/nginx/gonative-preview.htpasswd', str(root / 'passwd')))
        challenge = root / '.well-known/acme-challenge/check'
        challenge.parent.mkdir(parents=True)
        challenge.write_text('ok')
        for mode in ('prepare', 'live'):
            conf = subprocess.check_output(['bash', HERE / 'render-nginx.sh', mode], text=True)
            self.assertNotIn('preview-auth*', conf)
            self.assertNotIn('$http_referer', conf)
            conf = conf.replace('listen 80;', f'listen 127.0.0.1:{http_port};')
            conf = conf.replace('listen 443 ssl;', f'listen 127.0.0.1:{tls_port} ssl;')
            conf = conf.replace('127.0.0.1:3300', '127.0.0.1:' + str(upstream))
            conf = conf.replace('/etc/nginx/gonative-preview-auth.conf', str(root / 'gate'))
            conf = conf.replace('/var/www/gonative-world-acme', str(root)).replace('/var/log/nginx/', str(root) + '/')
            conf = re.sub(r'(include|ssl_dhparam) /etc/letsencrypt/[^;]+;', '', conf)
            conf = re.sub(r'ssl_certificate [^;]+;', f'ssl_certificate {root}/cert;', conf)
            conf = re.sub(r'ssl_certificate_key [^;]+;', f'ssl_certificate_key {root}/key;', conf)
            config = root / 'nginx.conf'
            config.write_text('daemon off; pid nginx.pid; error_log stderr; events {} http { access_log off; client_body_temp_path body; proxy_temp_path proxy; fastcgi_temp_path fastcgi; uwsgi_temp_path uwsgi; scgi_temp_path scgi;\n' + conf + '}\n')
            args = ['nginx', '-p', str(root) + '/', '-c', str(config), '-e', 'stderr']
            subprocess.run(args + ['-t'], check=True)
            worker = subprocess.Popen(args)
            try:
                deadline = time.monotonic() + 4
                while True:
                    try:
                        socket.create_connection(('127.0.0.1', http_port), timeout=1).close()
                        break
                    except OSError:
                        if worker.poll() is not None or time.monotonic() > deadline:
                            raise
                        time.sleep(.05)
                for host in HOSTS:
                    def fetch(path, tls=True, auth=False):
                        number = tls_port if tls else http_port
                        scheme = 'https' if tls else 'http'
                        return subprocess.check_output([
                            'curl', '-qksS', '--max-time', '4', '--noproxy', '*',
                            '--resolve', f'{host}:{number}:127.0.0.1', '-D', '-',
                            *(['-u', 'test:fixture'] if auth else []),
                            f'{scheme}://{host}:{number}{path}'], text=True)
                    self.assertTrue(fetch('/.well-known/acme-challenge/check', False).endswith('ok'))
                    if mode == 'prepare' and host.endswith('.world'):
                        self.assertIn(' 503 ', fetch('/', False))
                        continue
                    self.assertIn('Location: https://' + host + '/ru?x=y', fetch('/ru?x=y', False))
                    for path in ('/ru', '/robots.txt', '/api/bff/support/tickets', '/api/product-sso/start'):
                        reply = fetch(path)
                        self.assertIn(' 401 ', reply)
                        self.assertIn('noindex, nofollow', reply)
                    self.assertTrue(fetch('/api/health').endswith(host))
                    self.assertIn(' 200 ', fetch('/ru?token=synthetic-fixture', auth=True))
            finally:
                worker.terminate()
                worker.wait(timeout=5)
        for log in root.glob('*.log'):
            self.assertNotIn('synthetic-fixture', log.read_text())


if __name__ == '__main__':
    unittest.main()
