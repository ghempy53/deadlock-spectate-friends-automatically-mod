"""Compile and verify the standard and Sandbox Check versions of Auto Spectate."""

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
SANDBOX = ROOT / "auto-spectate-sandbox-check.vpk"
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


def add_indicator(layout, version):
    # Keep the status panel outside the game-owned HUD. The game recreates
    # the top bar during map transitions and UI mods can replace its layout.
    anchor = '<CitadelHud id="Hud" hittest="false" />'
    if layout.count(anchor) != 1:
        raise ValueError("Cannot locate the HUD for the Sandbox Check panel")
    indicator = f"""
        <Panel id="ASCheck" hittest="false" hittestchildren="false"
            style="horizontal-align: center; vertical-align: top; margin-top: 172px; width: 478px; height: fit-children; padding-bottom: 8px; background-color: #131D24F5; border: 1px solid #566969; border-radius: 6px; z-index: 300;">
            <Label id="ASCheckTitle" hittest="false" text="AUTO SPECTATE   /   {version.upper()}   /   LAYOUT ONLY"
                style="horizontal-align: center; margin-top: 8px; width: 452px; height: 24px; text-align: center; text-overflow: shrink; white-space: nowrap; font-size: 17px; font-weight: bold; color: #FFCB7C;" />
            <Label id="ASCheckDetail" hittest="false" text="Waiting for the script to update this panel"
                style="horizontal-align: center; margin-top: 34px; width: 452px; height: 24px; text-align: center; text-overflow: shrink; white-space: nowrap; font-size: 16px; color: #EDF3F3;" />
            <Label id="ASCheckResult" hittest="false"
                style="visibility: collapse; horizontal-align: center; margin-top: 60px; width: 452px; height: 24px; text-align: center; text-overflow: shrink; white-space: nowrap; font-size: 16px; color: #FFCB7C;" />
        </Panel>
    """
    return layout.replace(anchor, anchor + indicator)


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
    indicator = compiled.find("./Panel/Panel[@id='ASCheck']")
    if (indicator is not None) != (archive.name == SANDBOX.name):
        raise ValueError(f"Unexpected status panel configuration in {archive.name}")
    if structure(compiled) != structure(ET.fromstring(layout)):
        raise ValueError("Compiled base HUD does not match the patched layout")
    if decompile(SCRIPT + ".vjs_c") != code:
        raise ValueError("Auto Spectate JavaScript changed during compilation")


def check_release(tmp, version):
    # Compare the entire verified rebuild. A shorter script can be a substring
    # of a stale package, and a text search cannot verify the layout or paths.
    checker = (ROOT / "tools/Check-AutoSpectate.ps1").read_text(encoding="utf-8")
    for dest, variant in ((STANDARD, "Standard"), (SANDBOX, "Sandbox Check")):
        data = (tmp / dest.name).read_bytes()
        if not dest.is_file() or dest.read_bytes() != data:
            raise SystemExit(f"{dest.name} differs from the verified build. Run python3 tools/build.py.")
        digest = hashlib.sha256(data).hexdigest()
        label = f"{variant} {version}"
        if not re.search(rf"^\s*'{digest}'\s*=\s*'{label}'\s*$", checker, re.MULTILINE):
            raise SystemExit(f"Update Check-AutoSpectate.ps1 with the hash for {label}.")
        print(f"Verified {dest.name} ({label}) {digest}")
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    # Allow historical versions in the install guide. Every example of
    # the current console and panel strings must agree, even if repeated.
    if not re.search(rf"Sandbox Check {version}\b", readme):
        raise SystemExit(f"Missing Sandbox Check {version} in README.md")
    for pattern, label in ((r"Loaded\. Diagnostics v\d+\.", f"Loaded. Diagnostics {version}."),
                           (r"V\d+ / LAYOUT ONLY", f"{version.upper()} / LAYOUT ONLY"),
                           (r"V\d+ / RUNNING", f"{version.upper()} / RUNNING")):
        if set(re.findall(pattern, readme)) != {label}:
            raise SystemExit(f"Missing or stale release label in README.md: expected {label}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true",
                        help="Verify the shipped VPKs and version labels without replacing either VPK.")
    args = parser.parse_args()
    if run("version").decode().split()[-1] != "v0.1.150":
        raise ValueError("Use Modlock v0.1.150 to reproduce this build")
    subprocess.run(["node", "--check", SOURCE], check=True)
    code = SOURCE.read_bytes()
    versions = re.findall(rb"^\s*const version = '(v[0-9]+)';", code, re.MULTILINE)
    if len(versions) != 1:
        raise ValueError("Expected one release version constant in src/auto_spectate.js")
    version = versions[0].decode("ascii")
    standard = patch()
    layouts = {STANDARD: standard, SANDBOX: add_indicator(standard, version)}
    with tempfile.TemporaryDirectory(dir=BUILD) as tmp:
        stage = Path(tmp) / "auto_spectate"
        script = stage / (SCRIPT + ".js")
        xml = stage / (LAYOUT + ".xml")
        script.parent.mkdir(parents=True)
        xml.parent.mkdir(parents=True)
        script.write_bytes(code)
        for dest, layout in layouts.items():
            xml.write_bytes(layout.encode())
            archive = Path(tmp) / dest.name
            run("panorama", "compile", "-o", archive, stage)
            verify(archive, layout, code)

        if args.check:
            return check_release(Path(tmp), version)

        # Only replace the packaged builds once both have passed verification.
        for dest in layouts:
            (Path(tmp) / dest.name).replace(dest)
            print(hashlib.sha256(dest.read_bytes()).hexdigest(), dest.name)


if __name__ == "__main__":
    main()
