"""Add Auto Spectate to the stock top bar and verify the standalone VPK."""

import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "build"
SOURCE = ROOT / "src" / "auto_spectate.js"
DEST = ROOT / "auto-spectate.vpk"
CLI = (os.environ.get("MODLOCK") or shutil.which("modlock", path=str(ROOT / ".tools"))
       or shutil.which("modlock"))
REV = "f01138fa6ce761352d3e3cc76661d6b9731602ad"
LAYOUT = "panorama/layout/citadel_hud_top_bar"
LAYOUT_SHA256 = "427282d271eb6d239de13794d9f3ffd2d554de879bb3112f07eaf1622f00eff4"
SCRIPT = "panorama/scripts/auto_spectate"


def run(*args):
    if not CLI:
        raise SystemExit("Set MODLOCK or put Modlock v0.1.150 in .tools/ or on PATH.")
    return subprocess.check_output(
        [CLI, *args], env={**os.environ, "MODLOCK_NO_UPDATE_CHECK": "1"}
    )


def patch():
    cached = BUILD / "spectate" / Path(LAYOUT + ".xml").name
    if cached.exists():
        data = cached.read_bytes()
    else:
        url = (f"https://raw.githubusercontent.com/SteamTracking/GameTracking-Deadlock/{REV}"
               f"/game/citadel/pak01_dir/{LAYOUT}.xml")
        with urllib.request.urlopen(url, timeout=40) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != LAYOUT_SHA256:
        raise ValueError("Unexpected top bar layout. Check the client revision and cached file.")
    if not cached.exists():
        cached.parent.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(data)
    layout = data.decode("utf-8")
    if layout.count("</styles>") != 1:
        raise ValueError("Cannot locate the end of the top bar styles")
    scripts = f'<scripts><include src="s2r://{SCRIPT}.vjs" /></scripts>'
    return layout.replace("</styles>", "</styles>\n" + scripts)


def structure(element):
    return element.tag, element.attrib, [structure(child) for child in element]


def verify(archive, layout, code):
    def decompile(path):
        return run("panorama", "decompile", "--archive", archive, path)

    listing = run("vpk", "list", archive).decode()
    print(listing.strip())
    entries = [line.split(maxsplit=1)[-1] for line in listing.splitlines() if line.strip()]
    if sorted(entries) != [LAYOUT + ".vxml_c", SCRIPT + ".vjs_c"]:
        raise ValueError(f"Unexpected package contents: {entries}")
    compiled = ET.fromstring(decompile(LAYOUT + ".vxml_c"))
    if structure(compiled) != structure(ET.fromstring(layout)):
        raise ValueError("Compiled top bar does not match the patched layout")
    if decompile(SCRIPT + ".vjs_c").rstrip(b"\n") != code.rstrip(b"\n"):
        raise ValueError("Auto Spectate JavaScript changed during compilation")


def main():
    if run("version").decode().split()[-1] != "v0.1.150":
        raise ValueError("Use Modlock v0.1.150 to reproduce this build")
    subprocess.run(["node", "--check", SOURCE], check=True)
    code = SOURCE.read_bytes()
    layout = patch()
    with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
        stage = Path(tmp) / "auto_spectate"
        for path, data in [(LAYOUT + ".xml", layout.encode()), (SCRIPT + ".js", code)]:
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        archive = Path(tmp) / DEST.name
        run("panorama", "compile", "-o", archive, stage)
        verify(archive, layout, code)
        archive.replace(DEST)
        print(hashlib.sha256(DEST.read_bytes()).hexdigest(), DEST.name)


if __name__ == "__main__":
    main()
