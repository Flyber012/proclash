#!/usr/bin/env python3
"""Download authentic team flags and club crests from the internet into web/assets/crests/."""

from concurrent.futures import ThreadPoolExecutor, as_completed
import difflib
import io
import json
from pathlib import Path
import time
import unicodedata

from PIL import Image
import requests

ROOT = Path(__file__).resolve().parent.parent
TEAMS_JSON = ROOT / "web" / "teams.json"
CRESTS_DIR = ROOT / "web" / "assets" / "crests"

WIKI_HEADERS = {
    "User-Agent": "ProClashApp/1.0 (https://localhost; dev@localhost)",
    "Accept": "application/json,image/png,image/webp,image/jpeg,*/*",
}
ESPN_HEADERS = {
    "Accept": "application/json,*/*",
}

COUNTRY_ISO2 = {
    "Rep. Ireland": "ie", "Italia": "it", "Inglaterra": "gb-eng", "Wales": "gb-wls",
    "Ucrania": "ua", "Austria": "at", "Holanda": "nl", "Grecia": "gr",
    "Irlanda do Norte": "gb-nir", "Croatia": "hr", "Suiça": "ch", "Suecia": "se",
    "Esccia": "gb-sct", "Espanha": "es", "Slovakia": "sk", "Slovenia": "si",
    "Serbia & Montenegro": "rs", "Czech Republic": "cz", "Dinamarca": "dk",
    "Alemanha": "de", "Turkia": "tr", "Noruega": "no", "Hungria": "hu",
    "Finlandia": "fi", "Frana": "fr", "Bulgaria": "bg", "Belgica": "be",
    "Polonha": "pl", "Portugal": "pt", "Latvia": "lv", "Romania": "ro",
    "Russia": "ru", "Angola": "ao", "Ghana": "gh", "Camares": "cm",
    "Costa do Marfim": "ci", "Tunisia": "tn", "Togo": "tg", "Nigeria": "ng",
    "Africa do Sul": "za", "Estados Unidos": "us", "Costa Rica": "cr",
    "Mexico": "mx", "Trinidad & Tobago": "tt", "Argentina": "ar", "Uruguay": "uy",
    "Ecuador": "ec", "Colombia": "co", "Chile": "cl", "Paraguay": "py",
    "Brasil": "br", "Peru": "pe", "Iran": "ir", "Korea": "kr",
    "Arabia Saudita": "sa", "Japo": "jp", "Australia": "au", "Israel": "il",
    "Estonia": "ee", "Bosnia & Herzigova": "ba", "Guatamala": "gt", "Jamaica": "jm",
    "Panama": "pa", "Honduras": "hn", "Venezuela": "ve", "Bolivia": "bo",
    "Iraq": "iq", "Uzbekistan": "uz", "North Korea": "kp", "Kuwait": "kw",
    "China": "cn", "Bahrain": "bh", "UAE": "ae", "Jordan": "jo",
    "Classic Italy": "it", "Classic England": "gb-eng", "Classic Holland": "nl",
    "Classic Germany": "de", "Classic France": "fr", "Classic Argentina": "ar",
    "Selecao Sub - 20": "br", "Seleo Feminina": "br",
}

ESPN_LEAGUES = [
    "bra.1", "bra.2", "bra.3", "bra.copa_do_brasil",
    "eng.1", "eng.2", "eng.3",
    "ger.1", "ger.2", "ger.3",
    "ita.1", "ita.2", "ita.3",
    "esp.1", "esp.2",
    "fra.1", "fra.2",
    "por.1", "ned.1", "ned.2", "tur.1", "sco.1", "gre.1", "arg.1", "uru.1", "ukr.1",
    "uefa.champions", "uefa.europa", "conmebol.libertadores",
]

