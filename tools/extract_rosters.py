#!/usr/bin/env python3
"""Extract all team rosters and player attributes from Bomba Patch 6 eeMemory.bin into web/rosters.json."""

import json
import pathlib
import re
import struct
import unicodedata
import zipfile
import zstandard

ROOT = pathlib.Path(__file__).resolve().parent.parent
P2S_PATH = ROOT / "web" / "states" / "uniform.p2s"
TEAMS_JSON = ROOT / "web" / "teams.json"
ROSTERS_JSON = ROOT / "web" / "rosters.json"

P_BASE = 0x1842878
ED_BASE = 0x183CF4C
NAT_SQUAD_BASE = 0x18DBA86   # 0..63, 23 * u16 (46 bytes each)
CLUB_SQUAD_BASE = 0x18DC7D2  # 64..201, 32 * u16 (64 bytes each)


def load_ee_memory() -> bytes:
    with zipfile.ZipFile(P2S_PATH, "r") as zf:
        info = zf.getinfo("eeMemory.bin")
        with open(P2S_PATH, "rb") as f:
            f.seek(info.header_offset)
            sig, ver, flags, comp, mt, md, crc, csize, usize, fnlen, exlen = struct.unpack("<IHHHHHIIIHH", f.read(30))
            assert sig == 0x04034B50
            f.seek(info.header_offset + 30 + fnlen + exlen)
            comp_data = f.read(info.compress_size)
    return zstandard.ZstdDecompressor().decompress(comp_data, max_output_size=info.file_size + 4096)


def slugify_player(name: str, pid: int) -> str:
    nfkd = unicodedata.normalize("NFKD", name)
    ascii_nm = "".join(c for c in nfkd if not unicodedata.combining(c)).lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_nm).strip("-")
    return f"{slug or 'player'}-{pid}"


def decode_position(b5: int, s: list[int]) -> str:
    hi = (b5 >> 4) & 0x0F
    if hi == 0 or s[25] >= 72:
        return "GOL"
    if hi in (2, 3):
        return "ZAG"
    if hi == 4:
        return "LAT"
    if hi == 5:
        return "VOL"
    if hi in (6, 7, 8, 9):
        return "MEI"
    return "ATA"


def compute_player_power(pos: str, s: list[int]) -> dict:
    # WE10/PES6 26 stat bytes s[0..25] (& 0x7F):
    # 0=Atk, 1=Def, 2=Bal, 3=Sta, 4=Spd, 5=Acc, 6=Res, 7=Agi,
    # 8=DriAcc, 9=DriSpd, 10=SPAcc, 11=SPSpd, 12=LPAcc, 13=LPSpd,
    # 14=ShoAcc, 15=ShoPow, 16=ShoTec, 17=FK, 18=Curl, 19=Head,
    # 20=Jump, 21=Ment, 22=Tech, 23=Aggr, 24=Teamwork, 25=GK
    atk = round((s[0] * 0.40 + s[14] * 0.25 + s[15] * 0.20 + s[16] * 0.15))
    dfn = round((s[1] * 0.45 + s[2] * 0.20 + s[6] * 0.20 + s[20] * 0.15))
    pas = round((s[10] * 0.35 + s[12] * 0.30 + s[11] * 0.15 + s[24] * 0.20))
    vel = round((s[4] * 0.40 + s[5] * 0.30 + s[7] * 0.15 + s[9] * 0.15))
    tec = round((s[8] * 0.35 + s[22] * 0.35 + s[16] * 0.15 + s[18] * 0.15))
    gk = int(s[25])

    if pos == "GOL":
        ovr = round(gk * 0.50 + s[1] * 0.22 + s[6] * 0.16 + s[20] * 0.12)
    elif pos in ("ZAG", "LAT"):
        base_d = s[1] * 0.38 + s[2] * 0.16 + s[6] * 0.16 + s[4] * 0.15 + s[20] * 0.15
        ovr = round(base_d if pos == "ZAG" else (base_d * 0.72 + (pas + vel) * 0.14))
    elif pos in ("VOL", "MEI"):
        if pos == "VOL":
            ovr = round(dfn * 0.32 + pas * 0.30 + tec * 0.20 + s[3] * 0.18)
        else:
            ovr = round(tec * 0.32 + pas * 0.30 + atk * 0.22 + vel * 0.16)
    else:
        ovr = round(atk * 0.42 + tec * 0.24 + vel * 0.20 + s[2] * 0.14)

    ovr = max(52, min(99, ovr))
    return {
        "ovr": ovr,
        "atk": max(40, min(99, atk)),
        "def": max(40, min(99, dfn)),
        "pas": max(40, min(99, pas)),
        "vel": max(40, min(99, vel)),
        "tec": max(40, min(99, tec)),
        "gk": max(40, min(99, gk)),
    }


def read_player(ee: bytes, pid: int) -> dict | None:
    if pid == 0:
        return None
    o = (ED_BASE + (pid - 0x8000) * 124) if pid >= 0x8000 else (P_BASE + pid * 124)
    if o < 0 or o + 124 > len(ee):
        return None
    rec = ee[o : o + 124]
    nm = rec[:32].decode("utf-16-le", "ignore").split("\x00")[0].strip()
    if not nm or "registrado" in nm.lower() or "trava" in nm.lower():
        return None
    if not all(32 <= ord(c) < 0x300 for c in nm):
        return None

    tail = rec[48:]
    s = [b & 0x7F for b in tail[6:32]]
    pos = decode_position(tail[5], s)
    power = compute_player_power(pos, s)
    return {
        "pid": int(pid),
        "name": nm,
        "pos": pos,
        "slug": slugify_player(nm, pid),
        **power,
    }


def main():
    ee = load_ee_memory()
    teams = json.loads(TEAMS_JSON.read_text(encoding="utf-8"))
    rosters: dict[str, list[dict]] = {}

    for t in teams:
        tid = int(t["index"])
        if tid <= 63:
            pids = struct.unpack_from("<23H", ee, NAT_SQUAD_BASE + tid * 46)
        elif tid <= 201:
            pids = struct.unpack_from("<32H", ee, CLUB_SQUAD_BASE + (tid - 64) * 64)
        else:
            pids = ()

        squad = []
        seen_pids = set()
        for slot_i, pid in enumerate(pids):
            if pid in seen_pids:
                continue
            pl = read_player(ee, pid)
            if not pl:
                continue
            seen_pids.add(pid)
            pl["starter"] = slot_i < 11
            squad.append(pl)
        rosters[str(tid)] = squad

    ROSTERS_JSON.write_text(json.dumps(rosters, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    total_players = sum(len(v) for v in rosters.values())
    non_empty_teams = sum(1 for v in rosters.values() if v)
    print(f"Wrote {ROSTERS_JSON} ({ROSTERS_JSON.stat().st_size:,} bytes): {non_empty_teams}/{len(teams)} teams, {total_players} player entries.")
    for sample_id in ("50", "90", "101", "103", "169", "179"):
        print(f"Sample team {sample_id}:", [(p["name"], p["pos"], p["ovr"]) for p in rosters[sample_id][:6]])


if __name__ == "__main__":
    main()
