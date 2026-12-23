#!/usr/bin/env python3
"""Fetch real player photos from en/pt Wikipedia (with 429-safe throttling) into web/assets/players/."""

import concurrent.futures
import json
import pathlib
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEAMS_JSON = ROOT / "web" / "teams.json"
ROSTERS_JSON = ROOT / "web" / "rosters.json"
PLAYERS_DIR = ROOT / "web" / "assets" / "players"

UA = "ProClashGame/1.1 (https://localhost; dev@proclash.local)"

ABBREV_HINTS = {
    "C. Ronaldo": "Cristiano Ronaldo",
    "R. Carlos": "Roberto Carlos",
    "A. Iniesta": "Andrés Iniesta",
    "F. Cannavaro": "Fabio Cannavaro",
    "R. Marquez": "Rafael Márquez",
    "V. Persie": "Robin van Persie",
    "M. Salgado": "Míchel Salgado",
    "F. Torres": "Fernando Torres",
    "F .Torres": "Fernando Torres",
    "H. Guti": "Guti (footballer)",
    "L. Moura": "Lucas Moura",
    "E. da Silva": "Eduardo da Silva",
    "Rogerio C.": "Rogério Ceni",
    "Rogerio Ceni": "Rogério Ceni",
    "R. Angelim": "Ronaldo Angelim",
    "J. Wagner": "Jorge Wagner",
    "Z. Ibrahimovic": "Zlatan Ibrahimović",
    "R. Ferdinand": "Rio Ferdinand",
    "G. Neville": "Gary Neville",
    "P. Neville": "Phil Neville",
    "A. Cole": "Ashley Cole",
    "D. Alves": "Dani Alves",
    "Daniel Alves": "Dani Alves",
    "Julio Cesar": "Júlio César (football goalkeeper, born 1979)",
    "Ronaldinho": "Ronaldinho",
    "Kaka": "Kaká",
    "Adriano": "Adriano (footballer, born 1982)",
    "Ronaldo": "Ronaldo (Brazilian footballer)",
    "Marcelo": "Marcelo (footballer, born 1988)",
    "Alex": "Alex (footballer, born June 1982)",
    "Bruno": "Bruno (footballer, born 1984)",
    "Felipe": "Felipe (footballer, born 1984)",
    "Edu": "Edu (footballer, born 1978)",
    "Fred": "Fred (footballer, born 1983)",
    "Maicon": "Maicon (footballer, born 1981)",
    "Lucio": "Lúcio (footballer, born 1978)",
    "Juan": "Juan (footballer, born 1979)",
    "Dida": "Dida (footballer, born 1973)",
    "Deco": "Deco",
    "Pepe": "Pepe (footballer, born 1983)",
    "Nani": "Nani (footballer)",
    "V. Bommel": "Mark van Bommel",
    "Van Der Sar": "Edwin van der Sar",
    "G. Buffon": "Gianluigi Buffon",
    "Buffon": "Gianluigi Buffon",
    "Casillas": "Iker Casillas",
    "Valdes": "Víctor Valdés",
    "Puyol": "Carles Puyol",
    "Xavi": "Xavi",
    "Messi": "Lionel Messi",
    "Hernanes": "Hernanes",
    "Miranda": "Miranda (footballer, born 1984)",
    "Dentinho": "Dentinho",
    "Elias": "Elias (footballer, born 1985)",
    "Chicao": "Chicão (footballer, born 1981)",
    "Andre Santos": "André Santos",
    "Obina": "Obina",
    "Kleber": "Kléber (footballer, born 1980)",
    "Nilmar": "Nilmar",
    "Luis Fabiano": "Luís Fabiano",
    "Gilberto Silva": "Gilberto Silva",
    "Julio Baptista": "Júlio Baptista",
    "Robinho": "Robinho",
    "Tevez": "Carlos Tevez",
    "Riquelme": "Juan Román Riquelme",
    "Mascherano": "Javier Mascherano",
    "Rooney": "Wayne Rooney",
    "Gerrard": "Steven Gerrard",
    "Lampard": "Frank Lampard",
    "Beckham": "David Beckham",
    "Henry": "Thierry Henry",
    "Zidane": "Zinedine Zidane",
    "Pirlo": "Andrea Pirlo",
    "Gattuso": "Gennaro Gattuso",
    "Nesta": "Alessandro Nesta",
    "Totti": "Francesco Totti",
    "Fabregas": "Cesc Fàbregas",
    "Rosicky": "Tomáš Rosický",
    "Nasri": "Samir Nasri",
    "Walcott": "Theo Walcott",
    "Sagna": "Bacary Sagna",
    "Almunia": "Manuel Almunia",
    "Sneijder": "Wesley Sneijder",
    "Robben": "Arjen Robben",
    "Seedorf": "Clarence Seedorf",
    "Drogba": "Didier Drogba",
    "Terry": "John Terry",
    "Cech": "Petr Čech",
    "Ibrahimovic": "Zlatan Ibrahimović",
    "Romario": "Romário",
    "Edno": "Edno (footballer)",
    "Bruno Rodrigo": "Bruno Rodrigo",
    "Arouca": "Arouca (footballer)",
    "Andre Dias": "André Dias",
    "Fabio Costa": "Fábio Costa",
    "Renan": "Renan (footballer, born 1985)",
    "Gallas": "William Gallas",
    "Denilson": "Denílson (footballer, born 1988)",
    "Song": "Alex Song",
    "Toure": "Kolo Touré",
    "Abidal": "Éric Abidal",
}

