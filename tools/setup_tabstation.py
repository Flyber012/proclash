#!/usr/bin/env python3
"""Download static TabStationToo (PCSX2-WASM) assets into web/ for local hosting."""

from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
import sys
import urllib.request

BASE_URL = "https://tabstationtoo.github.io/TabStationToo/"
OUT_DIR = Path(__file__).resolve().parent.parent / "web"

FILES = [
    "index.html",
    "app.js",
    "audio-tap.js",
    "cable-worker.js",
    "coi-serviceworker-LICENSE.txt",
    "coi-serviceworker.js",
    "disc-worker.js",
    "favicon.svg",
    "fonts/Archivo-OFL.txt",
    "fonts/ChivoMono-OFL.txt",
    "fonts/archivo.woff2",
    "fonts/chivo-mono.woff2",
    "icons.svg",
    "icons/Phosphor-LICENSE.txt",
    "isolation.js",
    "library/console-bar.css",
    "library/console-pads.css",
    "library/console-tv.css",
    "library/disc-art.js",
    "library/disc-clean.js",
    "library/disc-info.js",
    "library/disc-library.css",
    "library/disc-library.js",
    "library/folder.js",
    "library/player-library.js",
    "library/ps2-photo.txt",
    "library/ps2.webp",
    "style.css",
    "vendor/matter-js-LICENSE.txt",
    "vendor/matter.min.js",
    "pcsx2-wasm.js",
    "pcsx2-wasm.wasm",
    "pcsx2-wasm.data",
    "game-titles.tsv",
]


def download_one(rel_path: str) -> tuple[str, int]:
    dest = OUT_DIR / rel_path
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = BASE_URL + rel_path
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
    dest.write_bytes(data)
    return rel_path, len(data)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Downloading {len(FILES)} TabStationToo files into {OUT_DIR} ...")
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(download_one, f) for f in FILES]
        for fut in as_completed(futures):
            rel, size = fut.result()
            print(f"  ok: {rel} ({size:,} bytes)")
    print("TabStationToo setup complete.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
