#!/usr/bin/env python3
"""
Windows Setup, Batch Script, Zip Packaging & Controller Dispatch Test Suite.
Validates Windows .bat formatting/logic, ViGEmBus driver lookup, Xbox 360
button alias resolution, and hardware-scancode SendInput keyboard emulation.
"""

import os
import sys
import zipfile
import tempfile
import unittest
from types import SimpleNamespace

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
WIN_DIR = os.path.join(REPO_ROOT, "windows")
for p in (REPO_ROOT, WIN_DIR):
    if p not in sys.path:
        sys.path.insert(0, p)

import virtual_gamepad as vg_mod
import windows_setup


class _FakeXUSB:
    XUSB_GAMEPAD_A = 0x1000
    XUSB_GAMEPAD_B = 0x2000
    XUSB_GAMEPAD_X = 0x4000
    XUSB_GAMEPAD_Y = 0x8000
    XUSB_GAMEPAD_LEFT_SHOULDER = 0x0100
    XUSB_GAMEPAD_RIGHT_SHOULDER = 0x0200
    XUSB_GAMEPAD_START = 0x0010
    XUSB_GAMEPAD_BACK = 0x0020
    XUSB_GAMEPAD_LEFT_THUMB = 0x0040
    XUSB_GAMEPAD_DPAD_UP = 0x0001
    XUSB_GAMEPAD_DPAD_DOWN = 0x0002
    XUSB_GAMEPAD_DPAD_LEFT = 0x0004
    XUSB_GAMEPAD_DPAD_RIGHT = 0x0008


class _FakeVGModule:
    XUSB_BUTTON = _FakeXUSB


class _FakeVX360Gamepad:
    def __init__(self):
        self.pressed = set()
        self.left_stick = (0, 0)
        self.right_stick = (0, 0)
        self.rt = 0
        self.lt = 0
        self.updates = 0

    def left_joystick(self, x_value, y_value):
        self.left_stick = (x_value, y_value)

    def right_joystick(self, x_value, y_value):
        self.right_stick = (x_value, y_value)

    def right_trigger(self, value):
        self.rt = value

    def left_trigger(self, value):
        self.lt = value

    def press_button(self, button):
        self.pressed.add(button)

    def release_button(self, button):
        self.pressed.discard(button)

    def update(self):
        self.updates += 1


