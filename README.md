<p align="center">
  <img src="public/assets/logo.svg" alt="Gameplay Logo" width="110" />
</p>

# Gameplay - Sim Companion & PC Game Controller

Turn any smartphone into a precision motion-controlled racing steering wheel, pedal set, and gamepad for **any PC game** simply by downloading and completing the one-time PC setup.

**Author**: [Angry-panda-Abhi](https://github.com/Angry-panda-Abhi)

---

## 🎯 Play ANY Game on PC

Gameplay provides a hardware kernel-level bridge so your phone acts as a real controller directly in Windows & Linux:

1. **🏎️ Steam & PC Racing Simulators (Xbox 360 Controller / XInput)**:
   - **Supported Games**: *Assetto Corsa*, *Assetto Corsa Competizione*, *BeamNG.drive*, *Euro Truck Simulator 2*, *American Truck Simulator*, *Forza Horizon 4 & 5*, *F1 23/24*, *Project CARS*, *Dirt Rally*, *WRC*, *Rocket League*, *GTA V*.
   - **Capabilities**:
     - True 900° lock-to-lock analog steering wheel (`ABS_X`).
     - Progressive analog gas trigger (`RT` / `ABS_RZ`).
     - Progressive analog brake trigger (`LT` / `ABS_Z`).
     - Sequential paddle shifters (`LB` / `RB`).
     - Handbrake button (`A`), NOS boost, and camera view toggle.

2. **⌨️ Keyboard-Only & Arcade Games (Virtual Keyboard WASD / Arrows)**:
   - **Supported Games**: *TrackMania*, *Need for Speed Most Wanted/Underground*, *OutRun*, retro flash racers, and browser games.
   - **Capabilities**: Phone tilt and pedal touches automatically press `W`, `A`, `S`, `D`, and `Space` at the OS kernel level.

3. **🕹️ Emulators (PS2 / PS3 / Switch / Retro)**:
   - **Supported Emulators**: *RPCS3*, *PCSX2*, *Dolphin*, *DuckStation*, *RetroArch*, *PPSSPP*.
   - **Capabilities**: Instantly recognized as an Xbox 360 controller with full analog axis mapping.

---

## 📥 How to Download & Play

### Option 1: Direct GitHub Download (Easiest for Everyone)
Anyone visiting this repository can start playing immediately in 1 click:
1. Click the green **`<> Code`** button at the top right of this page and select **"Download ZIP"**.
2. Extract the downloaded `Gameplay-main.zip` folder (or [gameplay-pc-companion.zip](public/downloads/gameplay-pc-companion.zip)).
3. Launch:
   - **On Windows**: Run **`windows\setup_windows.bat`** once, then double-click **`run_windows.bat`**! (Automatically checks Python, installs ViGEmBus Xbox 360 + SendInput keyboard support, configures Firewall, and opens the dashboard).
   - **On Linux**: Double-click **`run.sh`** or run `bash setup_pc.sh`.

### Option 2: Linux One-Line Terminal Installer
On Ubuntu, Debian, Fedora, Arch, or Linux Mint, open a terminal and run:
```bash
curl -fsSL https://raw.githubusercontent.com/Angry-panda-Abhi/Gameplay/main/install.sh | bash
```
This automatically configures the Xbox 360 controller driver, adds the **Gameplay** application icon to your Desktop & Applications Menu, and launches the companion.

### Option 3: Pre-Compiled GitHub Release Binaries
If a release is published under the **Releases** tab:
- **Windows (`x64`)**: Download `gameplay-windows-x64.zip`, extract, and double-click `gameplay.exe`.
- **Linux (`x86_64`)**: Download `gameplay-linux-x86_64.tar.gz`, extract, and run `./gameplay`.

### Option 4: Mobile Phone Controller (PWA App)
When visiting your PC's controller URL on your smartphone (`http://<PC_IP>:8080/phone` or `https://<PC_IP>:8443/phone`):
- Tap **"Add to Home Screen"** / **"Install App"** in your browser menu.
- Gameplay installs directly to your phone's home screen with its red-blue controller icon and launches full-screen in landscape mode!

---

## 🚀 Run From Source

### On Linux (Ubuntu / Debian / Arch / Fedora):
1. Run the one-step setup script in the Gameplay folder:
   ```bash
   cd Gameplay
   bash setup_pc.sh
   ```
   *What this does:*
   - Configures `/etc/udev/rules.d/99-gameplay-uinput.rules` for non-root `/dev/uinput` access.
   - Adds your user to the `uinput` group.
   - Creates a **Gameplay** clickable application icon directly on your Desktop and Application Menu (`~/Desktop/Gameplay.desktop`).
   - Launches the companion server and opens the dashboard in your browser.

2. Double-click the **Gameplay** desktop shortcut anytime you want to play!

### On Windows:
1. Open the `windows/` folder and double-click `setup_windows.bat` (or run `run_windows.bat` from the root folder).
2. It installs `websockets` + `vgamepad`, sets up the Microsoft Xbox 360 ViGEmBus driver, enables offline Win32 `SendInput` hardware-scancode keyboard emulation, and adds Windows Firewall rules.

---

## 📱 Connecting Your Smartphone

1. Open your browser on PC to:
   ```
   http://localhost:8080/pc
   ```
2. Connect your phone:
   - **Wi-Fi**: Scan the QR code displayed on the screen with your phone camera, or visit:
     `https://<YOUR_PC_IP>:8443/phone` (or `http://<YOUR_PC_IP>:8080/phone`).
   - **USB Cable (Zero Lag)**: Plug your phone into your PC with a USB cable and enable **USB Tethering** in your phone's Settings.
3. Hold your phone horizontally like a racing wheel.
4. Tap the center **CALIBRATE (ZERO)** button while holding your phone straight.

---

## 🕹️ In-Game Mapping Guide

### Steam (Assetto Corsa, BeamNG.drive, Euro Truck Simulator 2):
1. Connect your phone to Gameplay.
2. In Steam, go to **Settings &rarr; Controller &rarr; General Controller Settings**. You will see **"Microsoft Xbox 360 Controller"** detected.
3. Launch your game:
   - **Steering**: Bind to Left Stick Horizontal (`ABS_X`).
   - **Throttle**: Bind to Right Trigger (`RT`).
   - **Brake**: Bind to Left Trigger (`LT`).
   - **Shift Up / Down**: Bind to Right Bumper (`RB`) and Left Bumper (`LB`).

### TrackMania & Keyboard Games:
1. On the PC Dashboard (`http://localhost:8080/pc`), click the **"KEYBOARD WASD"** profile.
2. Launch TrackMania or any keyboard game — tilting your phone will now steer (`A` / `D`), and pedals will accelerate (`W`) and brake (`S`).

---

## 🧪 Automated Test Verification

Gameplay includes automated test coverage:
```bash
python3 tests/test_gameplay.py
python3 tests/test_components.py
python3 tests/test_pc_gamepad.py
python3 tests/test_windows_support.py
python3 tests/test_browser_features.py
```
- Multi-touch pedal isolation (zero cross-talk between feet).
- 900° drift-free sensor fusion and complementary filter math.
- Xbox 360 controller axis scaling and uinput event integrity.
- Keyboard WASD deadzone thresholding.
- Network API and WebSocket real-time telemetry streaming.
