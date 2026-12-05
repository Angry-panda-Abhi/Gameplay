#!/usr/bin/env python3
"""
Gameplay Cross-Platform Virtual Gamepad & Keyboard Engine (Linux & Windows)
Translates Gameplay Phone motion, pedals, and gamepad controls into real
kernel-level virtual devices:
  - Linux: Xbox 360 Controller & Virtual Keyboard via /dev/uinput
  - Windows: Microsoft Xbox 360 Controller via ViGEmBus (vgamepad)
  -> 100% Native compatibility with Steam, Assetto Corsa, BeamNG.drive,
     Euro Truck Simulator 2, Forza, TrackMania, RPCS3, and all PC games.
"""

import os
import sys
import json
import time
import ctypes
import asyncio
from typing import Optional, Dict, Any

IS_WINDOWS = sys.platform == "win32"

if IS_WINDOWS:
    for _stream in (sys.stdout, sys.stderr):
        if hasattr(_stream, "reconfigure"):
            try:
                _stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass

try:
    import evdev
    from evdev import UInput, ecodes as e, AbsInfo
    HAS_EVDEV = True
except ImportError:
    HAS_EVDEV = False

try:
    import vgamepad as vg
    HAS_VGAMEPAD = True
except ImportError:
    HAS_VGAMEPAD = False


# Win32 SendInput hardware scan-code definitions for offline PC games (DirectInput / RawInput / Win32)
WIN_KEY_SPECS = {
    "W": (0x57, 0x11, False),
    "A": (0x41, 0x1E, False),
    "S": (0x53, 0x1F, False),
    "D": (0x44, 0x20, False),
    "UP": (0x26, 0x48, True),
    "DOWN": (0x28, 0x50, True),
    "LEFT": (0x25, 0x4B, True),
    "RIGHT": (0x27, 0x4D, True),
    "SPACE": (0x20, 0x39, False),
    "LSHIFT": (0xA0, 0x2A, False),
    "LCTRL": (0xA2, 0x1D, False),
    "ENTER": (0x0D, 0x1C, False),
    "ESC": (0x1B, 0x01, False),
    "C": (0x43, 0x2E, False),
    "R": (0x52, 0x13, False),
}

_INPUT_KEYBOARD = 1
_KEYEVENTF_EXTENDEDKEY = 0x0001
_KEYEVENTF_KEYUP = 0x0002
_KEYEVENTF_SCANCODE = 0x0008
_ULONG_PTR = ctypes.c_uint64 if ctypes.sizeof(ctypes.c_void_p) == 8 else ctypes.c_uint32


class _MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", ctypes.c_long),
        ("dy", ctypes.c_long),
        ("mouseData", ctypes.c_ulong),
        ("dwFlags", ctypes.c_ulong),
        ("time", ctypes.c_ulong),
        ("dwExtraInfo", _ULONG_PTR),
    ]


class _KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", ctypes.c_ushort),
        ("wScan", ctypes.c_ushort),
        ("dwFlags", ctypes.c_ulong),
        ("time", ctypes.c_ulong),
        ("dwExtraInfo", _ULONG_PTR),
    ]


class _HARDWAREINPUT(ctypes.Structure):
    _fields_ = [
        ("uMsg", ctypes.c_ulong),
        ("wParamL", ctypes.c_ushort),
        ("wParamH", ctypes.c_ushort),
    ]


class _INPUT_UNION(ctypes.Union):
    _fields_ = [
        ("mi", _MOUSEINPUT),
        ("ki", _KEYBDINPUT),
        ("hi", _HARDWAREINPUT),
    ]


class _WIN_INPUT(ctypes.Structure):
    _fields_ = [
        ("type", ctypes.c_ulong),
        ("union", _INPUT_UNION),
    ]


