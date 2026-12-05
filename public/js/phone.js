/**
 * High-performance hardware-accelerated Touch FX Engine
 * Spawns colorful expanding chromatic shockwaves and neon spark particles
 */
class TouchEffectsEngine {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.particles = [];
    this.ripples = [];
    this.animId = null;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    if (!this.canvas) return;
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  spawn(x, y, color = '#00f2fe') {
    if (!this.canvas || !this.ctx) return;

    // Expanding shockwave ring
    this.ripples.push({
      x, y,
      color,
      radius: 10,
      maxRadius: 55,
      alpha: 0.9,
      decay: 0.045
    });

    // 6 Burst Sparks
    const count = 6;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i + (Math.random() - 0.5) * 0.6;
      const speed = 2.2 + Math.random() * 3.5;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        size: 3 + Math.random() * 2,
        alpha: 1.0,
        decay: 0.048 + Math.random() * 0.02
      });
    }

    if (!this.animId) {
      this.loop();
    }
  }

  loop() {
    if (this.ripples.length === 0 && this.particles.length === 0) {
      if (this.ctx && this.canvas) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.animId = null;
      return;
    }

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.radius += (r.maxRadius - r.radius) * 0.22 + 1.2;
      r.alpha -= r.decay;

      if (r.alpha <= 0) {
        this.ripples.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      this.ctx.strokeStyle = r.color;
      this.ctx.globalAlpha = Math.max(0, r.alpha);
      this.ctx.lineWidth = 2.5;
      this.ctx.shadowColor = r.color;
      this.ctx.shadowBlur = 12;
      this.ctx.stroke();
      this.ctx.restore();
    }

    // Draw particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.alpha -= p.decay;

      if (p.alpha <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      this.ctx.save();
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fillStyle = p.color;
      this.ctx.globalAlpha = Math.max(0, p.alpha);
      this.ctx.shadowColor = p.color;
      this.ctx.shadowBlur = 10;
      this.ctx.fill();
      this.ctx.restore();
    }

    this.animId = requestAnimationFrame(() => this.loop());
  }
}

/**
 * Gameplay - Ultra-Fast Mobile Game Controller Engine
 * Supports 100% concurrent multi-touch, rock-solid landscape gyro,
 * and high-speed telemetry with auto HTTP POST fallback.
 */

class GameplayMobileEngine {
  constructor() {
    this.mode = 'racepad'; // 'racepad' or 'gamepad'

    // Connectivity State
    this.ws = null;
    this.wsConnected = false;
    this.httpFallbackActive = false;
    this.httpPosting = false;
    this.lastHttpSendTime = 0;
    this.targetHost = window.location.hostname || 'localhost';
    this.targetPort = window.location.port || (window.location.protocol === 'https:' ? '8443' : '8080');
    this.isHttps = window.location.protocol === 'https:';
    this.lastPacketTime = 0;
    this.latency = 0;

    // Steering & Sensor Fusion State
    this.fusedAngle = 0.0;       // Smooth angle in degrees
    this.rawAngle = 0.0;         // Latest raw angle from sensor
    this.zeroOffset = 0.0;       // Calibrated zero center offset
    this.isSteeringLocked = false;
    this.isTouchSteering = false;
    this.touchSteerAngle = 0.0;
    this.sensorActive = false;
    this.steerLockToLock = 90;   // ±45° tilt for 100% full steering lock (natural wrist movement)
    this.deadzone = 0.02;        // 2%
    this.linearity = 1.15;       // Progressive curve
    this.invertSteer = false;

    // Pedals (0.0 to 1.0)
    this.throttle = 0.0;
    this.brake = 0.0;
    this.clutch = 0.0;
    this.hbrake = 0.0;

    // Buttons
    this.shiftUp = false;
    this.shiftDown = false;
    this.buttons = {
      a: false,
      b: false,
      x: false,
      y: false,
      dpad_up: false,
      dpad_down: false,
      dpad_left: false,
      dpad_right: false,
      lights: false,
      horn: false,
      cam: false,
      lb: false,
      rb: false,
      lt: false,
      rt: false,
      start: false,
      back: false
    };

    // Virtual Gamepad analog sticks (-1.0 to 1.0)
    this.leftStick = { x: 0, y: 0 };
    this.rightStick = { x: 0, y: 0 };

    this.enableHaptics = true;

    // Customization & Layout Editing State
    this.isLayoutEditMode = false;
    this.selectedEditTarget = 'slider-speed';
    this.customPositions = {};
    this.customSizes = {
      btnScale: 100,
      'slider-speed': 100,
      'slider-brake': 100,
      'slider-hbrake': 100,
      'slider-clutch': 100,
      'btn-act-a': 100,
      'btn-act-b': 100,
      'btn-act-x': 100,
      'btn-act-y': 100,
      'grp-triggers-right': 100,
      'grp-triggers-left': 100,
      'stick-left-outer': 100,
      'stick-right-outer': 100,
      'btn-gear-up': 100,
      'btn-gear-down': 100,
      'btn-lights': 100,
      'btn-horn': 100,
      'btn-cam': 100,
      'grp-dpad': 100,
      'grp-cockpit': 100,
      'grp-pad-center': 100
    };

    // Sensitivities & Response Curves
    this.stickSensitivity = 1.0;
    this.stickDeadzone = 0.04;
    this.stickOriginMode = 'relative'; // 'relative' (dynamic origin for sniper/aiming) or 'fixed'
    this.throttleCurve = 'linear';
    this.brakeCurve = 'linear';
    this.hapticStrength = 'medium';

    // Key Remapping State
    this.keyMap = {
      a: 'a',
      b: 'b',
      x: 'x',
      y: 'y',
      rt: 'rt',
      lt: 'lt',
      rb: 'rb',
      lb: 'lb',
      gearup: 'rb',
      geardown: 'lb',
      hbrake: 'handbrake',
      lights: 'lights',
      horn: 'horn',
      cam: 'cam'
    };

    this.controlNames = {
      'slider-speed': 'Speed / Gas Slider',
      'slider-brake': 'Brake Slider',
      'slider-hbrake': 'Handbrake Slider',
      'slider-clutch': 'Clutch Slider',
      'btn-act-a': 'Button A',
      'btn-act-b': 'Button B',
      'btn-act-x': 'Button X',
      'btn-act-y': 'Button Y',
      'grp-triggers-right': 'Right Triggers (RB + RT)',
      'grp-triggers-left': 'Left Triggers (LT + LB)',
      'btn-gear-up': 'Gear Up Button',
      'btn-gear-down': 'Gear Down Button',
      'btn-lights': 'Lights Button',
      'btn-horn': 'Horn Button',
      'btn-cam': 'Camera Button',
      'grp-dpad': 'D-Pad Cluster',
      'stick-left-outer': 'Left Thumbstick',
      'stick-right-outer': 'Right Thumbstick',
      'grp-cockpit': 'Steering Arc Gauge',
      'grp-pad-center': 'Gamepad Center Bar',
      'grp-pedals-left': 'Left Pedals Wing',
      'grp-pedals-right': 'Right Pedals Wing',
      'grp-action': 'Action Buttons Cluster',
      'grp-aux-left': 'Left Aux Cluster',
      'grp-aux-right': 'Right Aux Cluster'
    };

    this.touchFX = null;

    this.init();
  }

  init() {
    this.touchFX = new TouchEffectsEngine('touch-effects-canvas');
    this.initCustomization();
    this.initFullscreen();
    this.detectProtocolAndSensors();
    this.setupMultiTouchControls();
    this.setupDraggableControls();
    this.setupSensors();
    this.setupUIModals();
    this.connectNetwork();

    // High frequency 60Hz telemetry dispatch
    setInterval(() => this.dispatchPacket(), 1000 / 60);

    // Latency ping monitor every 2 seconds
    setInterval(() => this.measureLatency(), 2000);

    // Keep screen awake
    this.requestWakeLock();
  }

  // =========================================================
  // FULLSCREEN ENGINE & MOBILE VIEWPORT MANAGEMENT
  // =========================================================
  initFullscreen() {
    const btnFs = document.getElementById('btn-fullscreen');
    const promptFs = document.getElementById('fullscreen-prompt');
    const btnPromptFs = document.getElementById('btn-prompt-fullscreen');
    const iconEnter = document.getElementById('fs-icon-enter');
    const iconExit = document.getElementById('fs-icon-exit');

    const updateFsState = () => {
      const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
      if (iconEnter) iconEnter.style.display = isFs ? 'none' : 'block';
      if (iconExit) iconExit.style.display = isFs ? 'block' : 'none';
      if (promptFs) promptFs.style.display = isFs ? 'none' : (this.shouldShowFsPrompt() ? 'block' : 'none');
    };

    if (btnFs) {
      this.bindTap('btn-fullscreen', () => {
        this.toggleFullscreen();
      });
    }

    if (btnPromptFs) {
      this.bindTap('btn-prompt-fullscreen', () => {
        this.toggleFullscreen(true);
      });
    }

    // Auto-prompt check after page settles
    setTimeout(() => {
      updateFsState();
    }, 1200);

    // Enter fullscreen automatically on first user interaction if on mobile
    const onFirstTouch = () => {
      window.removeEventListener('pointerdown', onFirstTouch);
      window.removeEventListener('touchstart', onFirstTouch);
      if (this.shouldShowFsPrompt() && !document.fullscreenElement) {
        this.toggleFullscreen(true);
      }
    };
    window.addEventListener('pointerdown', onFirstTouch, { once: true, passive: true });
    window.addEventListener('touchstart', onFirstTouch, { once: true, passive: true });

    ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(evt => {
      document.addEventListener(evt, updateFsState);
    });

    window.addEventListener('resize', () => {
      setTimeout(updateFsState, 300);
    });
  }

  shouldShowFsPrompt() {
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (window.innerWidth < 1000 && window.innerHeight < 600);
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    return isMobile && !isFs;
  }

  async toggleFullscreen(forceEnter) {
    const doc = document.documentElement;
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement || document.mozFullScreenElement || document.msFullscreenElement);
    const shouldEnter = forceEnter !== undefined ? forceEnter : !isFs;

    this.triggerHaptic(25);

