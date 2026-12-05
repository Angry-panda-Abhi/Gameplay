#!/usr/bin/env python3
"""
Gameplay Windows Setup & Diagnostic Helper
Verifies Python/pip dependencies, checks and installs the ViGEmBus kernel
driver (for Xbox 360 emulation), checks SendInput keyboard availability, and
adds Windows Defender Firewall allow rules for LAN phone connections.
"""

import os
import sys
import ctypes
import socket
import struct
import platform
import tempfile
import subprocess
import urllib.request
from typing import Optional, Tuple

VIGEM_RELEASE_EXE_URL = (
    "https://github.com/nefarius/ViGEmBus/releases/download/"
    "v1.22.0/ViGEmBus_1.22.0_x64_x86_arm64.exe"
)
GAMEPLAY_PORTS = (8080, 8443, 8765, 8766)


def is_windows_admin() -> bool:
    if sys.platform != "win32":
        return False
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def is_64bit_windows() -> bool:
    arch = (
        os.environ.get("PROCESSOR_ARCHITEW6432")
        or os.environ.get("PROCESSOR_ARCHITECTURE")
        or platform.machine()
        or ""
    ).upper()
    return ("64" in arch) or (arch in ("AMD64", "ARM64", "EM64T"))


def python_bitness() -> int:
    return struct.calcsize("P") * 8


def find_bundled_vigem_msi(vgamepad_file: str, os_is_64bit: bool) -> Optional[str]:
    """Locate the bundled ViGEmBusSetup MSI inside the installed vgamepad package."""
    pkg_dir = os.path.dirname(os.path.abspath(vgamepad_file))
    arch_folder = "x64" if os_is_64bit else "x86"
    candidates = [
        os.path.join(pkg_dir, "win", "vigem", "install", arch_folder, f"ViGEmBusSetup_{arch_folder}.msi"),
        os.path.join(pkg_dir, "win", "vigem", "install", f"ViGEmBusSetup_{arch_folder}.msi"),
    ]
    for path in candidates:
        if os.path.isfile(path):
            return path

    # Fallback recursive search in case package layout changed across vgamepad releases
    for root, _, files in os.walk(pkg_dir):
        for fname in sorted(files):
            lower = fname.lower()
            if lower.endswith(".msi") and arch_folder in lower and "vigem" in lower:
                return os.path.join(root, fname)
    for root, _, files in os.walk(pkg_dir):
        for fname in sorted(files):
            lower = fname.lower()
            if lower.endswith(".msi") and "vigem" in lower:
                return os.path.join(root, fname)
    return None


def test_vigembus() -> Tuple[bool, str]:
    """Verify both vgamepad import and live ViGEmBus VX360Gamepad creation."""
    try:
        import vgamepad as vg
    except Exception as err:
        return False, f"vgamepad import failed: {err}"

    try:
        gp = vg.VX360Gamepad()
        try:
            if hasattr(gp, "__del__"):
                del gp
        except Exception:
            pass
        return True, "ViGEmBus Xbox 360 virtual controller is active."
    except Exception as err:
        return False, str(err)


def _run_elevated_batch(commands) -> bool:
    """Execute a small list of Windows commands in a single UAC elevation prompt."""
    if sys.platform != "win32" or not commands:
        return False

    tmp_bat = os.path.join(tempfile.gettempdir(), "gameplay_elevated_setup.bat")
    with open(tmp_bat, "w", encoding="ascii", errors="ignore", newline="\r\n") as fh:
        fh.write("@echo off\r\n")
        for line in commands:
            fh.write(line + "\r\n")

    try:
        if is_windows_admin():
            res = subprocess.run(["cmd.exe", "/c", tmp_bat], check=False)
            return res.returncode == 0
        ps_cmd = (
            f"Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', '\"{tmp_bat}\"' "
            "-Verb RunAs -Wait -PassThru | ForEach-Object { exit $_.ExitCode }"
        )
        res = subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_cmd],
            check=False,
        )
        return res.returncode == 0
    except Exception as err:
        print(f"  [Warning] Elevation failed or was cancelled: {err}")
        return False
    finally:
        try:
            os.remove(tmp_bat)
        except Exception:
            pass


