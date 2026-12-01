/**
 * Digital Matter Laboratory V5 — Capability & Performance-Driven Adaptive Quality Controller
 *
 * Strictly separates rendering quality from artistic direction.
 * Uses bounded local frame-interval hysteresis (changes quality ONLY between reconstructions).
 * Zero device fingerprinting, zero persistent storage, zero network transmission.
 */
(function (root) {
  "use strict";

  var PROFILES = {
    "high-desktop": {
      id: "high-desktop",
      label: "High Desktop (16k / 1024px)",
      particleCount: 16000,
      bakedResolution: 1024,
      maxDpr: 2.0
    },
    "intermediate": {
      id: "intermediate",
      label: "Intermediate (8k / 768px)",
      particleCount: 8000,
      bakedResolution: 768,
      maxDpr: 1.75
    },
    "compact-mobile": {
      id: "compact-mobile",
      label: "Compact / Mobile (4k / 640px)",
      particleCount: 4000,
      bakedResolution: 640,
      maxDpr: 1.5
    }
  };

  var TIER_ORDER = ["compact-mobile", "intermediate", "high-desktop"];

  function selectInitialProfile(caps) {
    var c = caps || {};
    if (c.hasWebGL2 === false) {
      return Object.assign({}, PROFILES["compact-mobile"], {
        particleCount: Math.min(4000, c.maxParticles || 4000),
        bakedResolution: 512,
        reason: "WebGL2 unavailable (Canvas 2D fallback budget)"
      });
    }
    var minDim = Math.min(c.viewportWidth || 1280, c.viewportHeight || 800);
    var maxTex = c.maxTextureSize || 4096;
    if (maxTex < 2048 || minDim < 520) {
      return Object.assign({}, PROFILES["compact-mobile"], {
        reason: "Compact viewport or texture limit"
      });
    }
    if (minDim < 780) {
      return Object.assign({}, PROFILES["intermediate"], {
        reason: "Intermediate viewport dimensions"
      });
    }
    return Object.assign({}, PROFILES["high-desktop"], {
      reason: "Desktop WebGL2 capability"
    });
  }

  function createQualityController(initialCaps) {
    var current = selectInitialProfile(initialCaps);
    var manualOverride = null; // null = auto, or profile id
    var frameSamples = [];
    var slowStreaks = 0;
    var fastStreaks = 0;
    var pendingProfileId = null;

    function recordFrameMs(rafMs) {
      if (manualOverride || !Number.isFinite(rafMs) || rafMs <= 0 || rafMs > 250) return;
      frameSamples.push(rafMs);
      if (frameSamples.length > 45) frameSamples.shift();
      if (frameSamples.length < 24) return;

      var sorted = frameSamples.slice().sort(function (a, b) { return a - b; });
      var p90 = sorted[Math.floor(sorted.length * 0.90)];
      var idx = TIER_ORDER.indexOf(current.id);

      // Hysteresis: require sustained slow p90 (> 34 ms) to step down,
      // or sustained fast p90 (< 18.5 ms) to step up, applied ONLY between reconstructions.
      if (p90 > 34.0 && idx > 0) {
        slowStreaks += 1;
        fastStreaks = 0;
        if (slowStreaks >= 12) {
          pendingProfileId = TIER_ORDER[idx - 1];
          slowStreaks = 0;
        }
      } else if (p90 < 18.5 && idx < TIER_ORDER.length - 1) {
        fastStreaks += 1;
        slowStreaks = 0;
        if (fastStreaks >= 30) {
          pendingProfileId = TIER_ORDER[idx + 1];
          fastStreaks = 0;
        }
      } else {
        slowStreaks = Math.max(0, slowStreaks - 1);
        fastStreaks = Math.max(0, fastStreaks - 1);
      }
    }

    function applyPendingBetweenReconstructions() {
      if (manualOverride || !pendingProfileId || pendingProfileId === current.id) return false;
      current = Object.assign({}, PROFILES[pendingProfileId], { reason: "Hysteresis adaptation between reconstructions" });
      pendingProfileId = null;
      frameSamples = [];
      return true;
    }

    function setManualProfile(profileIdOrNull) {
      if (!profileIdOrNull || profileIdOrNull === "auto") {
        manualOverride = null;
        pendingProfileId = null;
        return current;
      }
      if (PROFILES[profileIdOrNull]) {
        manualOverride = profileIdOrNull;
        pendingProfileId = null;
        current = Object.assign({}, PROFILES[profileIdOrNull], { reason: "Manual override" });
      }
      return current;
    }

    return {
      getProfile: function () { return Object.assign({}, current); },
      getPendingProfileId: function () { return pendingProfileId; },
      recordFrameMs: recordFrameMs,
      applyPendingBetweenReconstructions: applyPendingBetweenReconstructions,
      setManualProfile: setManualProfile,
      isAuto: function () { return manualOverride === null; }
    };
  }

  function probeRuntimeCapabilities(canvas, viewportWidth, viewportHeight) {
    var hasWebGL2 = false;
    var maxTextureSize = 0;
    try {
      if (canvas && typeof canvas.getContext === "function") {
        var gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: false });
        if (gl) {
          hasWebGL2 = true;
          maxTextureSize = typeof gl.getParameter === "function" && gl.MAX_TEXTURE_SIZE
            ? (gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096)
            : 4096;
        }
      }
    } catch (_err) {
      hasWebGL2 = false;
    }
    return {
      hasWebGL2: hasWebGL2,
      maxTextureSize: maxTextureSize,
      viewportWidth: viewportWidth || 1280,
      viewportHeight: viewportHeight || 800
    };
  }

  root.DigitalMatterQualityV5 = {
    PROFILES: PROFILES,
    probeRuntimeCapabilities: probeRuntimeCapabilities,
    selectInitialProfile: selectInitialProfile,
    createQualityController: createQualityController
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
