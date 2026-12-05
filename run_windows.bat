@echo off
setlocal EnableExtensions EnableDelayedExpansion
TITLE Gameplay Pro - Windows Companion & Gamepad Server
cd /d "%~dp0"

set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"

echo ==============================================================================
echo   GAMEPLAY PRO - WINDOWS COMPANION LAUNCHER
echo ==============================================================================
echo.

set "SCRIPT_DIR=%~dp0"
if "%SCRIPT_DIR:~-1%"=="\" set "SCRIPT_DIR=%SCRIPT_DIR:~0,-1%"
set "APP_ROOT="
if exist "%SCRIPT_DIR%\server.py" set "APP_ROOT=%SCRIPT_DIR%"
if not defined APP_ROOT goto :check_parent_root
goto :root_found

:check_parent_root
if exist "%SCRIPT_DIR%\..\server.py" for %%I in ("%SCRIPT_DIR%\..") do set "APP_ROOT=%%~fI"

:root_found
if defined APP_ROOT goto :find_python
echo [ERROR] Could not find server.py in: %SCRIPT_DIR%
echo.
echo Please download and extract the full 'gameplay-pc-companion.zip' package
echo (not just run_windows.bat alone), then run run_windows.bat inside that folder.
echo.
pause
exit /b 1

:find_python
set "PY_CMD="
set "PY_ARGS="
call :try_python python
if defined PY_CMD goto :python_ready
call :try_python py -3
if defined PY_CMD goto :python_ready
call :try_python python3
if defined PY_CMD goto :python_ready
for /d %%D in ("%LocalAppData%\Programs\Python\Python3*") do if not defined PY_CMD call :try_python "%%~fD\python.exe"
if defined PY_CMD goto :python_ready
for /d %%D in ("%ProgramFiles%\Python3*") do if not defined PY_CMD call :try_python "%%~fD\python.exe"
if defined PY_CMD goto :python_ready

echo [ERROR] Python 3.8+ is not installed or not in your system PATH!
echo.
echo Please install Python 3 from: https://www.python.org/downloads/
echo (IMPORTANT: Check "Add python.exe to PATH" during installation)
echo.
pause
exit /b 1

:try_python
set "CAND_CMD=%~1"
set "CAND_ARG=%~2"
if "%CAND_CMD%"=="" exit /b 1
if defined CAND_ARG goto :try_python_with_arg
"%CAND_CMD%" -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>&1
if errorlevel 1 exit /b 1
set "PY_CMD=%CAND_CMD%"
set "PY_ARGS="
exit /b 0

:try_python_with_arg
"%CAND_CMD%" %CAND_ARG% -c "import sys; raise SystemExit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>&1
if errorlevel 1 exit /b 1
set "PY_CMD=%CAND_CMD%"
set "PY_ARGS=%CAND_ARG%"
exit /b 0

:python_ready
echo [1/3] Python environment verified.
"%PY_CMD%" %PY_ARGS% -m pip --version >nul 2>&1
if errorlevel 1 "%PY_CMD%" %PY_ARGS% -m ensurepip --default-pip >nul 2>&1

"%PY_CMD%" %PY_ARGS% -c "import websockets" >nul 2>&1
if not errorlevel 1 goto :check_vg
echo [2/3] Installing missing 'websockets' dependency...
"%PY_CMD%" %PY_ARGS% -m pip install websockets
if errorlevel 1 "%PY_CMD%" %PY_ARGS% -m pip install --user websockets
"%PY_CMD%" %PY_ARGS% -c "import websockets" >nul 2>&1
if not errorlevel 1 goto :check_vg
echo.
echo [ERROR] Missing required 'websockets' library.
echo         Check your internet connection and run: "%PY_CMD%" %PY_ARGS% -m pip install websockets
echo.
pause
exit /b 1

:check_vg
echo [2/3] Verifying Xbox 360 & Keyboard controller drivers...
"%PY_CMD%" %PY_ARGS% -c "import vgamepad" >nul 2>&1
if not errorlevel 1 goto :check_vigem
set "VGAMEPAD_SKIP_VIGEMBUS_INSTALL=true"
"%PY_CMD%" %PY_ARGS% -m pip install vgamepad
if errorlevel 1 "%PY_CMD%" %PY_ARGS% -m pip install --user vgamepad

:check_vigem
if exist "%APP_ROOT%\windows\windows_setup.py" "%PY_CMD%" %PY_ARGS% "%APP_ROOT%\windows\windows_setup.py" --check-only

if not exist "%APP_ROOT%\windows\windows_setup.py" goto :launch_server
"%PY_CMD%" %PY_ARGS% "%APP_ROOT%\windows\windows_setup.py" --is-server-running >nul 2>&1
if not errorlevel 1 goto :already_running

:launch_server

echo.
echo [3/3] Starting Gameplay PC Companion & Game Controller Server...
echo ------------------------------------------------------------------------------
echo   Dashboard:  http://localhost:8080/pc
echo   Keep this window open while playing PC games!
echo   - Controller games: Xbox 360 (ViGEmBus) mode
echo   - Keyboard games:   Keyboard WASD / Arrows mode on dashboard
echo ------------------------------------------------------------------------------
echo.
set "GAMEPLAY_OPEN_BROWSER=1"
cd /d "%APP_ROOT%"
"%PY_CMD%" %PY_ARGS% -u "%APP_ROOT%\server.py"
echo.
echo [Gameplay] Server stopped.
pause
exit /b 0

:already_running
echo.
echo [3/3] Gameplay server is already running. Opening PC Dashboard...
start "" "http://localhost:8080/pc"
exit /b 0
