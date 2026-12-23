#!/usr/bin/env python3
"""Baixa a ISO do jogo de um Release do GitHub (repo privado ou publico) para Arquivos/.

Variaveis de ambiente:
  GH_REPO   ex.: "seuusuario/proclash"   (obrigatorio, se ISO_URL nao for usado)
  GH_TOKEN  token do GitHub com leitura do repo (obrigatorio para repo privado)
  GH_TAG    tag do release (padrao: "iso")
  ISO_ASSET nome do arquivo no release (padrao: "bomba6.iso")
  ISO_URL   alternativa: link direto para a ISO (ignora GH_*)
"""

import json
import os
import urllib.error
import shutil
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEST = ROOT / "Arquivos" / "Bomba Patch 6.iso"
MIN_SIZE = 500 * 1024 * 1024


def _get(url: str, headers: dict) -> urllib.request.addinfourl:
    req = urllib.request.Request(url, headers={"User-Agent": "ProClash-Deploy", **headers})
    return urllib.request.urlopen(req, timeout=120)


def resolve_download() -> tuple[str, dict]:
    direct = os.environ.get("ISO_URL", "").strip()
    if direct:
        return direct, {}
    repo = os.environ.get("GH_REPO", "").strip()
    if not repo:
        raise SystemExit("Defina GH_REPO (ex.: usuario/proclash) ou ISO_URL.")
    tag = os.environ.get("GH_TAG", "iso").strip() or "iso"
    asset_name = os.environ.get("ISO_ASSET", "bomba6.iso").strip() or "bomba6.iso"
    token = os.environ.get("GH_TOKEN", "").strip()
    api_headers = {"Accept": "application/vnd.github+json"}
    if token:
        api_headers["Authorization"] = f"Bearer {token}"
    try:
        with _get(f"https://api.github.com/repos/{repo}", api_headers) as r:
            json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise SystemExit(
                f"ERRO: o token nao tem acesso ao repositorio '{repo}'. Crie um token novo com "
                f"'Only select repositories' = {repo.split('/')[-1]} e 'Contents: Read-only'."
            )
        raise SystemExit(f"ERRO ao acessar o GitHub: HTTP {e.code}")
    with _get(f"https://api.github.com/repos/{repo}/releases?per_page=100", api_headers) as r:
        releases = json.load(r)
    match = None
    ordered = sorted(releases, key=lambda x: x.get("tag_name") != tag)
    for rel in ordered:
        match = next((a for a in rel.get("assets") or [] if a.get("name") == asset_name), None)
        if match:
            break
    if not match:
        found = "; ".join(
            f"{r.get('tag_name')}{' (rascunho)' if r.get('draft') else ''}: {[a.get('name') for a in r.get('assets') or []]}"
            for r in releases
        ) or "nenhum release"
        raise SystemExit(f"ERRO: arquivo '{asset_name}' nao encontrado nos releases. Encontrado: {found}")
    dl_headers = {"Accept": "application/octet-stream"}
    if token:
        dl_headers["Authorization"] = f"Bearer {token}"
    return match["url"], dl_headers


def main() -> int:
    if DEST.exists() and DEST.stat().st_size > MIN_SIZE:
        print(f"ISO ja presente ({DEST.stat().st_size // (1024 * 1024)} MB).", flush=True)
        return 0
    if "--build" in sys.argv and not (os.environ.get("GH_REPO") or os.environ.get("ISO_URL")):
        print("Sem GH_REPO/ISO_URL no build: a ISO sera baixada ao iniciar.", flush=True)
        return 0
    url, headers = resolve_download()
    DEST.parent.mkdir(parents=True, exist_ok=True)
    tmp = DEST.with_suffix(".part")
    print("Baixando ISO...", flush=True)
    with _get(url, headers) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f, length=4 * 1024 * 1024)
    size = tmp.stat().st_size
    if size < MIN_SIZE:
        tmp.unlink(missing_ok=True)
        raise SystemExit(f"Download incompleto ({size} bytes).")
    tmp.replace(DEST)
    print(f"ISO pronta: {size // (1024 * 1024)} MB", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
