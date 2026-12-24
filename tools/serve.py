#!/usr/bin/env python3
"""Local HTTP server for TabStationToo + Bomba Patch 6 launcher."""

import argparse
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request
from urllib.parse import parse_qs, urlparse

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))
import db
import fetch_player_photos as fpp

ROOT_DIR = TOOLS_DIR.parent
WEB_DIR = ROOT_DIR / "web"
ARQUIVOS_DIR = ROOT_DIR / "Arquivos"
STATES_DIR = WEB_DIR / "states"
PLAYERS_DIR = WEB_DIR / "assets" / "players"
PLAYERS_MISS_DIR = PLAYERS_DIR / ".miss"

VIRTUAL_FILES = {
    "/bios.bin": ARQUIVOS_DIR / "ps2-0230a-20080220.bin",
    "/bomba6.iso": ARQUIVOS_DIR / "Bomba Patch 6.iso",
}

mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("font/woff2", ".woff2")
mimetypes.add_type("font/ttf", ".ttf")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("application/octet-stream", ".iso")
mimetypes.add_type("application/octet-stream", ".bin")
mimetypes.add_type("application/octet-stream", ".p2s")
mimetypes.add_type("application/octet-stream", ".data")


class IsolatedRangeHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def translate_path(self, path):
        clean_path = urlparse(path).path
        if clean_path in VIRTUAL_FILES:
            return str(VIRTUAL_FILES[clean_path])
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Accept-Ranges", "bytes")
        req_path = urlparse(getattr(self, "path", "") or "").path
        if req_path.startswith(("/states/", "/assets/", "/fonts/", "/pcsx2-wasm")) or req_path == "/bios.bin":
            self.send_header("Cache-Control", "public, max-age=86400")
        elif req_path == "/bomba6.iso":
            self.send_header("Cache-Control", "no-store")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or "0")
        if length <= 0 or length > 1024 * 1024:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _send_json(self, status: int, payload: dict, extra_headers: list[tuple[str, str]] | None = None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _session_token(self) -> str:
        tok = self.headers.get("X-Session-Token") or ""
        if tok:
            return tok.strip()
        cookie = self.headers.get("Cookie") or ""
        m = re.search(r"(?:^|;\s*)proclash_token=([^;]+)", cookie)
        return m.group(1).strip() if m else ""

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/save-state":
            qs = parse_qs(parsed.query)
            raw_name = (qs.get("name") or ["capture"])[0]
            safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", raw_name).strip("._") or "capture"
            if not safe_name.endswith(".p2s"):
                safe_name += ".p2s"

            length = int(self.headers.get("Content-Length") or "0")
            if length <= 0 or length > 128 * 1024 * 1024:
                self.send_error(HTTPStatus.BAD_REQUEST, "Invalid state payload size")
                return

            data = self.rfile.read(length)
            STATES_DIR.mkdir(parents=True, exist_ok=True)
            dest = STATES_DIR / safe_name
            dest.write_bytes(data)
            self._send_json(HTTPStatus.OK, {"ok": True, "path": f"/states/{safe_name}", "size": len(data)})
            return

        try:
            body = self._read_json()
        except Exception:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": "JSON inválido."})
            return

        try:
            if parsed.path == "/api/auth/register":
                user, token = db.register_user(
                    body.get("name", ""),
                    body.get("email", ""),
                    body.get("cpf", ""),
                    body.get("phone", ""),
                    body.get("password", ""),
                )
                cookie = f"proclash_token={token}; Path=/; HttpOnly; SameSite=Lax"
                self._send_json(HTTPStatus.OK, {"user": user, "token": token}, [("Set-Cookie", cookie)])
                return

            if parsed.path == "/api/auth/login":
                user, token = db.login_user(body.get("identifier", ""), body.get("password", ""))
                cookie = f"proclash_token={token}; Path=/; HttpOnly; SameSite=Lax"
                self._send_json(HTTPStatus.OK, {"user": user, "token": token}, [("Set-Cookie", cookie)])
                return

            if parsed.path == "/api/auth/logout":
                db.logout_token(self._session_token())
                cookie = "proclash_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"
                self._send_json(HTTPStatus.OK, {"ok": True}, [("Set-Cookie", cookie)])
                return

            # Authenticated endpoints below
            user = db.get_user_by_token(self._session_token())
            if not user:
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Sessão expirada. Faça login novamente."})
                return
            uid = user["id"]

            if parsed.path == "/api/teams/choose-starter":
                updated = db.choose_starter_team(uid, int(body.get("team_index", -1)))
                self._send_json(HTTPStatus.OK, {"user": updated})
                return

            if parsed.path == "/api/teams/select-main":
                updated = db.select_main_team(uid, int(body.get("team_index", -1)))
                self._send_json(HTTPStatus.OK, {"user": updated})
                return

            if parsed.path == "/api/teams/unlock":
                updated = db.unlock_team(uid, int(body.get("team_index", -1)))
                self._send_json(HTTPStatus.OK, {"user": updated})
                return

            if parsed.path == "/api/matches/reroll":
                res = db.charge_reroll(uid)
                self._send_json(HTTPStatus.OK, res)
                return

            if parsed.path == "/api/pix/create":
                dep = db.create_pix_deposit(uid, int(body.get("amount_cents", 0)))
                self._send_json(HTTPStatus.OK, {"deposit": dep})
                return

            if parsed.path == "/api/pix/confirm":
                res = db.confirm_pix_deposit(uid, str(body.get("txid", "")))
                self._send_json(HTTPStatus.OK, res)
                return

            if parsed.path == "/api/matches/start":
                res = db.start_match_wager(
                    uid,
                    str(body.get("mode", "normal")),
                    int(body.get("player_team_index", -1)),
                    int(body.get("cpu_team_index", 0)),
                    int(body.get("difficulty", 3)),
                    int(body.get("bet_cents", 0)),
                )
                self._send_json(HTTPStatus.OK, res)
                return

            if parsed.path == "/api/matches/finish":
                res = db.finish_match_wager(
                    uid,
                    str(body.get("match_id", "")),
                    str(body.get("outcome", "loss")),
                    int(body.get("home_goals", 0)),
                    int(body.get("away_goals", 0)),
                )
                self._send_json(HTTPStatus.OK, res)
                return

            if parsed.path == "/api/matches/refund":
                res = db.refund_match_wager(uid, str(body.get("match_id", "")))
                self._send_json(HTTPStatus.OK, res)
                return

            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Endpoint não encontrado."})
        except ValueError as err:
            self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(err)})
        except Exception as err:
            self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": f"Erro interno: {err}"})

    # Streams byte ranges from external object storage (e.g. Cloudflare R2) while keeping the
    # browser on the same origin: the emulator requires /bomba6.iso to answer 206 + Content-Range.
    def _proxy_range(self, upstream_url: str, head_only: bool = False):
        headers = {"User-Agent": "ProClash-Deploy"}
        if self.headers.get("Range"):
            headers["Range"] = self.headers["Range"]
        req = urllib.request.Request(
            upstream_url,
            headers=headers,
            method="HEAD" if head_only else "GET",
        )
        try:
            upstream = urllib.request.urlopen(req, timeout=60)
        except urllib.error.HTTPError as err:
            upstream = err  # forward 416 and similar responses with their headers
        except (urllib.error.URLError, OSError) as err:
            self.send_error(HTTPStatus.BAD_GATEWAY, f"ISO storage unreachable: {err}")
            return
        with upstream:
            status = upstream.getcode() or HTTPStatus.OK
            self.send_response(status)
            for key in ("Content-Type", "Content-Range", "Content-Length", "ETag", "Last-Modified"):
                val = upstream.headers.get(key)
                if val:
                    self.send_header(key, val)
            if not upstream.headers.get("Content-Length"):
                self.close_connection = True
            self.end_headers()  # also sends COOP/COEP/CORP, Accept-Ranges and Cache-Control
            if head_only or not (200 <= status < 300):
                return
            try:
                while True:
                    chunk = upstream.read(1024 * 1024)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def do_HEAD(self):
        parsed = urlparse(self.path)
        if parsed.path == "/bomba6.iso":
            ext_iso = os.environ.get("PROCLASH_ISO_URL", "").strip()
            if ext_iso:
                self._proxy_range(ext_iso, head_only=True)
                return
        if parsed.path == "/bios.bin":
            ext_bios = os.environ.get("PROCLASH_BIOS_URL", "").strip()
            if ext_bios:
                self._proxy_range(ext_bios, head_only=True)
                return
        super().do_HEAD()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/bomba6.iso":
            ext_iso = os.environ.get("PROCLASH_ISO_URL", "").strip()
            if ext_iso:
                self._proxy_range(ext_iso)
                return
        if parsed.path == "/bios.bin":
            ext_bios = os.environ.get("PROCLASH_BIOS_URL", "").strip()
            if ext_bios:
                self._proxy_range(ext_bios)
                return
        if parsed.path == "/api/me":
            user = db.get_user_by_token(self._session_token())
            if not user:
                self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Não autenticado."})
            else:
                self._send_json(HTTPStatus.OK, {"user": user})
            return

        if parsed.path == "/api/player-photo":
            qs = parse_qs(parsed.query)
            raw_slug = (qs.get("slug") or [""])[0]
            name = (qs.get("name") or [""])[0].strip()
            team = (qs.get("team") or [""])[0].strip()
            slug = re.sub(r"[^a-z0-9\-]+", "", raw_slug.lower())[:64] or "player"
            PLAYERS_DIR.mkdir(parents=True, exist_ok=True)
            PLAYERS_MISS_DIR.mkdir(parents=True, exist_ok=True)
            jpg_path = PLAYERS_DIR / f"{slug}.jpg"
            miss_path = PLAYERS_MISS_DIR / f"{slug}.miss"

            if not jpg_path.exists() and not miss_path.exists() and len(name) >= 3:
                try:
                    u = fpp.search_wiki_player(name, team, "en") or fpp.search_wiki_player(name, team, "pt")
                    if u:
                        data = fpp.fetch_with_retry(u, timeout=8, retries=1)
                        if data and len(data) > 400:
                            jpg_path.write_bytes(data)
                    if not jpg_path.exists():
                        miss_path.write_text("0", encoding="utf-8")
                except Exception:
                    pass

            if jpg_path.exists() and jpg_path.stat().st_size > 400:
                payload = jpg_path.read_bytes()
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return

            initials = "".join(w[0] for w in name.split()[:2] if w).upper() or "PL"
            svg = (
                f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">'
                f'<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
                f'<stop offset="0%" stop-color="#231f6d"/><stop offset="100%" stop-color="#0074e4"/></linearGradient></defs>'
                f'<rect width="80" height="80" rx="40" fill="url(#g)"/>'
                f'<circle cx="40" cy="30" r="13" fill="rgba(255,255,255,0.22)"/>'
                f'<path d="M18 72c3-14 14-20 22-20s19 6 22 20" fill="rgba(255,255,255,0.22)"/>'
                f'<text x="40" y="48" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="800" fill="#ffffff">{initials}</text>'
                f'</svg>'
            ).encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "image/svg+xml; charset=utf-8")
            self.send_header("Content-Length", str(len(svg)))
            self.end_headers()
            self.wfile.write(svg)
            return

        range_header = self.headers.get("Range")
        if not range_header:
            return super().do_GET()

        path = self.translate_path(self.path)
        if not os.path.isfile(path):
            return super().do_GET()

        file_size = os.path.getsize(path)
        m = re.match(r"^bytes=(\d*)-(\d*)$", range_header.strip())
        if not m or (m.group(1) == "" and m.group(2) == ""):
            self.send_error(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
            return

        if m.group(1) == "":
            length = int(m.group(2))
            start = max(0, file_size - length)
            end = file_size - 1
        else:
            start = int(m.group(1))
            end = int(m.group(2)) if m.group(2) else file_size - 1

        if start >= file_size or end < start:
            self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
            self.send_header("Content-Range", f"bytes */{file_size}")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        end = min(end, file_size - 1)
        length = end - start + 1
        ctype = self.guess_type(path)

        self.send_response(HTTPStatus.PARTIAL_CONTENT)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
        self.send_header("Content-Length", str(length))
        self.end_headers()

        try:
            with open(path, "rb") as f:
                f.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = f.read(min(1048576, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def log_message(self, format, *args):
        pass


class QuietThreadingHTTPServer(ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        import sys
        _, exc, _ = sys.exc_info()
        if isinstance(exc, (BrokenPipeError, ConnectionResetError, ConnectionAbortedError)):
            return
        super().handle_error(request, client_address)


def main():
    db.init_db()
    default_host = os.environ.get("HOST") or ("0.0.0.0" if os.environ.get("PORT") else "127.0.0.1")
    default_port = int(os.environ.get("PORT") or 8765)
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default=default_host)
    parser.add_argument("--port", type=int, default=default_port)
    args = parser.parse_args()

    server = QuietThreadingHTTPServer((args.host, args.port), IsolatedRangeHandler)
    print(f"Serving {WEB_DIR} (+ Arquivos BIOS/ISO) at http://{args.host}:{args.port}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