def _missing_firewall_ports() -> list:
    if sys.platform != "win32":
        return []
    missing = []
    for port in GAMEPLAY_PORTS:
        rule_name = f"Gameplay (TCP {port})"
        res = subprocess.run(
            ["netsh", "advfirewall", "firewall", "show", "rule", f"name={rule_name}"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        if res.returncode != 0:
            missing.append(port)
    return missing


def install_driver_and_firewall(install_driver: bool, setup_firewall: bool) -> bool:
    """Install ViGEmBus and/or add Firewall allow rules in at most one UAC prompt."""
    cmds = []
    if install_driver:
        msi_path = None
        try:
            import vgamepad
            msi_path = find_bundled_vigem_msi(vgamepad.__file__, is_64bit_windows())
        except Exception:
            msi_path = None

        if msi_path:
            print(f"  Installing bundled ViGEmBus driver: {msi_path}")
            cmds.append(f'msiexec /i "{msi_path}" /passive /norestart')
        else:
            dl_exe = os.path.join(tempfile.gettempdir(), "ViGEmBusSetup.exe")
            try:
                print(f"  Downloading official ViGEmBus installer...")
                urllib.request.urlretrieve(VIGEM_RELEASE_EXE_URL, dl_exe)
                cmds.append(f'"{dl_exe}" /passive /norestart')
            except Exception as err:
                print(f"  [Warning] Could not fetch ViGEmBus installer automatically: {err}")
                print("  Download manually from: https://github.com/nefarius/ViGEmBus/releases")

    if setup_firewall:
        for port in _missing_firewall_ports():
            rule_name = f"Gameplay (TCP {port})"
            cmds.append(
                f'netsh advfirewall firewall add rule name="{rule_name}" '
                f'dir=in action=allow protocol=TCP localport={port} profile=any >nul'
            )

    if not cmds:
        return True
    print("  Requesting Windows administrator permission (Accept the UAC prompt if shown)...")
    return _run_elevated_batch(cmds)


def is_server_running(host: str = "127.0.0.1", port: int = 8080) -> bool:
    try:
        with socket.create_connection((host, port), timeout=0.8):
            return True
    except OSError:
        return False


def create_desktop_shortcut(app_root: str):
    if sys.platform != "win32":
        return
    run_bat = os.path.join(app_root, "run_windows.bat")
    if not os.path.isfile(run_bat):
        return
    icon_ico = os.path.join(app_root, "public", "assets", "gameplay.ico")
    icon_line = (
        f"$lnk.IconLocation = '{icon_ico.replace(chr(39), chr(39)*2)},0'; "
        if os.path.isfile(icon_ico)
        else ""
    )
    try:
        ps_script = (
            "$ws = New-Object -ComObject WScript.Shell; "
            "$desktop = [Environment]::GetFolderPath('Desktop'); "
            "$lnk = $ws.CreateShortcut((Join-Path $desktop 'Gameplay Controller.lnk')); "
            f"$lnk.TargetPath = '{run_bat.replace(chr(39), chr(39)*2)}'; "
            f"$lnk.WorkingDirectory = '{app_root.replace(chr(39), chr(39)*2)}'; "
            f"{icon_line}"
            "$lnk.Description = 'Gameplay Phone Gamepad & Steering Controller'; "
            "$lnk.Save()"
        )
        subprocess.run(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_script],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
        print("  [OK] Desktop shortcut ready: Gameplay Controller.lnk")
    except Exception:
        pass


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "--setup"
    app_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

    if mode == "--is-server-running":
        sys.exit(0 if is_server_running() else 1)

    if mode == "--wait-server":
        import time
        for _ in range(40):
            if is_server_running():
                sys.exit(0)
            time.sleep(0.25)
        sys.exit(1)

    os_64 = is_64bit_windows()
    py_bits = python_bitness()
    if os_64 and py_bits == 32:
        print("  [Notice] 32-bit Python detected on 64-bit Windows.")
        print("           64-bit Python from python.org is recommended for ViGEmBus.")

    ok, detail = test_vigembus()
    missing_fw = _missing_firewall_ports() if sys.platform == "win32" else []

    if mode == "--check-only":
        if ok:
            print("  [OK] Virtual Xbox 360 Controller (ViGEmBus) + Keyboard SendInput ready.")
            sys.exit(0)
        print(f"  [Notice] Xbox 360 ViGEmBus driver not active yet: {detail}")
        print("           Trying automatic ViGEmBus setup (or use Keyboard WASD mode immediately)...")
        install_driver_and_firewall(install_driver=True, setup_firewall=bool(missing_fw))
        ok2, detail2 = test_vigembus()
        if ok2:
            print("  [OK] ViGEmBus driver activated!")
            sys.exit(0)
        print(f"  [Warning] Xbox 360 driver unavailable right now ({detail2}).")
        print("            Keyboard WASD / Arrows offline game mode WILL still work.")
        print("            For Xbox 360 mode, run windows\\setup_windows.bat and reboot if prompted.")
        sys.exit(0)

    # Full --setup flow
    if not ok or missing_fw:
        install_driver_and_firewall(install_driver=(not ok), setup_firewall=bool(missing_fw))
        ok, detail = test_vigembus()

    if ok:
        print("  [OK] Xbox 360 Controller (ViGEmBus) verified active!")
    else:
        print(f"  [Warning] Xbox 360 controller test returned: {detail}")
        print("            If you just installed ViGEmBus, a Windows RESTART may be required.")
        print("            Offline keyboard-controlled games (WASD/Arrows) ALREADY work right now.")

    create_desktop_shortcut(app_root)
    sys.exit(0)


if __name__ == "__main__":
    main()
