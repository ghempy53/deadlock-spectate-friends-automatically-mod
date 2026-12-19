"""Offline regression tests for the Windows install checker. Requires pwsh or powershell."""

from pathlib import Path
import re
import shutil
import struct
import subprocess
import tempfile
import unittest
import zlib

ROOT = Path(__file__).resolve().parents[1]
CHECK = ROOT / "tools" / "Check-AutoSpectate.ps1"
SOURCE = (ROOT / "src" / "auto_spectate.js").read_text(encoding="utf-8")
VERSION, = re.findall(r"^\s*const version = '(v[0-9]+)';", SOURCE, re.MULTILINE)
SHELL = shutil.which("powershell.exe") or shutil.which("pwsh")
SANDBOX = (ROOT / "auto-spectate-sandbox-check.vpk").read_bytes()
STANDARD = (ROOT / "auto-spectate.vpk").read_bytes()
TOP = "panorama/layout/citadel_hud_top_bar.vxml_c"
BASE = "panorama/layout/base_hud.vxml_c"
SCRIPT = "panorama/scripts/auto_spectate.vjs_c"


def vpk(path, version=2, preload=b"sample"):
    """Minimal index with an inline payload. No Valve assets or network needed."""
    folder, name = path.rsplit("/", 1)
    name, extension = name.rsplit(".", 1)
    tree = "\0".join([extension, folder, name, ""]).encode()
    tree += struct.pack("<IHHIIH", zlib.crc32(preload), len(preload), 0x7fff, 0, 0, 0xffff)
    tree += preload + b"\0\0\0"
    header = struct.pack("<III", 0x55AA1234, version, len(tree))
    return header + (bytes(16) if version == 2 else b"") + tree


class InstallCheck(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.game = Path(temp.name) / "Steam Library" / "citadel"
        self.custom = self.game / "custom"
        self.addons = self.game / "addons"
        self.custom.mkdir(parents=True)
        self.addons.mkdir()
        self.target = self.addons / "pak92_dir.vpk"
        self.config = self.game / "gameinfo.gi"
        self.config.write_bytes(b'SearchPaths\r\n{\r\n// Game citadel/disabled\r\n'
                                b'Game "citadel/custom"\r\nGame "citadel/addons"\r\nGame citadel\r\n}\r\n')

    def scan(self):
        def snapshot():
            return {f: f.read_bytes() for f in self.game.rglob("*") if f.is_file()}

        if not SHELL:
            self.fail("Install PowerShell to run the install checker tests")
        before = snapshot()
        result = subprocess.run([SHELL, "-NoProfile", "-NonInteractive", "-File", CHECK, self.game],
                                text=True, capture_output=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(before, snapshot(), "checker must leave game files unchanged")
        return result.stdout

    def test_verified_sandbox_and_topbar_only_mods(self):
        self.target.write_bytes(SANDBOX)
        (self.custom / "pak77_dir.vpk").write_bytes(vpk(TOP))
        (self.addons / "pak01_dir.vpk").write_bytes(vpk("panorama/styles/citadel_hud_top_bar.vcss_c"))
        out = self.scan()
        self.assertIn(f"addons/pak92_dir.vpk = Sandbox Check {VERSION}", out)
        self.assertIn("Found [Top bar] = custom/pak77_dir.vpk", out)
        self.assertIn("Found [Top bar CSS]", out)
        self.assertNotIn("OVERLAP", out)
        self.assertNotIn("HOLD", out)

    def test_priority_across_folders_and_numbered_archives(self):
        self.target.write_bytes(SANDBOX)
        (self.custom / "pak99_dir.vpk").write_bytes(vpk(BASE.upper(), 1))
        (self.addons / "pak04_dir.vpk").write_bytes(vpk(BASE))
        out = self.scan()
        self.assertIn("OVERLAP [Base HUD] = custom/pak99_dir.vpk, addons/pak04_dir.vpk, addons/pak92_dir.vpk", out)
        self.assertIn("HOLD. Another file provides the base HUD.", out)

    def test_repacked_or_modified_archive_cannot_pass_by_size(self):
        self.target.write_bytes(SANDBOX[:-1] + bytes([SANDBOX[-1] ^ 1]))
        out = self.scan()
        self.assertIn("Unknown build", out)
        self.assertIn("No verified Sandbox Check", out)
        self.assertIn("HOLD", out)

    def test_standard_has_no_badge(self):
        self.target.write_bytes(STANDARD)
        out = self.scan()
        self.assertIn(f"Standard {VERSION}", out)
        self.assertIn("No verified Sandbox Check", out)

    def test_double_extension_and_truncated_index(self):
        (self.addons / "pak92_dir.vpk.vpk").write_bytes(SANDBOX)
        (self.addons / "pak01_dir.vpk").write_bytes(vpk(BASE)[:-1])
        out = self.scan()
        self.assertIn("Unexpected filename = addons/pak92_dir.vpk.vpk", out)
        self.assertIn("Unreadable index or file = addons/pak01_dir.vpk", out)
        self.assertIn("No pak92_dir.vpk directly", out)
        self.assertIn("HOLD", out)

    def test_inactive_files_and_false_matches_in_preload(self):
        self.config.write_text('SearchPaths\n{\nGame citadel/addons\nGame citadel\nGame citadel/custom\n}')
        self.target.write_bytes(SANDBOX)
        (self.custom / "pak01_dir.vpk").write_bytes(STANDARD)
        (self.addons / "pak07_dir.vpk").write_bytes(vpk("test/base_hud.vxml_c", preload=vpk(BASE)))
        out = self.scan()
        self.assertNotIn("OVERLAP", out)
        self.assertNotIn("HOLD", out)
        self.assertIn("Found [Base HUD] = addons/pak92_dir.vpk", out)

    def test_old_script_without_common_layout(self):
        self.target.write_bytes(SANDBOX)
        (self.custom / "pak80_dir.vpk").write_bytes(vpk(SCRIPT))
        out = self.scan()
        self.assertIn("Multiple Auto Spectate packages", out)
        self.assertIn("HOLD", out)

    def test_loose_base_hud(self):
        self.target.write_bytes(SANDBOX)
        loose = self.custom / BASE
        loose.parent.mkdir(parents=True)
        loose.write_bytes(b"")
        out = self.scan()
        self.assertIn("LOOSE file in custom", out)
        self.assertIn("HOLD. Another file provides the base HUD.", out)


if __name__ == "__main__":
    unittest.main()
