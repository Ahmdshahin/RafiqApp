"""خادم محلي لمجلد web، مشترك بين اختبارات المتصفح: port = serve(WEB)"""
import functools, http.server, threading


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


class _Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128   # نحو ٦٠ ملفاً دفعة واحدة: الطابور الافتراضي (٥) يرفض بعضها
    daemon_threads = True


def serve(folder):
    srv = _Server(('127.0.0.1', 0), functools.partial(_Quiet, directory=str(folder)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv.server_port