class TestWindowsSupport(unittest.TestCase):
    def test_01_batch_files_crlf_ascii_and_synced(self):
        pairs = [
            (os.path.join(REPO_ROOT, "run_windows.bat"), os.path.join(REPO_ROOT, "public", "downloads", "run_windows.bat")),
            (os.path.join(WIN_DIR, "setup_windows.bat"), os.path.join(REPO_ROOT, "public", "downloads", "setup_windows.bat")),
        ]
        for main_path, dl_path in pairs:
            with open(main_path, "rb") as f_main:
                raw_main = f_main.read()
            with open(dl_path, "rb") as f_dl:
                raw_dl = f_dl.read()
            self.assertEqual(raw_main, raw_dl, f"{main_path} and {dl_path} must stay identical")
            crlf_count = raw_main.count(b"\r\n")
            lf_only = raw_main.count(b"\n") - crlf_count
            self.assertGreater(crlf_count, 40)
            self.assertEqual(lf_only, 0, f"{main_path} contains Unix LF without CR")
            text = raw_main.decode("ascii")  # Fails if non-ASCII bytes slip in
            self.assertIn('cd /d "%~dp0"', text)
            self.assertIn("VGAMEPAD_SKIP_VIGEMBUS_INSTALL=true", text)
            self.assertIn("call :try_python py -3", text)
            self.assertIn("windows_setup.py", text)
            self.assertNotIn("pip install websockets vgamepad >nul 2>&1", text)

    def test_02_companion_zip_contains_windows_bundle(self):
        zip_path = os.path.join(REPO_ROOT, "public", "downloads", "gameplay-pc-companion.zip")
        with zipfile.ZipFile(zip_path, "r") as zf:
            names = set(zf.namelist())
            for expected in (
                "server.py",
                "virtual_gamepad.py",
                "run_windows.bat",
                "windows/setup_windows.bat",
                "windows/windows_setup.py",
                "windows/gameplay_windows.py",
                "public/pc.html",
                "public/js/pc.js",
                "public/phone.html",
            ):
                self.assertIn(expected, names, f"Missing {expected} in companion zip")
            for bat in ("run_windows.bat", "windows/setup_windows.bat"):
                bdata = zf.read(bat)
                self.assertEqual(bdata.count(b"\n") - bdata.count(b"\r\n"), 0)
                bdata.decode("ascii")

    def test_03_find_bundled_vigem_msi(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            vg_init = os.path.join(tmpdir, "__init__.py")
            msi64 = os.path.join(tmpdir, "win", "vigem", "install", "x64", "ViGEmBusSetup_x64.msi")
            msi86 = os.path.join(tmpdir, "win", "vigem", "install", "x86", "ViGEmBusSetup_x86.msi")
            os.makedirs(os.path.dirname(msi64), exist_ok=True)
            os.makedirs(os.path.dirname(msi86), exist_ok=True)
            for p in (vg_init, msi64, msi86):
                with open(p, "w", encoding="utf-8"):
                    pass

            self.assertEqual(windows_setup.find_bundled_vigem_msi(vg_init, os_is_64bit=True), msi64)
            self.assertEqual(windows_setup.find_bundled_vigem_msi(vg_init, os_is_64bit=False), msi86)

    def test_04_windows_xbox360_no_alias_clobber(self):
        ctrl = vg_mod.GameplayVirtualController.__new__(vg_mod.GameplayVirtualController)
        ctrl.mode = "gamepad"
        ctrl.gamepad = _FakeVX360Gamepad()
        ctrl.keyboard = None
        ctrl.is_active = True
        ctrl.error_message = None
        ctrl.held_keys = set()

        # Racepad: shiftUp / Y / Back must NOT be released by false rb / lights / cam aliases
        ctrl._update_windows_gamepad(
            {
                "mode": "racepad",
                "steering": 0.5,
                "throttle": 1.0,
                "brake": 0.0,
                "handbrake": True,
                "shiftUp": True,
                "shiftDown": False,
                "buttons": {
                    "rb": False,
                    "lb": False,
                    "y": True,
                    "lights": False,
                    "back": True,
                    "cam": False,
                    "dpad_up": True,
                },
            },
            vg_module=_FakeVGModule,
        )
        gp = ctrl.gamepad
        self.assertIn(_FakeXUSB.XUSB_GAMEPAD_A, gp.pressed)
        self.assertIn(_FakeXUSB.XUSB_GAMEPAD_RIGHT_SHOULDER, gp.pressed)
        self.assertIn(_FakeXUSB.XUSB_GAMEPAD_Y, gp.pressed)
        self.assertIn(_FakeXUSB.XUSB_GAMEPAD_BACK, gp.pressed)
        self.assertIn(_FakeXUSB.XUSB_GAMEPAD_DPAD_UP, gp.pressed)
        self.assertNotIn(_FakeXUSB.XUSB_GAMEPAD_LEFT_SHOULDER, gp.pressed)
        self.assertEqual(gp.rt, 255)
        self.assertEqual(gp.lt, 0)
        self.assertEqual(gp.left_stick, (16383, 0))
        self.assertEqual(gp.right_stick, (0, 0))

        # Gamepad mode: positive Cartesian Y = positive ViGEmBus Y
        ctrl._update_windows_gamepad(
            {
                "mode": "gamepad",
                "leftStick": {"x": 0.5, "y": 1.0},
                "rightStick": {"x": -0.5, "y": -1.0},
                "buttons": {"rt": True, "lt": False, "a": False, "handbrake": False, "lights": True, "cam": True},
            },
            vg_module=_FakeVGModule,
        )
        self.assertEqual(gp.left_stick, (16383, 32767))
        self.assertEqual(gp.right_stick, (-16383, -32767))
        self.assertEqual(gp.rt, 255)
        self.assertIn(_FakeXUSB.XUSB_GAMEPAD_Y, gp.pressed)
        self.assertIn(_FakeXUSB.XUSB_GAMEPAD_BACK, gp.pressed)

    def test_05_windows_sendinput_keyboard_and_offline_modes(self):
        dispatched = []
        kb = vg_mod.WindowsKeyboardInput(sender=lambda evs: dispatched.append(list(evs)))

        ctrl = vg_mod.GameplayVirtualController.__new__(vg_mod.GameplayVirtualController)
        ctrl.mode = "keyboard_arrows"
        ctrl.gamepad = None
        ctrl.keyboard = kb
        ctrl.is_active = True
        ctrl.error_message = None
        ctrl.held_keys = set()

        # Verify keyboard_arrows does NOT get wiped out when dpad_up is False
        ctrl._update_windows_keyboard({
            "mode": "racepad",
            "steering": 0.6,
            "throttle": 0.8,
            "brake": 0.0,
            "handbrake": True,
            "buttons": {"dpad_up": False},
        })
        self.assertEqual(len(dispatched), 1)
        self.assertEqual(kb.held_keys, {"UP", "RIGHT", "SPACE"})
        for inp in dispatched[0]:
            self.assertEqual(inp.type, vg_mod._INPUT_KEYBOARD)
            self.assertEqual(inp.union.ki.wVk, 0)
            self.assertTrue(inp.union.ki.dwFlags & vg_mod._KEYEVENTF_SCANCODE)
            self.assertGreater(inp.union.ki.wScan, 0)

        # Repeated identical packet sends 0 duplicate events
        ctrl._update_windows_keyboard({
            "mode": "racepad",
            "steering": 0.6,
            "throttle": 0.8,
            "brake": 0.0,
            "handbrake": True,
            "buttons": {"dpad_up": False},
        })
        self.assertEqual(len(dispatched), 1)

        # Switching to keyboard_wasd with Gamepad sticks & triggers controls W/A/S/D
        ctrl.set_mode("keyboard_wasd")
        kb.release_all()
        dispatched.clear()
        ctrl._update_windows_keyboard({
            "mode": "gamepad",
            "leftStick": {"x": -0.8, "y": 0.7},
            "buttons": {"rt": True, "b": True},
        })
        self.assertEqual(kb.held_keys, {"W", "A", "ESC"})
        kb.release_all()
        self.assertEqual(kb.held_keys, set())

    def test_06_rebrand_complete_no_legacy_name_and_icons(self):
        legacy = "gyro" + "pad"
        zip_path = os.path.join(REPO_ROOT, "public", "downloads", "gameplay-pc-companion.zip")
        with zipfile.ZipFile(zip_path, "r") as zf:
            names = set(zf.namelist())
            self.assertIn("public/assets/logo.svg", names)
            self.assertIn("public/assets/gameplay.ico", names)
            for name in names:
                self.assertNotIn(legacy, name.lower(), f"Legacy filename in zip: {name}")
                if name.endswith((".py", ".html", ".css", ".js", ".bat", ".sh", ".json", ".svg", ".md")):
                    content = zf.read(name).decode("utf-8", errors="ignore").lower()
                    self.assertNotIn(legacy, content, f"Legacy brand text inside {name}")
        setup_py = os.path.join(REPO_ROOT, "windows", "windows_setup.py")
        with open(setup_py, "r", encoding="utf-8") as fh:
            self.assertIn("gameplay.ico", fh.read())


if __name__ == "__main__":
    unittest.main(verbosity=2)
