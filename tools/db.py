#!/usr/bin/env python3
"""SQLite database layer for ProClash accounts, starter teams, unlocks, PIX deposits, and match wagers."""

from datetime import datetime, timezone
import hashlib
import hmac
import json
from pathlib import Path
import re
import secrets
import sqlite3
import threading

from pix import build_pix_brcode, render_qr_data_url

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
DB_PATH = DATA_DIR / "proclash.db"
TEAMS_JSON = ROOT / "web" / "teams.json"

WELCOME_BONUS_CENTS = 50000  # R$ 500,00
MIN_BET_CENTS = 1000         # R$ 10,00
MIN_PIX_CENTS = 500          # R$ 5,00
MAX_PIX_CENTS = 1000000      # R$ 10.000,00
REROLL_COST_CENTS = 500      # R$ 5,00 after 3 free rerolls

_DB_LOCK = threading.RLock()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _conn() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA journal_mode=WAL")
    c.execute("PRAGMA foreign_keys=ON")
    return c


def init_db() -> None:
    with _DB_LOCK, _conn() as c:
        c.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                cpf TEXT NOT NULL UNIQUE,
                phone TEXT NOT NULL DEFAULT '',
                password_hash TEXT NOT NULL,
                balance_cents INTEGER NOT NULL DEFAULT 50000,
                starter_team_index INTEGER,
                main_team_index INTEGER,
                wins INTEGER NOT NULL DEFAULT 0,
                draws INTEGER NOT NULL DEFAULT 0,
                losses INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS unlocked_teams (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                team_index INTEGER NOT NULL,
                unlocked_via TEXT NOT NULL,
                price_paid_cents INTEGER NOT NULL DEFAULT 0,
                unlocked_at TEXT NOT NULL,
                PRIMARY KEY (user_id, team_index)
            );

            CREATE TABLE IF NOT EXISTS pix_deposits (
                txid TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                amount_cents INTEGER NOT NULL,
                brcode TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                paid_at TEXT
            );

            CREATE TABLE IF NOT EXISTS matches (
                id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                mode TEXT NOT NULL,
                player_team_index INTEGER NOT NULL,
                cpu_team_index INTEGER NOT NULL,
                difficulty INTEGER NOT NULL,
                bet_cents INTEGER NOT NULL,
                payout_cents INTEGER NOT NULL DEFAULT 0,
                outcome TEXT,
                home_goals INTEGER NOT NULL DEFAULT 0,
                away_goals INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                settled_at TEXT
            );
            """
        )
        cols = {r["name"] for r in c.execute("PRAGMA table_info(users)").fetchall()}
        if "main_team_index" not in cols:
            c.execute("ALTER TABLE users ADD COLUMN main_team_index INTEGER")


def _hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return f"{salt}:{dk}"


def _verify_password(password: str, stored: str) -> bool:
    if ":" not in stored:
        return False
    salt, expected = stored.split(":", 1)
    actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return hmac.compare_digest(actual, expected)


def clean_cpf(raw: str) -> str:
    return re.sub(r"\D+", "", raw or "")


def is_valid_cpf(cpf: str) -> bool:
    if len(cpf) != 11 or cpf == cpf[0] * 11:
        return False
    for size in (9, 10):
        total = sum(int(cpf[i]) * (size + 1 - i) for i in range(size))
        digit = ((total * 10) % 11) % 10
        if digit != int(cpf[size]):
            return False
    return True


def _teams_map() -> dict[int, dict]:
    teams = json.loads(TEAMS_JSON.read_text(encoding="utf-8"))
    return {int(t["index"]): t for t in teams}


def _user_payload(c: sqlite3.Connection, user_row: sqlite3.Row) -> dict:
    uid = int(user_row["id"])
    rows = c.execute("SELECT team_index FROM unlocked_teams WHERE user_id = ? ORDER BY team_index", (uid,)).fetchall()
    unlocked = [int(r["team_index"]) for r in rows]
    cpf = user_row["cpf"]
    masked_cpf = f"{cpf[:3]}.{cpf[3:6]}.{cpf[6:9]}-{cpf[9:]}" if len(cpf) == 11 else cpf

    agg = c.execute(
        """
        SELECT
            COALESCE(SUM(home_goals), 0) AS gf,
            COALESCE(SUM(away_goals), 0) AS ga,
            COALESCE(SUM(bet_cents), 0) AS wagered,
            COALESCE(SUM(payout_cents), 0) AS payout
        FROM matches
        WHERE user_id = ? AND status = 'settled'
        """,
        (uid,),
    ).fetchone()

    recent_rows = c.execute(
        """
        SELECT id, mode, player_team_index, cpu_team_index, bet_cents, payout_cents, outcome, home_goals, away_goals, settled_at
        FROM matches
        WHERE user_id = ? AND status = 'settled'
        ORDER BY settled_at DESC, rowid DESC
        LIMIT 8
        """,
        (uid,),
    ).fetchall()

    team_rows = c.execute(
        """
        SELECT
            player_team_index,
            SUM(CASE WHEN outcome = 'win' THEN 1 ELSE 0 END) AS wins,
            SUM(CASE WHEN outcome = 'draw' THEN 1 ELSE 0 END) AS draws,
            SUM(CASE WHEN outcome IN ('loss', 'aborted') THEN 1 ELSE 0 END) AS losses,
            COALESCE(SUM(home_goals), 0) AS gf,
            COALESCE(SUM(away_goals), 0) AS ga
        FROM matches
        WHERE user_id = ? AND status = 'settled'
        GROUP BY player_team_index
        """,
        (uid,),
    ).fetchall()

    team_records = {
        str(r["player_team_index"]): {
            "wins": int(r["wins"] or 0),
            "draws": int(r["draws"] or 0),
            "losses": int(r["losses"] or 0),
            "goals_for": int(r["gf"] or 0),
            "goals_against": int(r["ga"] or 0),
        }
        for r in team_rows
    }

    main_idx = user_row["main_team_index"]
    if main_idx is None:
        main_idx = user_row["starter_team_index"]

    wagered = int(agg["wagered"] or 0) if agg else 0
    payout = int(agg["payout"] or 0) if agg else 0

    return {
        "id": uid,
        "name": user_row["name"],
        "email": user_row["email"],
        "cpf": masked_cpf,
        "phone": user_row["phone"],
        "balance_cents": int(user_row["balance_cents"]),
        "starter_team_index": user_row["starter_team_index"],
        "main_team_index": main_idx,
        "unlocked_teams": unlocked,
        "stats": {
            "wins": int(user_row["wins"]),
            "draws": int(user_row["draws"]),
            "losses": int(user_row["losses"]),
            "goals_for": int(agg["gf"] or 0) if agg else 0,
            "goals_against": int(agg["ga"] or 0) if agg else 0,
            "total_wagered_cents": wagered,
            "total_payout_cents": payout,
            "net_profit_cents": payout - wagered,
            "team_records": team_records,
            "recent_matches": [
                {
                    "id": r["id"],
                    "mode": r["mode"],
                    "player_team_index": int(r["player_team_index"]),
                    "cpu_team_index": int(r["cpu_team_index"]),
                    "bet_cents": int(r["bet_cents"]),
                    "payout_cents": int(r["payout_cents"]),
                    "outcome": r["outcome"],
                    "home_goals": int(r["home_goals"]),
                    "away_goals": int(r["away_goals"]),
                    "settled_at": r["settled_at"],
                }
                for r in recent_rows
            ],
        },
    }


def register_user(name: str, email: str, cpf_raw: str, phone: str, password: str) -> tuple[dict, str]:
    name = (name or "").strip()
    email = (email or "").strip().lower()
    cpf = clean_cpf(cpf_raw)
    phone = re.sub(r"\D+", "", phone or "")[:15]

    if len(name) < 2:
        raise ValueError("Informe seu nome completo.")
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise ValueError("E-mail inválido.")
    if not is_valid_cpf(cpf):
        raise ValueError("CPF inválido. Verifique os 11 dígitos.")
    if len(password or "") < 4:
        raise ValueError("A senha deve ter pelo menos 4 caracteres.")

    pw_hash = _hash_password(password)
    now = _now_iso()
    token = secrets.token_urlsafe(32)

    with _DB_LOCK, _conn() as c:
        existing = c.execute("SELECT id, email, cpf FROM users WHERE email = ? OR cpf = ?", (email, cpf)).fetchone()
        if existing:
            if existing["email"] == email:
                raise ValueError("Este e-mail já está cadastrado.")
            raise ValueError("Este CPF já está cadastrado.")

        cur = c.execute(
            """
            INSERT INTO users (name, email, cpf, phone, password_hash, balance_cents, starter_team_index, created_at)
            VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
            """,
            (name, email, cpf, phone, pw_hash, WELCOME_BONUS_CENTS, now),
        )
        uid = int(cur.lastrowid)
        c.execute("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)", (token, uid, now))
        row = c.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
        return _user_payload(c, row), token


def login_user(identifier: str, password: str) -> tuple[dict, str]:
    ident = (identifier or "").strip()
    ident_cpf = clean_cpf(ident)
    ident_email = ident.lower()

    with _DB_LOCK, _conn() as c:
        if len(ident_cpf) == 11 and "@" not in ident:
            row = c.execute("SELECT * FROM users WHERE cpf = ?", (ident_cpf,)).fetchone()
        else:
            row = c.execute("SELECT * FROM users WHERE email = ?", (ident_email,)).fetchone()

        if not row or not _verify_password(password or "", row["password_hash"]):
            raise ValueError("E-mail/CPF ou senha incorretos.")

        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)", (token, int(row["id"]), _now_iso()))
        return _user_payload(c, row), token


def logout_token(token: str) -> None:
    if not token:
        return
    with _DB_LOCK, _conn() as c:
        c.execute("DELETE FROM sessions WHERE token = ?", (token,))


def get_user_by_token(token: str) -> dict | None:
    if not token:
        return None
    with _DB_LOCK, _conn() as c:
        row = c.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?",
            (token,),
        ).fetchone()
        if not row:
            return None
        return _user_payload(c, row)


def choose_starter_team(user_id: int, team_index: int) -> dict:
    teams = _teams_map()
    team = teams.get(int(team_index))
    if not team or not team.get("starter"):
        raise ValueError("Escolha um dos times iniciais da Série B disponíveis.")

    with _DB_LOCK, _conn() as c:
        row = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise ValueError("Usuário não encontrado.")
        if row["starter_team_index"] is not None:
            raise ValueError("Você já escolheu seu time inicial.")

        c.execute("UPDATE users SET starter_team_index = ?, main_team_index = ? WHERE id = ?", (int(team_index), int(team_index), user_id))
        c.execute(
            """
            INSERT OR IGNORE INTO unlocked_teams (user_id, team_index, unlocked_via, price_paid_cents, unlocked_at)
            VALUES (?, ?, 'starter', 0, ?)
            """,
            (user_id, int(team_index), _now_iso()),
        )
        updated = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _user_payload(c, updated)


def select_main_team(user_id: int, team_index: int) -> dict:
    with _DB_LOCK, _conn() as c:
        owned = c.execute(
            "SELECT 1 FROM unlocked_teams WHERE user_id = ? AND team_index = ?",
            (user_id, int(team_index)),
        ).fetchone()
        if not owned:
            raise ValueError("Você precisa desbloquear esse time antes de defini-lo como principal.")
        c.execute("UPDATE users SET main_team_index = ? WHERE id = ?", (int(team_index), user_id))
        updated = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _user_payload(c, updated)


def unlock_team(user_id: int, team_index: int) -> dict:
    teams = _teams_map()
    team = teams.get(int(team_index))
    if not team:
        raise ValueError("Time inválido.")
    price = int(team.get("price_cents") or 0)

    with _DB_LOCK, _conn() as c:
        row = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise ValueError("Usuário não encontrado.")
        if row["starter_team_index"] is None:
            raise ValueError("Escolha primeiro seu time inicial da Série B.")
        owned = c.execute(
            "SELECT 1 FROM unlocked_teams WHERE user_id = ? AND team_index = ?",
            (user_id, int(team_index)),
        ).fetchone()
        if owned:
            return _user_payload(c, row)

        bal = int(row["balance_cents"])
        if bal < price:
            missing_fmt = f"{(price - bal) / 100:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
            raise ValueError(f"Saldo insuficiente! Faltam R$ {missing_fmt}.")

        c.execute("UPDATE users SET balance_cents = balance_cents - ?, main_team_index = ? WHERE id = ?", (price, int(team_index), user_id))
        c.execute(
            """
            INSERT INTO unlocked_teams (user_id, team_index, unlocked_via, price_paid_cents, unlocked_at)
            VALUES (?, ?, 'purchase', ?, ?)
            """,
            (user_id, int(team_index), price, _now_iso()),
        )
        updated = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _user_payload(c, updated)


def charge_reroll(user_id: int) -> dict:
    with _DB_LOCK, _conn() as c:
        row = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise ValueError("Usuário não encontrado.")
        bal = int(row["balance_cents"])
        if bal < REROLL_COST_CENTS:
            raise ValueError("Saldo insuficiente para novo sorteio (R$ 5,00).")
        c.execute("UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?", (REROLL_COST_CENTS, user_id))
        updated = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return {"cost_cents": REROLL_COST_CENTS, "user": _user_payload(c, updated)}


def create_pix_deposit(user_id: int, amount_cents: int) -> dict:
    amt = int(amount_cents)
    if amt < MIN_PIX_CENTS or amt > MAX_PIX_CENTS:
        raise ValueError("Valor do PIX deve ser entre R$ 5,00 e R$ 10.000,00.")

    txid = "PC" + secrets.token_hex(8).upper()
    brcode = build_pix_brcode(amt, txid)
    qr_url = render_qr_data_url(brcode)
    now = _now_iso()

    with _DB_LOCK, _conn() as c:
        c.execute(
            "INSERT INTO pix_deposits (txid, user_id, amount_cents, brcode, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)",
            (txid, user_id, amt, brcode, now),
        )
    return {
        "txid": txid,
        "amount_cents": amt,
        "brcode": brcode,
        "qr_data_url": qr_url,
        "status": "pending",
    }


def confirm_pix_deposit(user_id: int, txid: str) -> dict:
    with _DB_LOCK, _conn() as c:
        dep = c.execute("SELECT * FROM pix_deposits WHERE txid = ? AND user_id = ?", (txid, user_id)).fetchone()
        if not dep:
            raise ValueError("Cobrança PIX não encontrada.")
        if dep["status"] == "paid":
            row = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return {"deposit_status": "paid", "user": _user_payload(c, row)}

        c.execute("UPDATE pix_deposits SET status = 'paid', paid_at = ? WHERE txid = ?", (_now_iso(), txid))
        c.execute("UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?", (int(dep["amount_cents"]), user_id))
        row = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return {"deposit_status": "paid", "user": _user_payload(c, row)}


def start_match_wager(user_id: int, mode: str, player_idx: int, cpu_idx: int, difficulty: int, bet_cents: int) -> dict:
    bet = int(bet_cents)
    if bet < MIN_BET_CENTS:
        raise ValueError("Aposta mínima por partida é R$ 10,00.")
    if mode not in ("normal", "pk"):
        raise ValueError("Modo inválido.")

    with _DB_LOCK, _conn() as c:
        row = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise ValueError("Usuário não encontrado.")
        if row["starter_team_index"] is None:
            raise ValueError("Escolha seu time inicial antes de jogar.")
        owned = c.execute(
            "SELECT 1 FROM unlocked_teams WHERE user_id = ? AND team_index = ?",
            (user_id, int(player_idx)),
        ).fetchone()
        if not owned:
            raise ValueError("Este time está bloqueado. Desbloqueie-o com seu saldo primeiro!")

        bal = int(row["balance_cents"])
        if bal < bet:
            raise ValueError("Saldo insuficiente para essa aposta. Adicione saldo via PIX ou reduza o valor.")

        match_id = "M" + secrets.token_hex(8).upper()
        c.execute("UPDATE users SET balance_cents = balance_cents - ? WHERE id = ?", (bet, user_id))
        c.execute(
            """
            INSERT INTO matches (id, user_id, mode, player_team_index, cpu_team_index, difficulty, bet_cents, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)
            """,
            (match_id, user_id, mode, int(player_idx), int(cpu_idx), int(difficulty), bet, _now_iso()),
        )
        updated = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return {"match_id": match_id, "bet_cents": bet, "user": _user_payload(c, updated)}


def finish_match_wager(user_id: int, match_id: str, outcome: str, home_goals: int, away_goals: int) -> dict:
    if outcome not in ("win", "draw", "loss", "aborted"):
        raise ValueError("Resultado inválido.")

    with _DB_LOCK, _conn() as c:
        m = c.execute("SELECT * FROM matches WHERE id = ? AND user_id = ?", (match_id, user_id)).fetchone()
        if not m:
            raise ValueError("Partida não encontrada.")
        if m["status"] == "settled":
            row = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return {"payout_cents": int(m["payout_cents"]), "user": _user_payload(c, row)}

        bet = int(m["bet_cents"])
        if outcome == "win":
            payout = bet * 2
            stat_col = "wins"
        elif outcome == "draw":
            payout = bet
            stat_col = "draws"
        else:
            payout = 0
            stat_col = "losses"

        if payout > 0:
            c.execute(f"UPDATE users SET balance_cents = balance_cents + ?, {stat_col} = {stat_col} + 1 WHERE id = ?", (payout, user_id))
        elif outcome == "loss":
            c.execute("UPDATE users SET losses = losses + 1 WHERE id = ?", (user_id,))

        c.execute(
            """
            UPDATE matches
            SET status = 'settled', outcome = ?, payout_cents = ?, home_goals = ?, away_goals = ?, settled_at = ?
            WHERE id = ?
            """,
            (outcome, payout, int(home_goals), int(away_goals), _now_iso(), match_id),
        )
        updated = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return {"payout_cents": payout, "bet_cents": bet, "outcome": outcome, "user": _user_payload(c, updated)}


def refund_match_wager(user_id: int, match_id: str) -> dict:
    with _DB_LOCK, _conn() as c:
        m = c.execute("SELECT * FROM matches WHERE id = ? AND user_id = ?", (match_id, user_id)).fetchone()
        if not m:
            raise ValueError("Partida não encontrada.")
        if m["status"] != "active":
            row = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return {"refunded_cents": 0, "user": _user_payload(c, row)}

        bet = int(m["bet_cents"])
        c.execute("UPDATE users SET balance_cents = balance_cents + ? WHERE id = ?", (bet, user_id))
        c.execute(
            """
            UPDATE matches
            SET status = 'refunded', outcome = 'refunded', payout_cents = ?, settled_at = ?
            WHERE id = ?
            """,
            (bet, _now_iso(), match_id),
        )
        updated = c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return {"refunded_cents": bet, "user": _user_payload(c, updated)}
