/**
 * Digital Matter Engine — Capability & Performance-Driven Adaptive Quality Controller
 *
 * Supports four quality levels across BOTH desktop and mobile:
 *   - low    (5,000 particles / 640px / DPR <= 1.5)
 *   - medium (10,000 particles / 768px / DPR <= 1.75)
 *   - high   (16,000 particles / 1024px / DPR <= 2.0)
 *   - ultra  (24,000 particles / 1024px / DPR <= 2.5)
 *
 * NEVER classifies a device as low-performance merely because it is a smartphone
 * or has a narrow CSS viewport. Selects initial tier from actual WebGL2 GPU
 * capabilities (maxTextureSize, physical pixel resolution, WebGL2 availability)
 * and dynamically adapts ONLY from measured local frame times (`rafMs`) between
 * reconstructions with hysteresis.
 *
 * Zero device fingerprinting, zero persistent storage, zero network transmission.
 */
(function (root) {
  "use strict";

  var PROFILES = {
    "ultra": {
      id: "ultra",
      label: "Ultra (24k / 1024px)",
      particleCount: 24000,
      bakedResolution: 1024,
      maxDpr: 2.5
    },
    "high": {
      id: "high",
      label: "High (16k / 1024px)",
      particleCount: 16000,
      bakedResolution: 1024,
      maxDpr: 2.0
    },
    "medium": {
      id: "medium",
      label: "Medium (10k / 768px)",
      particleCount: 10000,
      bakedResolution: 768,
      maxDpr: 1.75
    },
    "low": {
      id: "low",
      label: "Low (5k / 640px)",
      particleCount: 5000,
      bakedResolution: 640,
      maxDpr: 1.5
    }
  };

  // Backwards-compatible aliases for preserved V5 tests
  PROFILES["high-desktop"] = PROFILES["high"];
  PROFILES["intermediate"] = PROFILES["medium"];
  PROFILES["compact-mobile"] = PROFILES["low"];

  var TIER_ORDER = ["low", "medium", "high", "ultra"];

  function selectInitialProfile(caps) {
    var c = caps || {};
    if (c.hasWebGL2 === false) {
      return Object.assign({}, PROFILES["low"], {
        particleCount: Math.min(5000, c.maxParticles || 5000),
        bakedResolution: 512,
        reason: "WebGL2 unavailable (Canvas 2D fallback budget)"
      });
    }
    var maxTex = c.maxTextureSize || 4096;
    var dpr = Math.max(1, Number(c.dpr) || 1);
    var physMin = Math.min((c.viewportWidth || 1280) * dpr, (c.viewportHeight || 800) * dpr);

    if (maxTex < 2048) {
      return Object.assign({}, PROFILES["low"], {
        reason: "Constrained GPU texture limit (<2048)"
      });
    }
    if (maxTex < 4096 || physMin < 540) {
      return Object.assign({}, PROFILES["medium"], {
        reason: "Moderate GPU texture or physical pixel limit"
      });
    }
    if (maxTex >= 8192 && (dpr >= 2.0 || physMin >= 960)) {
      return Object.assign({}, PROFILES["ultra"], {
        reason: "High-capability WebGL2 GPU (maxTex >= 8192)"
      });
    }
    return Object.assign({}, PROFILES["high"], {
      reason: "Capable WebGL2 GPU"
    });
  }

  function createQualityController(initialCaps) {
    var current = selectInitialProfile(initialCaps);
    var manualOverride = null;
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
      if (idx < 0) idx = 2;

      // Thermal & frame-rate hysteresis: step down if p90 > 30ms, step up if p90 < 17ms
      if (p90 > 30.0 && idx > 0) {
        slowStreaks += 1;
        fastStreaks = 0;
        if (slowStreaks >= 12) {
          pendingProfileId = TIER_ORDER[idx - 1];
          slowStreaks = 0;
        }
      } else if (p90 < 17.0 && idx < TIER_ORDER.length - 1) {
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
      current = Object.assign({}, PROFILES[pendingProfileId], { reason: "Measured frame-time adaptation between reconstructions" });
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
        manualOverride = PROFILES[profileIdOrNull].id;
        pendingProfileId = null;
        current = Object.assign({}, PROFILES[profileIdOrNull], { reason: "Manual override" });
      }
      return current;
    }

    function getMetrics() {
      if (!frameSamples.length) return { samples: 0, p50Ms: null, p90Ms: null };
      var sorted = frameSamples.slice().sort(function (a, b) { return a - b; });
      return {
        samples: sorted.length,
        p50Ms: Math.round(sorted[Math.floor(sorted.length * 0.50)] * 10) / 10,
        p90Ms: Math.round(sorted[Math.floor(sorted.length * 0.90)] * 10) / 10
      };
    }

    return {
      getProfile: function () { return Object.assign({}, current); },
      getPendingProfileId: function () { return pendingProfileId; },
      getMetrics: getMetrics,
      recordFrameMs: recordFrameMs,
      applyPendingBetweenReconstructions: applyPendingBetweenReconstructions,
      setManualProfile: setManualProfile,
      isAuto: function () { return manualOverride === null; }
    };
  }

  function probeRuntimeCapabilities(canvas, viewportWidth, viewportHeight, dpr) {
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
    var resolvedDpr = Number(dpr) || (typeof window !== "undefined" && window.devicePixelRatio) || 1;
    return {
      hasWebGL2: hasWebGL2,
      maxTextureSize: maxTextureSize,
      dpr: resolvedDpr,
      viewportWidth: viewportWidth || 1280,
      viewportHeight: viewportHeight || 800
    };
  }

  root.DigitalMatterQualityV5 = {
    PROFILES: PROFILES,
    TIER_ORDER: TIER_ORDER,
    probeRuntimeCapabilities: probeRuntimeCapabilities,
    selectInitialProfile: selectInitialProfile,
    createQualityController: createQualityController
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
