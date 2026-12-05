#!/usr/bin/env bash
# ==============================================================================
#  Gameplay - One-Line Universal Installer
# ==============================================================================
#  Installs Gameplay as a desktop application on Linux.
#  Usage:
#    curl -fsSL https://raw.githubusercontent.com/Angry-panda-Abhi/Gameplay/main/install.sh | bash
# ==============================================================================

set -e

INSTALL_DIR="$HOME/.local/share/gameplay"
BIN_DIR="$HOME/.local/bin"
DESKTOP_DIR="$HOME/Desktop"
APP_DIR="$HOME/.local/share/applications"

echo "========================================================================"
echo "   I N S T A L L I N G   G A M E P L A Y   P R O"
echo "========================================================================"

mkdir -p "$INSTALL_DIR" "$BIN_DIR" "$DESKTOP_DIR" "$APP_DIR"

# 1. Fetch latest repository
if [ -d "$INSTALL_DIR/.git" ]; then
    echo "[1/4] Updating existing Gameplay installation..."
    cd "$INSTALL_DIR"
    git pull origin main 2>/dev/null || true
else
    echo "[1/4] Downloading Gameplay application files..."
    git clone https://github.com/Angry-panda-Abhi/Gameplay.git "$INSTALL_DIR"
fi

cd "$INSTALL_DIR"

# 2. Configure kernel uinput rules and dependencies
echo "[2/4] Configuring Xbox 360 controller driver and permissions..."
bash "$INSTALL_DIR/setup_pc.sh"

# 3. Create CLI command symlink
echo "[3/4] Creating 'gameplay' terminal command in $BIN_DIR..."
ln -sf "$INSTALL_DIR/run.sh" "$BIN_DIR/gameplay"
chmod +x "$BIN_DIR/gameplay"

# 4. Configure background service
echo "[4/4] Activating background companion service..."
mkdir -p "$HOME/.config/systemd/user"
cat << 'EOF' > "$HOME/.config/systemd/user/gameplay.service"
[Unit]
Description=Gameplay PC Companion & Web Controller
After=network.target

[Service]
Type=simple
WorkingDirectory=%h/.local/share/gameplay
ExecStart=/usr/bin/python3 -u %h/.local/share/gameplay/server.py
Restart=always
RestartSec=3

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now gameplay.service 2>/dev/null || true

echo "========================================================================"
echo "   G A M E P L A Y   I S   R E A D Y   T O   P L A Y !"
echo "========================================================================"
echo "• Launch from Application Menu or double click 'Gameplay' on your Desktop"
echo "• Or run 'gameplay' from any terminal"
echo "• Open http://localhost:8080/pc to connect your phone"
echo "========================================================================"

if command -v xdg-open &>/dev/null; then
    xdg-open "http://localhost:8080/pc" >/dev/null 2>&1 &
fi