class WindowsKeyboardInput:
    """Zero-dependency Windows hardware-scancode keyboard emitter using user32 SendInput."""

    def __init__(self, sender=None):
        self.held_keys = set()
        self._user32 = getattr(getattr(ctypes, "windll", None), "user32", None) if IS_WINDOWS else None
        self._sender = sender

    def _build_input(self, key_name: str, press: bool) -> _WIN_INPUT:
        vk, default_scan, is_ext = WIN_KEY_SPECS[key_name]
        scan = default_scan
        if self._user32 is not None:
            try:
                mapped = self._user32.MapVirtualKeyW(vk, 0)
                if mapped:
                    scan = mapped
            except Exception:
                pass
        flags = _KEYEVENTF_SCANCODE
        if is_ext:
            flags |= _KEYEVENTF_EXTENDEDKEY
        if not press:
            flags |= _KEYEVENTF_KEYUP
        return _WIN_INPUT(
            type=_INPUT_KEYBOARD,
            union=_INPUT_UNION(ki=_KEYBDINPUT(wVk=0, wScan=scan, dwFlags=flags, time=0, dwExtraInfo=0)),
        )

    def _dispatch_inputs(self, inputs):
        if not inputs:
            return
        if self._sender is not None:
            self._sender(inputs)
            return
        if self._user32 is None:
            return
        arr = (_WIN_INPUT * len(inputs))(*inputs)
        self._user32.SendInput(len(inputs), ctypes.byref(arr), ctypes.sizeof(_WIN_INPUT))

    def apply_states(self, desired: Dict[str, bool]):
        events = []
        for key_name in WIN_KEY_SPECS:
            want_press = bool(desired.get(key_name, False))
            if want_press and key_name not in self.held_keys:
                events.append(self._build_input(key_name, True))
                self.held_keys.add(key_name)
            elif not want_press and key_name in self.held_keys:
                events.append(self._build_input(key_name, False))
                self.held_keys.remove(key_name)
        if events:
            self._dispatch_inputs(events)

    def release_all(self):
        if not self.held_keys:
            return
        events = [self._build_input(k, False) for k in list(self.held_keys)]
        self.held_keys.clear()
        self._dispatch_inputs(events)

    def close(self):
        self.release_all()