    try {
      if (shouldEnter) {
        if (doc.requestFullscreen) {
          await doc.requestFullscreen({ navigationUI: 'hide' });
        } else if (doc.webkitRequestFullscreen) {
          await doc.webkitRequestFullscreen();
        } else if (doc.mozRequestFullScreen) {
          await doc.mozRequestFullScreen();
        } else if (doc.msRequestFullscreen) {
          await doc.msRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          await document.webkitExitFullscreen();
        } else if (document.mozCancelFullScreen) {
          await document.mozCancelFullScreen();
        } else if (document.msExitFullscreen) {
          await document.msExitFullscreen();
        }
      }
    } catch (e) {
      console.warn('Fullscreen toggle request:', e);
    }
  }

  detectProtocolAndSensors() {
    const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    // Mobile Chrome blocks DeviceOrientation on plain HTTP
    if (!this.isHttps && !isLocal) {
      const notice = document.getElementById('insecure-http-notice');
      const link = document.getElementById('link-switch-https');
      if (notice && link) {
        link.href = `https://${window.location.hostname}:8443/phone`;
        notice.style.display = 'block';
        const dismissBtn = document.getElementById('btn-dismiss-http-notice');
        if (dismissBtn) {
          dismissBtn.onclick = () => { notice.style.display = 'none'; };
        }
      }
    }
  }

  async requestWakeLock() {
    try {
      if ('wakeLock' in navigator) {
        await navigator.wakeLock.request('screen');
      }
    } catch (e) {}
  }

  triggerHaptic(pattern = 15) {
    if (!this.enableHaptics || this.hapticStrength === 'off') return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        let dur = pattern;
        if (typeof pattern === 'number') {
          if (this.hapticStrength === 'soft') dur = Math.max(6, Math.round(pattern * 0.6));
          else if (this.hapticStrength === 'strong') dur = Math.round(pattern * 1.6);
        }
        navigator.vibrate(dur);
      } catch (e) {}
    }
  }

  // =========================================================
  // ROBUST MULTI-TOUCH CONTROLLER ENGINE
  // =========================================================
  setupMultiTouchControls() {
    // 1. Pedal Sliders
    this.bindPedal('slider-speed', 'fill-speed', 'val-speed', (pct) => {
      this.throttle = pct;
    });

    this.bindPedal('slider-brake', 'fill-brake', 'val-brake', (pct) => {
      this.brake = pct;
    });

    this.bindPedal('slider-clutch', 'fill-clutch', 'val-clutch', (pct) => {
      this.clutch = pct;
    });

    this.bindPedal('slider-hbrake', 'fill-hbrake', 'val-hbrake', (pct) => {
      this.hbrake = pct;
    });

    // 2. Sequential Shifter Gears
    this.bindButton('btn-gear-up', () => {
      this.shiftUp = true;
      this.buttons.rb = true;
      this.triggerHaptic(20);
    }, () => {
      this.shiftUp = false;
      this.buttons.rb = false;
    });

    this.bindButton('btn-gear-down', () => {
      this.shiftDown = true;
      this.buttons.lb = true;
      this.triggerHaptic(20);
    }, () => {
      this.shiftDown = false;
      this.buttons.lb = false;
    });

    // 3. Action Buttons (Y, X, A, B)
    const actMap = [
      { id: 'btn-act-y', key: 'y' },
      { id: 'btn-act-x', key: 'x' },
      { id: 'btn-act-a', key: 'a' },
      { id: 'btn-act-b', key: 'b' }
    ];
    actMap.forEach(b => {
      this.bindButton(b.id, () => {
        this.buttons[b.key] = true;
        this.triggerHaptic(18);
      }, () => {
        this.buttons[b.key] = false;
      });
    });

    // 4. D-Pad Directional Cluster
    const dpadMap = [
      { id: 'btn-dpad-up', key: 'dpad_up' },
      { id: 'btn-dpad-down', key: 'dpad_down' },
      { id: 'btn-dpad-left', key: 'dpad_left' },
      { id: 'btn-dpad-right', key: 'dpad_right' }
    ];
    dpadMap.forEach(d => {
      this.bindButton(d.id, () => {
        this.buttons[d.key] = true;
        this.triggerHaptic(15);
      }, () => {
        this.buttons[d.key] = false;
      });
    });

    // 5. Aux Motorsport Buttons
    this.bindButton('btn-lights', () => {
      this.buttons.lights = true;
      this.triggerHaptic(20);
    }, () => {
      this.buttons.lights = false;
    });

    this.bindButton('btn-horn', () => {
      this.buttons.horn = true;
      this.triggerHaptic(25);
    }, () => {
      this.buttons.horn = false;
    });

    this.bindButton('btn-cam', () => {
      this.buttons.cam = true;
      this.triggerHaptic(20);
    }, () => {
      this.buttons.cam = false;
    });

    // 6. Gamepad Mode Buttons & Triggers
    this.bindButton('btn-lt', () => {
      this.buttons.lt = true;
      this.brake = 1.0;
      this.triggerHaptic(20);
    }, () => {
      this.buttons.lt = false;
      if (this.mode === 'gamepad') this.brake = 0.0;
    });

    this.bindButton('btn-lb', () => {
      this.buttons.lb = true;
      this.triggerHaptic(18);
    }, () => {
      this.buttons.lb = false;
    });

    this.bindButton('btn-rt', () => {
      this.buttons.rt = true;
      this.throttle = 1.0;
      this.triggerHaptic(20);
    }, () => {
      this.buttons.rt = false;
      if (this.mode === 'gamepad') this.throttle = 0.0;
    });

    this.bindButton('btn-rb', () => {
      this.buttons.rb = true;
      this.triggerHaptic(18);
    }, () => {
      this.buttons.rb = false;
    });

    this.bindButton('btn-pad-start', () => {
      this.buttons.start = true;
      this.triggerHaptic(20);
    }, () => {
      this.buttons.start = false;
    });

    this.bindButton('btn-pad-back', () => {
      this.buttons.back = true;
      this.triggerHaptic(20);
    }, () => {
      this.buttons.back = false;
    });

    // 7. Analog Thumbsticks
    this.bindAnalogStick('stick-left-outer', 'stick-left-thumb', (x, y) => {
      this.leftStick.x = x;
      this.leftStick.y = y;
    });

    this.bindAnalogStick('stick-right-outer', 'stick-right-thumb', (x, y) => {
      this.rightStick.x = x;
      this.rightStick.y = y;
    });

    // 8. Center Steering Arc Touch Fallback
    this.setupSteeringArchTouch();
  }

  bindButton(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;

    let isDown = false;
    let activePointerId = null;

    const press = (e) => {
      if (e && e.cancelable) e.preventDefault();
      if (this.isLayoutEditMode) {
        this.selectEditTarget(id);
        return;
      }
      if (!isDown) {
        isDown = true;
        el.classList.add('active');
        onDown();
        this.dispatchPacket();
      }
      if (e && e.clientX !== undefined) {
        this.spawnTouchFX(e.clientX, e.clientY, id);
      }
    };

    const release = (e) => {
      if (e && e.cancelable) e.preventDefault();
      if (isDown) {
        isDown = false;
        activePointerId = null;
        el.classList.remove('active');
        onUp();
        this.dispatchPacket();
      }
    };

    el.addEventListener('contextmenu', (e) => { e.preventDefault(); return false; }, { passive: false });

    if (window.PointerEvent) {
      el.addEventListener('pointerdown', (e) => {
        if (this.isLayoutEditMode) return;
        if (e.cancelable) e.preventDefault();
        activePointerId = e.pointerId;
        press(e);
        try { el.setPointerCapture(e.pointerId); } catch(err) {}
      });

      el.addEventListener('pointerup', (e) => {
        try { el.releasePointerCapture(e.pointerId); } catch(err) {}
        release(e);
      });

      el.addEventListener('pointercancel', (e) => {
        try { el.releasePointerCapture(e.pointerId); } catch(err) {}
        release(e);
      });

      el.addEventListener('lostpointercapture', () => {
        release();
      });

      // Window safety release: if thumb slips off element
      window.addEventListener('pointerup', (e) => {
        if (isDown && (activePointerId === null || e.pointerId === activePointerId || e.pointerId === undefined)) {
          release(e);
        }
      }, { passive: true });
      window.addEventListener('pointercancel', (e) => {
        if (isDown && (activePointerId === null || e.pointerId === activePointerId || e.pointerId === undefined)) {
          release(e);
        }
      }, { passive: true });
    } else {
      el.addEventListener('touchstart', (e) => {
        if (this.isLayoutEditMode) return;
        if (e.cancelable) e.preventDefault();
        press(e);
      }, { passive: false });
      el.addEventListener('touchend', (e) => {
        if (e.cancelable) e.preventDefault();
        release(e);
      }, { passive: false });
      el.addEventListener('touchcancel', (e) => {
        if (e.cancelable) e.preventDefault();
        release(e);
      }, { passive: false });
      window.addEventListener('touchend', () => { if (isDown) release(); }, { passive: true });
      window.addEventListener('touchcancel', () => { if (isDown) release(); }, { passive: true });
    }
  }

  bindTap(id, callback) {
    const el = document.getElementById(id);
    if (!el) return;

    let lastTap = 0;
    const trigger = (e) => {
      if (this.isLayoutEditMode) {
        const allowedInEditMode = [
          'btn-arrange',
          'btn-editor-reset',
          'btn-editor-save',
          'btn-editor-reset-single',
          'btn-editor-switch-view',
          'btn-close-setup-modal'
        ];
        if (!allowedInEditMode.includes(id)) {
          return;
        }
      }
      if (e && e.cancelable) e.preventDefault();
      if (e && e.clientX !== undefined) {
        this.spawnTouchFX(e.clientX, e.clientY, id);
      }
      const now = Date.now();
      if (now - lastTap < 150) return; // Debounce rapid double-fire
      lastTap = now;

      el.classList.add('active');
      setTimeout(() => el.classList.remove('active'), 120);
      callback(e);
    };

    el.addEventListener('contextmenu', (e) => { e.preventDefault(); return false; }, { passive: false });

    if (window.PointerEvent) {
      el.addEventListener('pointerdown', trigger);
    } else {
      el.addEventListener('touchstart', trigger, { passive: false });
      el.addEventListener('click', trigger);
    }
  }

  bindPedal(sliderId, fillId, valId, onUpdate) {
    const sliderEl = document.getElementById(sliderId);
    const fillEl = document.getElementById(fillId);
    const valEl = document.getElementById(valId);
    if (!sliderEl) return;

    let activePointerId = null;

    const calcPct = (clientY) => {
      const rect = sliderEl.getBoundingClientRect();
      let pct = (rect.bottom - clientY) / rect.height;
      pct = Math.max(0.0, Math.min(1.0, pct));
      if (fillEl) fillEl.style.height = `${(pct * 100).toFixed(0)}%`;
      if (valEl) valEl.textContent = (pct * 100).toFixed(0);
      onUpdate(pct);
      this.dispatchPacket(true);

      // Continuous edge glow hold based on pedal pressure
      if (sliderId === 'slider-speed') {
        this.setEdgeGlowHold('right', '#00f2fe', pct);
        this.setEdgeGlowHold('bottom', '#00f2fe', pct * 0.7);
      } else if (sliderId === 'slider-brake') {
        this.setEdgeGlowHold('left', '#ff0844', pct);
        this.setEdgeGlowHold('bottom', '#ff0844', pct * 0.8);
      } else if (sliderId === 'slider-hbrake') {
        this.setEdgeGlowHold('left', '#f72585', pct);
        this.setEdgeGlowHold('top', '#f72585', pct * 0.8);
      } else if (sliderId === 'slider-clutch') {
        this.setEdgeGlowHold('left', '#ffb703', pct);
      }
    };

    const resetPedal = () => {
      activePointerId = null;
      sliderEl.classList.remove('active');
      if (fillEl) fillEl.style.height = '0%';
      if (valEl) valEl.textContent = '0';
      onUpdate(0.0);
      this.dispatchPacket(true);

      // Clear edge glow hold
      if (sliderId === 'slider-speed') {
        this.setEdgeGlowHold('right', null, 0);
        this.setEdgeGlowHold('bottom', null, 0);
      } else if (sliderId === 'slider-brake') {
        this.setEdgeGlowHold('left', null, 0);
        this.setEdgeGlowHold('bottom', null, 0);
      } else if (sliderId === 'slider-hbrake') {
        this.setEdgeGlowHold('left', null, 0);
        this.setEdgeGlowHold('top', null, 0);
      } else if (sliderId === 'slider-clutch') {
        this.setEdgeGlowHold('left', null, 0);
      }
    };

    sliderEl.addEventListener('contextmenu', (e) => { e.preventDefault(); return false; }, { passive: false });

    if (window.PointerEvent) {
      sliderEl.addEventListener('pointerdown', (e) => {
        if (this.isLayoutEditMode) {
          this.selectEditTarget(sliderId);
          return;
        }
        if (e.cancelable) e.preventDefault();
        if (e.clientX !== undefined) {
          this.spawnTouchFX(e.clientX, e.clientY, sliderId);
        }
        activePointerId = e.pointerId;
        sliderEl.classList.add('active');
        try { sliderEl.setPointerCapture(e.pointerId); } catch(err) {}
        this.triggerHaptic(12);
        calcPct(e.clientY);
      });

      sliderEl.addEventListener('pointermove', (e) => {
        if (e.pointerId === activePointerId) {
          if (e.cancelable) e.preventDefault();
          calcPct(e.clientY);
        }
      });

      sliderEl.addEventListener('pointerup', (e) => {
        if (e.pointerId === activePointerId) {
          try { sliderEl.releasePointerCapture(e.pointerId); } catch(err) {}
          resetPedal();
        }
      });

      sliderEl.addEventListener('pointercancel', (e) => {
        if (e.pointerId === activePointerId) {
          try { sliderEl.releasePointerCapture(e.pointerId); } catch(err) {}
          resetPedal();
        }
      });

      sliderEl.addEventListener('lostpointercapture', () => {
        resetPedal();
      });

      // Window safety listeners: if thumb lifts outside element or screen
      const windowRelease = (e) => {
        if (activePointerId !== null && (e.pointerId === activePointerId || e.pointerId === undefined)) {
          try { sliderEl.releasePointerCapture(activePointerId); } catch(err) {}
          resetPedal();
        }
      };
      window.addEventListener('pointerup', windowRelease, { passive: true });
      window.addEventListener('pointercancel', windowRelease, { passive: true });
    } else {
      sliderEl.addEventListener('touchstart', (e) => {
        if (this.isLayoutEditMode) {
          this.selectEditTarget(sliderId);
          return;
        }
        if (e.cancelable) e.preventDefault();
        sliderEl.classList.add('active');
        this.triggerHaptic(12);
        calcPct(e.changedTouches[0].clientY);
      }, { passive: false });

      sliderEl.addEventListener('touchmove', (e) => {
        if (e.cancelable) e.preventDefault();
        calcPct(e.changedTouches[0].clientY);
      }, { passive: false });

      sliderEl.addEventListener('touchend', (e) => {
        if (e.cancelable) e.preventDefault();
        resetPedal();
      }, { passive: false });

      sliderEl.addEventListener('touchcancel', (e) => {
        if (e.cancelable) e.preventDefault();
        resetPedal();
      }, { passive: false });

      window.addEventListener('touchend', () => resetPedal(), { passive: true });
      window.addEventListener('touchcancel', () => resetPedal(), { passive: true });
    }
  }

  bindAnalogStick(outerId, thumbId, onUpdate) {
    const outer = document.getElementById(outerId);
    const thumb = document.getElementById(thumbId);
    if (!outer || !thumb) return;

    const maxRadius = 40;
    let originX = 0;
    let originY = 0;
    let isTracking = false;
    let activePointerId = null;

    const updateStick = (clientX, clientY) => {
      const outerScale = Math.max(0.4, (this.customSizes[outerId] || 100) / 100);
      const effectiveRadius = maxRadius * outerScale;
      let dx = 0;
      let dy = 0;

      if (this.stickOriginMode === 'fixed') {
        const rect = outer.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        dx = clientX - cx;
        dy = clientY - cy;
      } else {
        // Dynamic / Relative Touch Origin (Sniper & Aiming Friendly)
        dx = clientX - originX;
        dy = clientY - originY;
      }

      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > effectiveRadius) {
        const clampedDx = (dx / dist) * effectiveRadius;
        const clampedDy = (dy / dist) * effectiveRadius;
        if (this.stickOriginMode !== 'fixed') {
          // Floating origin: shift origin so stick follows thumb smoothly without dead wall
          originX += (dx - clampedDx);
          originY += (dy - clampedDy);
        }
        dx = clampedDx;
        dy = clampedDy;
      }

      thumb.style.transform = `translate(${dx / outerScale}px, ${dy / outerScale}px)`;
      const normX = dx / effectiveRadius;
      const normY = -dy / effectiveRadius; // Up is positive Cartesian
      onUpdate(normX, normY);
      this.dispatchPacket(); // Zero-latency immediate transmission!
    };

    const resetStick = () => {
      if (!isTracking && activePointerId === null) return;
      isTracking = false;
      activePointerId = null;
      outer.classList.remove('active');
      thumb.style.transform = 'translate(0px, 0px)';
      onUpdate(0, 0);
      this.dispatchPacket(); // Zero-latency immediate transmission!
    };

    outer._resetStickState = resetStick;

    outer.addEventListener('contextmenu', (e) => { e.preventDefault(); return false; }, { passive: false });

    if (window.PointerEvent) {
      outer.addEventListener('pointerdown', (e) => {
        if (this.isLayoutEditMode) return;
        // Prevent accidental palm/second-finger touch from hijacking active stick tracking
        if (isTracking && activePointerId !== null && e.pointerId !== activePointerId) return;
        e.preventDefault();
        if (e.clientX !== undefined) {
          this.spawnTouchFX(e.clientX, e.clientY, outerId);
        }
        this.triggerHaptic(10);
        activePointerId = e.pointerId;
        isTracking = true;
        outer.classList.add('active');
        try { outer.setPointerCapture(e.pointerId); } catch(err) {}

        originX = e.clientX;
        originY = e.clientY;

        if (this.stickOriginMode === 'fixed') {
          updateStick(e.clientX, e.clientY);
        } else {
          // At touchdown: exactly zero deflection (0, 0) for zero initial aim snap
          thumb.style.transform = 'translate(0px, 0px)';
          onUpdate(0, 0);
          this.dispatchPacket();
        }
      });

      let lastMoveEvent = null;
      const handleMove = (e) => {
        if (e && e === lastMoveEvent) return;
        lastMoveEvent = e;
        if (isTracking && e.pointerId === activePointerId) {
          if (e.cancelable) e.preventDefault();
          updateStick(e.clientX, e.clientY);
        }
      };

      let lastReleaseEvent = null;
      const handleRelease = (e) => {
        if (e && e === lastReleaseEvent) return;
        lastReleaseEvent = e;
        if (isTracking && (activePointerId === null || e.pointerId === activePointerId || e.pointerId === undefined)) {
          try {
            if (activePointerId !== null && outer.hasPointerCapture && outer.hasPointerCapture(activePointerId)) {
              outer.releasePointerCapture(activePointerId);
            }
          } catch(err) {}
          resetStick();
        }
      };

      // Track on both outer and window so moving outside ring or dropped capture never freezes the handle
      outer.addEventListener('pointermove', handleMove);
      window.addEventListener('pointermove', handleMove, { passive: false });
      outer.addEventListener('pointerup', handleRelease);
      outer.addEventListener('pointercancel', handleRelease);
      outer.addEventListener('lostpointercapture', handleRelease);
      window.addEventListener('pointerup', handleRelease, { passive: true });
      window.addEventListener('pointercancel', handleRelease, { passive: true });
      window.addEventListener('blur', resetStick);
    } else {
      const findTouch = (touchList) => {
        for (let i = 0; i < touchList.length; i++) {
          if (touchList[i].identifier === activePointerId) return touchList[i];
        }
        return null;
      };

      outer.addEventListener('touchstart', (e) => {
        if (this.isLayoutEditMode) return;
        if (isTracking && activePointerId !== null) return;
        if (e.cancelable) e.preventDefault();
        const t = e.changedTouches[0];
        if (!t) return;
        this.spawnTouchFX(t.clientX, t.clientY, outerId);
        this.triggerHaptic(10);
        activePointerId = t.identifier;
        isTracking = true;
        outer.classList.add('active');
        originX = t.clientX;
        originY = t.clientY;
        if (this.stickOriginMode === 'fixed') {
          updateStick(t.clientX, t.clientY);
        } else {
          thumb.style.transform = 'translate(0px, 0px)';
          onUpdate(0, 0);
          this.dispatchPacket();
        }
      }, { passive: false });

      window.addEventListener('touchmove', (e) => {
        if (!isTracking) return;
        const t = findTouch(e.touches);
        if (t) {
          if (e.cancelable) e.preventDefault();
          updateStick(t.clientX, t.clientY);
        }
      }, { passive: false });

      const handleTouchEnd = (e) => {
        if (!isTracking) return;
        if (findTouch(e.changedTouches)) {
          resetStick();
        }
      };
      window.addEventListener('touchend', handleTouchEnd, { passive: true });
      window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
      window.addEventListener('blur', resetStick);
    }
  }

  setupSteeringArchTouch() {
    const archArea = document.getElementById('steering-touch-area');
    if (!archArea) return;

    archArea.addEventListener('contextmenu', (e) => { e.preventDefault(); return false; }, { passive: false });

    let startX = 0;

    const calcTouchSteer = (clientX) => {
      const dx = clientX - startX;
      const norm = Math.max(-1.0, Math.min(1.0, dx / 85));
      this.touchSteerAngle = norm * (this.steerLockToLock / 2);
      this.isTouchSteering = true;
      this.fusedAngle = this.touchSteerAngle;
      this.updateArcVisual(this.fusedAngle);
    };

    const endTouchSteer = () => {
      this.isTouchSteering = false;
      if (!this.sensorActive) {
        this.fusedAngle = 0;
        this.updateArcVisual(0);
      }
    };

    archArea.addEventListener('pointerdown', (e) => {
      if (this.isLayoutEditMode) return;
      e.preventDefault();
      if (e.clientX !== undefined) {
        this.spawnTouchFX(e.clientX, e.clientY, 'steering-touch-area');
      }
      startX = e.clientX;
      try { archArea.setPointerCapture(e.pointerId); } catch(err) {}
      calcTouchSteer(e.clientX);
    });

    archArea.addEventListener('pointermove', (e) => {
      if (archArea.hasPointerCapture(e.pointerId)) {
        e.preventDefault();
        calcTouchSteer(e.clientX);
      }
    });

    archArea.addEventListener('pointerup', (e) => {
      try { archArea.releasePointerCapture(e.pointerId); } catch(err) {}
      endTouchSteer();
    });

    archArea.addEventListener('pointercancel', (e) => {
      try { archArea.releasePointerCapture(e.pointerId); } catch(err) {}
      endTouchSteer();
    });
  }

  // =========================================================
  // GYROSCOPE & SENSOR FUSION ENGINE (HARDWARE ATTITUDE FUSION)
  // =========================================================
  setupSensors() {
    this.sensorEventsCount = 0;
    this.initialCalibrated = false;

    // True Hardware Gyroscope & Attitude Tracking
    const handleOrientation = (e) => {
      if (this.isSteeringLocked || this.isTouchSteering) return;

      const beta = e.beta;   // Rotation around short edge (Steering wheel turn in landscape)
      const gamma = e.gamma; // Rotation around long edge (Pitch towards/away from face)
      if (beta === null || beta === undefined) return;

      this.sensorEventsCount++;
      this.sensorActive = true;
      this.updateSensorStatusUI(true, 'GYRO ONLINE');

      // Detect landscape orientation angle
      const orientAngle = screen.orientation ? screen.orientation.angle : (window.orientation || 0);

      // In landscape:
      // - Turning phone like a steering wheel rotates around the short edge -> BETA
      // - Flipping/tipping phone towards or away from face rotates around long edge -> GAMMA
      // By using BETA, flipping the phone has ZERO effect on steering!
      let rawSteer = 0;
      if (orientAngle === 90 || (screen.orientation && screen.orientation.type && screen.orientation.type.includes('landscape-primary'))) {
        // Landscape primary (top to left, angle 90): Turning right dips right edge -> beta increases
        rawSteer = beta;
      } else if (orientAngle === 270 || orientAngle === -90 || (screen.orientation && screen.orientation.type && screen.orientation.type.includes('landscape-secondary'))) {
        // Landscape secondary (top to right, angle 270): Inverted
        rawSteer = -beta;
      } else {
        // Fallback for devices with auto-rotate locked
        if (window.innerWidth > window.innerHeight) {
          rawSteer = beta;
        } else {
          rawSteer = gamma || 0;
        }
      }

      // Automatically zero out resting posture on first reading so player starts at 0°
      if (!this.initialCalibrated && Math.abs(rawSteer) > 0.5) {
        this.zeroOffset = rawSteer;
        this.initialCalibrated = true;
      }

      this.rawAngle = rawSteer;
      const target = this.rawAngle - this.zeroOffset;

      // Smooth responsive low-pass filter (0.35 factor ensures zero lag and silky motion)
      this.fusedAngle += (target - this.fusedAngle) * 0.35;
      this.updateArcVisual(this.fusedAngle);
    };

    window.addEventListener('deviceorientation', handleOrientation, true);

    // Sensor diagnostics check 1.5 seconds after load
    setTimeout(() => {
      if (this.sensorEventsCount === 0) {
        if (!this.isHttps && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
          this.updateSensorStatusUI(false, 'GYRO BLOCKED (USE HTTPS)');
          const notice = document.getElementById('insecure-http-notice');
          if (notice) notice.style.display = 'block';
        } else {
          this.updateSensorStatusUI(false, 'TAP TO ENABLE SENSORS');
        }
      }
    }, 1500);

    // Tap on sensor status badge triggers HTTPS redirect or recalibration
    const sensorBadge = document.getElementById('sensor-indicator');
    if (sensorBadge) {
      sensorBadge.addEventListener('click', () => {
        if (!this.isHttps && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
          window.location.href = `https://${this.targetHost}:8443/phone`;
        } else if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
          DeviceOrientationEvent.requestPermission().then(res => {
            if (res === 'granted') this.updateSensorStatusUI(true, 'GYRO ONLINE');
          }).catch(console.error);
        } else {
          this.calibrateCenter();
        }
      });
    }

    // iOS 13+ permission modal (auto-skips on Chromium browsers that grant without user gesture)
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const modal = document.getElementById('sensor-permission-modal');
      const btn = document.getElementById('btn-grant-sensors');
      const hideModal = () => { if (modal) modal.style.display = 'none'; };

      Promise.resolve().then(() => DeviceOrientationEvent.requestPermission()).then(res => {
        if (res === 'granted') {
          hideModal();
        } else if (modal && btn) {
          modal.style.display = 'flex';
        }
      }).catch(() => {
        if (modal && btn) modal.style.display = 'flex';
      });

      if (modal && btn) {
        btn.onclick = () => {
          DeviceOrientationEvent.requestPermission().then(res => {
            hideModal();
            if (res === 'granted') {
              this.updateSensorStatusUI(true, 'GYRO ONLINE');
            }
          }).catch(() => {
            hideModal();
          });
        };
      }
    }
  }

  updateSensorStatusUI(online, text) {
    const dot = document.getElementById('sensor-indicator-dot');
    const label = document.getElementById('sensor-indicator-text');
    const badge = document.getElementById('sensor-indicator');
    if (dot) dot.style.backgroundColor = online ? '#10b981' : '#f59e0b';
    if (label) label.textContent = text;
    if (badge) {
      if (online) {
        badge.classList.remove('blocked');
        badge.classList.add('online');
      } else {
        badge.classList.remove('online');
        badge.classList.add('blocked');
      }
    }
  }

  calibrateCenter() {
    this.zeroOffset = this.rawAngle;
    this.fusedAngle = 0;
    this.updateArcVisual(0);
    this.triggerHaptic([30, 40, 50]);

    const degNum = document.getElementById('degree-number');
    if (degNum) {
      degNum.textContent = '0°';
      degNum.style.color = '#10b981';
      setTimeout(() => { if (degNum) degNum.style.color = '#ffffff'; }, 800);
    }
  }

  toggleSteeringLock() {
    this.isSteeringLocked = !this.isSteeringLocked;
    this.triggerHaptic(20);
    const lockBtn = document.getElementById('btn-steering-lock');
    const lockShackle = document.getElementById('lock-shackle');
    if (lockBtn) {
      if (this.isSteeringLocked) {
        lockBtn.classList.add('locked');
        if (lockShackle) lockShackle.setAttribute('d', 'M8 11V7a4 4 0 0 1 8 0v4');
      } else {
        lockBtn.classList.remove('locked');
        if (lockShackle) lockShackle.setAttribute('d', 'M8 11V7a4 4 0 0 1 8 0v2');
      }
    }
  }

  updateArcVisual(angleDeg) {
    const dot = document.getElementById('arc-dot');
    const degNum = document.getElementById('degree-number');
    const degSide = document.getElementById('degree-side');

    const effective = this.invertSteer ? -angleDeg : angleDeg;
    const rounded = Math.round(effective);
    const absDeg = Math.abs(rounded);

    if (degNum) degNum.textContent = `${absDeg}°`;
    if (degSide) {
      if (rounded > 0) degSide.textContent = 'R';
      else if (rounded < 0) degSide.textContent = 'L';
      else degSide.textContent = '';
    }

    // Arc radius: 85, center: (110, 115)
    // 90° is top center, 170° is left lock, 10° is right lock
    if (dot) {
      const halfLock = this.steerLockToLock / 2;
      const norm = Math.max(-1.0, Math.min(1.0, effective / halfLock));
      const phiDeg = 90 - (norm * 80);
      const rad = phiDeg * (Math.PI / 180);
      const cx = 110 + 85 * Math.cos(rad);
      const cy = 115 - 85 * Math.sin(rad);

      dot.setAttribute('cx', cx.toFixed(1));
      dot.setAttribute('cy', cy.toFixed(1));
    }
  }

  getNormalizedSteering() {
    let angle = this.fusedAngle;
    if (this.invertSteer) angle = -angle;

    const halfLock = this.steerLockToLock / 2;
    let norm = angle / halfLock;
    norm = Math.max(-1.0, Math.min(1.0, norm));

    if (Math.abs(norm) < this.deadzone) return 0.0;

    const sign = Math.sign(norm);
    const scaled = (Math.abs(norm) - this.deadzone) / (1.0 - this.deadzone);
    return sign * Math.pow(scaled, this.linearity);
  }

  // =========================================================
  // TELEMETRY & NETWORK TRANSMISSION
  // =========================================================
  connectNetwork(force = false) {
    if (force) {
      this.wsFailCount = 0;
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.ws) {
        const oldWs = this.ws;
        this.ws = null;
        oldWs.onopen = oldWs.onmessage = oldWs.onclose = oldWs.onerror = null;
        try { oldWs.close(); } catch(e) {}
      }
    } else {
      if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
        return;
      }
      // On HTTPS with untrusted :8766 cert, stay on HTTP fallback instead of churning doomed WSS attempts
      if (this.isHttps && !this.wsEverConnected && (this.wsFailCount || 0) >= 3 && this.httpFallbackActive) {
        return;
      }
    }

    const wsProto = this.isHttps ? 'wss:' : 'ws:';
    const wsPort = this.isHttps ? 8766 : 8765;
    const wsUrl = `${wsProto}//${this.targetHost}:${wsPort}`;

    if (this.wsConnectTimer) clearTimeout(this.wsConnectTimer);
    this.wsConnectTimer = setTimeout(() => {
      if (!this.wsConnected && (!this.ws || this.ws.readyState !== WebSocket.OPEN)) {
        this.activateHttpFallback();
      }
    }, 2000);

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (ws !== this.ws) return;
        if (this.wsConnectTimer) {
          clearTimeout(this.wsConnectTimer);
          this.wsConnectTimer = null;
        }
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.wsConnected = true;
        this.wsEverConnected = true;
        this.wsFailCount = 0;
        this.httpFallbackActive = false;
        this.httpQueue = [];
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.updateConnectionBadge('connected', 'CONNECTED (WS)');
        ws.send(JSON.stringify({ type: 'handshake', role: 'phone' }));
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'pong') {
            this.latency = Math.round(performance.now() - this.lastPacketTime);
          }
        } catch (e) {}
      };

      ws.onclose = () => {
        if (ws !== this.ws) return;
        this.wsConnected = false;
        this.wsFailCount = (this.wsFailCount || 0) + 1;
        if (!this.httpFallbackActive) {
          this.activateHttpFallback();
        }
        // On HTTPS when untrusted :8766 cert blocks WSS repeatedly, stop spamming broken retries
        if (this.isHttps && !this.wsEverConnected && this.wsFailCount >= 3) {
          return;
        }
        // Polite reconnection backoff, avoid rapid churn
        if (!this.reconnectTimer) {
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            if (!this.wsConnected) {
              this.connectNetwork();
            }
          }, 3500);
        }
      };

      ws.onerror = () => {
        if (ws !== this.ws) return;
        this.wsConnected = false;
        if (!this.httpFallbackActive) {
          this.activateHttpFallback();
        }
      };
    } catch (e) {
      this.activateHttpFallback();
    }
  }

  activateHttpFallback() {
    if (this.wsConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      return;
    }
    const proto = this.isHttps ? 'https:' : 'http:';
    fetch(`${proto}//${this.targetHost}:${this.targetPort}/api/ping`, { cache: 'no-store' })
      .then(res => res.json())
      .then(() => {
        if (!this.wsConnected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
          this.httpFallbackActive = true;
          this.updateConnectionBadge('connected-http', 'CONNECTED (HTTP)');
        }
      })
      .catch(() => {
        if (!this.wsConnected) {
          this.updateConnectionBadge('disconnected', 'DISCONNECTED');
        }
      });
  }

  updateConnectionBadge(state, label) {
    const connectBtn = document.getElementById('btn-connect');
    const connectDot = document.getElementById('connect-dot');
    const connectLabel = document.getElementById('connect-label');
    const modalDot = document.getElementById('badge-dot');
    const modalText = document.getElementById('badge-text');

    if (state === 'connected' || state === 'connected-http') {
      if (connectBtn) {
        connectBtn.classList.add('connected');
      }
      if (connectDot) connectDot.style.backgroundColor = '#10b981';
      if (connectLabel) connectLabel.textContent = 'CONNECTED';
      if (modalDot) modalDot.className = 'badge-dot online';
      if (modalText) modalText.textContent = state === 'connected' ? 'ONLINE (WebSocket 60Hz)' : 'ONLINE (HTTP Stream 50Hz)';
    } else {
      if (connectBtn) {
        connectBtn.classList.remove('connected');
      }
      if (connectDot) connectDot.style.backgroundColor = '#71717a';
      if (connectLabel) connectLabel.textContent = 'CONNECT';
      if (modalDot) modalDot.className = 'badge-dot';
      if (modalText) modalText.textContent = 'DISCONNECTED';
    }
  }

  // =========================================================
  // SCREEN EDGE GLOW AMBIENT LIGHTING
  // =========================================================
  triggerEdgeGlow(sides, color, intensity = 0.85, duration = 320) {
    if (!Array.isArray(sides)) sides = [sides];
    sides.forEach(side => {
      const el = document.getElementById(`glow-edge-${side}`);
      if (!el) return;
      el.style.setProperty(`--edge-color-${side}`, color);
      el.style.opacity = intensity;
      if (el._fadeTimer) clearTimeout(el._fadeTimer);
      el._fadeTimer = setTimeout(() => {
        if (!el._isHolding) {
          el.style.opacity = '0';
        }
      }, duration);
    });
  }

  setEdgeGlowHold(side, color, intensity) {
    const el = document.getElementById(`glow-edge-${side}`);
    if (!el) return;
    if (intensity > 0.05) {
      el._isHolding = true;
      if (color) el.style.setProperty(`--edge-color-${side}`, color);
      el.style.opacity = Math.min(1.0, intensity * 0.95);
    } else {
      el._isHolding = false;
      el.style.opacity = '0';
    }
  }

  spawnTouchFX(x, y, id) {
    let color = '#a855f7';
    let edges = [];

    if (id) {
      if (id.includes('speed')) { color = '#00f2fe'; edges = ['right', 'bottom']; }
      else if (id.includes('brake')) { color = '#ff0844'; edges = ['left', 'bottom']; }
      else if (id.includes('clutch')) { color = '#ffb703'; edges = ['left']; }
      else if (id.includes('hbrake')) { color = '#f72585'; edges = ['left', 'top']; }
      else if (id === 'btn-act-a') { color = '#00ff88'; edges = ['right']; }
      else if (id === 'btn-act-b') { color = '#ff2a5f'; edges = ['right']; }
      else if (id === 'btn-act-x') { color = '#00d4ff'; edges = ['right']; }
      else if (id === 'btn-act-y') { color = '#ffea00'; edges = ['right']; }
      else if (id === 'btn-rt') { color = '#ff5722'; edges = ['right', 'bottom']; }
      else if (id === 'btn-lt') { color = '#00e5ff'; edges = ['left', 'bottom']; }
      else if (id === 'btn-rb') { color = '#c084fc'; edges = ['right', 'top']; }
      else if (id === 'btn-lb') { color = '#c084fc'; edges = ['left', 'top']; }
      else if (id.includes('dpad')) { color = '#06b6d4'; edges = ['left']; }
      else if (id === 'btn-gear-up') { color = '#00ff88'; edges = ['right', 'top']; }
      else if (id === 'btn-gear-down') { color = '#ffb703'; edges = ['left', 'top']; }
      else if (id === 'btn-lights') { color = '#facc15'; edges = ['top']; }
      else if (id === 'btn-horn') { color = '#fb923c'; edges = ['left', 'top']; }
      else if (id === 'btn-cam') { color = '#a3e635'; edges = ['right', 'top']; }
      else if (id === 'btn-arrange') { color = '#06b6d4'; edges = ['bottom']; }
      else {
        edges = (x < window.innerWidth / 2) ? ['left'] : ['right'];
      }
    } else {
      edges = (x < window.innerWidth / 2) ? ['left'] : ['right'];
    }

    if (this.touchFX) {
      this.touchFX.spawn(x, y, color);
    }
    if (edges.length > 0) {
      this.triggerEdgeGlow(edges, color, 0.85, 300);
    }
  }

  // =========================================================
  // DYNAMIC CUSTOMIZATION & LAYOUT PERSISTENCE
  // =========================================================
  initCustomization() {
    try {
      // 1. Load Sizing Settings
      const savedSizes = localStorage.getItem('gameplay_sizes');
      if (savedSizes) {
        const parsed = JSON.parse(savedSizes) || {};
        // Remove legacy per-trigger keys so (RB+RT) and (LB+LT) always size cleanly as paired groups
        delete parsed['btn-rt'];
        delete parsed['btn-lt'];
        delete parsed['btn-rb'];
        delete parsed['btn-lb'];
        this.customSizes = { ...this.customSizes, ...parsed };
      }
      this.applyCustomSizes();

      // 2. Load Layout Offsets
      const savedLayout = localStorage.getItem('gameplay_layout');
      if (savedLayout) {
        const parsedPos = JSON.parse(savedLayout) || {};
        // Remove legacy quadrant wrappers so sticks & trigger groups move independently
        delete parsedPos['grp-pad-left'];
        delete parsedPos['grp-pad-right'];
        this.customPositions = parsedPos;
        this.applyCustomLayout();
      }

      // 3. Load Sensitivities
      const savedSens = localStorage.getItem('gameplay_sensitivities');
      if (savedSens) {
        const s = JSON.parse(savedSens);
        if (s.steerLockToLock) this.steerLockToLock = s.steerLockToLock;
        if (s.deadzone !== undefined) this.deadzone = s.deadzone;
        if (s.linearity !== undefined) this.linearity = s.linearity;
        if (s.stickSensitivity !== undefined) this.stickSensitivity = s.stickSensitivity;
        if (s.stickDeadzone !== undefined) this.stickDeadzone = s.stickDeadzone;
        if (s.stickOriginMode) this.stickOriginMode = s.stickOriginMode;
        if (s.throttleCurve) this.throttleCurve = s.throttleCurve;
        if (s.brakeCurve) this.brakeCurve = s.brakeCurve;
        if (s.hapticStrength) this.hapticStrength = s.hapticStrength;
        if (s.invertSteer !== undefined) this.invertSteer = s.invertSteer;
        if (s.enableHaptics !== undefined) this.enableHaptics = s.enableHaptics;
        if (this.hapticStrength === 'off') this.enableHaptics = false;
      }

      // 4. Load Key Remapping
      const savedKeyMap = localStorage.getItem('gameplay_keymap');
      if (savedKeyMap) {
        this.keyMap = { ...this.keyMap, ...JSON.parse(savedKeyMap) };
      }
    } catch (e) {
      console.warn('Customization init error:', e);
    }
  }

  selectEditTarget(targetId) {
    if (!targetId) return;
    if (targetId.startsWith('fill-') || targetId.startsWith('val-')) {
      targetId = targetId.replace('fill-', 'slider-').replace('val-', 'slider-');
    }
    // Keep paired trigger groups unified & sticks independent
    if (targetId === 'btn-rt' || targetId === 'btn-rb') targetId = 'grp-triggers-right';
    else if (targetId === 'btn-lt' || targetId === 'btn-lb') targetId = 'grp-triggers-left';
    else if (targetId === 'btn-pad-back' || targetId === 'btn-pad-start' || targetId === 'btn-mode-pill-pad') targetId = 'grp-pad-center';
    else if (targetId === 'btn-setup') targetId = 'grp-aux-right';

    this.selectedEditTarget = targetId;

    // Remove highlight from all elements
    document.querySelectorAll('.selected-for-edit').forEach(el => {
      el.classList.remove('selected-for-edit');
    });

    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      targetEl.classList.add('selected-for-edit');
    }

    const friendlyName = this.controlNames[targetId] || targetId.replace('btn-', '').replace('grp-', '').toUpperCase();
    const lblTarget = document.getElementById('lbl-editor-target');
    if (lblTarget) lblTarget.textContent = friendlyName;

    const currentScale = this.customSizes[targetId] !== undefined ? this.customSizes[targetId] : 100;
    const rngTargetSize = document.getElementById('rng-editor-target-size');
    const lblTargetSize = document.getElementById('lbl-editor-target-size');
    if (rngTargetSize) rngTargetSize.value = currentScale;
    if (lblTargetSize) lblTargetSize.textContent = `${currentScale}%`;

    // Also sync the setup modal's dropdown and slider if option exists
    const modalSel = document.getElementById('select-individual-control');
    const modalRng = document.getElementById('range-individual-scale');
    const modalTxt = document.getElementById('txt-individual-scale');
    if (modalSel && modalSel.value !== targetId) {
      const hasOption = Array.from(modalSel.options).some(opt => opt.value === targetId);
      if (hasOption) modalSel.value = targetId;
    }
    if (modalRng) modalRng.value = currentScale;
    if (modalTxt) modalTxt.textContent = `${currentScale}%`;
  }

  applyCustomSizes(updates = {}) {
    this.customSizes = { ...this.customSizes, ...updates };
    delete this.customSizes['btn-rt'];
    delete this.customSizes['btn-lt'];
    delete this.customSizes['btn-rb'];
    delete this.customSizes['btn-lb'];

    // Clear any stale individual transforms on grouped trigger buttons
    ['btn-rt', 'btn-lt', 'btn-rb', 'btn-lb'].forEach(bid => {
      const bel = document.getElementById(bid);
      if (bel) bel.style.transform = '';
    });

    const root = document.documentElement;
    root.style.setProperty('--btn-scale', ((this.customSizes.btnScale || 100) / 100).toFixed(2));

    for (const [id, scaleVal] of Object.entries(this.customSizes)) {
      if (id === 'btnScale') continue;
      const el = document.getElementById(id);
      if (!el) continue;

      const scale = (scaleVal / 100).toFixed(2);
      const pos = this.customPositions[id];
      if (pos) {
        el.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${scale})`;
      } else {
        el.style.transform = `scale(${scale})`;
      }
      if (id.startsWith('slider-')) {
        el.style.transformOrigin = 'center bottom';
      } else {
        el.style.transformOrigin = 'center center';
      }
    }
  }

  applyCustomLayout() {
    for (const [id, pos] of Object.entries(this.customPositions)) {
      const el = document.getElementById(id);
      if (el && pos) {
        const scaleVal = this.customSizes[id] !== undefined ? this.customSizes[id] : 100;
        const scale = (scaleVal / 100).toFixed(2);
        el.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${scale})`;
      }
    }
  }

  setupDraggableControls() {
    const movables = document.querySelectorAll('.custom-movable');
    movables.forEach(el => {
      let isDragging = false;
      let startX = 0, startY = 0;
      let initX = 0, initY = 0;

      el.addEventListener('pointerdown', (e) => {
        if (!this.isLayoutEditMode) return;
        e.preventDefault();
        e.stopPropagation();

        // Preserve child control selection if user tapped a sub-control (e.g. Button A inside Action Cluster)
        const targetToSelect = e._editTargetHandled || el.id;
        this.selectEditTarget(targetToSelect);

        isDragging = true;
        el.classList.add('dragging');
        startX = e.clientX;
        startY = e.clientY;

        const cur = this.customPositions[el.id] || { x: 0, y: 0 };
        initX = cur.x || 0;
        initY = cur.y || 0;

        try { el.setPointerCapture(e.pointerId); } catch (err) {}
      });

      el.addEventListener('pointermove', (e) => {
        if (!this.isLayoutEditMode || !isDragging) return;
        e.preventDefault();
        e.stopPropagation();

        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        const newX = Math.round(initX + dx);
        const newY = Math.round(initY + dy);

        const scaleVal = this.customSizes[el.id] !== undefined ? this.customSizes[el.id] : 100;
        const scale = (scaleVal / 100).toFixed(2);
        el.style.transform = `translate3d(${newX}px, ${newY}px, 0) scale(${scale})`;
        this.customPositions[el.id] = { x: newX, y: newY };
      });

      const endDrag = (e) => {
        if (!isDragging) return;
        isDragging = false;
        el.classList.remove('dragging');
        try { el.releasePointerCapture(e.pointerId); } catch (err) {}
        this.triggerHaptic(15);
      };

      el.addEventListener('pointerup', endDrag);
      el.addEventListener('pointercancel', endDrag);
    });

    // Sub-controls inside movable clusters mark themselves without stopping drag bubbling
    const childControlsInClusters = [
      'slider-speed', 'slider-brake', 'slider-hbrake', 'slider-clutch',
      'btn-act-a', 'btn-act-b', 'btn-act-x', 'btn-act-y',
      'btn-lights', 'btn-horn', 'btn-cam'
    ];

    childControlsInClusters.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('pointerdown', (e) => {
          if (this.isLayoutEditMode) {
            e._editTargetHandled = id;
          }
        });
      }
    });

    // Top-bar standalone resizable controls (not inside custom-movable)
    ['btn-gear-up', 'btn-gear-down'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('pointerdown', (e) => {
          if (this.isLayoutEditMode) {
            e.preventDefault();
            e.stopPropagation();
            this.selectEditTarget(id);
          }
        });
      }
    });
  }

  toggleLayoutEditor(forceState) {
    this.isLayoutEditMode = forceState !== undefined ? forceState : !this.isLayoutEditMode;
    const rootEl = document.getElementById('controller-root');
    const editorBar = document.getElementById('layout-editor-bar');

    if (this.isLayoutEditMode) {
      if (rootEl) rootEl.classList.add('layout-edit-mode');
      if (editorBar) editorBar.style.display = 'flex';
      const defaultTarget = this.mode === 'gamepad' ? 'grp-triggers-right' : 'slider-speed';
      this.selectEditTarget(this.selectedEditTarget || defaultTarget);
      this.syncEditorBarValues();
      this.triggerHaptic([30, 40]);
    } else {
      if (rootEl) rootEl.classList.remove('layout-edit-mode');
      if (editorBar) editorBar.style.display = 'none';
      document.querySelectorAll('.selected-for-edit').forEach(el => el.classList.remove('selected-for-edit'));
      this.saveLayout();
    }
  }

  syncEditorBarValues() {
    const targetId = this.selectedEditTarget || 'slider-speed';
    const friendlyName = this.controlNames[targetId] || targetId;
    const lblTarget = document.getElementById('lbl-editor-target');
    if (lblTarget) lblTarget.textContent = friendlyName;

    const currentScale = this.customSizes[targetId] !== undefined ? this.customSizes[targetId] : 100;
    const rngTargetSize = document.getElementById('rng-editor-target-size');
    const lblTargetSize = document.getElementById('lbl-editor-target-size');
    if (rngTargetSize) rngTargetSize.value = currentScale;
    if (lblTargetSize) lblTargetSize.textContent = `${currentScale}%`;

    const btnSwitchView = document.getElementById('btn-editor-switch-view');
    if (btnSwitchView) {
      btnSwitchView.textContent = `VIEW: ${this.mode.toUpperCase()}`;
    }
  }

  saveLayout() {
    try {
      localStorage.setItem('gameplay_layout', JSON.stringify(this.customPositions));
      localStorage.setItem('gameplay_sizes', JSON.stringify(this.customSizes));
      localStorage.setItem('gameplay_sensitivities', JSON.stringify({
        steerLockToLock: this.steerLockToLock,
        deadzone: this.deadzone,
        linearity: this.linearity,
        stickSensitivity: this.stickSensitivity,
        stickDeadzone: this.stickDeadzone,
        stickOriginMode: this.stickOriginMode,
        throttleCurve: this.throttleCurve,
        brakeCurve: this.brakeCurve,
        hapticStrength: this.hapticStrength,
        invertSteer: this.invertSteer,
        enableHaptics: this.enableHaptics
      }));
      localStorage.setItem('gameplay_keymap', JSON.stringify(this.keyMap));
      this.triggerHaptic([20, 30, 40]);
    } catch (e) {}
  }

  resetLayout() {
    this.customPositions = {};
    for (const k of Object.keys(this.customSizes)) {
      this.customSizes[k] = 100;
    }
    this.applyCustomSizes();

    const movables = document.querySelectorAll('.custom-movable');
    movables.forEach(el => {
      el.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
    });

    try {
      localStorage.removeItem('gameplay_layout');
      localStorage.removeItem('gameplay_sizes');
    } catch (e) {}

    this.syncEditorBarValues();
    this.syncModalSizesTab();
    this.triggerHaptic([40, 20, 20]);
  }

  syncModalSizesTab() {
    const selControl = document.getElementById('select-individual-control');
    const targetId = selControl ? selControl.value : (this.selectedEditTarget || 'slider-speed');
    const currentScale = this.customSizes[targetId] !== undefined ? this.customSizes[targetId] : 100;

    const rngInd = document.getElementById('range-individual-scale');
    const txtInd = document.getElementById('txt-individual-scale');
    if (rngInd) rngInd.value = currentScale;
    if (txtInd) txtInd.textContent = `${currentScale}%`;

    const rngBtnScale = document.getElementById('range-btn-scale');
    const txtBtnScale = document.getElementById('txt-btn-scale');
    if (rngBtnScale) rngBtnScale.value = this.customSizes.btnScale || 100;
    if (txtBtnScale) txtBtnScale.textContent = `${this.customSizes.btnScale || 100}%`;
  }

  getMappedButtons() {
    const raw = this.buttons;
    const mapped = {
      a: false, b: false, x: false, y: false,
      handbrake: false,
      dpad_up: !!raw.dpad_up, dpad_down: !!raw.dpad_down,
      dpad_left: !!raw.dpad_left, dpad_right: !!raw.dpad_right,
      lights: false, horn: false, cam: false,
      lb: false, rb: false, lt: false, rt: false,
      gear_up: false, gear_down: false,
      start: !!raw.start, back: !!raw.back
    };

    const route = (src, isPressed) => {
      if (!isPressed) return;
      const target = this.keyMap[src] || src;
      if (target && target !== 'none') {
        mapped[target] = true;
      }
    };

    route('a', raw.a);
    route('b', raw.b);
    route('x', raw.x);
    route('y', raw.y);
    route('rt', raw.rt);
    route('lt', raw.lt);
    route('rb', raw.rb);
    route('lb', raw.lb);
    route('gearup', this.shiftUp || raw.gearup);
    route('geardown', this.shiftDown || raw.geardown);
    route('lights', raw.lights);
    route('horn', raw.horn);
    route('cam', raw.cam);

    if (this.hbrake > 0.15) {
      route('hbrake', true);
    }

    return mapped;
  }

  buildPayload() {
    const mappedBtns = this.getMappedButtons();
    const normSteer = this.mode === 'racepad' ? this.getNormalizedSteering() : (this.leftStick.x !== 0 ? this.leftStick.x : this.getNormalizedSteering());

    // Apply Throttle Curve
    let rawThrottle = this.mode === 'racepad' ? this.throttle : (mappedBtns.rt ? 1.0 : 0.0);
    let throttleVal = rawThrottle;
    if (this.throttleCurve === 'sport') {
      throttleVal = Math.pow(rawThrottle, 0.65);
    } else if (this.throttleCurve === 'smooth') {
      throttleVal = Math.pow(rawThrottle, 1.35);
    }

    // Apply Brake Curve
    let rawBrake = this.mode === 'racepad' ? this.brake : (mappedBtns.lt ? 1.0 : 0.0);
    let brakeVal = rawBrake;
    if (this.brakeCurve === 'instant') {
      brakeVal = Math.pow(rawBrake, 0.72);
    } else if (this.brakeCurve === 'smooth') {
      brakeVal = Math.pow(rawBrake, 1.35);
    }

    // Right Stick Camera Look with Sensitivity, Deadzone & Smooth Micro-Aim Boost
    let rsX = this.rightStick.x;
    let rsY = this.rightStick.y;
    const rsDist = Math.hypot(rsX, rsY);
    if (rsDist < this.stickDeadzone) {
      rsX = 0;
      rsY = 0;
    } else {
      const linearNorm = (rsDist - this.stickDeadzone) / Math.max(0.01, 1.0 - this.stickDeadzone);
      // Slight sub-linear curve lifts fine sniper movements cleanly past game right-stick deadzones
      const responsiveNorm = Math.pow(linearNorm, 0.78);
      const factor = (responsiveNorm * this.stickSensitivity) / rsDist;
      rsX = Math.max(-1.0, Math.min(1.0, rsX * factor));
      rsY = Math.max(-1.0, Math.min(1.0, rsY * factor));
    }

    const isHandbrake = (this.hbrake > 0.15 && (!this.keyMap.hbrake || this.keyMap.hbrake === 'handbrake')) || !!mappedBtns.handbrake;

    return {
      type: 'input',
      mode: this.mode,
      steering: normSteer,
      throttle: throttleVal,
      brake: brakeVal,
      clutch: this.clutch,
      handbrake: isHandbrake,
      shiftUp: this.shiftUp || !!mappedBtns.rb || !!mappedBtns.gear_up,
      shiftDown: this.shiftDown || !!mappedBtns.lb || !!mappedBtns.gear_down,
      buttons: mappedBtns,
      leftStick: { ...this.leftStick },
      rightStick: { x: rsX, y: rsY },
      timestamp: Date.now()
    };
  }

  _sendHttpInputPacket(payload) {
    this.httpPosting = true;
    this.lastHttpSendTime = performance.now();
    const proto = this.isHttps ? 'https:' : 'http:';
    const url = `${proto}//${this.targetHost}:${this.targetPort}/api/input`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 1200) : null;

    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
      signal: controller ? controller.signal : undefined
    }).catch(() => {}).finally(() => {
      if (timeoutId) clearTimeout(timeoutId);
      this.httpPosting = false;
      if (this.httpFallbackActive && this.httpQueue && this.httpQueue.length > 0 && !(this.ws && this.ws.readyState === WebSocket.OPEN)) {
        const nextItem = this.httpQueue.shift();
        this._sendHttpInputPacket(nextItem.payload);
      }
    });
  }

  dispatchPacket(forceImmediate = false) {
    const payload = this.buildPayload();
    this.lastPacketTime = performance.now();

    const activeButtons = Object.keys(payload.buttons).filter(k => payload.buttons[k]).join(',');
    const discreteSig = `${payload.mode}|${payload.handbrake ? 1 : 0}|${payload.shiftUp ? 1 : 0}|${payload.shiftDown ? 1 : 0}|${activeButtons}`;
    const payloadKey = `${discreteSig}|${payload.steering}|${payload.throttle}|${payload.brake}|${payload.clutch}|${payload.leftStick.x},${payload.leftStick.y}|${payload.rightStick.x},${payload.rightStick.y}`;
    const stateChanged = payloadKey !== this.lastDispatchedPayloadKey;
    const isUrgent = forceImmediate || stateChanged;

    // 1. Primary: WebSocket (Zero latency, full 60Hz)
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      if (!this.wsConnected) {
        this.wsConnected = true;
        this.httpFallbackActive = false;
        this.httpQueue = [];
        this.updateConnectionBadge('connected', 'CONNECTED (WS)');
      }
      try {
        this.ws.send(JSON.stringify(payload));
        this.lastDispatchedPayloadKey = payloadKey;
        return;
      } catch (e) {
        this.wsConnected = false;
        this.activateHttpFallback();
      }
    } else if (!this.httpFallbackActive && (!this.ws || this.ws.readyState >= WebSocket.CLOSING)) {
      this.wsConnected = false;
      this.activateHttpFallback();
    }

    // 2. Fallback: HTTP POST (/api/input) with ordered transition queue & 1200ms AbortController timeout
    if (this.httpFallbackActive) {
      if (!this.httpQueue) this.httpQueue = [];
      if (this.httpPosting) {
        if (stateChanged) {
          this.lastDispatchedPayloadKey = payloadKey;
          const tail = this.httpQueue.length > 0 ? this.httpQueue[this.httpQueue.length - 1] : null;
          if (tail && tail.discreteSig === discreteSig) {
            tail.payload = payload;
          } else if (this.httpQueue.length < 8) {
            this.httpQueue.push({ payload, discreteSig });
          }
        }
        return;
      }

      const now = performance.now();
      if (isUrgent || now - this.lastHttpSendTime >= 25) {
        this.lastDispatchedPayloadKey = payloadKey;
        this._sendHttpInputPacket(payload);
      }
    }
  }

  measureLatency() {
    if (this.wsConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'ping' }));
    }
  }

  // =========================================================
  // UI MODALS & FAST NAVIGATION
  // =========================================================
  setupUIModals() {
    // Calibrate Center Button
    this.bindTap('btn-calibrate', () => this.calibrateCenter());

    // Steering Lock Button
    this.bindTap('btn-steering-lock', () => this.toggleSteeringLock());

    // Mode Toggle Pills
    const racepadView = document.getElementById('racepad-view');
    const gamepadView = document.getElementById('gamepad-view');

    const toggleMode = () => {
      if (this.mode === 'racepad') {
        this.mode = 'gamepad';
        if (racepadView) racepadView.classList.add('hidden-view');
        if (gamepadView) gamepadView.classList.remove('hidden-view');
      } else {
        this.mode = 'racepad';
        ['stick-left-outer', 'stick-right-outer'].forEach(sid => {
          const el = document.getElementById(sid);
          if (el && el._resetStickState) el._resetStickState();
        });
        if (gamepadView) gamepadView.classList.add('hidden-view');
        if (racepadView) racepadView.classList.remove('hidden-view');
      }
      if (this.isLayoutEditMode) {
        const nextDefault = this.mode === 'gamepad' ? 'grp-triggers-right' : 'slider-speed';
        this.selectEditTarget(nextDefault);
        this.syncEditorBarValues();
      }
      this.triggerHaptic(25);
    };

    this.bindTap('btn-mode-pill', toggleMode);
    this.bindTap('btn-mode-pill-pad', toggleMode);

    // Layout Customizer / Arrange Button
    this.bindTap('btn-arrange', () => {
      this.triggerHaptic(25);
      this.toggleLayoutEditor();
    });

    // Power Button
    this.bindTap('btn-power', () => {
      this.triggerHaptic(20);
      if (this.wsConnected || this.httpFallbackActive) {
        if (this.ws) {
          try { this.ws.close(); } catch(e) {}
          this.ws = null;
        }
        this.wsConnected = false;
        this.httpFallbackActive = false;
        this.updateConnectionBadge('disconnected', 'DISCONNECTED');
      } else {
        this.connectNetwork(true);
      }
    });

    // Connect Modal
    const connectModal = document.getElementById('modal-connect');
    const inputPcIp = document.getElementById('input-pc-ip');
    const inputPcPort = document.getElementById('input-pc-port');
    const actionConnect = document.getElementById('btn-action-connect');
    const actionPing = document.getElementById('btn-action-test-ping');

    if (inputPcIp) inputPcIp.value = this.targetHost;
    if (inputPcPort) inputPcPort.value = this.targetPort;

    if (connectModal) {
      this.bindTap('btn-connect', () => {
        connectModal.style.display = 'flex';
        // Immediately refresh live status badge in modal
        const curState = this.wsConnected ? 'connected' : (this.httpFallbackActive ? 'connected-http' : 'disconnected');
        this.updateConnectionBadge(curState);

        // Auto-fetch detected host IPs from server for quick switching
        fetch(`/api/network`)
          .then(res => res.json())
          .then(data => {
            const container = document.getElementById('quick-ip-container');
            if (container && data.all_ips && data.all_ips.length > 0) {
              container.innerHTML = '';
              data.all_ips.forEach(ip => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn-quick-ip';
                btn.style.cssText = 'background: rgba(168,85,247,0.15); border: 1px solid rgba(168,85,247,0.4); color: #d8b4fe; border-radius: 4px; padding: 4px 10px; font-size: 11px; font-family: monospace; cursor: pointer;';
                btn.textContent = ip;
                btn.onclick = () => {
                  if (inputPcIp) inputPcIp.value = ip;
                  this.targetHost = ip;
                  this.connectNetwork(true);
                };
                container.appendChild(btn);
              });
            }
          })
          .catch(() => {});
      });

      this.bindTap('btn-close-connect-modal', () => {
        connectModal.style.display = 'none';
      });
    }

    if (actionConnect) {
      this.bindTap('btn-action-connect', () => {
        if (inputPcIp && inputPcIp.value.trim()) this.targetHost = inputPcIp.value.trim();
        if (inputPcPort && inputPcPort.value.trim()) this.targetPort = inputPcPort.value.trim();
        this.connectNetwork(true);
        if (connectModal) connectModal.style.display = 'none';
      });
    }

    if (actionPing) {
      this.bindTap('btn-action-test-ping', async () => {
        const t0 = performance.now();
        const host = (inputPcIp && inputPcIp.value.trim()) || this.targetHost;
        const port = (inputPcPort && inputPcPort.value.trim()) || this.targetPort;
        const proto = this.isHttps ? 'https:' : 'http:';
        try {
          actionPing.textContent = 'TESTING...';
          await fetch(`${proto}//${host}:${port}/api/ping`);
          const dt = Math.round(performance.now() - t0);
          actionPing.textContent = `PING: ${dt}ms (OK!)`;
          actionPing.style.borderColor = '#10b981';
          actionPing.style.color = '#10b981';
        } catch (e) {
          actionPing.textContent = 'FAILED (Blocked)';
          actionPing.style.borderColor = '#ef4444';
          actionPing.style.color = '#ef4444';
        }
        setTimeout(() => {
          actionPing.textContent = 'TEST PING';
          actionPing.style.borderColor = '';
          actionPing.style.color = '';
        }, 2500);
      });
    }

    // Setup Modal
    const setupModal = document.getElementById('modal-setup');
    if (setupModal) {
      this.bindTap('btn-setup', () => {
        setupModal.style.display = 'flex';
      });

      this.bindTap('btn-close-setup-modal', () => {
        setupModal.style.display = 'none';
      });
    }

    // Layout Editor Toolbar Controls
    const btnEditorReset = document.getElementById('btn-editor-reset');
    const btnEditorSave = document.getElementById('btn-editor-save');
    const btnEditorResetSingle = document.getElementById('btn-editor-reset-single');
    const btnEditorSwitchView = document.getElementById('btn-editor-switch-view');
    const rngEditorTargetSize = document.getElementById('rng-editor-target-size');
    const lblEditorTargetSize = document.getElementById('lbl-editor-target-size');

    if (btnEditorSwitchView) {
      btnEditorSwitchView.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleMode();
      });
      this.bindTap('btn-editor-switch-view', toggleMode);
    }

    const handleResetAll = () => {
      this.resetLayout();
    };

    const handleSaveAndExit = () => {
      this.toggleLayoutEditor(false);
    };

    if (btnEditorReset) {
      btnEditorReset.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleResetAll();
      });
      this.bindTap('btn-editor-reset', handleResetAll);
    }

    if (btnEditorSave) {
      btnEditorSave.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        handleSaveAndExit();
      });
      this.bindTap('btn-editor-save', handleSaveAndExit);
    }

    if (btnEditorResetSingle) {
      btnEditorResetSingle.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const target = this.selectedEditTarget || 'slider-speed';
        const updates = {};
        updates[target] = 100;
        this.applyCustomSizes(updates);
        this.syncEditorBarValues();
        this.syncModalSizesTab();
        this.saveLayout();
        this.triggerHaptic(20);
      });
    }

    if (rngEditorTargetSize) {
      rngEditorTargetSize.oninput = (e) => {
        const val = parseInt(e.target.value, 10);
        if (lblEditorTargetSize) lblEditorTargetSize.textContent = `${val}%`;
        const target = this.selectedEditTarget || 'slider-speed';
        const updates = {};
        updates[target] = val;
        this.applyCustomSizes(updates);
        this.syncModalSizesTab();
      };
      rngEditorTargetSize.onchange = () => this.saveLayout();
    }

    // Modal Tab Navigation
    const tabBtns = document.querySelectorAll('.modal-tabs .tab-btn');
    const tabPanes = document.querySelectorAll('.tab-pane');
    tabBtns.forEach(btn => {
      btn.onclick = () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        tabPanes.forEach(p => {
          p.classList.remove('active');
          p.style.display = 'none';
        });
        btn.classList.add('active');
        const targetId = btn.getAttribute('data-tab');
        const pane = document.getElementById(targetId);
        if (pane) {
          pane.classList.add('active');
          pane.style.display = 'flex';
          if (targetId === 'tab-sizes') {
            this.syncModalSizesTab();
          }
        }
        this.triggerHaptic(15);
      };
    });

    // =========================================================
    // TAB 1: SENSITIVITIES & CURVES
    // =========================================================
    const selRange = document.getElementById('select-steer-range');
    const rngDeadzone = document.getElementById('range-deadzone');
    const txtDeadzone = document.getElementById('txt-deadzone');
    const rngLinearity = document.getElementById('range-linearity');
    const txtLinearity = document.getElementById('txt-linearity');
    const rngStickSens = document.getElementById('range-stick-sens');
    const txtStickSens = document.getElementById('txt-stick-sens');
    const rngStickDeadzone = document.getElementById('range-stick-deadzone');
    const txtStickDeadzone = document.getElementById('txt-stick-deadzone');
    const selThrottleCurve = document.getElementById('select-throttle-curve');
    const selBrakeCurve = document.getElementById('select-brake-curve');
    const selHapticStrength = document.getElementById('select-haptic-strength');
    const chkInvert = document.getElementById('chk-invert-steer');
    const chkHaptics = document.getElementById('chk-haptics');

    if (selRange) {
      selRange.value = String(this.steerLockToLock);
      selRange.onchange = (e) => {
        this.steerLockToLock = parseInt(e.target.value, 10) || 90;
        this.saveLayout();
      };
    }

    if (rngDeadzone && txtDeadzone) {
      rngDeadzone.value = Math.round(this.deadzone * 100);
      txtDeadzone.textContent = `${rngDeadzone.value}%`;
      rngDeadzone.oninput = (e) => {
        const val = parseInt(e.target.value, 10);
        this.deadzone = val / 100.0;
        txtDeadzone.textContent = `${val}%`;
      };
      rngDeadzone.onchange = () => this.saveLayout();
    }

    if (rngLinearity && txtLinearity) {
      rngLinearity.value = Math.round(this.linearity * 100);
      txtLinearity.textContent = this.linearity.toFixed(2);
      rngLinearity.oninput = (e) => {
        const val = parseInt(e.target.value, 10);
        this.linearity = val / 100.0;
        txtLinearity.textContent = this.linearity.toFixed(2);
      };
      rngLinearity.onchange = () => this.saveLayout();
    }

    if (rngStickSens && txtStickSens) {
      rngStickSens.value = Math.round(this.stickSensitivity * 100);
      txtStickSens.textContent = `${this.stickSensitivity.toFixed(1)}x`;
      rngStickSens.oninput = (e) => {
        const val = parseInt(e.target.value, 10);
        this.stickSensitivity = val / 100.0;
        txtStickSens.textContent = `${this.stickSensitivity.toFixed(1)}x`;
      };
      rngStickSens.onchange = () => this.saveLayout();
    }

    if (rngStickDeadzone && txtStickDeadzone) {
      rngStickDeadzone.value = Math.round(this.stickDeadzone * 100);
      txtStickDeadzone.textContent = `${rngStickDeadzone.value}%`;
      rngStickDeadzone.oninput = (e) => {
        const val = parseInt(e.target.value, 10);
        this.stickDeadzone = val / 100.0;
        txtStickDeadzone.textContent = `${val}%`;
      };
      rngStickDeadzone.onchange = () => this.saveLayout();
    }

    const selStickOrigin = document.getElementById('select-stick-origin-mode');
    if (selStickOrigin) {
      selStickOrigin.value = this.stickOriginMode || 'relative';
      selStickOrigin.onchange = (e) => {
        this.stickOriginMode = e.target.value;
        this.saveLayout();
      };
    }

    if (selThrottleCurve) {
      selThrottleCurve.value = this.throttleCurve;
      selThrottleCurve.onchange = (e) => {
        this.throttleCurve = e.target.value;
        this.saveLayout();
      };
    }

    if (selBrakeCurve) {
      selBrakeCurve.value = this.brakeCurve;
      selBrakeCurve.onchange = (e) => {
        this.brakeCurve = e.target.value;
        this.saveLayout();
      };
    }

    let lastNonOffHaptic = (this.hapticStrength && this.hapticStrength !== 'off') ? this.hapticStrength : 'medium';

    if (selHapticStrength) {
      selHapticStrength.value = this.enableHaptics ? (this.hapticStrength || 'medium') : 'off';
      selHapticStrength.onchange = (e) => {
        const val = e.target.value;
        if (val === 'off') {
          this.enableHaptics = false;
          this.hapticStrength = 'off';
          if (chkHaptics) chkHaptics.checked = false;
          try { if (navigator.vibrate) navigator.vibrate(0); } catch (err) {}
        } else {
          lastNonOffHaptic = val;
          this.hapticStrength = val;
          this.enableHaptics = true;
          if (chkHaptics) chkHaptics.checked = true;
          this.triggerHaptic(18);
        }
        this.saveLayout();
      };
    }

    if (chkInvert) {
      chkInvert.checked = this.invertSteer;
      chkInvert.onchange = (e) => {
        this.invertSteer = e.target.checked;
        this.saveLayout();
      };
    }

    if (chkHaptics) {
      chkHaptics.checked = this.enableHaptics && this.hapticStrength !== 'off';
      chkHaptics.onchange = (e) => {
        this.enableHaptics = e.target.checked;
        if (this.enableHaptics) {
          if (!this.hapticStrength || this.hapticStrength === 'off') {
            this.hapticStrength = lastNonOffHaptic || 'medium';
          }
          if (selHapticStrength) selHapticStrength.value = this.hapticStrength;
          this.triggerHaptic(18);
        } else {
          if (selHapticStrength) selHapticStrength.value = 'off';
          try { if (navigator.vibrate) navigator.vibrate(0); } catch (err) {}
        }
        this.saveLayout();
      };
    }

    // =========================================================
    // TAB 2: KEY SIZES & LAYOUT
    // =========================================================
    const selIndControl = document.getElementById('select-individual-control');
    const rngIndScale = document.getElementById('range-individual-scale');
    const txtIndScale = document.getElementById('txt-individual-scale');
    const btnResetSingleSize = document.getElementById('btn-reset-single-size');
    const rngBtnScale = document.getElementById('range-btn-scale');
    const txtBtnScale = document.getElementById('txt-btn-scale');

    if (selIndControl) {
      selIndControl.value = this.selectedEditTarget || 'slider-speed';
      selIndControl.onchange = (e) => {
        this.selectEditTarget(e.target.value);
        this.syncModalSizesTab();
      };
    }

    if (rngIndScale) {
      rngIndScale.oninput = (e) => {
        const val = parseInt(e.target.value, 10);
        if (txtIndScale) txtIndScale.textContent = `${val}%`;
        const target = selIndControl ? selIndControl.value : (this.selectedEditTarget || 'slider-speed');
        const updates = {};
        updates[target] = val;
        this.applyCustomSizes(updates);
        this.syncEditorBarValues();
      };
      rngIndScale.onchange = () => this.saveLayout();
    }

    if (btnResetSingleSize) {
      btnResetSingleSize.onclick = () => {
        const target = selIndControl ? selIndControl.value : (this.selectedEditTarget || 'slider-speed');
        const updates = {};
        updates[target] = 100;
        this.applyCustomSizes(updates);
        this.syncModalSizesTab();
        this.syncEditorBarValues();
        this.saveLayout();
        this.triggerHaptic(20);
      };
    }

    if (rngBtnScale) {
      rngBtnScale.value = this.customSizes.btnScale || 100;
      if (txtBtnScale) txtBtnScale.textContent = `${this.customSizes.btnScale || 100}%`;
      rngBtnScale.oninput = (e) => {
        const val = parseInt(e.target.value, 10);
        if (txtBtnScale) txtBtnScale.textContent = `${val}%`;
        this.applyCustomSizes({ btnScale: val });
      };
      rngBtnScale.onchange = () => this.saveLayout();
    }

    const btnOpenEditor = document.getElementById('btn-open-layout-editor');
    if (btnOpenEditor) {
      btnOpenEditor.onclick = () => {
        if (setupModal) setupModal.style.display = 'none';
        this.toggleLayoutEditor(true);
      };
    }

    const btnResetLayout = document.getElementById('btn-reset-layout');
    if (btnResetLayout) {
      btnResetLayout.onclick = () => {
        this.resetLayout();
      };
    }

    this.syncModalSizesTab();

    // =========================================================
    // TAB 3: KEY REMAPPING
    // =========================================================
    const remapKeys = ['a', 'b', 'x', 'y', 'rt', 'lt', 'rb', 'lb', 'gearup', 'geardown', 'hbrake', 'lights', 'horn', 'cam'];
    const syncRemapSelects = () => {
      remapKeys.forEach(k => {
        const sel = document.getElementById(`select-map-${k}`);
        if (sel && this.keyMap[k]) {
          sel.value = this.keyMap[k];
        }
      });
    };
    syncRemapSelects();

    remapKeys.forEach(k => {
      const sel = document.getElementById(`select-map-${k}`);
      if (sel) {
        sel.onchange = (e) => {
          this.keyMap[k] = e.target.value;
          const presetSel = document.getElementById('select-remap-preset');
          if (presetSel) presetSel.value = 'custom';
          this.saveLayout();
        };
      }
    });

    const selPreset = document.getElementById('select-remap-preset');
    if (selPreset) {
      selPreset.onchange = (e) => {
        const p = e.target.value;
        if (p === 'default') {
          this.keyMap = {
            a: 'a', b: 'b', x: 'x', y: 'y',
            rt: 'rt', lt: 'lt', rb: 'rb', lb: 'lb',
            gearup: 'rb', geardown: 'lb',
            hbrake: 'handbrake',
            lights: 'lights', horn: 'horn', cam: 'cam'
          };
        } else if (p === 'arcade') {
          this.keyMap = {
            a: 'handbrake', b: 'b', x: 'x', y: 'y',
            rt: 'rt', lt: 'lt', rb: 'rb', lb: 'lb',
            gearup: 'rb', geardown: 'lb',
            hbrake: 'handbrake',
            lights: 'lights', horn: 'horn', cam: 'cam'
          };
        } else if (p === 'shooter') {
          this.keyMap = {
            a: 'a', b: 'b', x: 'x', y: 'y',
            rt: 'rt', lt: 'lt', rb: 'rb', lb: 'lb',
            gearup: 'rb', geardown: 'lb',
            hbrake: 'handbrake',
            lights: 'lights', horn: 'horn', cam: 'cam'
          };
        }
        syncRemapSelects();
        this.saveLayout();
      };
    }
  }
}

// Global context menu & text selection disable: prevent mobile browsers from showing "Search Google", "Copy", etc.
window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  return false;
}, { passive: false });

document.addEventListener('selectstart', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
  e.preventDefault();
  return false;
});

// Instantiate on document ready or immediately if already loaded
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => {
    window.gameplay = new GameplayMobileEngine();
  });
} else {
  window.gameplay = new GameplayMobileEngine();
}
