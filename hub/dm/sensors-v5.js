/**
 * Digital Matter Laboratory V5 — Local, Privacy-Preserving Motion Sensor Controller
 *
 * Progressive enhancement for DeviceOrientationEvent & DeviceMotionEvent:
 *   - Explicit user-gesture permission flow (iOS Safari requestPermission).
 *   - Screen-orientation compensation (0, 90, -90, 180 deg).
 *   - Dead zone, low-pass smoothing, and hard magnitude clamping.
 *   - Clean start/stop/suspend/resume teardown (zero duplicate listeners).
 *   - Strictly transient local values: ZERO storage, ZERO history, ZERO fingerprinting, ZERO network.
 *   - Synthetic injection API (`injectSyntheticSample`) for deterministic Node.js validation.
 */
(function (root) {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function applyDeadZone(v, dz) {
    if (Math.abs(v) <= dz) return 0;
    return v > 0 ? (v - dz) : (v + dz);
  }

  function compensateOrientation(x, y, angleDeg) {
    var a = ((angleDeg % 360) + 360) % 360;
    if (a === 90) return { x: (-y) || 0, y: x || 0 };
    if (a === 270) return { x: y || 0, y: (-x) || 0 };
    if (a === 180) return { x: (-x) || 0, y: (-y) || 0 };
    return { x: x || 0, y: y || 0 };
  }

  function detectSensorCapability(env) {
    var win = env || (typeof window !== "undefined" ? window : {});
    var hasOrientation = typeof win.DeviceOrientationEvent !== "undefined";
    var hasMotion = typeof win.DeviceMotionEvent !== "undefined";
    var needsOrientationPerm = hasOrientation && typeof win.DeviceOrientationEvent.requestPermission === "function";
    var needsMotionPerm = hasMotion && typeof win.DeviceMotionEvent.requestPermission === "function";
    var isSecure = typeof win.isSecureContext === "boolean" ? win.isSecureContext : true;

    return {
      supported: hasOrientation || hasMotion,
      hasOrientation: hasOrientation,
      hasMotion: hasMotion,
      requiresExplicitPermission: needsOrientationPerm || needsMotionPerm,
      isSecureContext: isSecure
    };
  }

  function createSensorController(options) {
    var opts = options || {};
    var win = opts.windowObj || (typeof window !== "undefined" ? window : null);
    var caps = detectSensorCapability(win);

    var state = "IDLE"; // IDLE | UNSUPPORTED | DENIED | ACTIVE | SUSPENDED
    if (!caps.supported) state = "UNSUPPORTED";

    var smoothing = 0.16;
    var sensitivity = 0.80;
    var instrumentOpen = true;
    var active = false;
    var suspended = false;
    var reducedMotion = false;
    var listenerAttached = false;

    // Transient bounded sensor vectors + neutral hold calibration (never persisted, never logged)
    var tiltX = 0;
    var tiltY = 0;
    var inertiaX = 0;
    var inertiaY = 0;
    var baseGamma = null;
    var baseBeta = null;
    var lastEventMs = 0;

    function emitForces() {
      var f = getBoundedForces();
      if (typeof opts.onUpdate === "function") opts.onUpdate(f);
      if (typeof opts.onForces === "function") opts.onForces(f);
    }

    function getScreenAngle() {
      if (opts.getScreenAngle) return opts.getScreenAngle();
      if (win && win.screen && win.screen.orientation && typeof win.screen.orientation.angle === "number") {
        return win.screen.orientation.angle;
      }
      if (win && typeof win.orientation === "number") return win.orientation;
      return 0;
    }

    function processOrientation(gamma, beta) {
      if (!active || suspended) return;
      if (!Number.isFinite(gamma) || !Number.isFinite(beta)) return;
      // Calibrate natural handheld resting posture on first event
      if (baseGamma === null || baseBeta === null) {
        baseGamma = gamma;
        baseBeta = clamp(beta, 10, 75);
      }
      var rawX = clamp((gamma - baseGamma) / 30, -1, 1);
      var rawY = clamp((beta - baseBeta) / 30, -1, 1);
      var comp = compensateOrientation(rawX, rawY, getScreenAngle());
      var dzX = applyDeadZone(comp.x, 0.05) * sensitivity;
      var dzY = applyDeadZone(comp.y, 0.05) * sensitivity;
      tiltX += (clamp(dzX, -1, 1) - tiltX) * smoothing;
      tiltY += (clamp(dzY, -1, 1) - tiltY) * smoothing;
      lastEventMs = Date.now();
      emitForces();
    }

    function processMotion(ax, ay) {
      if (!active || suspended) return;
      if (!Number.isFinite(ax) || !Number.isFinite(ay)) return;
      var rawX = clamp(-ax / 6.5, -1, 1);
      var rawY = clamp(ay / 6.5, -1, 1);
      var comp = compensateOrientation(rawX, rawY, getScreenAngle());
      var dzX = applyDeadZone(comp.x, 0.06) * sensitivity;
      var dzY = applyDeadZone(comp.y, 0.06) * sensitivity;
      inertiaX += (clamp(dzX, -1, 1) - inertiaX) * smoothing;
      inertiaY += (clamp(dzY, -1, 1) - inertiaY) * smoothing;
      lastEventMs = Date.now();
      emitForces();
    }

    function onOrientationEvent(ev) {
      if (ev && ev.gamma != null && ev.beta != null) processOrientation(ev.gamma, ev.beta);
    }

    function onMotionEvent(ev) {
      if (!ev) return;
      var acc = (ev.acceleration && ev.acceleration.x != null && ev.acceleration.y != null)
        ? ev.acceleration
        : ev.accelerationIncludingGravity;
      if (acc && acc.x != null && acc.y != null) {
        // When falling back to accelerationIncludingGravity, damp static gravity bias
        var scale = (acc === ev.acceleration) ? 1.0 : 0.35;
        processMotion(acc.x * scale, acc.y * scale);
      }
    }

    function attachListeners() {
      if (listenerAttached || !win || !win.addEventListener) return;
      if (caps.hasOrientation) win.addEventListener("deviceorientation", onOrientationEvent, { passive: true });
      if (caps.hasMotion) win.addEventListener("devicemotion", onMotionEvent, { passive: true });
      listenerAttached = true;
    }

    function detachListeners() {
      if (!listenerAttached || !win || !win.removeEventListener) return;
      if (caps.hasOrientation) win.removeEventListener("deviceorientation", onOrientationEvent);
      if (caps.hasMotion) win.removeEventListener("devicemotion", onMotionEvent);
      listenerAttached = false;
    }

    function resetTransient() {
      tiltX = 0; tiltY = 0; inertiaX = 0; inertiaY = 0;
    }

    function requestAndEnable() {
      if (!caps.supported) {
        state = "UNSUPPORTED";
        return Promise.resolve({ ok: false, state: state, reason: "Motion sensors unavailable in this browser." });
      }
      if (!caps.isSecureContext) {
        state = "UNSUPPORTED";
        return Promise.resolve({ ok: false, state: state, reason: "Motion sensors require a secure context (HTTPS)." });
      }

      var reqs = [];
      if (caps.hasOrientation && typeof win.DeviceOrientationEvent.requestPermission === "function") {
        reqs.push(win.DeviceOrientationEvent.requestPermission());
      }
      if (caps.hasMotion && typeof win.DeviceMotionEvent.requestPermission === "function") {
        reqs.push(win.DeviceMotionEvent.requestPermission());
      }

      if (reqs.length === 0) {
        active = true;
        suspended = false;
        state = instrumentOpen && !reducedMotion ? "ACTIVE" : "SUSPENDED";
        syncListenerState();
        return Promise.resolve({ ok: true, state: state, reason: "Motion sensors active locally." });
      }

      return Promise.all(reqs).then(function (results) {
        var granted = results.some(function (r) { return r === "granted"; });
        if (granted) {
          active = true;
          suspended = false;
          state = instrumentOpen && !reducedMotion ? "ACTIVE" : "SUSPENDED";
          syncListenerState();
          return { ok: true, state: state, reason: "Permission granted; sensors active locally." };
        }
        active = false;
        state = "DENIED";
        return { ok: false, state: state, reason: "Permission denied by user." };
      }).catch(function (err) {
        active = false;
        state = "DENIED";
        return { ok: false, state: state, reason: "Permission request failed: " + (err && err.message ? err.message : "denied") };
      });
    }

    function getBoundedForces() {
      if (!active || suspended) {
        return { tiltX: 0, tiltY: 0, inertiaX: 0, inertiaY: 0, active: false };
      }
      // Subtle decay of transient inertia when stationary
      inertiaX *= 0.94;
      inertiaY *= 0.94;
      return {
        tiltX: clamp(tiltX, -1, 1),
        tiltY: clamp(tiltY, -1, 1),
        inertiaX: clamp(inertiaX, -1, 1),
        inertiaY: clamp(inertiaY, -1, 1),
        active: true
      };
    }

    function syncListenerState() {
      var want = active && instrumentOpen && !suspended && !reducedMotion;
      if (want) attachListeners();
      else {
        detachListeners();
        resetTransient();
      }
    }

    return {
      getCapability: function () { return Object.assign({}, caps); },
      getState: function () { return state; },
      isListenerAttached: function () { return listenerAttached; },
      setInstrumentOpen: function (open) {
        instrumentOpen = Boolean(open);
        syncListenerState();
        if (!instrumentOpen && active) state = "SUSPENDED";
      },
      setReducedMotion: function (rm) {
        reducedMotion = Boolean(rm);
        syncListenerState();
      },
      configure: function (cfg) {
        if (!cfg) return;
        if (Number.isFinite(cfg.sensorSmoothing)) smoothing = clamp(cfg.sensorSmoothing, 0.05, 0.45);
        if (Number.isFinite(cfg.motionSensitivity)) sensitivity = clamp(cfg.motionSensitivity, 0.20, 1.50);
      },
      requestAndEnable: requestAndEnable,
      suspend: function () {
        suspended = true;
        syncListenerState();
        if (active) state = "SUSPENDED";
      },
      resume: function () {
        suspended = false;
        syncListenerState();
        if (active && instrumentOpen && !reducedMotion) state = "ACTIVE";
      },
      disable: function () {
        active = false;
        suspended = false;
        syncListenerState();
        state = caps.supported ? "IDLE" : "UNSUPPORTED";
      },
      getBoundedForces: getBoundedForces,
      // Deterministic synthetic injection for headless Node tests & lab testing
      injectSyntheticSample: function (sample) {
        if (!active) { active = true; suspended = false; state = "ACTIVE"; }
        if (sample && sample.gamma != null && sample.beta != null) processOrientation(sample.gamma, sample.beta);
        if (sample && sample.ax != null && sample.ay != null) processMotion(sample.ax, sample.ay);
        return getBoundedForces();
      },
      destroy: function () {
        active = false;
        suspended = false;
        detachListeners();
        resetTransient();
      }
    };
  }

  root.DigitalMatterSensorsV5 = {
    detectSensorCapability: detectSensorCapability,
    compensateOrientation: compensateOrientation,
    createSensorController: createSensorController
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
