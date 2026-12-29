# Gameplay — Turn Your Phone Into a PC Steering Wheel & Game Controller

Play any PC racing, arcade, emulator, browser, or action game using your smartphone as a **motion-controlled steering wheel, Xbox 360 gamepad, or keyboard & mouse** — completely free, private, and local to your own devices.

---

## 1. Which File Should I Download?

Download only what you need from **[GitHub Releases](https://github.com/Angry-panda-Abhi/Gameplay/releases/latest)**:

| File | For | When to Use It |
| :--- | :--- | :--- |
| **`GameplaySetup-2.0.5-win64.exe`** | **Windows 10 / 11 PC** *(Recommended)* | Full setup wizard with Desktop/Start Menu icons + automatic virtual controller & Wi-Fi Firewall setup. |
| **`gameplay-windows-x64.zip`** | **Windows 10 / 11 PC** *(Portable)* | No-install version — extract anywhere and double-click `gameplay-tray.exe`. |
| **`Gameplay-2.0.5.apk`** | **Android Phone** *(Recommended)* | Native Android controller app — auto-discovers your PC, includes built-in `SCAN QR`, USB Debugging cable play, offline layout customization, and auto-updates. |
| **`gameplay-linux-x86_64.tar.gz`** | **Ubuntu / Linux PC** | Extract, run `bash install_uinput.sh` once for controller/firewall permissions, then run `./gameplay --app`. |
| **`SHA256SUMS.txt`** | **Security Checksums** | Digital fingerprints to verify your download is original and unmodified. |

---

## 2. All Ways to Connect Your Phone to PC

### Way 1 — Home Wi-Fi (Easiest, No Cable Required)
1. Connect your PC and phone to the **same Wi-Fi network**.
2. Open **Gameplay** on PC and **Gameplay** on your Android phone — your PC appears automatically in the list.
3. Tap your PC and enter the **4-digit WI-FI PIN** shown on the PC screen, **OR** tap **`SCAN QR`** inside the app on the **`QR: APP`** toggle (no PIN needed!).
4. Scanning **`QR: APP`** with your phone camera also opens the Gameplay Android app directly without a browser.

### Way 2 — Phone Mobile Hotspot (Best on College/Office Wi-Fi or Slow Routers)
Many hostel, campus, and office Wi-Fi networks block devices from talking to each other.
1. Turn ON **Personal Hotspot** on your phone *(Mobile Data can stay **OFF** — no internet needed!)*.
2. Connect your PC to your phone's Hotspot Wi-Fi.
3. Open Gameplay on PC & phone -> tap **`SCAN`** or **`SCAN QR`** and play with crisp local speed!

### Way 3 — USB Cable via USB Debugging (`< 1 ms` Zero-PIN Cable Play)
Use a USB cable when Wi-Fi isn't available or you want ultra-stable zero-PIN wired play:
1. **Enable USB Debugging once on Android:**
   - Open phone **Settings -> About phone** -> tap **Build number** 7 times to unlock *Developer options*.
   - Open **Developer options** and turn ON **USB debugging** *(on Xiaomi/Redmi/POCO phones also turn ON **USB debugging (Security settings)**)*.
2. **Make sure `adb` is on your PC:** Install Android Platform Tools (`sudo apt install android-tools-adb` on Ubuntu/Debian, or add Google's `platform-tools` folder to `PATH` on Windows).
3. **Connect using any of these methods:**
   - **PC Dashboard 1-Click Button (Recommended):** Plug in a data USB cable, tap **Allow** on the phone's *"Allow USB debugging?"* popup, and click **`CONNECT ANDROID (USB)`** at the top of the PC Gameplay window.
   - **Phone App Button / Manual Command:** Tap **`USB CABLE`** inside the Android app anytime to open Developer Settings or connect immediately once the cable tunnel is ready (**no 4-digit PIN needed**). *(Advanced users without the PC dashboard open can also run `adb reverse tcp:8080 tcp:8080` in a terminal.)*

### Way 4 — Mobile Browser Fallback (iPhone / Without Installing APK)
- On iPhone or Android browsers, scan **`QR: HTTPS`** on the PC screen. Tap **Advanced -> Proceed** once if the browser warns about the PC's local self-signed HTTPS certificate.

---

## 3. Why Warnings Appear & Why Gameplay Is 100% Safe

Gameplay is a free independent open project without paid store/commercial publisher certificates yet. That is the **only** reason your phone or PC shows standard built-in warnings. Here is what each warning means:

1. **Windows: *"Windows protected your PC"* (SmartScreen)**
   - **Why it happens:** Windows shows SmartScreen on every new free `.exe` that isn't signed with an expensive commercial EV certificate yet.
   - **How to verify it's genuine:** Check its SHA-256 fingerprint against **`SHA256SUMS.txt`**:
     ```powershell
     certutil -hashfile GameplaySetup-2.0.5-win64.exe SHA256
     ```
     Once the hash matches `SHA256SUMS.txt`, click **More info -> Run anyway**.

2. **Windows: *Defender Firewall ("Allow access")***
   - **Why it happens:** Gameplay opens local LAN ports (`8080`, `8443`, `8765`, `8766`, `9876`, `9877`) so your phone can discover your PC over Wi-Fi/Hotspot.
   - **Why it's safe:** Nothing is ever shared outside your Wi-Fi/Hotspot. Click **Allow** (or set Wi-Fi to **Private** / click **ALLOW FIREWALL** in the PC window if prompted).

3. **Android: *"App from unknown source" / Google Play Protect warning***
   - **Why it happens:** Appears because `Gameplay-2.0.5.apk` comes from GitHub Releases instead of the Google Play Store.
   - **Why it's safe:** The app only asks for Wi-Fi/Network access, Camera (for `SCAN QR`), Vibration (for tactile & crash rumble), and Motion Sensors. Zero background ads, analytics, accounts, or file access. Verify `Gameplay-2.0.5.apk` against `SHA256SUMS.txt` and choose **Install anyway**.

4. **Android: *Developer Options & "Allow USB debugging?" RSA popup***
   - **Why it happens:** Only appears if you choose **USB Cable Mode (Way 3)** — Android warns whenever enabling Developer Options or linking a PC.
   - **Why it's safe:** Gameplay uses USB Debugging strictly to open a single local cable bridge on port `8080` (`127.0.0.1`) so your steering and pedals reach the PC immediately. Nothing personal is read or synced. *(If you still prefer not to turn on USB Debugging, Ways 1 & 2 over Wi-Fi/Hotspot never need it!)*

5. **Linux: `sudo` prompt during `install_uinput.sh`**
   - **Why it happens:** Needed once to let your Linux user register virtual controllers cleanly and allow local Gameplay ports if `ufw` or `firewalld` is active.

### Built-In Security Guarantees
- **100% Local & Private:** Zero cloud servers, zero accounts, zero tracking. Works completely offline on home Wi-Fi, Hotspot, or USB cable.
- **New Random 4-Digit Wi-Fi PIN Every Launch:** Prevents unauthorized devices on shared Wi-Fi from controlling your PC.
- **Closes Completely When Exited:** Closing the window or clicking **EXIT APP** exits cleanly with zero hidden background processes.
- **Dead-Man Safety Auto-Release:** If Wi-Fi drops, your phone locks, or you unplug the cable, all steering, throttle, brake, and keys immediately snap back to neutral so inputs never stick.

---

## 4. Quick Controller Modes & Tuning Tips

- **Xbox 360 Wheel & Pad (Default):** Ready immediately for Steam, Forza Horizon, Assetto Corsa, BeamNG.drive, ETS2, RPCS3, PCSX2, Dolphin.
- **3-Pedal Racing Wheel (Windows):** Optional separate Steering + Gas + Brake + Clutch axes for sim racing.
- **Keyboard (WASD / Arrows) / Keyboard + Mouse:** Switch with 1 click on PC or Phone Settings for offline keyboard-only games or browser games.
- **Confused by Deadzone / Sensitivity `%`?** Scroll down inside the PC Dashboard to read the built-in **Beginner's Settings, Button Symbols & USB Guide** block.

---

## 5. Quick Troubleshooting

- **Phone says *"No PC found"* over Wi-Fi?**
  - Put both devices on the same Wi-Fi or turn on **Phone Mobile Hotspot**, and click **ALLOW FIREWALL** if shown in the PC banner.
  - On Windows, check that your Wi-Fi network profile is set to **Private** (Settings -> Network & internet -> Wi-Fi -> Properties -> Private).
- **Clicked `CONNECT ANDROID (USB)` on PC and it says *"No USB-debugged phone detected"* or *"`adb` is not installed"*?**
  - Make sure you installed Android Platform Tools (`adb`), enabled **USB debugging** on your phone, tapped **Allow** on the phone popup, and are using a **data USB cable** (not a charging-only cable).
- **Dashboard reacts, but an offline PC game doesn't move?**
  - Switch between **Xbox 360**, **Keyboard WASD**, and **Hybrid** mode.
  - On Windows, if the game runs *as Administrator*, right-click **Gameplay** and choose **Run as Administrator**.
- **Strict Competitive Anti-Cheat Notice:**
  - Works smoothly with single-player, Steam, emulator, and browser titles. Kernel-level competitive anti-cheats (such as Riot Vanguard, FACEIT, or EAC-protected ranked shooters) block third-party virtual controllers by design.
