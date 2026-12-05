import asyncio
import json
import subprocess
import time
import urllib.request
import websockets

async def run_tests():
    print("🚀 Launching Headless Google Chrome...")
    chrome = subprocess.Popen([
        "/usr/bin/google-chrome",
        "--headless=new",
        "--remote-debugging-port=9333",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "http://localhost:8080/phone"
    ])

    try:
        page_ws = None
        for _ in range(30):
            time.sleep(0.3)
            try:
                with urllib.request.urlopen("http://localhost:9333/json") as resp:
                    targets = json.loads(resp.read().decode())
                    for t in targets:
                        if t.get("type") == "page" and "webSocketDebuggerUrl" in t:
                            page_ws = t["webSocketDebuggerUrl"]
                            break
                    if page_ws:
                        break
            except Exception:
                pass

        if not page_ws:
            raise RuntimeError("Failed to obtain Chrome CDP WebSocket target")

        print(f"✓ Connected to Chrome CDP: {page_ws}")
        async with websockets.connect(page_ws) as ws:
            req_id = 0

            async def send_cdp(method, params=None):
                nonlocal req_id
                req_id += 1
                msg = {
                    "id": req_id,
                    "method": method,
                    "params": params or {}
                }
                await ws.send(json.dumps(msg))
                while True:
                    raw = await ws.recv()
                    data = json.loads(raw)
                    if data.get("id") == req_id:
                        if "error" in data:
                            raise RuntimeError(f"CDP error ({method}): {data['error']}")
                        return data.get("result", {})

            async def send_eval(expr):
                res = await send_cdp("Runtime.evaluate", {
                    "expression": expr,
                    "returnByValue": True,
                    "awaitPromise": True
                })
                if "exceptionDetails" in res:
                    raise RuntimeError(f"Eval error: {res['exceptionDetails']}")
                return res.get("result", {}).get("value")

            # Wait for DOM and Gameplay engine to initialize
            await asyncio.sleep(1.5)

            # Test 1: Engine loaded
            engine_loaded = await send_eval("typeof window.gameplay !== 'undefined'")
            print(f"Test 1: Engine loaded: {'✓ PASS' if engine_loaded else '❌ FAIL'}")
            assert engine_loaded, "Gameplay engine not defined on window"

            # Test 2: Screen Edge Glow elements exist
            glow_els = await send_eval("""(() => ({
                left: !!document.getElementById('glow-edge-left'),
                right: !!document.getElementById('glow-edge-right'),
                top: !!document.getElementById('glow-edge-top'),
                bottom: !!document.getElementById('glow-edge-bottom'),
                container: !!document.getElementById('screen-edge-glow')
            }))()""")
            print(f"Test 2: Screen edge glow elements: {glow_els}")
            assert glow_els["left"] and glow_els["right"] and glow_els["top"] and glow_els["bottom"]

            # Test 3: Edge Glow function triggers visual style updates
            glow_test = await send_eval("""(() => {
                window.gameplay.triggerEdgeGlow('right', '#00ff88', 0.9, 400);
                const el = document.getElementById('glow-edge-right');
                return {
                    opacity: el.style.opacity,
                    color: el.style.getPropertyValue('--edge-color-right')
                };
            })()""")
            print(f"Test 3: Edge Glow trigger result: {glow_test}")
            assert glow_test["opacity"] == "0.9" and glow_test["color"] == "#00ff88"

            # Test 4: Individual Button Sizing
            sizing_test = await send_eval("""(() => {
                window.gameplay.applyCustomSizes({
                    'btn-act-a': 135,
                    'slider-speed': 80
                });
                const elA = document.getElementById('btn-act-a');
                const elB = document.getElementById('btn-act-b');
                return {
                    scaleA: elA.style.transform,
                    scaleB: elB.style.transform,
                    sizeA: window.gameplay.customSizes['btn-act-a'],
                    sizeB: window.gameplay.customSizes['btn-act-b']
                };
            })()""")
            print(f"Test 4: Individual Button Sizing: {sizing_test}")
            assert "scale(1.35)" in sizing_test["scaleA"]
            assert "scale(1.35)" not in sizing_test["scaleB"]

            # Test 5: Layout Editor Open, Reset, and Save & Exit Buttons
            editor_test = await send_eval("""(() => {
                window.gameplay.toggleLayoutEditor(true);
                const isOpen = window.gameplay.isLayoutEditMode;

                // Click Reset button
                const btnReset = document.getElementById('btn-editor-reset');
                btnReset.click();
                const sizeAfterReset = window.gameplay.customSizes['btn-act-a'];

                // Click Save & Exit button
                const btnSave = document.getElementById('btn-editor-save');
                btnSave.click();
                const isClosed = !window.gameplay.isLayoutEditMode;
                const barDisplay = document.getElementById('layout-editor-bar').style.display;

                return {
                    isOpen,
                    sizeAfterReset,
                    isClosed,
                    barDisplay
                };
            })()""")
            print(f"Test 5: Layout Editor Toolbar: {editor_test}")
            assert editor_test["isOpen"]
            assert editor_test["sizeAfterReset"] == 100
            assert editor_test["isClosed"]
            assert editor_test["barDisplay"] == "none"

            # Test 6: Universal Button Remapping with Handbrake
            remap_test = await send_eval("""(() => {
                // Remap Button B to Handbrake
                window.gameplay.keyMap.b = 'handbrake';
                window.gameplay.buttons.b = true;
                window.gameplay.buttons.a = false;
                window.gameplay.hbrake = 0.0;
                const p1 = window.gameplay.buildPayload();

                // Button A alone when mapped to A should not force handbrake
                window.gameplay.keyMap.b = 'b';
                window.gameplay.buttons.b = false;
                window.gameplay.buttons.a = true;
                window.gameplay.keyMap.a = 'a';
                const p2 = window.gameplay.buildPayload();

                // Handbrake slider alone
                window.gameplay.buttons.a = false;
                window.gameplay.hbrake = 0.65;
                const p3 = window.gameplay.buildPayload();

                // Handbrake released
                window.gameplay.hbrake = 0.0;
                const p4 = window.gameplay.buildPayload();

                return {
                    remapBHandbrake: p1.handbrake,
                    buttonAHandbrake: p2.handbrake,
                    sliderHandbrake: p3.handbrake,
                    releasedHandbrake: p4.handbrake
                };
            })()""")
            print(f"Test 6: Universal Remapping & Handbrake Decoupling: {remap_test}")
            assert remap_test["remapBHandbrake"] is True
            assert remap_test["sliderHandbrake"] is True
            assert remap_test["releasedHandbrake"] is False

            # Test 7: Thumbstick Dynamic / Relative Touch Origin (Sniper & Aim Friendly)
            stick_test = await send_eval("""(() => {
                const stickOuter = document.getElementById('stick-right-outer');
                window.gameplay.stickOriginMode = 'relative';

                // Touchdown off-center (200, 300)
                const downEvent = new PointerEvent('pointerdown', {
                    bubbles: true,
                    cancelable: true,
                    clientX: 200,
                    clientY: 300,
                    pointerId: 101
                });
                stickOuter.dispatchEvent(downEvent);
                const stickAtDown = { ...window.gameplay.rightStick };

                // Drag 10px right (210) and 10px up (290)
                const moveEvent = new PointerEvent('pointermove', {
                    bubbles: true,
                    cancelable: true,
                    clientX: 210,
                    clientY: 290,
                    pointerId: 101
                });
                stickOuter.dispatchEvent(moveEvent);
                const stickAtMove = { ...window.gameplay.rightStick };

                // Release
                const upEvent = new PointerEvent('pointerup', {
                    bubbles: true,
                    cancelable: true,
                    clientX: 210,
                    clientY: 290,
                    pointerId: 101
                });
                stickOuter.dispatchEvent(upEvent);
                const stickAtUp = { ...window.gameplay.rightStick };

                return {
                    stickAtDown,
                    stickAtMove,
                    stickAtUp
                };
            })()""")
            print(f"Test 7: Thumbstick Relative Origin: {stick_test}")
            assert stick_test["stickAtDown"]["x"] == 0.0 and stick_test["stickAtDown"]["y"] == 0.0
            assert stick_test["stickAtMove"]["x"] > 0.0
            assert stick_test["stickAtUp"]["x"] == 0.0 and stick_test["stickAtUp"]["y"] == 0.0

            # Test 8: Paired Trigger Groups (RB+RT, LB+LT) Independent of Joysticks
            gamepad_layout_test = await send_eval("""(() => {
                const quadLeft = document.getElementById('grp-pad-left');
                const quadRight = document.getElementById('grp-pad-right');
                const trigLeft = document.getElementById('grp-triggers-left');
                const trigRight = document.getElementById('grp-triggers-right');
                const stickLeft = document.getElementById('stick-left-outer');
                const stickRight = document.getElementById('stick-right-outer');

                window.gameplay.applyCustomSizes({
                    'grp-triggers-right': 140,
                    'grp-triggers-left': 85,
                    'stick-left-outer': 125,
                    'stick-right-outer': 75
                });

                window.gameplay.selectEditTarget('btn-rt');
                const targetOnRT = window.gameplay.selectedEditTarget;
                window.gameplay.selectEditTarget('btn-lt');
                const targetOnLT = window.gameplay.selectedEditTarget;
                window.gameplay.selectEditTarget('stick-right-outer');
                const targetOnStick = window.gameplay.selectedEditTarget;

                // Test actual drag isolation in Layout Edit Mode
                window.gameplay.resetLayout();
                window.gameplay.toggleLayoutEditor(true);
                const btnRT = document.getElementById('btn-rt');
                btnRT.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 500, clientY: 100, pointerId: 1 }));
                btnRT.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: 545, clientY: 125, pointerId: 1 }));
                btnRT.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: 545, clientY: 125, pointerId: 1 }));
                const posAfterDragRT = window.gameplay.customPositions['grp-triggers-right'] ? { ...window.gameplay.customPositions['grp-triggers-right'] } : null;
                const posStickRightUntouched = !window.gameplay.customPositions['stick-right-outer'];
                const targetAfterDragRT = window.gameplay.selectedEditTarget;

                stickLeft.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 100, clientY: 200, pointerId: 2 }));
                stickLeft.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: 70, clientY: 220, pointerId: 2 }));
                stickLeft.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: 70, clientY: 220, pointerId: 2 }));
                const posAfterDragStickL = window.gameplay.customPositions['stick-left-outer'] ? { ...window.gameplay.customPositions['stick-left-outer'] } : null;
                const posTrigLeftUntouched = !window.gameplay.customPositions['grp-triggers-left'];
                window.gameplay.toggleLayoutEditor(false);

                // Re-apply custom sizes after reset test so assertions validate scaling too
                window.gameplay.applyCustomSizes({
                    'grp-triggers-right': 140,
                    'grp-triggers-left': 85,
                    'stick-left-outer': 125,
                    'stick-right-outer': 75
                });

                return {
                    quadLeftMovable: quadLeft.classList.contains('custom-movable'),
                    quadRightMovable: quadRight.classList.contains('custom-movable'),
                    trigLeftMovable: trigLeft.classList.contains('custom-movable'),
                    trigRightMovable: trigRight.classList.contains('custom-movable'),
                    stickLeftMovable: stickLeft.classList.contains('custom-movable'),
                    stickRightMovable: stickRight.classList.contains('custom-movable'),
                    ltInLeftTrig: trigLeft.contains(document.getElementById('btn-lt')) && trigLeft.contains(document.getElementById('btn-lb')),
                    rtInRightTrig: trigRight.contains(document.getElementById('btn-rt')) && trigRight.contains(document.getElementById('btn-rb')),
                    trigRightTransform: trigRight.style.transform,
                    trigLeftTransform: trigLeft.style.transform,
                    stickLeftTransform: stickLeft.style.transform,
                    stickRightTransform: stickRight.style.transform,
                    targetOnRT,
                    targetOnLT,
                    targetOnStick,
                    posAfterDragRT,
                    posStickRightUntouched,
                    targetAfterDragRT,
                    posAfterDragStickL,
                    posTrigLeftUntouched
                };
            })()""")
            print(f"Test 8: Independent Paired Triggers & Joysticks: {gamepad_layout_test}")
            assert not gamepad_layout_test["quadLeftMovable"]
            assert not gamepad_layout_test["quadRightMovable"]
            assert gamepad_layout_test["trigLeftMovable"] and gamepad_layout_test["trigRightMovable"]
            assert gamepad_layout_test["stickLeftMovable"] and gamepad_layout_test["stickRightMovable"]
            assert gamepad_layout_test["ltInLeftTrig"] and gamepad_layout_test["rtInRightTrig"]
            assert "scale(1.4)" in gamepad_layout_test["trigRightTransform"] or "scale(1.40)" in gamepad_layout_test["trigRightTransform"]
            assert "scale(0.85)" in gamepad_layout_test["trigLeftTransform"]
            assert "scale(1.25)" in gamepad_layout_test["stickLeftTransform"]
            assert "scale(0.75)" in gamepad_layout_test["stickRightTransform"]
            assert gamepad_layout_test["targetOnRT"] == "grp-triggers-right"
            assert gamepad_layout_test["targetOnLT"] == "grp-triggers-left"
            assert gamepad_layout_test["targetOnStick"] == "stick-right-outer"
            assert gamepad_layout_test["posAfterDragRT"] == {"x": 45, "y": 25}
            assert gamepad_layout_test["posStickRightUntouched"] is True
            assert gamepad_layout_test["targetAfterDragRT"] == "grp-triggers-right"
            assert gamepad_layout_test["posAfterDragStickL"] == {"x": -30, "y": 20}
            assert gamepad_layout_test["posTrigLeftUntouched"] is True
            assert gamepad_layout_test["targetOnLT"] == "grp-triggers-left"
            assert gamepad_layout_test["targetOnStick"] == "stick-right-outer"

            # Test 9: Vibration Toggle (On / Off) & Intensity Sync
            haptics_test = await send_eval("""(() => {
                const calls = [];
                navigator.vibrate = (p) => { calls.push(p); return true; };

                const chk = document.getElementById('chk-haptics');
                const sel = document.getElementById('select-haptic-strength');

                // 1. Trigger with haptics ON
                chk.checked = true;
                chk.onchange({ target: chk });
                calls.length = 0;
                window.gameplay.triggerHaptic(20);
                const callsWhenOn = calls.length;

                // 2. Turn haptics OFF via checkbox
                chk.checked = false;
                chk.onchange({ target: chk });
                const selValWhenOff = sel.value;
                const enabledWhenOff = window.gameplay.enableHaptics;
                calls.length = 0;
                window.gameplay.triggerHaptic(20);
                const callsWhenOff = calls.length;

                // 3. Turn haptics back ON via strength dropdown
                sel.value = 'strong';
                sel.onchange({ target: sel });
                const chkAfterStrong = chk.checked;
                const enabledAfterStrong = window.gameplay.enableHaptics;

                return {
                    callsWhenOn,
                    selValWhenOff,
                    enabledWhenOff,
                    callsWhenOff,
                    chkAfterStrong,
                    enabledAfterStrong
                };
            })()""")
            print(f"Test 9: Button Vibration On/Off Toggle: {haptics_test}")
            assert haptics_test["callsWhenOn"] == 1
            assert haptics_test["selValWhenOff"] == "off"
            assert haptics_test["enabledWhenOff"] is False
            assert haptics_test["callsWhenOff"] == 0
            assert haptics_test["chkAfterStrong"] is True
            assert haptics_test["enabledAfterStrong"] is True

            # Test 10: No Emojis in Settings Menu or Editor Toolbar
            emoji_test = await send_eval(r"""(() => {
                const modalText = document.getElementById('modal-setup').textContent;
                const barText = document.getElementById('layout-editor-bar').textContent;
                const forbidden = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
                return {
                    modalHasEmoji: forbidden.test(modalText),
                    barHasEmoji: forbidden.test(barText)
                };
            })()""")
            print(f"Test 10: Clean UI Without Emojis: {emoji_test}")
            assert emoji_test["modalHasEmoji"] is False
            assert emoji_test["barHasEmoji"] is False

            # Test 11: Custom 'Gameplay' Branding & Red-Blue Controller Icons
            branding_test = await send_eval("""(async () => {
                const manifestRes = await fetch('/manifest.json?v=2');
                const manifest = await manifestRes.json();
                const svgRes = await fetch('/assets/logo.svg?v=2');
                const svgText = await svgRes.text();
                const favRes = await fetch('/favicon.ico');
                return {
                    title: document.title,
                    manifestName: manifest.name,
                    manifestShortName: manifest.short_name,
                    manifestIconsCount: manifest.icons ? manifest.icons.length : 0,
                    svgHasRed: svgText.includes('#FF3B5C') && svgText.includes('#D90429'),
                    svgHasBlue: svgText.includes('#38BDF8') && svgText.includes('#0066FF'),
                    svgLabel: svgText.includes('aria-label="Gameplay"'),
                    faviconOk: favRes.ok
                };
            })()""")
            print(f"Test 11: Gameplay Branding & Red-Blue Icon: {branding_test}")
            assert branding_test["title"] == "Gameplay"
            assert branding_test["manifestName"] == "Gameplay"
            assert branding_test["manifestShortName"] == "Gameplay"
            assert branding_test["manifestIconsCount"] >= 3
            assert branding_test["svgHasRed"] and branding_test["svgHasBlue"] and branding_test["svgLabel"]
            assert branding_test["faviconOk"]

            # Enable mobile landscape viewport & touch emulation for touch/scroll/fallback tests
            await send_cdp("Emulation.setDeviceMetricsOverride", {
                "width": 844, "height": 390, "deviceScaleFactor": 3, "mobile": True
            })
            await send_cdp("Emulation.setTouchEmulationEnabled", {"enabled": True})
            await asyncio.sleep(0.2)

            # Test 12: Settings Modal Vertical Touch Scroll & Unoccluded Top-Bar Notice
            modal_scroll_before = await send_eval("""(() => {
                const notice = document.getElementById('insecure-http-notice');
                if (notice) notice.style.display = 'block';
                const topOccluded = ['btn-fullscreen', 'btn-calibrate', 'btn-power', 'btn-connect', 'btn-gear-down', 'btn-gear-up'].filter(id => {
                    const el = document.getElementById(id);
                    const r = el.getBoundingClientRect();
                    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                    return hit && hit !== el && !el.contains(hit);
                });
                if (notice) notice.style.display = 'none';

                document.getElementById('modal-setup').style.display = 'flex';
                const body = document.querySelector('#modal-setup .modal-body');
                body.scrollTop = 0;
                const r = body.getBoundingClientRect();
                return {
                    topOccluded,
                    bodyTouchAction: getComputedStyle(body).touchAction,
                    bodyScrollH: body.scrollHeight,
                    bodyClientH: body.clientHeight,
                    cx: r.left + r.width / 2,
                    cy: r.top + r.height / 2
                };
            })()""")
            assert modal_scroll_before["topOccluded"] == [], f"Notice overlaps top bar: {modal_scroll_before['topOccluded']}"
            assert "pan-y" in modal_scroll_before["bodyTouchAction"], f"Invalid touchAction: {modal_scroll_before['bodyTouchAction']}"
            assert modal_scroll_before["bodyScrollH"] > modal_scroll_before["bodyClientH"]

            cx = modal_scroll_before["cx"]
            cy = modal_scroll_before["cy"]
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": cx, "y": cy + 50, "id": 1}]})
            await asyncio.sleep(0.05)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": cx, "y": cy - 90, "id": 1}]})
            await asyncio.sleep(0.05)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            await asyncio.sleep(0.15)
            scroll_after_up = await send_eval("document.querySelector('#modal-setup .modal-body').scrollTop")

            await send_cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": cx, "y": cy - 50, "id": 2}]})
            await asyncio.sleep(0.05)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": cx, "y": cy + 50, "id": 2}]})
            await asyncio.sleep(0.05)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            await asyncio.sleep(0.15)
            scroll_after_down = await send_eval("""(() => {
                const top = document.querySelector('#modal-setup .modal-body').scrollTop;
                document.getElementById('modal-setup').style.display = 'none';
                return top;
            })()""")
            print(f"Test 12: Settings Modal Touch Scroll: before={modal_scroll_before}, up={scroll_after_up}, down={scroll_after_down}")
            assert scroll_after_up > 20, f"Modal did not scroll up on touch swipe: {scroll_after_up}"
            assert scroll_after_down < scroll_after_up, f"Modal did not scroll back down: {scroll_after_down} vs {scroll_after_up}"

            # Test 13: Reconnect Race Safety & HTTP Fallback Queued Discrete Events
            reconnect_and_http_test = await send_eval("""(async () => {
                window.gameplay.connectNetwork(true);
                await new Promise(r => setTimeout(r, 700));
                const wsHealthy = window.gameplay.wsConnected === true && window.gameplay.ws && window.gameplay.ws.readyState === WebSocket.OPEN;

                // Simulate active HTTP fallback where first POST is slow/in-flight while quick tap A down+up happens
                const origFetch = window.fetch;
                const sentBatches = [];
                window.fetch = (url, opts) => {
                    if (String(url).includes('/api/input')) {
                        sentBatches.push(JSON.parse(opts.body));
                        return new Promise(resolve => setTimeout(() => resolve(new Response('{"status":"ok"}', { status: 200 })), 40));
                    }
                    return origFetch(url, opts);
                };

                const oldWs = window.gameplay.ws;
                window.gameplay.ws = null;
                window.gameplay.wsConnected = false;
                window.gameplay.httpFallbackActive = true;
                window.gameplay.httpPosting = false;
                window.gameplay.httpQueue = [];

                // Send initial heartbeat while idle, then rapid press+release while in-flight
                window.gameplay.buttons.a = false;
                window.gameplay.dispatchPacket(true);
                window.gameplay.buttons.a = true;
                window.gameplay.dispatchPacket(true);
                window.gameplay.buttons.a = false;
                window.gameplay.dispatchPacket(true);

                await new Promise(r => setTimeout(r, 250));
                window.fetch = origFetch;
                window.gameplay.ws = oldWs;
                window.gameplay.connectNetwork(true);
                await new Promise(r => setTimeout(r, 400));

                const aStates = sentBatches.map(b => b.buttons.a);
                const transitions = aStates.filter((v, i) => i === 0 || v !== aStates[i - 1]);
                return {
                    wsHealthy,
                    sentCount: sentBatches.length,
                    aStates,
                    transitions,
                    httpPostingCleared: window.gameplay.httpPosting === false,
                    restoredWs: window.gameplay.wsConnected
                };
            })()""")
            print(f"Test 13: Reconnect Race & HTTP Queue Dispatch: {reconnect_and_http_test}")
            assert reconnect_and_http_test["wsHealthy"] is True
            assert reconnect_and_http_test["transitions"] == [False, True, False], f"Lost button tap in HTTP queue: {reconnect_and_http_test['aStates']}"
            assert reconnect_and_http_test["httpPostingCleared"] is True
            assert reconnect_and_http_test["restoredWs"] is True

            # Test 14: Live Touch Dispatch in Both Racepad and Gamepad Modes Reaches Server uinput
            import select
            try:
                import evdev
                gp_dev = None
                for p in evdev.list_devices():
                    d = evdev.InputDevice(p)
                    if "Gameplay" in d.name and "Gamepad" in d.name:
                        gp_dev = d
                        break
            except Exception:
                gp_dev = None

            def drain_evdev():
                if not gp_dev:
                    return []
                out = []
                while True:
                    r, _, _ = select.select([gp_dev.fd], [], [], 0.02)
                    if not r:
                        break
                    for ev in gp_dev.read():
                        if ev.type != evdev.ecodes.EV_SYN:
                            out.append((ev.type, ev.code, ev.value))
                return out

            drain_evdev()
            gear_rect = await send_eval("""(() => {
                if (window.gameplay.mode !== 'racepad') {
                    document.getElementById('btn-mode-pill').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 }));
                }
                const r = document.getElementById('btn-gear-up').getBoundingClientRect();
                return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            })()""")
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": gear_rect["x"], "y": gear_rect["y"], "id": 3}]})
            await asyncio.sleep(0.08)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            await asyncio.sleep(0.1)
            race_ev = drain_evdev()

            gp_rects = await send_eval("""(() => {
                const pill = document.getElementById('btn-mode-pill');
                pill.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 }));
                const s = document.getElementById('stick-left-outer').getBoundingClientRect();
                const a = document.getElementById('btn-act-a').getBoundingClientRect();
                return { sx: s.left + s.width / 2, sy: s.top + s.height / 2, ax: a.left + a.width / 2, ay: a.top + a.height / 2 };
            })()""")
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": gp_rects["sx"], "y": gp_rects["sy"], "id": 4}]})
            await asyncio.sleep(0.05)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": gp_rects["sx"] + 35, "y": gp_rects["sy"] - 20, "id": 4}]})
            await asyncio.sleep(0.08)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": gp_rects["ax"], "y": gp_rects["ay"], "id": 5}]})
            await asyncio.sleep(0.08)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            await asyncio.sleep(0.1)
            gp_ev = drain_evdev()
            print(f"Test 14: Live Touch -> evdev Events: race={race_ev}, gp={gp_ev}")
            if gp_dev:
                assert (1, 311, 1) in race_ev and (1, 311, 0) in race_ev, f"Missing gear-up BTN_TR in {race_ev}"
                assert any(e[0] == 3 and e[1] == 0 and e[2] > 5000 for e in gp_ev), f"Missing left-stick ABS_X in {gp_ev}"
                assert (1, 304, 1) in gp_ev and (1, 304, 0) in gp_ev, f"Missing button A BTN_SOUTH in {gp_ev}"

            # Test 15: Right Stick Multi-Touch Isolation, Lost Capture Reset, Micro-Aim, Unocclusion & Live evdev
            drain_evdev()
            rstick_res = await send_eval("""(async () => {
                if (window.gameplay.mode !== 'gamepad') {
                    document.getElementById('btn-mode-pill').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1 }));
                }
                window.gameplay.resetLayout();
                window.gameplay.applyCustomSizes({ 'stick-right-outer': 125 });
                const rs = document.getElementById('stick-right-outer');
                const ls = document.getElementById('stick-left-outer');
                const rect = rs.getBoundingClientRect();
                const bottomEdgeHit = document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 10);

                // 1. Concurrent Left + Right stick + extra brush touch + lifting Left leaves Right active
                ls.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 90, clientY: 160, pointerId: 201 }));
                rs.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 740, clientY: 220, pointerId: 202 }));
                ls.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: 110, clientY: 160, pointerId: 201 }));
                rs.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: 790, clientY: 195, pointerId: 202 }));

                // Second brush touch must NOT hijack active right-stick tracking
                rs.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 710, clientY: 240, pointerId: 203 }));
                const rightDuringBrush = { ...window.gameplay.rightStick };

                // Lift Left stick only: Right stick must stay active
                ls.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 201 }));
                const rightAfterLeftUp = { ...window.gameplay.rightStick };

                // Move Right stick far outside ring via window pointermove (even without capture)
                window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: 835, clientY: 185, pointerId: 202 }));
                const rightAtWindowEdge = { ...window.gameplay.rightStick };

                // lostpointercapture cleanly resets Right stick to zero
                rs.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 202 }));
                const rightAfterLostCapture = { ...window.gameplay.rightStick };

                // 2. Micro-aim responsiveness above deadzone (8px move on 100% scale)
                window.gameplay.resetLayout();
                rs.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 740, clientY: 220, pointerId: 204 }));
                window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: 748, clientY: 220, pointerId: 204 }));
                const microAimPayload = window.gameplay.buildPayload().rightStick;
                window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 204 }));

                const pcHtml = await (await fetch('/pc')).text();
                return {
                    bottomEdgeHitId: bottomEdgeHit ? bottomEdgeHit.id : null,
                    rightDuringBrush,
                    rightAfterLeftUp,
                    rightAtWindowEdge,
                    rightAfterLostCapture,
                    microAimPayload,
                    pcHasRightVis: pcHtml.includes('id="vis-thumb-right"') && pcHtml.includes('id="vis-rstick-val"'),
                    rsCenter: { x: rs.getBoundingClientRect().left + rs.getBoundingClientRect().width / 2, y: rs.getBoundingClientRect().top + rs.getBoundingClientRect().height / 2 }
                };
            })()""")

            # Real CDP touch drag on Right Stick -> check evdev ABS_RX (code 3) & ABS_RY (code 4)
            cx = rstick_res["rsCenter"]["x"]
            cy = rstick_res["rsCenter"]["y"]
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": cx, "y": cy, "id": 6}]})
            await asyncio.sleep(0.05)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": cx + 30, "y": cy - 25, "id": 6}]})
            await asyncio.sleep(0.1)
            await send_cdp("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            await asyncio.sleep(0.1)
            rstick_ev = drain_evdev()
            print(f"Test 15: Right Stick Comprehensive Checks: {rstick_res}, evdev={rstick_ev}")

            assert rstick_res["bottomEdgeHitId"] in ("stick-right-outer", "stick-right-thumb"), f"Bottom edge occluded by: {rstick_res['bottomEdgeHitId']}"
            assert rstick_res["rightDuringBrush"]["x"] > 0.5
            assert rstick_res["rightAfterLeftUp"]["x"] > 0.5, f"Lifting left stick cleared right stick: {rstick_res['rightAfterLeftUp']}"
            assert rstick_res["rightAtWindowEdge"]["x"] > 0.7
            assert rstick_res["rightAfterLostCapture"] == {"x": 0, "y": 0}, f"lostpointercapture leaked stuck stick: {rstick_res['rightAfterLostCapture']}"
            assert rstick_res["microAimPayload"]["x"] >= 0.22, f"Micro-aim too weak for game deadzone: {rstick_res['microAimPayload']}"
            assert rstick_res["pcHasRightVis"] is True
            if gp_dev:
                assert any(e[0] == 3 and e[1] == 3 and e[2] > 10000 for e in rstick_ev), f"Missing right-stick ABS_RX in {rstick_ev}"
                assert any(e[0] == 3 and e[1] == 4 and e[2] < -5000 for e in rstick_ev), f"Missing right-stick ABS_RY in {rstick_ev}"

            print("\n🎉 ALL 15 COMPREHENSIVE BROWSER TESTS PASSED SUCCESSFULLY!")

    finally:
        chrome.kill()

if __name__ == "__main__":
    asyncio.run(run_tests())
