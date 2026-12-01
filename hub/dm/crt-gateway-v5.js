/**
 * Digital Matter Laboratory V5 — Explicit CRT Gateway & Immersive Lifecycle State Machine
 *
 * States:
 *   HOST_VISIBLE
 *   CRT_POWERING_OFF
 *   MATERIAL_EMERGENCE
 *   INSTRUMENT_RECONSTRUCTING
 *   INSTRUMENT_ACTIVE
 *   INSTRUMENT_DISSOLVING
 *   CRT_POWERING_ON
 *   HOST_RESTORED (immediately settles to HOST_VISIBLE)
 *   STATIC_FALLBACK (reachable if renderer fails; always exitable!)
 *
 * Guarantees:
 *   - Monotonic `transitionId` cancels superseded timers/callbacks cleanly (zero overlapping loops).
 *   - Handles repeated entrance clicks, rapid exit during entrance/reconstruction, re-entry during
 *     power-on, Escape, browser Back, native fullscreen rejection, Reduced Motion, and renderer failure.
 *   - Saves & restores host scroll position and initiating keyboard focus (no persistent storage).
 */
(function (root) {
  "use strict";

  var STATES = {
    HOST_VISIBLE: "HOST_VISIBLE",
    CRT_POWERING_OFF: "CRT_POWERING_OFF",
    MATERIAL_EMERGENCE: "MATERIAL_EMERGENCE",
    INSTRUMENT_RECONSTRUCTING: "INSTRUMENT_RECONSTRUCTING",
    INSTRUMENT_ACTIVE: "INSTRUMENT_ACTIVE",
    INSTRUMENT_DISSOLVING: "INSTRUMENT_DISSOLVING",
    CRT_POWERING_ON: "CRT_POWERING_ON",
    HOST_RESTORED: "HOST_RESTORED",
    STATIC_FALLBACK: "STATIC_FALLBACK"
  };

  function createCrtGateway(options) {
    var opts = options || {};
    var state = STATES.HOST_VISIBLE;
    var transitionId = 0;
    var activeTimers = [];
    var reducedMotion = Boolean(opts.reducedMotion);
    var savedHostState = null;
    var pushedHistory = false;
    var stateHistory = [state];

    var crtParams = root.DigitalMatterPresetsV5
      ? root.DigitalMatterPresetsV5.sanitizeCrt(opts.crtParams).params
      : { entranceMs: 640, pointHoldMs: 130, exitMs: 620, emergenceSpread: 0.22 };

    function clearTimers() {
      for (var i = 0; i < activeTimers.length; i++) clearTimeout(activeTimers[i]);
      activeTimers = [];
    }

    function schedule(fn, ms, expectedToken) {
      var id = setTimeout(function () {
        if (expectedToken !== transitionId) return;
        fn();
      }, Math.max(0, ms));
      activeTimers.push(id);
      return id;
    }

    function setState(next, meta) {
      state = next;
      if (stateHistory.length > 64) stateHistory.shift();
      stateHistory.push(next);
      if (typeof opts.onStateChange === "function") {
        opts.onStateChange(next, meta || {});
      }
    }

    function captureHostState(triggerEl) {
      if (savedHostState) return; // Keep original host snapshot on interrupted re-entry
      if (typeof opts.captureHostState === "function") {
        savedHostState = opts.captureHostState(triggerEl);
      } else {
        savedHostState = { scrollX: 0, scrollY: 0, triggerEl: triggerEl || null };
      }
    }

    function restoreHostState() {
      var snap = savedHostState;
      savedHostState = null;
      if (typeof opts.restoreHostState === "function") {
        opts.restoreHostState(snap);
      }
    }

    function requestNativeFullscreenSafe(wantFullscreen) {
      if (!wantFullscreen || typeof opts.requestFullscreen !== "function") return;
      try {
        var res = opts.requestFullscreen();
        if (res && typeof res.catch === "function") {
          res.catch(function () {
            // Gracefully stay in immersive website-controlled viewport if denied/unsupported
            if (typeof opts.onFullscreenFallback === "function") opts.onFullscreenFallback();
          });
        }
      } catch (_err) {
        if (typeof opts.onFullscreenFallback === "function") opts.onFullscreenFallback();
      }
    }

    function exitNativeFullscreenSafe() {
      if (typeof opts.exitFullscreen === "function") {
        try {
          var res = opts.exitFullscreen();
          if (res && typeof res.catch === "function") res.catch(function () {});
        } catch (_err) {}
      }
    }

    /**
     * Enters the immersive Unregistered Interface through CRT Power-Off -> Material Emergence.
     */
    function enter(enterOpts) {
      var eOpts = enterOpts || {};
      // Ignore duplicate entrance while already entering or active
      if (
        state === STATES.CRT_POWERING_OFF ||
        state === STATES.MATERIAL_EMERGENCE ||
        state === STATES.INSTRUMENT_RECONSTRUCTING ||
        state === STATES.INSTRUMENT_ACTIVE ||
        state === STATES.STATIC_FALLBACK
      ) {
        return false;
      }

      clearTimers();
      transitionId += 1;
      var token = transitionId;

      captureHostState(eOpts.triggerEl || null);

      // Must invoke native fullscreen synchronously inside user gesture if requested
      requestNativeFullscreenSafe(Boolean(eOpts.wantNativeFullscreen));

      if (!pushedHistory && typeof opts.pushHistoryState === "function") {
        pushedHistory = true;
        opts.pushHistoryState();
      }

      if (eOpts.staticOnly) {
        setState(STATES.STATIC_FALLBACK, { reason: "DIRECT_STATIC_ACCESS" });
        if (typeof opts.onEnterStatic === "function") opts.onEnterStatic();
        return true;
      }

      if (reducedMotion) {
        // Reduced Motion: skip CRT collapse, open instrument cleanly in settled state
        setState(STATES.INSTRUMENT_ACTIVE, { reducedMotion: true });
        if (typeof opts.onMountInstrument === "function") {
          var okRm = opts.onMountInstrument({ startupMode: "reduced", emergenceSpread: crtParams.emergenceSpread });
          if (okRm === false) {
            setState(STATES.STATIC_FALLBACK, { reason: "RENDERER_FAILED" });
            if (typeof opts.onEnterStatic === "function") opts.onEnterStatic();
          }
        }
        return true;
      }

      setState(STATES.CRT_POWERING_OFF, { durationMs: crtParams.entranceMs });
      if (typeof opts.onCrtPowerOff === "function") opts.onCrtPowerOff(crtParams);

      schedule(function () {
        setState(STATES.MATERIAL_EMERGENCE, { pointHoldMs: crtParams.pointHoldMs });
        if (typeof opts.onMaterialEmergence === "function") opts.onMaterialEmergence(crtParams);

        schedule(function () {
          setState(STATES.INSTRUMENT_RECONSTRUCTING, { startupMode: "crt" });
          var ok = true;
          if (typeof opts.onMountInstrument === "function") {
            ok = opts.onMountInstrument({ startupMode: "crt", emergenceSpread: crtParams.emergenceSpread });
          }
          if (ok === false) {
            setState(STATES.STATIC_FALLBACK, { reason: "RENDERER_FAILED" });
            if (typeof opts.onEnterStatic === "function") opts.onEnterStatic();
          }
        }, crtParams.pointHoldMs, token);
      }, crtParams.entranceMs, token);

      return true;
    }

    function notifyReconstructionComplete() {
      if (state === STATES.INSTRUMENT_RECONSTRUCTING) {
        setState(STATES.INSTRUMENT_ACTIVE, { reason: "RECONSTRUCTION_COMPLETE" });
      }
    }

    /**
     * Exits the immersive instrument through Material Dissolution -> CRT Power-On -> Host Restored.
     * Safe to invoke from ANY state (including mid-entrance, mid-reconstruction, Escape, or Back).
     */
    function exit(exitOpts) {
      var xOpts = exitOpts || {};
      if (state === STATES.HOST_VISIBLE || state === STATES.CRT_POWERING_ON || state === STATES.HOST_RESTORED) {
        return false;
      }

      clearTimers();
      transitionId += 1;
      var token = transitionId;

      if (typeof opts.onSuspendSensors === "function") opts.onSuspendSensors();
      exitNativeFullscreenSafe();

      if (pushedHistory && !xOpts.fromPopState && typeof opts.popHistoryState === "function") {
        pushedHistory = false;
        opts.popHistoryState();
      } else if (xOpts.fromPopState) {
        pushedHistory = false;
      }

      function finishHostRestore() {
        if (typeof opts.onUnmountInstrument === "function") opts.onUnmountInstrument();
        setState(STATES.HOST_RESTORED, { reason: xOpts.reason || "USER_EXIT" });
        restoreHostState();
        setState(STATES.HOST_VISIBLE, { reason: "RESTORED" });
      }

      // Immediate clean return for Reduced Motion, Static Fallback, or interrupted early entrance
      if (reducedMotion || state === STATES.STATIC_FALLBACK || state === STATES.CRT_POWERING_OFF || state === STATES.MATERIAL_EMERGENCE || xOpts.immediate) {
        finishHostRestore();
        return true;
      }

      // Normal CRT return: Material Dissolution -> CRT Power-On -> Host Restored
      setState(STATES.INSTRUMENT_DISSOLVING, { reason: xOpts.reason || "USER_EXIT" });

      var startedPowerOn = false;
      function beginCrtPowerOn() {
        if (startedPowerOn || token !== transitionId) return;
        startedPowerOn = true;
        setState(STATES.CRT_POWERING_ON, { durationMs: crtParams.exitMs });
        if (typeof opts.onCrtPowerOn === "function") opts.onCrtPowerOn(crtParams);
        schedule(finishHostRestore, crtParams.exitMs, token);
      }

      if (typeof opts.onDissolveInstrument === "function") {
        opts.onDissolveInstrument(beginCrtPowerOn);
        // Bounded safety recovery timer so dissolution can NEVER trap the visitor
        schedule(beginCrtPowerOn, 480, token);
      } else {
        schedule(beginCrtPowerOn, 220, token);
      }

      return true;
    }

    function handleEscape() {
      if (state !== STATES.HOST_VISIBLE) return exit({ reason: "ESCAPE_KEY" });
      return false;
    }

    function handlePopState() {
      if (state !== STATES.HOST_VISIBLE) return exit({ reason: "BROWSER_BACK", fromPopState: true });
      return false;
    }

    return {
      STATES: STATES,
      getState: function () { return state; },
      getStateHistory: function () { return stateHistory.slice(); },
      setReducedMotion: function (rm) { reducedMotion = Boolean(rm); },
      setCrtParams: function (p) {
        crtParams = root.DigitalMatterPresetsV5 ? root.DigitalMatterPresetsV5.sanitizeCrt(Object.assign({}, crtParams, p || {})).params : Object.assign({}, crtParams, p || {});
      },
      getCrtParams: function () { return Object.assign({}, crtParams); },
      enter: enter,
      exit: exit,
      notifyReconstructionComplete: notifyReconstructionComplete,
      handleEscape: handleEscape,
      handlePopState: handlePopState,
      destroy: function () {
        clearTimers();
        transitionId += 1;
      }
    };
  }

  root.DigitalMatterCrtGatewayV5 = {
    STATES: STATES,
    createCrtGateway: createCrtGateway
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
