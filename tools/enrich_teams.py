#!/usr/bin/env python3
"""Enrich web/teams.json with crest paths, Série B starter flags, leagues, and ProClash unlock prices."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEAMS_JSON = ROOT / "web" / "teams.json"
CRESTS_DIR = ROOT / "web" / "assets" / "crests"

# Weakest Brazilian Série B / regional clubs available for new accounts to pick for free
SERIE_B_STARTERS = {
    200: ("Série B", 12000),  # Cabofriense
    198: ("Série B", 12000),  # Volta Redonda
    196: ("Série B", 15000),  # America de Natal
    195: ("Série B", 15000),  # Ipatinga
    185: ("Série B", 16000),  # Gama
    199: ("Série B", 18000),  # Santa Cruz
    90:  ("Série B", 18000),  # Portuguesa
    188: ("Série B", 18000),  # Avai
    193: ("Série B", 20000),  # Paysandu
    186: ("Série B", 20000),  # Sao Caetano
    184: ("Série B", 22000),  # Ponte Preta
    99:  ("Série B", 22000),  # Nautico
}

# Other Brazilian Série B / C clubs
SERIE_B_MORE = {
    192: ("Série B", 25000),  # Fortaleza
    197: ("Série B", 28000),  # Bahia
    201: ("Série B", 25000),  # Juventude
    180: ("Série B", 24000),  # Parana Clube
}

ELITE_CLUBS = {
    64: 220000,   # Arsenal
    71: 240000,   # Chelsea
    80: 150000,   # Manchester City
    81: 250000,   # Manchester United
    83: 220000,   # Liverpool
    73: 130000,   # Tottenham
    85: 90000,    # Botafogo
    86: 110000,   # Atletico MG
    87: 115000,   # Cruzeiro
    89: 150000,   # Flamengo
    93: 110000,   # Gremio
    94: 115000,   # Internacional
    95: 135000,   # Palmeiras
    98: 120000,   # Santos
    100: 100000,  # Vasco
    101: 145000,  # Sao Paulo
    102: 110000,  # Fluminense
    103: 135000,  # Corinthians
    114: 230000,  # Bayern Munich
    119: 150000,  # Borussia Dortmund
    123: 230000,  # Inter Milan
    134: 240000,  # AC Milan
    136: 220000,  # Juventus
    141: 150000,  # AS Roma
    142: 140000,  # Lyon
    143: 120000,  # Porto
    144: 115000,  # Benfica
    149: 120000,  # Ajax
    151: 170000,  # Paris St Germain
    161: 160000,  # Atletico Madrid
    166: 130000,  # Sevilla
    169: 280000,  # FC Barcelona
    170: 135000,  # Valencia
    179: 300000,  # Real Madrid
    182: 120000,  # River Plate
    191: 125000,  # Boca Juniors
}

TOP_SELECOES = {
    1: 240000,   # Italia
    2: 230000,   # Inglaterra
    6: 210000,   # Holanda
    13: 240000,  # Espanha
    19: 250000,  # Alemanha
    24: 250000,  # Frana
    28: 220000,  # Portugal
    44: 260000,  # Argentina
    50: 320000,  # Brasil
}


def compute_team_meta(t: dict) -> dict:
    idx = int(t["index"])
    cat = t["category"]
    crest_path = CRESTS_DIR / f"{idx}.png"
    t["crest"] = f"/assets/crests/{idx}.png" if crest_path.exists() else ""

    if idx in SERIE_B_STARTERS:
        league, price = SERIE_B_STARTERS[idx]
        t["starter"] = True
        t["league"] = league
        t["price_cents"] = price
    elif idx in SERIE_B_MORE:
        league, price = SERIE_B_MORE[idx]
        t["starter"] = False
        t["league"] = league
        t["price_cents"] = price
    elif cat == "Clássicos":
        t["starter"] = False
        t["league"] = "Lendas"
        t["price_cents"] = 450000
    elif cat == "Seleções":
        t["starter"] = False
        t["league"] = "Seleção"
        if idx in TOP_SELECOES:
            t["price_cents"] = TOP_SELECOES[idx]
        elif idx >= 202:
            t["price_cents"] = 45000
        else:
            t["price_cents"] = 90000
    else:
        t["starter"] = False
        if idx in ELITE_CLUBS:
            t["price_cents"] = ELITE_CLUBS[idx]
            t["league"] = "Série A" if 84 <= idx <= 103 else "Elite"
        elif 84 <= idx <= 103:
            t["league"] = "Série A"
            t["price_cents"] = 70000
        elif idx in (181, 183, 190):
            t["league"] = "Especial"
            t["price_cents"] = 180000
        else:
            t["league"] = "Liga"
            t["price_cents"] = 48000
    return t


def main():
    teams = json.loads(TEAMS_JSON.read_text(encoding="utf-8"))
    enriched = [compute_team_meta(t) for t in teams]
    TEAMS_JSON.write_text(json.dumps(enriched, indent=2, ensure_ascii=False), encoding="utf-8")
    starters = [t["name"] for t in enriched if t["starter"]]
    missing_crests = [t["name"] for t in enriched if not t["crest"]]
    print(f"Enriched {len(enriched)} teams. Starters ({len(starters)}): {starters}")
    print(f"Missing crests: {len(missing_crests)} -> {missing_crests[:15]}")


if __name__ == "__main__":
    main()
