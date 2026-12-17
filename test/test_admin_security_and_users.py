#!/usr/bin/env python3
"""
Suíte de Testes de Segurança (/admin e rotas sensíveis) e Presença de Usuários Conectados (/api/users)
- Valida bloqueio 403 Forbidden em /admin, variações de caixa, URL-encoding, traversal, dotfiles e diretórios internos
- Valida todos os métodos HTTP (GET, HEAD, POST, PUT, DELETE, PATCH, OPTIONS)
- Valida cabeçalhos de segurança HTTP e ocultação de versão do servidor
- Valida proteção anti-varredura (SecurityProbeGuard -> 429 Too Many Requests + Retry-After)
- Valida registro, contagem simultânea, renovação, expiração por TTL e teto de usuários conectados
"""

import concurrent.futures
import http.client
import json
import ssl
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
TOOLS_DIR = BASE_DIR / "edit" / "tools"
sys.path.insert(0, str(TOOLS_DIR))

import servidor_dev  # noqa: E402


class _QuietHandler(servidor_dev.DevRequestHandler):
    quiet_logs = True


def _start_test_server(
    tmp_db: Path,
    *,
    security_guard: servidor_dev.SecurityProbeGuard | None = None,
) -> tuple[servidor_dev.ThreadedHTTPSServer, threading.Thread, int, ssl.SSLContext]:
    cert_path, key_path = servidor_dev.gerar_certificado_autoassinado()
    srv = servidor_dev.ThreadedHTTPSServer(
        ("127.0.0.1", 0),
        _QuietHandler,
        max_workers=32,
        min_workers=8,
        reuse_port=False,
        db_path=tmp_db,
        security_guard=security_guard,
    )
    ctx = servidor_dev.create_ssl_context(cert_path, key_path)
    srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
    port = int(srv.server_address[1])
    t = threading.Thread(target=srv.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
    t.start()
    client_ctx = ssl._create_unverified_context()
    return srv, t, port, client_ctx


def _request(
    port: int,
    client_ctx: ssl.SSLContext,
    method: str,
    path: str,
    *,
    body: bytes | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict[str, str], bytes]:
    conn = http.client.HTTPSConnection("127.0.0.1", port, context=client_ctx, timeout=5.0)
    try:
        conn.request(method, path, body=body, headers=headers or {})
        resp = conn.getresponse()
        data = resp.read()
        resp_headers = {k.lower(): v for k, v in resp.getheaders()}
        return resp.status, resp_headers, data
    finally:
        conn.close()


class TestAdminProtectionAndSecurity(unittest.TestCase):
    def test_is_restricted_request_path_matrix(self) -> None:
        """Valida classificação de rotas proibidas vs rotas legítimas da aplicação."""
        blocked_paths = [
            "/admin",
            "/admin/",
            "/admin/login",
            "/admin/users?all=1",
            "/ADMIN",
            "/Admin/Panel",
            "//admin//dashboard",
            "/%61dmin",
            "/%2561dmin/config",
            "/api/admin",
            "/api/v1/admin/users",
            "/wp-admin",
            "/wp-login.php",
            "/administrator",
            "/phpmyadmin",
            "/console",
            "/debug",
            "/.env",
            "/.git/config",
            "/.cert/key.pem",
            "/backup/src/index.html",
            "/edit/tools/servidor_dev.py",
            "/Regras/00_diretrizes_e_fluxo.md",
            "/test/locustfile.py",
            "/../.env",
            "/%2e%2e/requirements.txt",
            "/index.html\\..\\..\\etc\\passwd",
        ]
        for p in blocked_paths:
            with self.subTest(blocked_path=p):
                self.assertTrue(
                    servidor_dev.is_restricted_request_path(p),
                    f"Esperava bloqueio para {p!r}",
                )

        allowed_paths = [
            "/",
            "/index.html",
            "/style.css",
            "/app.js",
            "/ballistics_echarts.js",
            "/workers/aruco-worker.js",
            "/workers/laser-worker.js",
            "/lib/aruco_universal.js",
            "/assets/audio/Verde.wav",
            "/api/health",
            "/api/targets",
            "/api/sessions?limit=20",
            "/api/users",
            "/api/users/heartbeat",
        ]
        for p in allowed_paths:
            with self.subTest(allowed_path=p):
                self.assertFalse(
                    servidor_dev.is_restricted_request_path(p),
                    f"Não deveria bloquear rota legítima {p!r}",
                )

    def test_admin_routes_blocked_across_http_methods_and_headers(self) -> None:
        """Valida bloqueio 403 no servidor HTTPS para /admin em todos os métodos e cabeçalhos de segurança."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_db = Path(tmp_dir) / "sec_test.db"
            guard = servidor_dev.SecurityProbeGuard(max_hits=50, window_seconds=60.0, block_duration_seconds=30.0)
            srv, thread, port, client_ctx = _start_test_server(tmp_db, security_guard=guard)
            try:
                # Browser GET /admin -> 403 HTML + noindex + security headers
                status, headers, body = _request(
                    port,
                    client_ctx,
                    "GET",
                    "/admin",
                    headers={"Accept": "text/html,application/xhtml+xml"},
                )
                self.assertEqual(status, 403)
                self.assertIn("text/html", headers.get("content-type", ""))
                self.assertIn("noindex", headers.get("x-robots-tag", ""))
                self.assertIn("no-store", headers.get("cache-control", ""))
                self.assertEqual(headers.get("x-content-type-options"), "nosniff")
                self.assertEqual(headers.get("x-frame-options"), "SAMEORIGIN")
                self.assertEqual(headers.get("referrer-policy"), "no-referrer")
                self.assertIn("camera=(self)", headers.get("permissions-policy", ""))
                self.assertEqual(headers.get("server"), "TARGETS_VIRTU")
                self.assertNotIn(b"Python", body)
                self.assertNotIn(b"/home/", body)

                # API/JSON GET /admin/users -> 403 JSON
                status, headers, body = _request(
                    port,
                    client_ctx,
                    "GET",
                    "/admin/users",
                    headers={"Accept": "application/json"},
                )
                self.assertEqual(status, 403)
                self.assertIn("application/json", headers.get("content-type", ""))
                parsed = json.loads(body.decode("utf-8"))
                self.assertEqual(parsed.get("error"), "Forbidden")

                # Demais métodos e caminhos sensíveis
                for method, path in (
                    ("HEAD", "/admin"),
                    ("POST", "/admin"),
                    ("POST", "/admin/login"),
                    ("PUT", "/admin/config"),
                    ("DELETE", "/admin/users"),
                    ("PATCH", "/admin"),
                    ("OPTIONS", "/admin"),
                    ("GET", "/ADMIN/"),
                    ("GET", "/%61dmin"),
                    ("GET", "/.env"),
                    ("GET", "/.git/config"),
                    ("GET", "/.cert/key.pem"),
                    ("GET", "/backup/src/index.html"),
                    ("GET", "/Regras/00_diretrizes_e_fluxo.md"),
                ):
                    with self.subTest(method=method, path=path):
                        st, hdrs, raw = _request(port, client_ctx, method, path)
                        self.assertEqual(st, 403, f"{method} {path} retornou {st}")
                        if method == "HEAD":
                            self.assertEqual(raw, b"")
                        self.assertEqual(hdrs.get("x-content-type-options"), "nosniff")

                # Rotas legítimas continuam funcionando com headers de segurança
                st_root, hdrs_root, _ = _request(port, client_ctx, "GET", "/")
                self.assertEqual(st_root, 200)
                self.assertEqual(hdrs_root.get("x-frame-options"), "SAMEORIGIN")
                self.assertEqual(hdrs_root.get("server"), "TARGETS_VIRTU")

                st_health, _, _ = _request(port, client_ctx, "GET", "/api/health")
                self.assertEqual(st_health, 200)

                # Método não suportado em rota não-restrita -> 405
                st_put, _, _ = _request(port, client_ctx, "PUT", "/api/health")
                self.assertEqual(st_put, 405)
            finally:
                srv.shutdown()
                srv.server_close()
                thread.join(timeout=5.0)

    def test_security_probe_guard_rate_limit_and_recovery(self) -> None:
        """Valida bloqueio temporário 429 após múltiplas tentativas em /admin e liberação após TTL."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_db = Path(tmp_dir) / "ratelimit_test.db"
            guard = servidor_dev.SecurityProbeGuard(
                window_seconds=30.0,
                max_hits=3,
                block_duration_seconds=1.2,
            )
            srv, thread, port, client_ctx = _start_test_server(tmp_db, security_guard=guard)
            try:
                # 2 primeiras tentativas -> 403 Forbidden
                for i in range(2):
                    st, _, _ = _request(port, client_ctx, "GET", f"/admin/try-{i}")
                    self.assertEqual(st, 403)

                # 3ª tentativa atinge max_hits -> 429 Too Many Requests com Retry-After
                st3, hdrs3, _ = _request(port, client_ctx, "GET", "/admin/try-2")
                self.assertEqual(st3, 429)
                self.assertIn("retry-after", hdrs3)
                self.assertGreaterEqual(int(hdrs3["retry-after"]), 1)

                # Enquanto bloqueado, até rota legítima recebe 429
                st_blocked, _, _ = _request(port, client_ctx, "GET", "/api/health")
                self.assertEqual(st_blocked, 429)
                self.assertEqual(guard.stats()["banned_ips"], 1)

                # Após expirar o bloqueio temporário, volta a responder normalmente
                time.sleep(1.35)
                st_ok, _, _ = _request(port, client_ctx, "GET", "/api/health")
                self.assertEqual(st_ok, 200)
            finally:
                srv.shutdown()
                srv.server_close()
                thread.join(timeout=5.0)


class TestConnectedUsersBackend(unittest.TestCase):
    def test_concurrent_connected_users_heartbeat_and_listing(self) -> None:
        """Valida conexão simultânea de 40 usuários via /api/users/heartbeat e contagem exata em /api/users."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_db = Path(tmp_dir) / "users_concurrent.db"
            srv, thread, port, client_ctx = _start_test_server(tmp_db)
            try:
                total_users = 40

                def _send_hb(idx: int) -> int:
                    payload = json.dumps(
                        {
                            "user_id": f"shooter-{idx:03d}",
                            "user_name": f"Atirador {idx:03d}",
                            "target": "IPSC" if idx % 2 == 0 else "VIRTU_A4",
                            "last_round": idx % 5 + 1,
                            "shot_count": 6,
                        }
                    ).encode("utf-8")
                    st, _, raw = _request(
                        port,
                        client_ctx,
                        "POST",
                        "/api/users/heartbeat",
                        body=payload,
                        headers={"Content-Type": "application/json"},
                    )
                    self.assertEqual(st, 200, f"Heartbeat falhou para shooter-{idx:03d}: {raw}")
                    return st

                with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
                    results = list(pool.map(_send_hb, range(total_users)))
                self.assertEqual(len(results), total_users)

                # Renovação do mesmo user_id não deve duplicar contagem
                _send_hb(0)

                st, hdrs, raw = _request(port, client_ctx, "GET", "/api/users")
                self.assertEqual(st, 200)
                self.assertIn("no-store", hdrs.get("cache-control", ""))
                data = json.loads(raw.decode("utf-8"))
                self.assertEqual(data["count"], total_users)
                self.assertEqual(len(data["active_users"]), total_users)
                ids = {u["user_id"] for u in data["active_users"]}
                self.assertEqual(len(ids), total_users)
                self.assertIn("shooter-000", ids)
                self.assertIn(f"shooter-{total_users - 1:03d}", ids)
            finally:
                srv.shutdown()
                srv.server_close()
                thread.join(timeout=5.0)

    def test_user_presence_via_sessions_ttl_and_max_cap(self) -> None:
        """Valida presença registrada via POST /api/sessions, expiração por TTL e teto MAX_ACTIVE_USERS_TRACKED."""
        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_db = Path(tmp_dir) / "users_ttl.db"
            store = servidor_dev.SessionStore(db_path=tmp_db, cache_backend=servidor_dev.CacheBackend(enable_redis=False))
            try:
                # Testa TTL curto e expiração
                store.record_user_presence(
                    {"user_id": "temp-u1", "user_name": "Temporario", "target": "B27"},
                    client_ip="10.0.0.10",
                    ttl_seconds=1.0,
                )
                active_now = store.list_active_users(ttl_seconds=1.0)
                self.assertEqual(len(active_now), 1)
                self.assertEqual(active_now[0]["user_id"], "temp-u1")

                time.sleep(1.15)
                active_after = store.list_active_users(ttl_seconds=1.0)
                self.assertEqual(len(active_after), 0)

                # Testa teto MAX_ACTIVE_USERS_TRACKED (512) sem crescer infinitamente
                over_cap = servidor_dev.MAX_ACTIVE_USERS_TRACKED + 25
                now_epoch = time.time()
                entries = {
                    f"u-{i}": {
                        "user_id": f"u-{i}",
                        "user_name": f"User {i}",
                        "last_seen_epoch": now_epoch + i * 0.001,
                    }
                    for i in range(over_cap)
                }
                pruned = store._prune_presence_dict(entries, now_epoch + 1.0, 60.0)
                self.assertEqual(len(pruned), servidor_dev.MAX_ACTIVE_USERS_TRACKED)
            finally:
                store.close()


if __name__ == "__main__":
    unittest.main()