# Explicit matching aliases when Bomba Patch 6 spelling differs from ESPN / Wikipedia
ALIASES = {
    "Wigan Atl.": ["wigan athletic"],
    "West Bromich Albion": ["west bromwich albion"],
    "Tottenham H.": ["tottenham hotspur"],
    "Bolton W.": ["bolton wanderers"],
    "Middelsbrough": ["middlesbrough"],
    "Atletico MG": ["atletico mineiro", "atletico-mg", "clube atletico mineiro"],
    "Atletico PR": ["athletico paranaense", "athletico-pr", "atletico paranaense"],
    "Goias": ["goias"],
    "Gremio": ["gremio"],
    "Sao Paulo": ["sao paulo"],
    "Portuguesa": ["portuguesa", "portuguesa-sp"],
    "Nautico": ["nautico"],
    "Vitoria": ["vitoria"],
    "Vasco": ["vasco da gama"],
    "Sport Recife": ["sport recife", "sport"],
    "1FC Kaiserlautern": ["1. fc kaiserslautern", "kaiserslautern"],
    "FC Nurnberg": ["1. fc nurnberg", "nurnberg"],
    "Schalke 04": ["fc schalke 04", "schalke 04"],
    "Hannover": ["hannover 96"],
    "Hamburg SV": ["hamburger sv", "hamburg"],
    "Hertha Berlin": ["hertha berlin", "hertha bsc"],
    "B. Monchen": ["borussia monchengladbach"],
    "Mainz": ["mainz", "1. fsv mainz 05"],
    "Inter Milan": ["inter", "internazionale", "inter milan"],
    "A C Milan": ["ac milan"],
    "Chievo": ["chievo verona", "chievoverona"],
    "Treviso": ["treviso fbc 1993"],
    "Messina": ["acr messina", "fc messina"],
    "AS Roma": ["as roma", "roma"],
    "Lyon": ["lyon", "olympique lyonnais"],
    "Porto": ["fc porto", "porto"],
    "Besikta": ["besiktas"],
    "PSV": ["psv eindhoven", "psv"],
    "RBC": ["rbc roosendaal"],
    "Sportin": ["sporting cp", "sporting lisbon"],
    "Celtic": ["celtic"],
    "Paris St Germain": ["paris saint-germain"],
    "AC Monaco": ["as monaco", "monaco"],
    "Dynamo Kiev": ["dynamo kyiv", "fc dynamo kyiv"],
    "Olympiakos": ["olympiacos"],
    "Oly.Marseille": ["marseille", "olympique marseille"],
    "Fenerbache": ["fenerbahce"],
    "Alaves": ["alaves", "deportivo alaves"],
    "Cadiz": ["cadiz"],
    "Villareal": ["villarreal"],
    "Deportivo La Coruna": ["deportivo la coruna"],
    "Malaga": ["malaga"],
    "Parana Clube": ["parana", "parana clube"],
    "Sao Caetano": ["sao caetano", "ad sao caetano"],
    "Avai": ["avai"],
    "Velez": ["velez sarsfield"],
    "Racing": ["racing club"],
    "America de Natal": ["america-rn", "america de natal", "america futebol clube (rn)"],
    "Volta Redonda": ["volta redonda"],
    "Ipatinga": ["ipatinga", "ipatinga futebol clube"],
    "Gama": ["gama", "sociedade esportiva do gama"],
    "Cabofriense": ["cabofriense", "associacao desportiva cabofriense"],
    "Santa Cruz": ["santa cruz"],
    "Paysandu": ["paysandu"],
    "Fortaleza": ["fortaleza"],
    "Bahia": ["bahia"],
    "Ponte Preta": ["ponte preta"],
    "Juventude": ["juventude"],
    "Nacional": ["nacional", "club nacional de football"],
}

WIKI_TITLES = {
    "RBC": ("en", "RBC Roosendaal"),
    "Treviso": ("en", "Treviso FBC 1993"),
    "Messina": ("en", "ACR Messina"),
    "Dynamo Kiev": ("en", "FC Dynamo Kyiv"),
    "Cabofriense": ("pt", "Associação Desportiva Cabofriense"),
    "Gama": ("pt", "Sociedade Esportiva do Gama"),
    "Ipatinga": ("pt", "Ipatinga Futebol Clube"),
    "America de Natal": ("pt", "América Futebol Clube (Rio Grande do Norte)"),
    "Portuguesa": ("pt", "Associação Portuguesa de Desportos"),
    "Sao Caetano": ("pt", "Associação Desportiva São Caetano"),
    "Parana Clube": ("pt", "Paraná Clube"),
    "Nike": ("en", "Nike, Inc."),
    "Adidas": ("en", "Adidas"),
}


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


import re


def save_png(content: bytes, dest: Path) -> bool:
    try:
        im = Image.open(io.BytesIO(content)).convert("RGBA")
        im.thumbnail((160, 160), Image.Resampling.LANCZOS)
        dest.parent.mkdir(parents=True, exist_ok=True)
        im.save(dest, format="PNG", optimize=True)
        return True
    except Exception:
        return False