FOOTBALL_KW = (
    "football", "soccer", "futebol", "futebolista", "goalkeeper", "goleiro",
    "midfielder", "defender", "striker", "forward", "winger", "zagueiro",
    "atacante", "meio-camp", "lateral", "volante", "club", "clube",
    "played for", "jogou", "seleção", "national team",
)


def norm_key(name: str) -> str:
    nfkd = unicodedata.normalize("NFKD", name.strip())
    asc = "".join(c for c in nfkd if not unicodedata.combining(c)).lower()
    return re.sub(r"[^a-z0-9]+", "-", asc).strip("-") or "player"


def fetch_with_retry(url: str, timeout: int = 12, retries: int = 2) -> bytes | None:
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < retries:
                time.sleep(1.8 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < retries:
                time.sleep(0.5)
                continue
            return None
    return None


def batch_wiki_thumbs(lang: str, titles: list[str]) -> dict[str, str]:
    out: dict[str, str] = {}
    if not titles:
        return out
    joined = "|".join(titles)
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query&prop=pageimages|extracts"
        f"&piprop=thumbnail&pithumbsize=160&exintro=1&explaintext=1&exsentences=2"
        f"&redirects=1&titles={urllib.parse.quote(joined)}&format=json"
    )
    raw = fetch_with_retry(url)
    if not raw:
        return out
    data = json.loads(raw.decode("utf-8"))
    q = data.get("query", {})
    norm_map = {x["from"]: x["to"] for x in q.get("normalized", [])}
    redir_map = {x["from"]: x["to"] for x in q.get("redirects", [])}
    by_title = {}
    for pg in q.get("pages", {}).values():
        t = pg.get("title")
        if not t or "missing" in pg:
            continue
        thumb = (pg.get("thumbnail") or {}).get("source")
        ext = (pg.get("extract") or "").lower()
        if thumb and any(k in ext for k in FOOTBALL_KW):
            by_title[t] = thumb
    for orig in titles:
        cur = redir_map.get(norm_map.get(orig, orig), norm_map.get(orig, orig))
        if cur in by_title:
            out[orig] = by_title[cur]
    return out


def search_wiki_player(name: str, team_name: str, lang: str = "en") -> str | None:
    clean = re.sub(r"\s+", " ", name.replace(".", " ")).strip()
    suffix = "futebolista" if lang == "pt" else "footballer"
    query = f"{clean} {suffix}"
    url = (
        f"https://{lang}.wikipedia.org/w/api.php?action=query&generator=search"
        f"&gsrsearch={urllib.parse.quote(query)}&gsrlimit=2"
        f"&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=160"
        f"&exintro=1&explaintext=1&exsentences=2&format=json"
    )
    raw = fetch_with_retry(url, timeout=10, retries=2)
    if not raw:
        return None
    data = json.loads(raw.decode("utf-8"))
    pages = sorted((data.get("query", {}).get("pages") or {}).values(), key=lambda p: p.get("index", 99))
    last_tok = clean.split()[-1].lower()
    for pg in pages:
        thumb = (pg.get("thumbnail") or {}).get("source")
        ext = (pg.get("extract") or "").lower()
        title_l = (pg.get("title") or "").lower()
        if any(bad in ext for bad in ("american football", "nfl", "rugby", "basketball", "baseball")):
            continue
        if thumb and (last_tok in title_l or last_tok in ext[:220]) and any(k in ext for k in FOOTBALL_KW):
            return thumb
    return None


