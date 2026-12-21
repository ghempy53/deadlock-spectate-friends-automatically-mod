"""Compile and verify the Standard Auto Spectate package."""

import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import urllib.request
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "build"
SOURCE = ROOT / "src" / "auto_spectate.js"
STANDARD = ROOT / "auto-spectate.vpk"
CLI = (os.environ.get("MODLOCK") or shutil.which("modlock", path=str(ROOT / ".tools"))
       or shutil.which("modlock"))
REV = "f01138fa6ce761352d3e3cc76661d6b9731602ad"
LAYOUT = "panorama/layout/base_hud"
LAYOUT_SHA256 = "fce5bd0401c7de0200093bfaa54d8e473829647e3b4cde065524e5b06318b875"
SCRIPT = "panorama/scripts/auto_spectate_root"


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
        raise ValueError("Unexpected base HUD layout. Check the client revision and cached file.")
    if not cached.exists():
        cached.parent.mkdir(parents=True, exist_ok=True)
        cached.write_bytes(data)
    layout = data.decode("utf-8")
    if layout.count("</styles>") != 1:
        raise ValueError("Cannot locate the end of the base HUD styles")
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
    if compiled.find("./Panel[@class='WindowRoot']/CitadelHud[@id='Hud']") is None:
        raise ValueError("The stock CitadelHud must remain inside WindowRoot")
    if compiled.find(".//*[@id='ASCheck']") is not None:
        raise ValueError("Standard must not contain the development panel")
    if structure(compiled) != structure(ET.fromstring(layout)):
        raise ValueError("Compiled base HUD does not match the patched layout")
    if decompile(SCRIPT + ".vjs_c") != code:
        raise ValueError("Auto Spectate JavaScript changed during compilation")


def check_release(archive, version):
    # Check the entire rebuild. A substring match cannot verify the layout or paths.
    if set(ROOT.glob("*.vpk")) != {STANDARD}:
        raise SystemExit(f"Expected only {STANDARD.name} in the repository root.")
    data = archive.read_bytes()
    if STANDARD.read_bytes() != data:
        raise SystemExit(f"{STANDARD.name} differs from the verified build. Run python3 tools/build.py.")
    digest = hashlib.sha256(data).hexdigest()
    label = f"Standard {version}"
    checker = (ROOT / "tools/Check-AutoSpectate.ps1").read_text(encoding="utf-8")
    first = re.search(r"^\s*'([0-9a-f]{64})'\s*=\s*'([^']+)'", checker, re.MULTILINE)
    if not first or first.groups() != (digest, label):
        raise SystemExit(f"Put the hash for {label} first in Check-AutoSpectate.ps1.")
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    expected = f"Loaded. Diagnostics {version}."
    if set(re.findall(r"Loaded\. Diagnostics v\d+\.", readme)) != {expected}:
        raise SystemExit(f"Missing or stale version in README.md. Expected {expected}")
    print(f"Verified {STANDARD.name} ({label}) {digest}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true",
                        help="Verify the shipped VPK and version labels without replacing the VPK.")
    args = parser.parse_args()
    if run("version").decode().split()[-1] != "v0.1.150":
        raise ValueError("Use Modlock v0.1.150 to reproduce this build")
    subprocess.run(["node", "--check", SOURCE], check=True)
    code = SOURCE.read_bytes()
    versions = re.findall(rb"^\s*const version = '(v[0-9]+)';", code, re.MULTILINE)
    if len(versions) != 1:
        raise ValueError("Expected one release version constant in src/auto_spectate.js")
    version = versions[0].decode("ascii")
    layout = patch()
    with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
        stage = Path(tmp) / "auto_spectate"
        script = stage / (SCRIPT + ".js")
        xml = stage / (LAYOUT + ".xml")
        script.parent.mkdir(parents=True)
        xml.parent.mkdir(parents=True)
        script.write_bytes(code)
        xml.write_bytes(layout.encode())
        archive = Path(tmp) / STANDARD.name
        run("panorama", "compile", "-o", archive, stage)
        verify(archive, layout, code)

        if args.check:
            return check_release(archive, version)

        archive.replace(STANDARD)
        print(hashlib.sha256(STANDARD.read_bytes()).hexdigest(), STANDARD.name)


if __name__ == "__main__":
    main()