def build_espn_index() -> dict[str, str]:
    index: dict[str, str] = {}
    for lg in ESPN_LEAGUES:
        try:
            r = requests.get(
                f"https://site.api.espn.com/apis/site/v2/sports/soccer/{lg}/teams?limit=200",
                headers=ESPN_HEADERS,
                timeout=12,
            )
            if r.status_code != 200:
                continue
            teams = (((r.json().get("sports") or [{}])[0].get("leagues") or [{}])[0].get("teams") or [])
            for item in teams:
                t = item.get("team") or {}
                logos = t.get("logos") or []
                href = logos[0].get("href") if logos else ""
                if not href:
                    continue
                for key in (t.get("displayName"), t.get("shortDisplayName"), t.get("name"), t.get("location")):
                    if key:
                        nk = norm(key)
                        if nk and nk not in index:
                            index[nk] = href
        except Exception:
            pass
    return index


def find_espn_url(name: str, espn_idx: dict[str, str]) -> str | None:
    candidates = ALIASES.get(name, []) + [name]
    for c in candidates:
        nc = norm(c)
        if nc in espn_idx:
            return espn_idx[nc]
    # Fuzzy match fallback only on high confidence
    all_keys = list(espn_idx.keys())
    for c in candidates:
        nc = norm(c)
        matches = difflib.get_close_matches(nc, all_keys, n=1, cutoff=0.86)
        if matches:
            return espn_idx[matches[0]]
    return None


def download_url(url: str, dest: Path) -> bool:
    try:
        hdrs = WIKI_HEADERS if "wiki" in url else ESPN_HEADERS
        r = requests.get(url, headers=hdrs, timeout=12)
        if r.status_code == 200 and save_png(r.content, dest):
            return True
    except Exception:
        pass
    return False


def fetch_wiki(title: str, lang: str, dest: Path) -> bool:
    try:
        r = requests.get(
            f"https://{lang}.wikipedia.org/w/api.php",
            params={"action": "query", "titles": title, "prop": "pageimages", "pithumbsize": 180, "redirects": 1, "format": "json"},
            headers=WIKI_HEADERS,
            timeout=12,
        )
        if r.status_code == 200:
            pages = (r.json().get("query") or {}).get("pages") or {}
            for page in pages.values():
                src = (page.get("thumbnail") or {}).get("source")
                if src:
                    time.sleep(0.25)
                    if download_url(src, dest):
                        return True
    except Exception:
        pass
    return False


def main():
    CRESTS_DIR.mkdir(parents=True, exist_ok=True)
    teams = json.loads(TEAMS_JSON.read_text(encoding="utf-8"))

    missing_initial = [t for t in teams if not (CRESTS_DIR / f"{t['index']}.png").exists()]
    print(f"Already cached: {len(teams) - len(missing_initial)}/{len(teams)}")
    if not missing_initial:
        return

    print("Fetching ESPN soccer league team indexes...")
    espn_idx = build_espn_index()
    print(f"ESPN indexed {len(espn_idx)} team aliases.")

    jobs: list[tuple[dict, str]] = []
    wiki_todo: list[dict] = []

    for t in missing_initial:
        name = t["name"]
        if name in COUNTRY_ISO2:
            jobs.append((t, f"https://flagcdn.com/w160/{COUNTRY_ISO2[name]}.png"))
        else:
            url = find_espn_url(name, espn_idx)
            if url:
                jobs.append((t, url))
            else:
                wiki_todo.append(t)

    ok = len(teams) - len(missing_initial)
    still_missing = []

    with ThreadPoolExecutor(max_workers=10) as pool:
        futs = {pool.submit(download_url, url, CRESTS_DIR / f"{t['index']}.png"): t for t, url in jobs}
        for fut in as_completed(futs):
            t = futs[fut]
            if fut.result():
                ok += 1
            else:
                wiki_todo.append(t)

    for t in wiki_todo:
        dest = CRESTS_DIR / f"{t['index']}.png"
        name = t["name"]
        done = False
        if name in WIKI_TITLES:
            lang, title = WIKI_TITLES[name]
            done = fetch_wiki(title, lang, dest)
            time.sleep(0.35)
        if not done:
            for lang in ("pt", "en"):
                done = fetch_wiki(name, lang, dest)
                time.sleep(0.35)
                if done:
                    break
        if done:
            ok += 1
        else:
            still_missing.append((t["index"], name))

    print(f"Total crests available: {ok}/{len(teams)}")
    if still_missing:
        print("Still missing:", still_missing)


if __name__ == "__main__":
    main()