def main():
    PLAYERS_DIR.mkdir(parents=True, exist_ok=True)
    teams = json.loads(TEAMS_JSON.read_text(encoding="utf-8"))
    team_by_id = {str(t["index"]): t for t in teams}
    rosters = json.loads(ROSTERS_JSON.read_text(encoding="utf-8"))

    key_to_info: dict[str, tuple[str, str, int]] = {}
    for tid, squad in rosters.items():
        t = team_by_id.get(tid, {})
        tname = t.get("name", "")
        team_boost = 25 if (t.get("starter") or t.get("league") in ("Série A", "Elite", "Seleção")) else 0
        for p in squad:
            k = norm_key(p["name"])
            prio = int(p.get("ovr", 70)) + (20 if p.get("starter") else 0) + team_boost
            prev = key_to_info.get(k)
            if not prev or prio > prev[2]:
                key_to_info[k] = (p["name"], tname, prio)

    todo = {}
    for k, (nm, tname, prio) in key_to_info.items():
        out_f = PLAYERS_DIR / f"{k}.jpg"
        if not out_f.exists() or out_f.stat().st_size < 400:
            todo[k] = (nm, tname, prio)

    items = sorted(todo.items(), key=lambda kv: -kv[1][2])
    print(f"Remaining missing unique keys: {len(items)}")

    thumb_urls: dict[str, str] = {}
    # Phase 1: batch exact/hint titles
    title_to_key = {}
    titles = []
    for k, (nm, _tn, _pr) in items:
        qt = ABBREV_HINTS.get(nm, nm)
        title_to_key[qt] = k
        titles.append(qt)

    for lang in ("en", "pt"):
        rem = [t for t in titles if title_to_key[t] not in thumb_urls]
        for i in range(0, len(rem), 50):
            res = batch_wiki_thumbs(lang, rem[i : i + 50])
            for t, u in res.items():
                thumb_urls[title_to_key[t]] = u
            time.sleep(0.08)
        print(f"Batch {lang}: resolved={len(thumb_urls)}")

    # Phase 2: polite search for top 700 highest-priority missing players (starters of Serie A, B, Elite, Selecoes)
    search_pool = [k for k, _ in items if k not in thumb_urls][:700]
    print(f"Searching top {len(search_pool)} priority players cleanly (3 workers)...")

    def resolve_one(k: str):
        nm, tname, _ = todo[k]
        if len(nm) < 3:
            return k, None
        time.sleep(0.08)
        u = search_wiki_player(nm, tname, "en")
        if not u:
            u = search_wiki_player(nm, tname, "pt")
        return k, u

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        for idx_done, (k, u) in enumerate(ex.map(resolve_one, search_pool), 1):
            if u:
                thumb_urls[k] = u
            if idx_done % 150 == 0:
                print(f"  Searched {idx_done}/{len(search_pool)}, URLs={len(thumb_urls)}")

    print(f"Downloading {len(thumb_urls)} thumbnails (3 workers with retry)...")
    dl_ok = 0

    def dl_one(kv):
        k, u = kv
        time.sleep(0.05)
        data = fetch_with_retry(u, timeout=12, retries=2)
        if data and len(data) > 400:
            (PLAYERS_DIR / f"{k}.jpg").write_bytes(data)
            return True
        return False

    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        for ok in ex.map(dl_one, thumb_urls.items()):
            if ok:
                dl_ok += 1

    print(f"Downloaded {dl_ok} new photos.")
    photo_hits = 0
    total = 0
    for tid, squad in rosters.items():
        for p in squad:
            total += 1
            k = norm_key(p["name"])
            out_f = PLAYERS_DIR / f"{k}.jpg"
            if out_f.exists() and out_f.stat().st_size > 400:
                p["photo"] = f"/assets/players/{k}.jpg"
                photo_hits += 1
            else:
                p["photo"] = ""
    ROSTERS_JSON.write_text(json.dumps(rosters, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Updated rosters.json: {photo_hits}/{total} player entries now have local photos.")


if __name__ == "__main__":
    main()
