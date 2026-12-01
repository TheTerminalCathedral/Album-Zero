/**
 * DAJ Pixel Reconstruction Engine v3: Beyond Interpretation (Stage 3N)
 *
 * Genuine stateful organic particle simulation in pure HTML5 Canvas 2D
 * (zero external libraries, zero persistent browser storage).
 *
 * Physics & Art Direction:
 *   - Typed-array particle state (px, py, vx, vy, tx, ty, mass, colorIdx, role, sector)
 *   - Divergence-free 2D curl-noise flow field + spring target attraction + velocity damping
 *     + radial shockwaves + tangential vortices + local pointer disturbance field
 *   - True simulation continuity: particles are NEVER reset between channel switches;
 *     outgoing geometry's pixels break free and organically reform into incoming geometry
 *   - Natural variation: continuous simTime + curl phase + current particle momenta ensure
 *     repeated selections of the same channel never replay an identical sequence
 *   - Palette grounded in Album One Visual Companion & DAJ_CATHEDRAL_BREACH_TOOL:
 *       Cathedral Black #080D12 | Machine Steel #243746 | Concord Blue #83B8D7
 *       Archive Gold    #C5A267 | Luminous Gold #F4DEAA | Human Ember  #C87832
 *       Human Intervention RGB: #E84C4C (R), #4CD98B (G), #5AC8F5 (B)
 *   - Graphical radial slices & integrated labels are rendered directly on the Canvas
 *     (zero conventional rectangular HTML buttons over the apparatus)
 *   - Adaptive particle budget (600..1620, max 2100) with live frame-time adaptation,
 *     automatic pause on document.hidden, and instant static render under prefers-reduced-motion
 */
