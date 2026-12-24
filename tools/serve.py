#!/usr/bin/env python3
"""Local HTTP server for TabStationToo + Bomba Patch 6 launcher."""

import argparse
from collections import OrderedDict
from http import HTTPStatus
from http.client import HTTPConnection, HTTPException, HTTPSConnection
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import sys
import threading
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
    "/bomba6.iso": ARQUIVOS_DIR / "BombaPatch6.iso",
    "/psp.iso": ROOT_DIR / "PSP que quero colocar" / "GAME" / "BOMBA PATCH CANAL DO LZ E FABIO LUCAS 2026 (VENDA PROIBIDA).iso",
    "/psp-start.state": ROOT_DIR / "PSP que quero colocar" / "PPSSPP_STATE" / "quick-match.state",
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

# The emulator reads the ISO in many small byte ranges, often repeating the same sectors.
# Cache aligned 8 MiB blocks in RAM and reuse one HTTPS connection per handler thread so
# byte-range reads don't pay a fresh TLS handshake (or a round trip to R2) every time.
# Ranges larger than one block (e.g. the browser's 16 MiB OPFS download chunks) stream
# straight from R2 so they don't evict the hot blocks used by the emulator.
ISO_BLOCK_SIZE = 8 * 1024 * 1024
ISO_CACHE_MAX_BYTES = 128 * 1024 * 1024
ISO_DIRECT_LIMIT = 8 * 1024 * 1024
ISO_META_LOCK = threading.Lock()
ISO_BLOCK_CACHE: "OrderedDict[tuple[str, int], bytes]" = OrderedDict()
ISO_CACHED_BYTES = 0
ISO_META: dict[str, dict] = {}
ISO_CONN = threading.local()


def _iso_connection(url: str):
    parsed = urlparse(url)
    conn = getattr(ISO_CONN, "conn", None)
    if conn is not None and getattr(ISO_CONN, "host", None) == (parsed.hostname, parsed.port or 443):
        return conn
    if conn is not None:
        try:
            conn.close()
        except Exception:
            pass
    cls = HTTPSConnection if parsed.scheme == "https" else HTTPConnection
    conn = cls(parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80), timeout=60)
    ISO_CONN.conn = conn
    ISO_CONN.host = (parsed.hostname, parsed.port or 443)
    return conn


def _iso_upstream(url: str, rng: str | None = None, method: str = "GET"):
    """Request the upstream with a persistent connection; returns (status, headers, body)."""
    parsed = urlparse(url)
    path = parsed.path or "/"
    if parsed.query:
        path += "?" + parsed.query
    headers = {"User-Agent": "ProClash-Deploy"}
    if rng:
        headers["Range"] = rng
    for attempt in range(2):
        conn = _iso_connection(url)
        try:
            conn.request(method, path, headers=headers)
            res = conn.getresponse()
            body = res.read()
            return res.status, dict(res.getheaders()), body
        except (OSError, HTTPException) as err:
            try:
                conn.close()
            except Exception:
                pass
            ISO_CONN.conn = None
            if attempt == 1:
                raise err


def _iso_cache_get(key):
    with ISO_META_LOCK:
        val = ISO_BLOCK_CACHE.get(key)
        if val is not None:
            ISO_BLOCK_CACHE.move_to_end(key)
        return val


