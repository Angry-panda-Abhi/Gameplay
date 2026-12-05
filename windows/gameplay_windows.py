#!/usr/bin/env python3
"""
Gameplay Windows Standalone Controller Bridge
Connects to a local or remote Gameplay server over WebSocket and forwards phone
controls into Microsoft Xbox 360 Controller (ViGEmBus) or Win32 SendInput
Keyboard (WASD / Arrows) via GameplayVirtualController.
"""

import os
import sys
import json
import asyncio
import urllib.request

# Ensure parent repo root is importable when run from windows/ subfolder
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPT_DIR)
for _p in (REPO_ROOT, SCRIPT_DIR):
    if _p not in sys.path:
        sys.path.insert(0, _p)

if sys.platform == "win32":
    for _stream in (sys.stdout, sys.stderr):
        if hasattr(_stream, "reconfigure"):
            try:
                _stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass

try:
    import websockets
except ImportError:
    print("Error: 'websockets' is not installed. Run: pip install websockets")
    sys.exit(1)

from virtual_gamepad import GameplayVirtualController


class GameplayWindowsBridge:
    def __init__(self, host="localhost", port=8765, mode="gamepad"):
        self.host = host
        self.port = port
        self.controller = GameplayVirtualController(mode=mode)
        if self.controller.gamepad is not None:
            print("  [OK] Created virtual Xbox 360 Controller on Windows (ViGEmBus).")
        else:
            print(f"  [Notice] Xbox 360 ViGEmBus unavailable: {self.controller.error_message}")
            print("           Hardware-scancode Keyboard (SendInput) bridge is still active.")

    def handle_input(self, data):
        msg_mode = data.get("gamepad_mode")
        if msg_mode:
            self.controller.set_mode(msg_mode)
        self.controller.dispatch_input(data)

    async def run(self):
        uri = f"ws://{self.host}:{self.port}"
        print(f"Connecting to Gameplay Server on {uri}...")
        while True:
            try:
                async with websockets.connect(uri) as ws:
                    await ws.send(json.dumps({"type": "handshake", "role": "pc"}))
                    print("  [OK] Connected to Gameplay Server! Phone controls are live in Windows.")
                    async for msg_str in ws:
                        try:
                            msg = json.loads(msg_str)
                            msg_type = msg.get("type")
                            if msg_type == "gamepad_status" and msg.get("status", {}).get("mode"):
                                self.controller.set_mode(msg["status"]["mode"])
                            elif msg_type == "phone_status" and msg.get("gamepad_status", {}).get("mode"):
                                self.controller.set_mode(msg["gamepad_status"]["mode"])
                            elif msg_type == "input":
                                self.handle_input(msg)
                        except Exception:
                            pass
            except Exception as e:
                print(f"Waiting for Gameplay server... ({e})")
                await asyncio.sleep(2)


def _local_server_already_bridging() -> bool:
    try:
        with urllib.request.urlopen("http://127.0.0.1:8080/api/gamepad/status", timeout=1.0) as resp:
            status = json.loads(resp.read().decode("utf-8"))
            return bool(status.get("platform") == "windows" and (status.get("gamepad_active") or status.get("keyboard_active")))
    except Exception:
        return False


if __name__ == "__main__":
    host = sys.argv[1] if len(sys.argv) > 1 else "localhost"
    if host in ("localhost", "127.0.0.1") and _local_server_already_bridging():
        print("Gameplay server.py is already bridging Xbox 360 & Keyboard inputs directly.")
        sys.exit(0)

    bridge = GameplayWindowsBridge(host=host)
    try:
        asyncio.run(bridge.run())
    except KeyboardInterrupt:
        bridge.controller.close()
        print("\n[Gameplay Windows] Stopped.")