(function (root) {
  "use strict";

  var MIN_PARTICLES = 360;
  var MAX_PARTICLES = 2100;
  var SECTOR_COUNT = 10;
  var FUNCTIONAL_COUNT = 8;
  var SECTOR_ANGLE = (Math.PI * 2) / SECTOR_COUNT;

  var PALETTE = {
    cathedralBlack: "#080D12",
    panelDeep: "#0C141C",
    machineSteel: "#243746",
    steelBright: "#3D586E",
    concordBlue: "#83B8D7",
    concordBright: "#C9E4F4",
    archiveGold: "#C5A267",
    goldDim: "#5C4B2F",
    luminousGold: "#F4DEAA",
    humanEmber: "#C87832",
    rgbRed: "#E84C4C",
    rgbGreen: "#4CD98B",
    rgbBlue: "#5AC8F5"
  };

  var COLOR_LUT = [
    PALETTE.rgbRed,       // 0: R
    PALETTE.rgbGreen,     // 1: G
    PALETTE.rgbBlue,      // 2: B
    PALETTE.archiveGold,  // 3: Archive Gold
    PALETTE.luminousGold, // 4: Luminous Gold
    PALETTE.concordBlue,  // 5: Concord Blue
    PALETTE.humanEmber    // 6: Human Ember
  ];

  var SLICE_LABELS = [
    { id: "core",      num: "01", short: "CORE" },
    { id: "sections",  num: "02", short: "AREAS" },
    { id: "projects",  num: "03", short: "RECORDS" },
    { id: "content",   num: "04", short: "MEDIA" },
    { id: "creator",   num: "05", short: "HUMAN" },
    { id: "discovery", num: "06", short: "ORIGINS" },
    { id: "history",   num: "07", short: "HISTORY" },
    { id: "docs",      num: "08", short: "DOCS" }
  ];

  // Authentic Breach Tool easter egg: 9x9 Core Fragment diamond glyph (TILE.CORE_FRAGMENT)
  var CORE_FRAGMENT_SPRITE = [
    "....1....",
    "...121...",
    "..12321..",
    ".1233321.",
    "123313321",
    ".1233321.",
    "..12321..",
    "...121...",
    "....1...."
  ];

  var CHANNEL_PROFILES = [
    { id: "core",      accent: PALETTE.archiveGold,  substructure: "concordAxis",  swirl: 1.2,  turbulence: 1.0 },
    { id: "sections",  accent: PALETTE.concordBlue,  substructure: "spokes7",      swirl: 0.7,  turbulence: 1.15 },
    { id: "projects",  accent: PALETTE.luminousGold, substructure: "archivalDisc", swirl: -1.6, turbulence: 1.25 },
    { id: "content",   accent: PALETTE.concordBlue,  substructure: "waveform",     swirl: 1.4,  turbulence: 1.2 },
    { id: "creator",   accent: PALETTE.humanEmber,   substructure: "sparseEmber",  swirl: 0.5,  turbulence: 0.8 },
    { id: "discovery", accent: PALETTE.concordBlue,  substructure: "compassVec",   swirl: -0.9, turbulence: 1.1 },
    { id: "history",   accent: PALETTE.archiveGold,  substructure: "timelineRing", swirl: 1.9,  turbulence: 1.3 },
    { id: "docs",      accent: PALETTE.luminousGold, substructure: "blueprint",    swirl: -1.1, turbulence: 0.95 }
  ];

  function computeAdaptiveLayout(cssWidth, dpr) {
    var safeW = Math.max(260, Math.min(720, Math.round(Number(cssWidth) || 560)));
    var safeDpr = Math.max(1, Math.min(2, Number(dpr) || 1));

    // Pixel-aligned internal resolution: crisp 32-bit instrument feel without blurry stretching
    var pixelScale = safeW <= 360 ? 2 : 2;
    var targetBacking = Math.round((safeW * safeDpr) / pixelScale);
    var internalSize = Math.max(240, Math.min(520, Math.floor(targetBacking / 2) * 2));
    var center = internalSize / 2;
    var stepPx = internalSize >= 320 ? 2 : 1;

    var outerR = Math.floor(internalSize * 0.468);
    var sliceOuterR = Math.floor(internalSize * 0.442);
    var sliceInnerR = Math.floor(internalSize * 0.278);
    var coreR = Math.floor(internalSize * 0.252);

    var rawParticles = safeW <= 340 ? 600 : safeW <= 500 ? 1080 : 1620;
    var particleCount = Math.max(MIN_PARTICLES, Math.min(MAX_PARTICLES, Math.floor(rawParticles / 3) * 3));

    return {
      cssWidth: safeW,
      dpr: safeDpr,
      pixelScale: pixelScale,
      internalSize: internalSize,
      center: center,
      stepPx: stepPx,
      outerR: outerR,
      sliceOuterR: sliceOuterR,
      sliceInnerR: sliceInnerR,
      coreR: coreR,
      particleCount: particleCount,
      tier: safeW <= 340 ? "compact" : safeW <= 500 ? "medium" : "wide"
    };
  }

  function sectorStartAngle(index) {
    return -Math.PI / 2 + index * SECTOR_ANGLE + 0.032;
  }

  function sectorEndAngle(index) {
    return -Math.PI / 2 + (index + 1) * SECTOR_ANGLE - 0.032;
  }

  function sectorMidAngle(index) {
    return -Math.PI / 2 + (index + 0.5) * SECTOR_ANGLE;
  }

  function snapTo(v, sp) {
    var s = sp || 2;
    return Math.round(v / s) * s;
  }

  function prefersReducedMotion() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function createPrng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /**
   * 2D divergence-free curl-noise-inspired velocity field.
   * Produces smooth, organic, swirling liquid-like currents that evolve continuously in time.
   */
  function sampleCurlField(x, y, cx, cy, invScale, t) {
    var nx = (x - cx) * invScale;
    var ny = (y - cy) * invScale;
    var f1 = 2.1;
    var f2 = 1.7;
    var f3 = 3.3;
    // Partial derivatives of stream function psi(nx, ny, t)
    var dPsiDy =
      -f2 * Math.sin(nx * f1 + t * 0.9) * Math.sin(ny * f2 - t * 0.65) +
      0.55 * f3 * Math.cos((nx + ny) * f3 + t * 1.15);
    var dPsiDx =
      f1 * Math.cos(nx * f1 + t * 0.9) * Math.cos(ny * f2 - t * 0.65) +
      0.55 * f3 * Math.cos((nx + ny) * f3 + t * 1.15);
    return { u: dPsiDy, v: -dPsiDx };
  }

  function drawPixelRect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawSteppedRing(ctx, cx, cy, r, sp, color, dashMod) {
    ctx.fillStyle = color;
    var steps = Math.max(56, Math.round(r * 2.15));
    for (var i = 0; i < steps; i++) {
      if (dashMod && (i % dashMod) >= Math.floor(dashMod / 2)) continue;
      var a = (i / steps) * Math.PI * 2;
      ctx.fillRect(snapTo(cx + Math.cos(a) * r, sp), snapTo(cy + Math.sin(a) * r, sp), sp, sp);
    }
  }

  function drawSteppedArc(ctx, cx, cy, r, a0, a1, sp, color, dashed) {
    ctx.fillStyle = color;
    var span = a1 - a0;
    var steps = Math.max(12, Math.round(Math.abs(span) * r * 0.95));
    for (var i = 0; i <= steps; i++) {
      if (dashed && i % 4 >= 2) continue;
      var a = a0 + (i / steps) * span;
      ctx.fillRect(snapTo(cx + Math.cos(a) * r, sp), snapTo(cy + Math.sin(a) * r, sp), sp, sp);
    }
  }

  function drawSteppedLine(ctx, x0, y0, x1, y1, sp, color, dashed) {
    ctx.fillStyle = color;
    var dx = x1 - x0;
    var dy = y1 - y0;
    var dist = Math.max(1, Math.round(Math.sqrt(dx * dx + dy * dy) / sp));
    for (var i = 0; i <= dist; i++) {
      if (dashed && i % 3 === 1) continue;
      var t = i / dist;
      ctx.fillRect(snapTo(x0 + dx * t, sp), snapTo(y0 + dy * t, sp), sp, sp);
    }
  }

  function drawCoreFragmentGlyph(ctx, cx, cy, scale, rgbOffset) {
    var rows = CORE_FRAGMENT_SPRITE.length;
    var cols = CORE_FRAGMENT_SPRITE[0].length;
    var ox = Math.round(cx - (cols * scale) / 2);
    var oy = Math.round(cy - (rows * scale) / 2);
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var ch = CORE_FRAGMENT_SPRITE[r][c];
        if (ch === ".") continue;
        var px = ox + c * scale;
        var py = oy + r * scale;
        if (rgbOffset > 0) {
          drawPixelRect(ctx, px - rgbOffset, py, scale, scale, PALETTE.rgbRed);
          drawPixelRect(ctx, px + rgbOffset, py, scale, scale, PALETTE.rgbBlue);
        }
        var col = ch === "1" ? PALETTE.archiveGold : ch === "2" ? PALETTE.concordBlue : PALETTE.luminousGold;
        drawPixelRect(ctx, px, py, scale, scale, col);
      }
    }
  }

  function createEngine(canvas, options) {
    var opts = options || {};
    var reduced = typeof opts.reducedMotion === "boolean" ? opts.reducedMotion : prefersReducedMotion();
    var fxEnabled = !reduced;
    var activeIndex = typeof opts.initialIndex === "number" ? opts.initialIndex : 0;
    var hoverIndex = -1;
    var focusIndex = -1;
    var statusTone = opts.statusTone || "ready";

    var initCssW = opts.cssWidth || (canvas && canvas.clientWidth) || 560;
    var initDpr = opts.dpr || (typeof window !== "undefined" ? window.devicePixelRatio : 1) || 1;
    var geom = computeAdaptiveLayout(initCssW, initDpr);

    // Flat typed-array particle pool (zero GC during simulation!)
    var count = geom.particleCount;
    var activeCount = count;
    var px = new Float32Array(count);
    var py = new Float32Array(count);
    var vx = new Float32Array(count);
    var vy = new Float32Array(count);
    var tx = new Float32Array(count);
    var ty = new Float32Array(count);
    var mass = new Float32Array(count);
    var baseColor = new Uint8Array(count);
    var rgbColor = new Uint8Array(count);
    var role = new Uint8Array(count);
    var sectorArr = new Uint8Array(count);

    // Simulation state (continuous across interactions!)
    var simTime = 0;
    var regime = reduced ? "settled" : "concord"; // "concord" | "interrupt" | "settled"
    var energy = 0;        // 0 = calm Cathedral Order, 1 = full Human RGB disturbance
    var shockwaveT = 0;    // 0..1 expanding radial shockwave
    var shockOriginX = geom.center;
    var shockOriginY = geom.center;
    var startupElapsed = 0;
    var interactionCount = 0;
    var pointerX = -9999;
    var pointerY = -9999;
    var pointerActive = false;

    // Performance adaptation metrics
    var slowFrames = 0;
    var lastFrameMs = 0;
    var rafId = null;
    var destroyed = false;
    var pausedHidden = false;

    var ctx = canvas && typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    if (canvas) {
      canvas.width = geom.internalSize;
      canvas.height = geom.internalSize;
    }

    /**
     * Samples target coordinates directly from the specified channel's procedural geometry
     * (or symmetrical Concord rings when `concordOnly === true`).
     */
    function buildChannelTargets(channelIdx, concordOnly, seedSalt) {
      var rand = createPrng((0x43415448 + channelIdx * 4099 + (seedSalt || 0) * 131) >>> 0);
      var profile = CHANNEL_PROFILES[channelIdx] || CHANNEL_PROFILES[0];
      var cx = geom.center;
      var cy = geom.center;

      for (var i = 0; i < count; i++) {
        if (concordOnly) {
          // Prescribed symmetrical Cathedral Order: vertical Concord axis + 3 golden concentric rings
          if (i % 7 === 0) {
            tx[i] = cx + (rand() - 0.5) * 4;
            ty[i] = cy + (rand() - 0.5) * (geom.outerR * 1.9);
            baseColor[i] = 5; // Concord Blue
          } else {
            var ringChoice = i % 3;
            var rr = ringChoice === 0 ? geom.coreR : ringChoice === 1 ? geom.sliceInnerR + 24 : geom.outerR;
            var aa = (i / count) * Math.PI * 2;
            tx[i] = cx + Math.cos(aa) * rr;
            ty[i] = cy + Math.sin(aa) * rr;
            baseColor[i] = ringChoice === 2 ? 3 : 4; // Archive Gold / Luminous Gold
          }
          role[i] = 0;
          continue;
        }

        var bucket = i % 20;
        var a, r;
        if (bucket < 5) {
          // Outer Archive Gold / Steel Cathedral rings (25%)
          a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.04;
          r = i % 2 === 0 ? geom.outerR : geom.outerR - geom.stepPx * 3;
          role[i] = 0;
          sectorArr[i] = Math.floor(((a + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2)) / SECTOR_ANGLE) % SECTOR_COUNT;
          baseColor[i] = i % 4 === 0 ? 4 : 3; // Gold
        } else if (bucket < 13) {
          // 8 functional radial slices + 2 unstable omitted fragments (40%)
          var sec = i % SECTOR_COUNT;
          sectorArr[i] = sec;
          var a0 = sectorStartAngle(sec);
          var a1 = sectorEndAngle(sec);
          var edgeBias = i % 3 === 0;
          a = edgeBias
            ? (i % 2 === 0 ? a0 : a1)
            : a0 + rand() * (a1 - a0);
          r = edgeBias
            ? geom.sliceInnerR + rand() * (geom.sliceOuterR - geom.sliceInnerR)
            : (i % 4 === 0 ? geom.sliceOuterR : i % 4 === 1 ? geom.sliceInnerR : geom.sliceInnerR + rand() * (geom.sliceOuterR - geom.sliceInnerR));
          if (sec >= FUNCTIONAL_COUNT) {
            role[i] = 3; // Omitted L2/L3 fragment (unstable, drifts back out)
            baseColor[i] = 5;
          } else {
            role[i] = 1;
            baseColor[i] = sec === channelIdx ? 4 : 3;
          }
        } else if (bucket < 18) {
          // Dynamic channel-specific substructure (25%)
          role[i] = 2;
          sectorArr[i] = channelIdx;
          if (profile.substructure === "concordAxis") {
            if (i % 2 === 0) {
              tx[i] = cx + (rand() - 0.5) * 3;
              ty[i] = cy + (rand() > 0.5 ? 1 : -1) * (geom.coreR + 6 + rand() * (geom.outerR - geom.coreR - 10));
              baseColor[i] = 5;
              continue;
            }
            a = rand() * Math.PI * 2;
            r = geom.coreR + geom.stepPx * 2;
            baseColor[i] = 4;
          } else if (profile.substructure === "spokes7") {
            a = -Math.PI / 2 + ((i % 7) / 7) * Math.PI * 2;
            r = geom.coreR + 4 + rand() * (geom.outerR - geom.coreR - 8);
            baseColor[i] = 5;
          } else if (profile.substructure === "archivalDisc") {
            a = rand() * Math.PI * 2;
            r = (i % 2 === 0 ? geom.coreR + 12 : geom.outerR + 4);
            baseColor[i] = 4;
          } else if (profile.substructure === "waveform") {
            a = (i / count) * Math.PI * 2;
            r = geom.coreR + 10 + Math.sin(a * 12) * 8;
            baseColor[i] = 5;
          } else if (profile.substructure === "sparseEmber") {
            a = ((i % 12) / 12) * Math.PI * 2 + (rand() - 0.5) * 0.08;
            r = geom.outerR + 3 - (i % 2) * 8;
            baseColor[i] = 6; // Human Ember
          } else if (profile.substructure === "compassVec") {
            a = ((i % 8) / 8) * Math.PI * 2;
            r = geom.sliceOuterR + 4 + rand() * 14;
            baseColor[i] = 5;
          } else if (profile.substructure === "timelineRing") {
            a = -Math.PI / 2 + ((i % 24) / 24) * Math.PI * 2;
            r = geom.coreR + 6 + (i % 3) * 6;
            baseColor[i] = 3;
          } else {
            // blueprint cross-axis
            a = ((i % 4) / 4) * Math.PI * 2;
            r = geom.coreR + 4 + rand() * (geom.outerR - geom.coreR + 4);
            baseColor[i] = 4;
          }
        } else {
          // Sparse free ambient Cathedral dust (10%)
          role[i] = 4;
          sectorArr[i] = i % SECTOR_COUNT;
          a = rand() * Math.PI * 2;
          r = geom.coreR + 12 + rand() * (geom.outerR - geom.coreR);
          baseColor[i] = i % 2 === 0 ? 5 : 3;
        }

        tx[i] = cx + Math.cos(a) * r;
        ty[i] = cy + Math.sin(a) * r;
      }
    }

    function initParticlePool() {
      var rand = createPrng(0x43415448);
      for (var i = 0; i < count; i++) {
        mass[i] = 0.78 + rand() * 0.54;
        rgbColor[i] = i % 3; // 0=R, 1=G, 2=B
        var a = rand() * Math.PI * 2;
        var r = 10 + rand() * geom.outerR;
        px[i] = geom.center + Math.cos(a) * r;
        py[i] = geom.center + Math.sin(a) * r;
        vx[i] = (rand() - 0.5) * 40;
        vy[i] = (rand() - 0.5) * 40;
      }
      if (reduced) {
        buildChannelTargets(activeIndex, false, 0);
        for (var j = 0; j < count; j++) {
          px[j] = tx[j];
          py[j] = ty[j];
          vx[j] = 0;
          vy[j] = 0;
        }
      } else {
        buildChannelTargets(activeIndex, true, 0);
      }
    }

    initParticlePool();

    /**
     * Injects a physically inspired radial impulse + tangential vortex from (ox, oy)
     * without resetting particle positions, creating unique emergent trajectories each time.
     */
    function injectDisturbance(ox, oy, strength, swirlDir) {
      shockOriginX = ox;
      shockOriginY = oy;
      shockwaveT = 0.001;
      energy = Math.min(1, energy + 0.88);

      var cx = geom.center;
      var cy = geom.center;
      var jitterPhase = simTime * 3.7 + interactionCount * 1.91;

      for (var i = 0; i < activeCount; i++) {
        var dx = px[i] - ox;
        var dy = py[i] - oy;
        var dist = Math.sqrt(dx * dx + dy * dy) + 12;
        var falloff = Math.min(1.6, (geom.internalSize * 0.52) / dist);
        var nx = dx / dist;
        var ny = dy / dist;

        // Tangential orbit around central core + radial burst from selected slice
        var cdx = px[i] - cx;
        var cdy = py[i] - cy;
        var cdist = Math.sqrt(cdx * cdx + cdy * cdy) + 8;
        var txVec = -cdy / cdist;
        var tyVec = cdx / cdist;

        var localVar = 0.72 + 0.56 * Math.abs(Math.sin(i * 0.37 + jitterPhase));
        var imp = (strength * falloff * localVar) / mass[i];
        vx[i] += nx * imp * 0.65 + txVec * imp * 0.85 * swirlDir;
        vy[i] += ny * imp * 0.65 + tyVec * imp * 0.85 * swirlDir;
      }
    }

    function stepPhysics(dt) {
      var safeDt = Math.min(0.033, Math.max(0.004, dt));
      simTime += safeDt;

      // Startup narrative progression: Concord (0..0.42s) -> Beyond Interpretation interruption
      if (regime === "concord") {
        startupElapsed += safeDt;
        if (startupElapsed >= 0.42) {
          regime = "interrupt";
          buildChannelTargets(activeIndex, false, 1);
          var midA = sectorMidAngle(activeIndex);
          injectDisturbance(
            geom.center + Math.cos(midA) * geom.sliceInnerR,
            geom.center + Math.sin(midA) * geom.sliceInnerR,
            155,
            1.25
          );
        }
      } else if (regime === "interrupt" && energy < 0.04) {
        regime = "settled";
      }

      // Decay disturbance energy & advance radial shockwave
      energy *= Math.pow(0.16, safeDt);
      if (energy < 0.004) energy = 0;
      if (shockwaveT > 0) {
        shockwaveT += safeDt * 1.9;
        if (shockwaveT >= 1) shockwaveT = 0;
      }

      var profile = CHANNEL_PROFILES[activeIndex] || CHANNEL_PROFILES[0];
      var cx = geom.center;
      var cy = geom.center;
      var invScale = 1 / (geom.internalSize * 0.34);

      // Spring attraction relaxes during peak Human intervention so particles can swirl freely
      var baseSpring = regime === "concord" ? 26.0 : (16.5 - energy * 10.5);
      var curlAmp = regime === "concord" ? 8.0 : (14.0 + energy * 115.0 * profile.turbulence);
      var damp = Math.pow(regime === "concord" ? 0.05 : (0.14 + energy * 0.28), safeDt);
      var maxBound = geom.internalSize - 4;

      for (var i = 0; i < activeCount; i++) {
        var x = px[i];
        var y = py[i];
        var rType = role[i];

        // 1. Curl-noise organic flow field
        var flow = sampleCurlField(x, y, cx, cy, invScale, simTime);
        var ax = flow.u * curlAmp;
        var ay = flow.v * curlAmp;

        // 2. Spring attraction toward sampled geometry target
        var k = baseSpring;
        if (rType === 3) {
          // Omitted L2/L3 fragments: weak unstable attraction so pixels drift & disperse
          k = 2.4 + Math.sin(simTime * 1.6 + i) * 1.4;
        } else if (rType === 4) {
          // Free ambient Cathedral dust gently orbits outer structure
          k = 1.6;
        }
        ax += ((tx[i] - x) * k) / mass[i];
        ay += ((ty[i] - y) * k) / mass[i];

        // 3. Localized pointer disturbance (strictly local, gentle tactile ripple)
        if (pointerActive) {
          var pdx = x - pointerX;
          var pdy = y - pointerY;
          var pd2 = pdx * pdx + pdy * pdy;
          var pRad = geom.internalSize * 0.13;
          if (pd2 < pRad * pRad && pd2 > 1) {
            var pd = Math.sqrt(pd2);
            var push = (1 - pd / pRad) * 180;
            ax += (pdx / pd) * push - (pdy / pd) * push * 0.6;
            ay += (pdy / pd) * push + (pdx / pd) * push * 0.6;
          }
        }

        // 4. Velocity integration + damping
        vx[i] = (vx[i] + ax * safeDt) * damp;
        vy[i] = (vy[i] + ay * safeDt) * damp;
        x += vx[i] * safeDt;
        y += vy[i] * safeDt;

        // Soft boundary containment
        if (x < 4) { x = 4; vx[i] *= -0.4; }
        else if (x > maxBound) { x = maxBound; vx[i] *= -0.4; }
        if (y < 4) { y = 4; vy[i] *= -0.4; }
        else if (y > maxBound) { y = maxBound; vy[i] *= -0.4; }

        px[i] = x;
        py[i] = y;
      }
    }

    function drawApparatusFrame() {
      if (!ctx) return;
      var sz = geom.internalSize;
      var cx = geom.center;
      var cy = geom.center;
      var sp = geom.stepPx;

      // 1. Cathedral Black background + subtle vertical Concord light axis
      drawPixelRect(ctx, 0, 0, sz, sz, PALETTE.cathedralBlack);

      var axisAlpha = regime === "concord" ? 0.42 : Math.max(0.06, 0.16 - energy * 0.08);
      ctx.save();
      ctx.globalAlpha = axisAlpha;
      drawPixelRect(ctx, cx - sp, 0, sp * 2, sz, PALETTE.concordBlue);
      drawPixelRect(ctx, cx, 0, sp, sz, PALETTE.concordBright);
      ctx.restore();

      // 2. Subtle structural slice geometry & integrated pixel labels (fade during peak dissolution!)
      var surfaceAlpha = regime === "concord" ? 0.18 : Math.max(0.14, 1 - energy * 0.78);
      ctx.save();
      ctx.globalAlpha = surfaceAlpha;

      // Outer Cathedral astrolabe ring
      drawSteppedRing(ctx, cx, cy, geom.outerR, sp, PALETTE.goldDim, 0);
      drawSteppedRing(ctx, cx, cy, geom.outerR - sp * 2, sp, PALETTE.machineSteel, 0);

      for (var s = 0; s < SECTOR_COUNT; s++) {
        var isUnrec = s >= FUNCTIONAL_COUNT;
        var a0 = sectorStartAngle(s);
        var a1 = sectorEndAngle(s);
        var mid = sectorMidAngle(s);
        var isActive = !isUnrec && s === activeIndex;
        var isHover = !isUnrec && s === hoverIndex;
        var isFocused = !isUnrec && s === focusIndex;
        var depress = isActive ? sp : 0;
        var outerR = geom.sliceOuterR - depress;
        var innerR = geom.sliceInnerR - depress;

        if (isUnrec) {
          drawSteppedArc(ctx, cx, cy, outerR, a0, a1, sp, PALETTE.machineSteel, true);
          drawSteppedArc(ctx, cx, cy, innerR, a0, a1, sp, PALETTE.machineSteel, true);
          // Faint integrated label inside omitted fragment
          var ux = cx + Math.cos(mid) * ((innerR + outerR) * 0.5);
          var uy = cy + Math.sin(mid) * ((innerR + outerR) * 0.5);
          ctx.fillStyle = "#3E5266";
          ctx.font = "bold " + Math.max(8, Math.round(sz * 0.025)) + "px Consolas, monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(s === 8 ? "L2" : "L3", Math.round(ux), Math.round(uy - 4));
          ctx.font = Math.max(7, Math.round(sz * 0.018)) + "px Consolas, monospace";
          ctx.fillText("OMITTED", Math.round(ux), Math.round(uy + 7));
          continue;
        }

        // Graphical wedge slice fill (THE SLICE ITSELF IS THE CONTROL :  NO RECTANGULAR BUTTONS!)
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, outerR, a0, a1);
        ctx.arc(cx, cy, innerR, a1, a0, true);
        ctx.closePath();
        ctx.fillStyle = isActive
          ? "rgba(197, 162, 103, 0.22)"
          : isHover || isFocused
          ? "rgba(131, 184, 215, 0.16)"
          : "rgba(12, 20, 28, 0.58)";
        ctx.fill();
        ctx.restore();

        var edgeCol = isFocused
          ? PALETTE.concordBright
          : isActive
          ? PALETTE.luminousGold
          : isHover
          ? PALETTE.concordBlue
          : PALETTE.machineSteel;

        drawSteppedArc(ctx, cx, cy, outerR, a0, a1, sp, edgeCol, false);
        drawSteppedArc(ctx, cx, cy, innerR, a0, a1, sp, isActive ? PALETTE.humanEmber : PALETTE.goldDim, false);
        drawSteppedLine(ctx, cx + Math.cos(a0) * innerR, cy + Math.sin(a0) * innerR, cx + Math.cos(a0) * outerR, cy + Math.sin(a0) * outerR, sp, edgeCol, false);
        drawSteppedLine(ctx, cx + Math.cos(a1) * innerR, cy + Math.sin(a1) * innerR, cx + Math.cos(a1) * outerR, cy + Math.sin(a1) * outerR, sp, edgeCol, false);

        // Radial connection trace to central core
        drawSteppedLine(
          ctx,
          cx + Math.cos(mid) * innerR,
          cy + Math.sin(mid) * innerR,
          cx + Math.cos(mid) * (geom.coreR + sp),
          cy + Math.sin(mid) * (geom.coreR + sp),
          sp,
          isActive ? PALETTE.luminousGold : isHover ? PALETTE.concordBlue : PALETTE.goldDim,
          false
        );

        // Integrated pixel-aligned label directly inside the radial slice
        var labelR = innerR + (outerR - innerR) * 0.52;
        var lx = Math.round(cx + Math.cos(mid) * labelR);
        var ly = Math.round(cy + Math.sin(mid) * labelR);
        var lbl = SLICE_LABELS[s];

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isActive ? PALETTE.luminousGold : isHover ? PALETTE.concordBright : PALETTE.archiveGold;
        ctx.font = "bold " + Math.max(8, Math.round(sz * 0.025)) + "px Consolas, monospace";
        ctx.fillText(lbl.num, lx, ly - Math.round(sz * 0.017));

        ctx.fillStyle = isActive ? "#FFFFFF" : isHover ? PALETTE.concordBright : "#C2D3E0";
        ctx.font = "bold " + Math.max(8, Math.round(sz * 0.023)) + "px Consolas, monospace";
        ctx.fillText(lbl.short, lx, ly + Math.round(sz * 0.016));

        // Non-color-only active notch at outer rim
        if (isActive) {
          var nx = snapTo(cx + Math.cos(mid) * (outerR - sp * 3), sp);
          var ny = snapTo(cy + Math.sin(mid) * (outerR - sp * 3), sp);
          drawPixelRect(ctx, nx - sp, ny - sp, sp * 2, sp * 2, PALETTE.luminousGold);
        }
      }

      // Central core bezel
      ctx.beginPath();
      ctx.arc(cx, cy, geom.coreR, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(8, 13, 18, 0.90)";
      ctx.fill();
      var coreRingCol = statusTone === "synthetic"
        ? PALETTE.humanEmber
        : statusTone === "unavailable"
        ? PALETTE.rgbRed
        : PALETTE.archiveGold;
      drawSteppedRing(ctx, cx, cy, geom.coreR, sp, coreRingCol, 0);
      drawSteppedRing(ctx, cx, cy, geom.coreR - sp * 2, sp, PALETTE.machineSteel, 4);
      ctx.restore();

      // 3. Breach Tool Core Fragment diamond easter egg during early Human interruption
      if (regime === "interrupt" && startupElapsed >= 0.42 && startupElapsed < 0.85) {
        var glyphScale = Math.max(2, Math.round(sz / 82));
        var split = Math.round(energy * sp * 3);
        drawCoreFragmentGlyph(ctx, cx, cy, glyphScale, split);
      }

      // 4. Radial shockwave ring (expanding from interaction point)
      if (shockwaveT > 0 && shockwaveT < 1) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = Math.max(0, (1 - shockwaveT) * 0.85);
        var wr = shockwaveT * geom.outerR * 1.15;
        drawSteppedRing(ctx, shockOriginX, shockOriginY, wr, sp, PALETTE.concordBlue, 0);
        if (wr > sp * 4) {
          drawSteppedRing(ctx, shockOriginX, shockOriginY, wr - sp * 3, sp, PALETTE.humanEmber, 4);
        }
        ctx.restore();
      }

      // 5. Render the live luminous particle simulation (THE PARTICLES ARE THE MACHINE)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      var rgbThreshold = energy; // Higher energy -> expressive RGB separation; calm -> Cathedral Gold/Blue
      for (var i = 0; i < activeCount; i++) {
        var speedSq = vx[i] * vx[i] + vy[i] * vy[i];
        var useRgb = rgbThreshold > 0.16 && (speedSq > 260 || (i % 5 === 0 && rgbThreshold > 0.35));
        var col = useRgb ? COLOR_LUT[rgbColor[i]] : COLOR_LUT[baseColor[i]];
        var pSize = speedSq > 1600 ? sp + 1 : sp;
        ctx.fillStyle = col;
        ctx.fillRect(snapTo(px[i], sp), snapTo(py[i], sp), pSize, pSize);
      }
      ctx.restore();
    }

    function loop(now) {
      if (destroyed || pausedHidden || !fxEnabled || reduced) {
        rafId = null;
        return;
      }
      var dt = lastFrameMs ? (now - lastFrameMs) / 1000 : 0.016;
      lastFrameMs = now;

      // Adaptive performance protection: step down particle count if frames consistently lag > 28ms
      if (dt > 0.028) {
        slowFrames += 1;
        if (slowFrames >= 12 && activeCount > MIN_PARTICLES) {
          activeCount = Math.max(MIN_PARTICLES, Math.floor((activeCount * 0.8) / 3) * 3);
          slowFrames = 0;
        }
      } else if (slowFrames > 0) {
        slowFrames -= 1;
      }

      stepPhysics(dt);
      drawApparatusFrame();
      rafId = requestAnimationFrame(loop);
    }

    function ensureLoop() {
      if (destroyed || pausedHidden || !fxEnabled || reduced || typeof requestAnimationFrame !== "function") {
        drawApparatusFrame();
        return;
      }
      if (rafId === null) {
        lastFrameMs = 0;
        rafId = requestAnimationFrame(loop);
      }
    }

    function stopLoop() {
      if (rafId !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
    }

    function startStartup() {
      stopLoop();
      startupElapsed = 0;
      if (!fxEnabled || reduced || typeof requestAnimationFrame !== "function") {
        regime = "settled";
        energy = 0;
        buildChannelTargets(activeIndex, false, interactionCount);
        for (var i = 0; i < count; i++) {
          px[i] = tx[i];
          py[i] = ty[i];
          vx[i] = 0;
          vy[i] = 0;
        }
        drawApparatusFrame();
        return;
      }
      regime = "concord";
      energy = 0.08;
      buildChannelTargets(activeIndex, true, 0);
      ensureLoop();
    }

    function selectChannel(index) {
      if (index < 0 || index >= FUNCTIONAL_COUNT) return;
      activeIndex = index;
      interactionCount += 1;
      var profile = CHANNEL_PROFILES[activeIndex];
      buildChannelTargets(activeIndex, false, interactionCount);

      if (!fxEnabled || reduced || typeof requestAnimationFrame !== "function") {
        regime = "settled";
        energy = 0;
        for (var i = 0; i < count; i++) {
          px[i] = tx[i];
          py[i] = ty[i];
          vx[i] = 0;
          vy[i] = 0;
        }
        drawApparatusFrame();
        return;
      }

      regime = "interrupt";
      var a = sectorMidAngle(index);
      var ox = geom.center + Math.cos(a) * ((geom.sliceInnerR + geom.sliceOuterR) * 0.5);
      var oy = geom.center + Math.sin(a) * ((geom.sliceInnerR + geom.sliceOuterR) * 0.5);
      injectDisturbance(ox, oy, 185, profile.swirl);
      ensureLoop();
    }

    function resize(cssWidth, dpr) {
      if (destroyed) return geom;
      var nextGeom = computeAdaptiveLayout(cssWidth, dpr);
      if (nextGeom.internalSize === geom.internalSize) {
        return geom;
      }
      var scale = nextGeom.internalSize / geom.internalSize;
      geom = nextGeom;
      activeCount = Math.min(count, geom.particleCount);
      for (var i = 0; i < count; i++) {
        px[i] *= scale;
        py[i] *= scale;
      }
      buildChannelTargets(activeIndex, regime === "concord", interactionCount);
      if (canvas) {
        canvas.width = geom.internalSize;
        canvas.height = geom.internalSize;
      }
      drawApparatusFrame();
      return geom;
    }

    function setPointer(normX, normY, isActive) {
      pointerActive = Boolean(isActive);
      if (pointerActive) {
        pointerX = normX * geom.internalSize;
        pointerY = normY * geom.internalSize;
      }
    }

    function setHoverChannel(index) {
      var next = index >= 0 && index < FUNCTIONAL_COUNT ? index : -1;
      if (next === hoverIndex) return;
      hoverIndex = next;
      if (!fxEnabled || reduced) drawApparatusFrame();
    }

    function setFocusChannel(index) {
      var next = index >= 0 && index < FUNCTIONAL_COUNT ? index : -1;
      if (next === focusIndex) return;
      focusIndex = next;
      if (!fxEnabled || reduced) drawApparatusFrame();
    }

    function setStatusTone(tone) {
      statusTone = tone || "ready";
      if (!fxEnabled || reduced) drawApparatusFrame();
    }

    function setFxEnabled(enabled) {
      fxEnabled = Boolean(enabled) && !reduced;
      if (!fxEnabled) {
        stopLoop();
        regime = "settled";
        energy = 0;
        buildChannelTargets(activeIndex, false, interactionCount);
        for (var i = 0; i < count; i++) {
          px[i] = tx[i];
          py[i] = ty[i];
          vx[i] = 0;
          vy[i] = 0;
        }
        drawApparatusFrame();
      } else {
        ensureLoop();
      }
      return fxEnabled;
    }

    function setPaused(paused) {
      pausedHidden = Boolean(paused);
      if (pausedHidden) stopLoop();
      else ensureLoop();
    }

    function destroy() {
      destroyed = true;
      stopLoop();
    }

    return {
      MAX_PARTICLES: MAX_PARTICLES,
      MIN_PARTICLES: MIN_PARTICLES,
      SECTOR_COUNT: SECTOR_COUNT,
      FUNCTIONAL_COUNT: FUNCTIONAL_COUNT,
      CHANNEL_PROFILES: CHANNEL_PROFILES,
      getGeometry: function () {
        return Object.assign({}, geom);
      },
      stepPhysics: stepPhysics,
      resize: resize,
      startStartup: startStartup,
      replay: startStartup,
      selectChannel: selectChannel,
      setPointer: setPointer,
      setHoverChannel: setHoverChannel,
      setFocusChannel: setFocusChannel,
      setStatusTone: setStatusTone,
      setFxEnabled: setFxEnabled,
      setPaused: setPaused,
      isFxEnabled: function () {
        return fxEnabled;
      },
      isReducedMotion: function () {
        return reduced;
      },
      getParticleSnapshot: function (limit) {
        var n = Math.min(activeCount, limit || 12);
        var out = [];
        for (var i = 0; i < n; i++) {
          out.push({ x: px[i], y: py[i], vx: vx[i], vy: vy[i], tx: tx[i], ty: ty[i] });
        }
        return out;
      },
      getState: function () {
        return {
          regime: regime,
          energy: energy,
          simTime: simTime,
          activeIndex: activeIndex,
          hoverIndex: hoverIndex,
          focusIndex: focusIndex,
          fxEnabled: fxEnabled,
          reduced: reduced,
          pausedHidden: pausedHidden,
          destroyed: destroyed,
          particleCount: activeCount,
          internalSize: geom.internalSize,
          tier: geom.tier,
          profile: CHANNEL_PROFILES[activeIndex].id
        };
      },
      destroy: destroy
    };
  }

  root.DAJPixelEngine = {
    PALETTE: PALETTE,
    MIN_PARTICLES: MIN_PARTICLES,
    MAX_PARTICLES: MAX_PARTICLES,
    SECTOR_COUNT: SECTOR_COUNT,
    FUNCTIONAL_COUNT: FUNCTIONAL_COUNT,
    CHANNEL_PROFILES: CHANNEL_PROFILES,
    SLICE_LABELS: SLICE_LABELS,
    computeAdaptiveLayout: computeAdaptiveLayout,
    sampleCurlField: sampleCurlField,
    sectorStartAngle: sectorStartAngle,
    sectorEndAngle: sectorEndAngle,
    sectorMidAngle: sectorMidAngle,
    createEngine: createEngine
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