def _iso_cache_put(key, data: bytes):
    global ISO_CACHED_BYTES
    with ISO_META_LOCK:
        if key in ISO_BLOCK_CACHE:
            ISO_BLOCK_CACHE.move_to_end(key)
            return
        ISO_BLOCK_CACHE[key] = data
        ISO_CACHED_BYTES += len(data)
        while ISO_CACHED_BYTES > ISO_CACHE_MAX_BYTES:
            _, old = ISO_BLOCK_CACHE.popitem(last=False)
            ISO_CACHED_BYTES -= len(old)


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
        elif req_path in ("/bomba6.iso", "/psp.iso", "/psp-start.state"):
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

    def _iso_send(self, status: int, content_length=None, content_range=None, meta=None):
        self.send_response(status)
        if meta:
            self.send_header("Content-Type", meta.get("Content-Type") or "application/octet-stream")
            for key in ("ETag", "Last-Modified"):
                if meta.get(key):
                    self.send_header(key, meta[key])
        if content_range:
            self.send_header("Content-Range", content_range)
        if content_length is not None:
            self.send_header("Content-Length", str(content_length))
        elif not (100 <= status < 200 or status in (204, 304)):
            self.close_connection = True
        self.end_headers()  # also sends COOP/COEP/CORP, Accept-Ranges and Cache-Control

    def _serve_local_iso(self, path: Path, head_only: bool = False):
        if not path.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "PSP ISO not found")
            return
        size = path.stat().st_size
        rng = self.headers.get("Range")
        start, end, status = 0, size - 1, HTTPStatus.OK
        if rng:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip())
            if not match or (not match.group(1) and not match.group(2)):
                self.send_error(HTTPStatus.BAD_REQUEST, "Invalid byte range")
                return
            first, last = match.groups()
            if first:
                start = int(first)
                end = min(int(last), size - 1) if last else size - 1
            else:
                count = int(last)
                start, end = max(0, size - count), size - 1
            if start >= size or end < start:
                self.send_response(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            status = HTTPStatus.PARTIAL_CONTENT

        length = end - start + 1
        self.send_response(status)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(length))
        if status == HTTPStatus.PARTIAL_CONTENT:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.end_headers()
        if head_only:
            return
        try:
            with path.open("rb") as source:
                source.seek(start)
                remaining = length
                while remaining:
                    chunk = source.read(min(1024 * 1024, remaining))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    remaining -= len(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def _iso_meta(self, url: str):
        with ISO_META_LOCK:
            meta = ISO_META.get(url)
        if meta:
            return meta
        try:
            status, headers, _ = _iso_upstream(url, method="HEAD")
        except (OSError, HTTPException) as err:
            raise RuntimeError(f"ISO storage unreachable: {err}") from err
        if status >= 400:
            return {"status": status, "headers": headers, "size": 0}
        meta = {
            "status": status,
            "size": int(headers.get("Content-Length") or 0),
            "Content-Type": headers.get("Content-Type") or "application/octet-stream",
            "ETag": headers.get("ETag"),
            "Last-Modified": headers.get("Last-Modified"),
        }
        with ISO_META_LOCK:
            ISO_META[url] = meta
        return meta

    def _proxy_direct(self, upstream_url: str, head_only: bool = False):
        headers = {"User-Agent": "ProClash-Deploy"}
        if self.headers.get("Range"):
            headers["Range"] = self.headers["Range"]
        req = urllib.request.Request(
            upstream_url, headers=headers, method="HEAD" if head_only else "GET"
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
            self.end_headers()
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

    # Streams byte ranges from external object storage (e.g. Cloudflare R2) while keeping the
    # browser on the same origin: the emulator requires ISO URLs to answer 206 + Content-Range.
    # Small ranges are served from an aligned 8 MiB block cache, avoiding a round trip to R2
    # for every disc sector the emulator reads.
    def _proxy_range(self, upstream_url: str, head_only: bool = False):
        rng = self.headers.get("Range")
        if head_only or not rng:
            if head_only:
                try:
                    meta = self._iso_meta(upstream_url)
                except RuntimeError as err:
                    self.send_error(HTTPStatus.BAD_GATEWAY, str(err))
                    return
                if meta["status"] >= 400:
                    self._iso_send(meta["status"], meta.get("size"), meta=meta)
                    return
                size = meta["size"]
                if size and rng:
                    m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip())
                    if m:
                        a, b = m.groups()
                        start = max(0, size - int(b)) if a == "" else int(a)
                        end = size - 1 if not b else min(int(b), size - 1)
                        if start >= size or end < start:
                            self._iso_send(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE,
                                           0, f"bytes */{size}", meta)
                            return
                        self._iso_send(HTTPStatus.PARTIAL_CONTENT, end - start + 1,
                                       f"bytes {start}-{end}/{size}", meta)
                        return
                self._iso_send(HTTPStatus.OK, size if size else None, meta=meta)
                return
            self._proxy_direct(upstream_url, head_only=False)
            return

        try:
            meta = self._iso_meta(upstream_url)
        except RuntimeError as err:
            self.send_error(HTTPStatus.BAD_GATEWAY, str(err))
            return
        if meta["status"] >= 400:
            self._iso_send(meta["status"], meta.get("size"), meta=meta)
            return
        size = meta["size"]
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip())
        if not m or size <= 0:
            self._proxy_direct(upstream_url)
            return
        a, b = m.groups()
        if a == "":
            if not b:
                self._proxy_direct(upstream_url)
                return
            start, end = max(0, size - int(b)), size - 1
        else:
            start = int(a)
            end = size - 1 if not b else min(int(b), size - 1)
        if start >= size or end < start:
            self._iso_send(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE, 0, f"bytes */{size}", meta)
            return
        if end - start + 1 > ISO_DIRECT_LIMIT:
            self._proxy_direct(upstream_url)
            return

        try:
            pieces = []
            for idx in range(start // ISO_BLOCK_SIZE, end // ISO_BLOCK_SIZE + 1):
                key = (upstream_url, idx)
                block = _iso_cache_get(key)
                if block is None:
                    bs = idx * ISO_BLOCK_SIZE
                    be = min(bs + ISO_BLOCK_SIZE - 1, size - 1)
                    status, headers, body = _iso_upstream(upstream_url, f"bytes={bs}-{be}")
                    if status != HTTPStatus.PARTIAL_CONTENT:
                        self._proxy_direct(upstream_url)
                        return
                    total = re.search(r"/(\d+)$", headers.get("Content-Range") or "")
                    if total:
                        size = int(total.group(1))
                        meta = dict(meta, size=size)
                    block = body
                    _iso_cache_put(key, block)
                pieces.append(block)
        except (OSError, HTTPException) as err:
            self.send_error(HTTPStatus.BAD_GATEWAY, f"ISO storage unreachable: {err}")
            return

        offset = start % ISO_BLOCK_SIZE
        want = end - start + 1
        payload = b"".join(pieces)[offset:offset + want]
        self._iso_send(HTTPStatus.PARTIAL_CONTENT, len(payload),
                       f"bytes {start}-{end}/{size}", meta)
        if not head_only:
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def do_HEAD(self):
        parsed = urlparse(self.path)
        if parsed.path in ("/bomba6.iso", "/psp.iso", "/psp-start.state"):
            env_name = {
                "/bomba6.iso": "PROCLASH_ISO_URL",
                "/psp.iso": "PROCLASH_PSP_ISO_URL",
                "/psp-start.state": "PROCLASH_PSP_STATE_URL",
            }[parsed.path]
            ext_iso = os.environ.get(env_name, "").strip()
            if ext_iso:
                self._proxy_range(ext_iso, head_only=True)
                return
            if parsed.path in ("/psp.iso", "/psp-start.state"):
                self._serve_local_iso(VIRTUAL_FILES[parsed.path], head_only=True)
                return
            super().do_HEAD()
            return
        if parsed.path == "/bios.bin":
            ext_bios = os.environ.get("PROCLASH_BIOS_URL", "").strip()
            if ext_bios:
                self._proxy_range(ext_bios, head_only=True)
                return
            super().do_HEAD()
            return
        super().do_HEAD()

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path in ("/bomba6.iso", "/psp.iso", "/psp-start.state"):
            env_name = {
                "/bomba6.iso": "PROCLASH_ISO_URL",
                "/psp.iso": "PROCLASH_PSP_ISO_URL",
                "/psp-start.state": "PROCLASH_PSP_STATE_URL",
            }[parsed.path]
            ext_iso = os.environ.get(env_name, "").strip()
            if ext_iso:
                self._proxy_range(ext_iso)
                return
            if parsed.path in ("/psp.iso", "/psp-start.state"):
                self._serve_local_iso(VIRTUAL_FILES[parsed.path])
                return
            super().do_GET()
            return
        if parsed.path == "/bios.bin":
            ext_bios = os.environ.get("PROCLASH_BIOS_URL", "").strip()
            if ext_bios:
                self._proxy_range(ext_bios)
                return
            super().do_GET()
            return
        if parsed.path == "/api/psp-config":
            has_state = bool(os.environ.get("PROCLASH_PSP_STATE_URL", "").strip()) or VIRTUAL_FILES["/psp-start.state"].is_file()
            self._send_json(HTTPStatus.OK, {"has_start_state": has_state})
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
    print(f"Serving {WEB_DIR} (+ PSP/PS2 R2 endpoints) at http://{args.host}:{args.port}/", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
