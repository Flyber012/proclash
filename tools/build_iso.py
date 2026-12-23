#!/usr/bin/env python3
"""Build a bootable PS2 ISO 9660 disc image from the extracted game folder."""

from pathlib import Path
import sys
import pycdlib

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_ISO = ROOT_DIR / "web" / "we10.iso"

ROOT_FILES = [
    "SYSTEM.CNF",
    "SLPM_663.74",
    "ROMLIST.DIR",
    "WE10_OP.PSS",
    "BOOT.AFS",
    "MODULE.AFS",
    "OVER.AFS",
    "0_TEXT.AFS",
    "J_TEXT.AFS",
    "0_SOUND.AFS",
    "J_SOUND.AFS",
]


def build_iso() -> int:
    OUT_ISO.parent.mkdir(parents=True, exist_ok=True)
    tmp_iso = OUT_ISO.with_suffix(".iso.tmp")
    if tmp_iso.exists():
        tmp_iso.unlink()

    iso = pycdlib.PyCdlib()
    iso.new(
        interchange_level=1,
        sys_ident="PLAYSTATION",
        vol_ident="SLPM_66374",
        app_ident_str="PLAYSTATION",
    )

    for name in ROOT_FILES:
        src = ROOT_DIR / name
        if not src.is_file():
            print(f"ERROR: Missing required disc file: {src}", file=sys.stderr)
            return 1
        print(f"Adding /{name};1 ({src.stat().st_size:,} bytes)")
        iso.add_file(str(src), iso_path=f"/{name.upper()};1")

    iop_dir = ROOT_DIR / "IOP"
    if not iop_dir.is_dir():
        print(f"ERROR: Missing IOP directory: {iop_dir}", file=sys.stderr)
        return 1

    iso.add_directory("/IOP")
    for src in sorted(iop_dir.iterdir()):
        if src.is_file():
            print(f"Adding /IOP/{src.name.upper()};1 ({src.stat().st_size:,} bytes)")
            iso.add_file(str(src), iso_path=f"/IOP/{src.name.upper()};1")

    print(f"Writing {OUT_ISO} ...")
    iso.write(str(tmp_iso))
    iso.close()

    if OUT_ISO.exists():
        OUT_ISO.unlink()
    tmp_iso.rename(OUT_ISO)

    # Verify CD001 primary volume descriptor and root files
    check = pycdlib.PyCdlib()
    check.open(str(OUT_ISO))
    children = [c.file_identifier().decode("ascii", "ignore") for c in check.list_children(iso_path="/")]
    check.close()
    print(f"Verified ISO ({OUT_ISO.stat().st_size:,} bytes). Root entries: {children}")
    return 0


if __name__ == "__main__":
    sys.exit(build_iso())
