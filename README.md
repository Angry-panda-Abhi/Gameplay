# Gameplay — Smartphone Steering Wheel & Virtual Game Controller

Turn your Android or iPhone into a **low-latency racing wheel, virtual Xbox 360 gamepad, and PC keyboard/mouse** for Steam, offline PC games, and browser games.

---

## 1. Download & Install (Zero Coding Needed)

Download the file for your device from **[GitHub Releases](https://github.com/Angry-panda-Abhi/Gameplay/releases/latest)** (only compiled installers are published here):

### Windows 10 / 11
- **Recommended:** Download **`GameplaySetup-2.0.0-win64.exe`**
  1. Double-click the installer and click **Next -> Install**.
  2. When asked during setup, click **Yes** to install the **Xbox 360 controller driver (ViGEmBus)** and **Windows Firewall** rule.
  3. Launch **Gameplay** from your Desktop or Start Menu icon.
- **Portable Option:** Download **`gameplay-windows-x64.zip`**, extract the folder, and double-click **`gameplay-tray.exe`**.

### Linux (Ubuntu / Debian / SteamOS / Fedora)
- Download **`gameplay-linux-x86_64.tar.gz`**, extract it, then run once in a terminal:
  ```bash
  bash install_uinput.sh
  ./gameplay --app
  ```

### Android App (Recommended for Phone)
- Download **`Gameplay-2.0.0.apk`** on your Android phone and install it.
- No Play Store account, no browser URL typing, and no HTTPS certificate warnings:
  - **Over Wi-Fi / Hotspot:** Open Gameplay on PC + Phone -> tap your PC name -> enter the **fresh 4-digit PIN** shown on your PC screen.
  - **Over USB Cable:** Plug in your USB cable (enable USB Tethering or click **CONNECT ANDROID (USB)** on PC) -> connects directly with **no PIN required**.
- Closing either app disconnects immediately.

---

## 2. Connect Your Phone (Pick Any 1 Option)

When the **Gameplay** app opens on your PC:

### Option A — Wi-Fi or Phone Hotspot (Wireless)
1. Put your phone and PC on the **same Wi-Fi network** (or turn on your phone's **Wi-Fi Hotspot** and connect your PC to it).
2. Click the **`QR: HTTPS (GYRO)`** button above the QR code so motion steering is enabled.
3. Scan the **QR code** with your phone camera.
   > *First time only:* If your phone shows a local certificate warning, tap **Advanced -> Proceed**.

### Option B — USB Tethering (No Router Needed)
1. Plug your phone into your PC with a USB cable.
2. Turn **ON** **USB Tethering** in your phone's Settings -> Network / Hotspot.
3. On the PC app, click the **`USB Tether (...)`** chip above the QR code, switch to **`QR: HTTPS (GYRO)`**, and scan or open the link.

### Option C — 1-Click USB Cable Mode (Android, Zero Lag)
1. Plug your Android phone into your PC with a **data USB cable**.
2. Enable **USB Debugging** on your phone (*Settings -> Developer Options -> USB Debugging*).
3. In the PC app, click **`CONNECT ANDROID (USB)`**.
   - Accept the *"Allow USB debugging"* popup on your phone if shown.
   - Gameplay automatically opens the controller page on your phone over `localhost` with zero Wi-Fi lag and no HTTPS popup!

---

## 3. Troubleshooting Tips
- **Controller buttons show on web dashboard, but offline game doesn't react?**
  - Switch between **`XBOX 360 WHEEL & PAD`** (for controller games) and **`KEYBOARD WASD`** / **`HYBRID`** (for keyboard/browser games).
  - On Windows, if your game runs **as Administrator**, right-click **Gameplay** and choose **Run as Administrator**.
  - On Windows, make sure your Wi-Fi network profile is set to **Private** (Windows Settings -> Network -> Properties -> Private network).