class GameplayVirtualController:
    """Manages kernel-level virtual input devices on Linux and Windows."""

    def __init__(self, mode: str = "gamepad"):
        self.mode = mode  # 'gamepad', 'keyboard_wasd', 'keyboard_arrows', 'hybrid'
        self.gamepad = None
        self.keyboard = None
        self.is_active = False
        self.error_message: Optional[str] = None
        self.held_keys = set()

        if not IS_WINDOWS and not HAS_EVDEV:
            self.error_message = "The 'evdev' python package is missing. Run: pip install evdev"
            return

        self._init_devices()

    def _is_uinput_writable(self) -> bool:
        if IS_WINDOWS:
            return True
        return os.path.exists("/dev/uinput") and os.access("/dev/uinput", os.W_OK)

    def _init_devices(self):
        # --- WINDOWS INITIALIZATION ---
        if IS_WINDOWS:
            if self.keyboard is None:
                self.keyboard = WindowsKeyboardInput()
            if not HAS_VGAMEPAD:
                self.gamepad = None
                self.error_message = (
                    "Xbox 360 driver ('vgamepad') is not installed. "
                    "Run setup_windows.bat as Administrator (Keyboard WASD/Arrows still works)."
                )
            else:
                try:
                    self.gamepad = vg.VX360Gamepad()
                    self.error_message = None
                    print("  [Virtual Controller] OK Initialized Xbox 360 Gamepad & SendInput Keyboard for Windows.")
                except Exception as err:
                    self.gamepad = None
                    self.error_message = (
                        f"ViGEmBus Xbox 360 driver not active ({err}). "
                        "Run setup_windows.bat as Administrator (Keyboard WASD/Arrows still works)."
                    )
                    print(f"  [Virtual Controller Warning] {self.error_message}")
            self._refresh_windows_active()
            return

        # --- LINUX INITIALIZATION ---
        if not self._is_uinput_writable():
            self.error_message = "Permission denied on /dev/uinput. Run 'bash setup_pc.sh' once to enable non-root access."
            self.is_active = False
            return

        try:
            # 1. Virtual Xbox 360 Controller / Racing Wheel
            # Matches official Linux kernel drivers/input/joystick/xpad.c (XTYPE_XBOX360, 045e:028e)
            gamepad_caps = {
                e.EV_KEY: [
                    e.BTN_A, e.BTN_B, e.BTN_X, e.BTN_Y,
                    e.BTN_TL, e.BTN_TR,          # Bumpers / Paddle Shifters (LB, RB)
                    e.BTN_SELECT, e.BTN_START,   # Back / Start (b6, b7 in SDL2)
                    e.BTN_MODE,                  # Xbox Guide Button
                    e.BTN_THUMBL, e.BTN_THUMBR   # Left/Right Stick Clicks
                ],
                e.EV_ABS: [
                    # Steering Wheel / Left Stick X (-32768 to 32767)
                    (e.ABS_X, AbsInfo(value=0, min=-32768, max=32767, fuzz=16, flat=128, resolution=0)),
                    # Left Stick Y (-32768 to 32767)
                    (e.ABS_Y, AbsInfo(value=0, min=-32768, max=32767, fuzz=16, flat=128, resolution=0)),
                    # Right Stick X (-32768 to 32767)
                    (e.ABS_RX, AbsInfo(value=0, min=-32768, max=32767, fuzz=16, flat=128, resolution=0)),
                    # Right Stick Y (-32768 to 32767)
                    (e.ABS_RY, AbsInfo(value=0, min=-32768, max=32767, fuzz=16, flat=128, resolution=0)),
                    # Right Trigger / Throttle: 0 to 255 (Standard 8-bit Xbox 360 controller range)
                    (e.ABS_RZ, AbsInfo(value=0, min=0, max=255, fuzz=0, flat=0, resolution=0)),
                    # Left Trigger / Brake: 0 to 255 (Standard 8-bit Xbox 360 controller range)
                    (e.ABS_Z, AbsInfo(value=0, min=0, max=255, fuzz=0, flat=0, resolution=0)),
                    # D-pad Hat (-1, 0, 1)
                    (e.ABS_HAT0X, AbsInfo(value=0, min=-1, max=1, fuzz=0, flat=0, resolution=0)),
                    (e.ABS_HAT0Y, AbsInfo(value=0, min=-1, max=1, fuzz=0, flat=0, resolution=0)),
                ]
            }
            self.gamepad = UInput(
                gamepad_caps,
                name="Gameplay Virtual Steering Wheel & Gamepad",
                vendor=0x045e,
                product=0x028e,
                version=0x0110
            )

            # 2. Virtual Keyboard for WASD & Arrow Key games
            keyboard_caps = {
                e.EV_KEY: [
                    e.KEY_W, e.KEY_A, e.KEY_S, e.KEY_D,
                    e.KEY_UP, e.KEY_DOWN, e.KEY_LEFT, e.KEY_RIGHT,
                    e.KEY_SPACE, e.KEY_LEFTSHIFT, e.KEY_LEFTCTRL,
                    e.KEY_ENTER, e.KEY_ESC, e.KEY_C, e.KEY_R
                ]
            }
            self.keyboard = UInput(
                keyboard_caps,
                name="Gameplay Virtual Keyboard"
            )

            self.is_active = True
            self.error_message = None
            print("  [Virtual Controller] ✓ Initialized Xbox 360 Gamepad & Virtual Keyboard devices.")
        except Exception as err:
            self.is_active = False
            self.error_message = f"Failed to initialize uinput devices: {err}"
            print(f"  [Virtual Controller Warning] {self.error_message}")

    def _refresh_windows_active(self):
        if IS_WINDOWS:
            if self.mode in ["keyboard_wasd", "keyboard_arrows"]:
                self.is_active = self.keyboard is not None
            elif self.mode == "hybrid":
                self.is_active = (self.gamepad is not None) or (self.keyboard is not None)
            else:
                self.is_active = self.gamepad is not None

    def retry_init(self) -> bool:
        """Attempts to reinitialize if drivers/permissions were granted after startup."""
        if IS_WINDOWS:
            if self.gamepad is None or self.keyboard is None:
                self._init_devices()
            self._refresh_windows_active()
            return self.is_active
        if not self.is_active:
            self._init_devices()
        return self.is_active

    def set_mode(self, mode: str) -> bool:
        """Switch active mode ('gamepad', 'keyboard_wasd', 'keyboard_arrows', 'hybrid')."""
        valid_modes = ["gamepad", "keyboard_wasd", "keyboard_arrows", "hybrid"]
        if mode not in valid_modes:
            return False
        self._release_all_keys()
        self.mode = mode
        if IS_WINDOWS:
            self._refresh_windows_active()
        return True

    def _release_all_keys(self):
        """Releases any held virtual keyboard keys (Linux & Windows)."""
        if IS_WINDOWS:
            if self.keyboard and hasattr(self.keyboard, "release_all"):
                try:
                    self.keyboard.release_all()
                except Exception:
                    pass
            return
        if self.keyboard and self.held_keys:
            for key_code in list(self.held_keys):
                try:
                    self.keyboard.write(e.EV_KEY, key_code, 0)
                except Exception:
                    pass
            try:
                self.keyboard.syn()
            except Exception:
                pass
            self.held_keys.clear()

    def _set_key(self, key_code: int, press: bool):
        """Safely updates virtual keyboard key state."""
        if not self.keyboard or IS_WINDOWS:
            return
        if press and key_code not in self.held_keys:
            self.keyboard.write(e.EV_KEY, key_code, 1)
            self.held_keys.add(key_code)
        elif not press and key_code in self.held_keys:
            self.keyboard.write(e.EV_KEY, key_code, 0)
            self.held_keys.remove(key_code)

    def dispatch_input(self, data: Dict[str, Any]):
        """Dispatches phone control packets to virtual devices."""
        if not IS_WINDOWS and not self.is_active:
            if self._is_uinput_writable():
                self._init_devices()
            if not self.is_active:
                return

        try:
            # WINDOWS DISPATCH
            if IS_WINDOWS:
                if self.gamepad and self.mode in ["gamepad", "hybrid"]:
                    self._update_windows_gamepad(data)
                if self.keyboard and self.mode in ["keyboard_wasd", "keyboard_arrows", "hybrid"]:
                    self._update_windows_keyboard(data)
                return

            # LINUX DISPATCH
            if self.gamepad and self.mode in ["gamepad", "hybrid"]:
                self._update_linux_gamepad(data)

            if self.keyboard and self.mode in ["keyboard_wasd", "keyboard_arrows", "hybrid"]:
                self._update_linux_keyboard(data)

        except Exception:
            pass

    def _update_windows_gamepad(self, data: Dict[str, Any], vg_module=None):
        """Translates phone input to Windows ViGEmBus Xbox 360 controller."""
        vg_mod = vg_module or vg
        gp = self.gamepad
        if gp is None or vg_mod is None:
            return
        mode = data.get("mode", "racepad")
        buttons = data.get("buttons", {})

        if mode == "racepad":
            val = max(-32768, min(32767, int(data.get("steering", 0) * 32767)))
            gp.left_joystick(x_value=val, y_value=0)
            gp.right_joystick(x_value=0, y_value=0)

            gas = max(0, min(255, int(data.get("throttle", 0) * 255)))
            gp.right_trigger(value=gas)

            brk = max(0, min(255, int(data.get("brake", 0) * 255)))
            gp.left_trigger(value=brk)

            press_a = bool(data.get("handbrake") or buttons.get("handbrake") or buttons.get("a"))
            press_rb = bool(data.get("shiftUp") or buttons.get("rb") or buttons.get("gear_up"))
            press_lb = bool(data.get("shiftDown") or buttons.get("lb") or buttons.get("gear_down"))
        else:
            ls = data.get("leftStick", {})
            lx = max(-32768, min(32767, int(ls.get("x", 0) * 32767)))
            ly = max(-32768, min(32767, int(ls.get("y", 0) * 32767)))  # Positive Cartesian is UP
            gp.left_joystick(x_value=lx, y_value=ly)

            rs = data.get("rightStick", {})
            rx = max(-32768, min(32767, int(rs.get("x", 0) * 32767)))
            ry = max(-32768, min(32767, int(rs.get("y", 0) * 32767)))
            gp.right_joystick(x_value=rx, y_value=ry)

            gp.right_trigger(value=255 if buttons.get("rt") else 0)
            gp.left_trigger(value=255 if buttons.get("lt") else 0)

            press_a = bool(buttons.get("a") or data.get("handbrake") or buttons.get("handbrake"))
            press_rb = bool(buttons.get("rb") or data.get("shiftUp") or buttons.get("gear_up"))
            press_lb = bool(buttons.get("lb") or data.get("shiftDown") or buttons.get("gear_down"))

        # Resolve each physical Xbox 360 button once so aliases (lights/y, cam/back, shift/rb) never clobber each other
        btn_states = {
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_A: press_a,
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_B: bool(buttons.get("b")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_X: bool(buttons.get("x")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_Y: bool(buttons.get("y") or buttons.get("lights")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_SHOULDER: press_lb,
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_RIGHT_SHOULDER: press_rb,
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_START: bool(buttons.get("start")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_BACK: bool(buttons.get("back") or buttons.get("cam")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_LEFT_THUMB: bool(buttons.get("horn")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_UP: bool(buttons.get("dpad_up")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_DOWN: bool(buttons.get("dpad_down")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_LEFT: bool(buttons.get("dpad_left")),
            vg_mod.XUSB_BUTTON.XUSB_GAMEPAD_DPAD_RIGHT: bool(buttons.get("dpad_right")),
        }
        for btn, pressed in btn_states.items():
            if pressed:
                gp.press_button(button=btn)
            else:
                gp.release_button(button=btn)

        gp.update()

    def _update_linux_gamepad(self, data: Dict[str, Any]):
        gp = self.gamepad
        mode = data.get("mode", "racepad")
        buttons = data.get("buttons", {})

        if mode == "racepad":
            if "steering" in data:
                steer_val = max(-32768, min(32767, int(data["steering"] * 32767)))
                gp.write(e.EV_ABS, e.ABS_X, steer_val)

            # Throttle / RT (0..255)
            gas_val = max(0, min(255, int(data.get("throttle", 0) * 255)))
            gp.write(e.EV_ABS, e.ABS_RZ, gas_val)

            # Brake / LT (0..255)
            brk_val = max(0, min(255, int(data.get("brake", 0) * 255)))
            gp.write(e.EV_ABS, e.ABS_Z, brk_val)

            # Handbrake / A button
            gp.write(e.EV_KEY, e.BTN_A, 1 if (data.get("handbrake") or buttons.get("handbrake") or buttons.get("a")) else 0)

            # Sequential Shift Up (RB) / Shift Down (LB)
            gp.write(e.EV_KEY, e.BTN_TR, 1 if (data.get("shiftUp") or buttons.get("rb") or buttons.get("gear_up")) else 0)
            gp.write(e.EV_KEY, e.BTN_TL, 1 if (data.get("shiftDown") or buttons.get("lb") or buttons.get("gear_down")) else 0)

        elif mode == "gamepad":
            ls = data.get("leftStick", {})
            lx = max(-32768, min(32767, int(ls.get("x", 0) * 32767)))
            ly = max(-32768, min(32767, int(-ls.get("y", 0) * 32767)))
            gp.write(e.EV_ABS, e.ABS_X, lx)
            gp.write(e.EV_ABS, e.ABS_Y, ly)

            rs = data.get("rightStick", {})
            rx = max(-32768, min(32767, int(rs.get("x", 0) * 32767)))
            ry = max(-32768, min(32767, int(-rs.get("y", 0) * 32767)))
            gp.write(e.EV_ABS, e.ABS_RX, rx)
            gp.write(e.EV_ABS, e.ABS_RY, ry)

            # LB & RB (Bumpers / Shoulders)
            gp.write(e.EV_KEY, e.BTN_TL, 1 if (buttons.get("lb") or data.get("shiftDown")) else 0)
            gp.write(e.EV_KEY, e.BTN_TR, 1 if (buttons.get("rb") or data.get("shiftUp")) else 0)

            # LT & RT (Triggers: pure analog 0..255 in gamepad mode, isolated from sticks)
            gas_val = 255 if buttons.get("rt") else 0
            gp.write(e.EV_ABS, e.ABS_RZ, gas_val)

            brk_val = 255 if buttons.get("lt") else 0
            gp.write(e.EV_ABS, e.ABS_Z, brk_val)

            gp.write(e.EV_KEY, e.BTN_A, 1 if (buttons.get("a") or data.get("handbrake")) else 0)

        # Common Action Buttons (B, X, Y, START, BACK, HORN, CAM)
        gp.write(e.EV_KEY, e.BTN_B, 1 if buttons.get("b") else 0)
        gp.write(e.EV_KEY, e.BTN_X, 1 if buttons.get("x") else 0)
        gp.write(e.EV_KEY, e.BTN_Y, 1 if (buttons.get("y") or buttons.get("lights")) else 0)
        gp.write(e.EV_KEY, e.BTN_START, 1 if buttons.get("start") else 0)
        gp.write(e.EV_KEY, e.BTN_SELECT, 1 if (buttons.get("back") or buttons.get("cam")) else 0)
        gp.write(e.EV_KEY, e.BTN_THUMBL, 1 if buttons.get("horn") else 0)

        # D-pad Hat (ABS_HAT0X, ABS_HAT0Y)
        hat_x = 1 if buttons.get("dpad_right") else (-1 if buttons.get("dpad_left") else 0)
        gp.write(e.EV_ABS, e.ABS_HAT0X, hat_x)

        hat_y = 1 if buttons.get("dpad_down") else (-1 if buttons.get("dpad_up") else 0)
        gp.write(e.EV_ABS, e.ABS_HAT0Y, hat_y)

        gp.syn()

    def _compute_keyboard_actions(self, data: Dict[str, Any]) -> Dict[str, bool]:
        """Maps Racepad and Gamepad phone states to canonical keyboard actions."""
        steering = data.get("steering", 0.0)
        throttle = data.get("throttle", 0.0)
        brake = data.get("brake", 0.0)
        handbrake = bool(data.get("handbrake", False))
        buttons = data.get("buttons", {})
        ls = data.get("leftStick", {})
        ls_x = ls.get("x", 0.0)
        ls_y = ls.get("y", 0.0)

        steer_deadzone = 0.18
        pedal_deadzone = 0.15
        stick_deadzone = 0.25

        accel_on = (throttle > pedal_deadzone) or (ls_y > stick_deadzone) or bool(buttons.get("rt"))
        brake_on = (brake > pedal_deadzone) or (ls_y < -stick_deadzone) or bool(buttons.get("lt"))
        left_on = (steering < -steer_deadzone) or (ls_x < -stick_deadzone)
        right_on = (steering > steer_deadzone) or (ls_x > stick_deadzone)
        space_on = handbrake or bool(buttons.get("handbrake"))
        shift_up_on = bool(data.get("shiftUp") or data.get("nos") or buttons.get("rb") or buttons.get("gear_up"))
        shift_down_on = bool(data.get("shiftDown") or buttons.get("lb") or buttons.get("gear_down"))

        desired = {k: False for k in WIN_KEY_SPECS}
        if self.mode in ["keyboard_wasd", "hybrid"]:
            desired["W"] = accel_on
            desired["S"] = brake_on
            desired["A"] = left_on
            desired["D"] = right_on
            desired["UP"] = bool(buttons.get("dpad_up"))
            desired["DOWN"] = bool(buttons.get("dpad_down"))
            desired["LEFT"] = bool(buttons.get("dpad_left"))
            desired["RIGHT"] = bool(buttons.get("dpad_right"))
        elif self.mode == "keyboard_arrows":
            desired["UP"] = accel_on or bool(buttons.get("dpad_up"))
            desired["DOWN"] = brake_on or bool(buttons.get("dpad_down"))
            desired["LEFT"] = left_on or bool(buttons.get("dpad_left"))
            desired["RIGHT"] = right_on or bool(buttons.get("dpad_right"))

        desired["SPACE"] = space_on
        desired["LSHIFT"] = shift_up_on
        desired["LCTRL"] = shift_down_on
        desired["ENTER"] = bool(buttons.get("a"))
        desired["ESC"] = bool(buttons.get("b"))
        desired["C"] = bool(buttons.get("x") or buttons.get("cam"))
        desired["R"] = bool(buttons.get("y") or buttons.get("lights"))
        return desired

    def _update_windows_keyboard(self, data: Dict[str, Any]):
        """Translates phone input to Windows hardware-scancode SendInput events."""
        if not self.keyboard or not hasattr(self.keyboard, "apply_states"):
            return
        desired = self._compute_keyboard_actions(data)
        self.keyboard.apply_states(desired)

    def _update_linux_keyboard(self, data: Dict[str, Any]):
        kb = self.keyboard
        desired = self._compute_keyboard_actions(data)
        key_map = {
            "W": e.KEY_W,
            "A": e.KEY_A,
            "S": e.KEY_S,
            "D": e.KEY_D,
            "UP": e.KEY_UP,
            "DOWN": e.KEY_DOWN,
            "LEFT": e.KEY_LEFT,
            "RIGHT": e.KEY_RIGHT,
            "SPACE": e.KEY_SPACE,
            "LSHIFT": e.KEY_LEFTSHIFT,
            "LCTRL": e.KEY_LEFTCTRL,
            "ENTER": e.KEY_ENTER,
            "ESC": e.KEY_ESC,
            "C": e.KEY_C,
            "R": e.KEY_R,
        }
        for name, ec in key_map.items():
            self._set_key(ec, desired[name])
        kb.syn()

    def get_status(self) -> Dict[str, Any]:
        """Returns the current state of virtual devices."""
        if IS_WINDOWS:
            devices = []
            if self.gamepad is not None:
                devices.append({
                    "type": "gamepad",
                    "name": "Xbox 360 Controller for Windows (ViGEmBus)",
                    "vendor": "0x045e",
                    "product": "0x028e",
                    "active": True
                })
            if self.keyboard is not None:
                devices.append({
                    "type": "keyboard",
                    "name": "Windows Hardware-Scancode Keyboard (SendInput)",
                    "active": True
                })
            return {
                "supported": HAS_VGAMEPAD,
                "keyboard_supported": True,
                "platform": "windows",
                "uinput_accessible": True,
                "gamepad_active": self.gamepad is not None,
                "keyboard_active": self.keyboard is not None,
                "active": self.is_active,
                "mode": self.mode,
                "error": self.error_message,
                "devices": devices
            }

        writable = self._is_uinput_writable()
        return {
            "supported": HAS_EVDEV,
            "platform": "linux",
            "uinput_accessible": writable,
            "active": self.is_active,
            "mode": self.mode,
            "error": self.error_message,
            "devices": [
                {
                    "type": "gamepad",
                    "name": "Gameplay Virtual Steering Wheel & Gamepad",
                    "vendor": "0x045e",
                    "product": "0x028e",
                    "active": self.gamepad is not None
                },
                {
                    "type": "keyboard",
                    "name": "Gameplay Virtual Keyboard",
                    "active": self.keyboard is not None
                }
            ] if self.is_active else []
        }

    def close(self):
        """Safely release and close virtual devices."""
        self._release_all_keys()
        if self.gamepad:
            try:
                self.gamepad.close()
            except Exception:
                pass
            self.gamepad = None
        if self.keyboard:
            try:
                self.keyboard.close()
            except Exception:
                pass
            self.keyboard = None
        self.is_active = False


# Standalone runner for CLI execution
async def standalone_main():
    print("=" * 60)
    print(f"   🎮 GAMEPLAY VIRTUAL GAMEPAD BRIDGE ({'WINDOWS' if IS_WINDOWS else 'LINUX'})")
    print("=" * 60)

    controller = GameplayVirtualController(mode="gamepad")
    if not controller.is_active:
        print(f"Error: {controller.error_message}")
        if not IS_WINDOWS:
            print("\nTo fix permissions permanently without sudo:")
            print("  bash setup_pc.sh")
            print("\nOr run directly with sudo:")
            print("  sudo python3 virtual_gamepad.py")
        sys.exit(1)

    print("✓ Virtual Xbox 360 Controller ready.")
    print("Connecting to local Gameplay server on ws://localhost:8765...")

    try:
        import websockets
    except ImportError:
        print("Error: websockets library missing. Run: pip install websockets")
        sys.exit(1)

    uri = "ws://localhost:8765"
    while True:
        try:
            async with websockets.connect(uri) as ws:
                await ws.send(json.dumps({"type": "handshake", "role": "pc"}))
                print("✓ Connected to Gameplay Server! Ready to drive in any game.")
                async for msg_str in ws:
                    try:
                        data = json.loads(msg_str)
                        if data.get("type") == "input":
                            controller.dispatch_input(data)
                    except Exception:
                        pass
        except Exception as err:
            print(f"Waiting for Gameplay server... ({err})")
            await asyncio.sleep(2)


if __name__ == "__main__":
    try:
        asyncio.run(standalone_main())
    except KeyboardInterrupt:
        print("\n[Virtual Gamepad] Stopped.")
