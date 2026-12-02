/**
 * Digital Matter Laboratory V5 — Adaptive Canvas 2D Fallback Renderer
 * (Full V5 Invariant, Adaptive Aspect-Ratio, Sensor, Touch & Color-Weight Parity)
 */
(function (root) {
  "use strict";

  var GRID = 64;
  var MAX_CPU_PARTICLES = 8000;
  var MAX_SUBSTEP = 0.016;

  function packABGR(r, g, b, a) {
    return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }

  var BG_PIXEL = packABGR(0, 0, 0, 255);
  var OCC_PIXEL = packABGR(130, 217, 242, 255);
  var RGB_PIXELS = [packABGR(230, 92, 72, 255), packABGR(82, 214, 143, 255), packABGR(107, 194, 240, 255)];

  function createCanvas2DV5Renderer(canvas, options) {
    var opts = options || {};
    var ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D unavailable");

    var Presets = root.DigitalMatterPresetsV5;
    var params = Presets ? Presets.sanitizeArtistic(opts.artisticParams).params : Object.assign({}, opts.artisticParams || {});
    var physParams = Presets ? Presets.sanitizePhysical(opts.physicalParams).params : {
      touchImpulse: 0.65, gravityInfluence: 0.22, motionInertia: 0.18
    };
    var activeFragImpulse = params.fragImpulse;
    var activeReleaseVariation = params.releaseVariation;

    var particleBudget = Math.min(MAX_CPU_PARTICLES, Math.max(500, Math.round(opts.particleCount || 4000)));
    var activeCount = 0;
    var debugLayer = opts.debugMode || 0;
    var reducedMotion = Boolean(opts.reducedMotion);
    var stepMode = false;
    var hidden = false;

    var bufW = 512, bufH = 512;
    canvas.width = bufW;
    canvas.height = bufH;

    var imgData = ctx.createImageData(bufW, bufH);
    var out32 = new Uint32Array(imgData.data.buffer);
    var outBaked32 = new Uint32Array(bufW * bufH);
    var inBaked32 = new Uint32Array(bufW * bufH);

    var cellSize = 4, gridW = 128, gridH = 128;
    var cellOccupied = new Uint8Array(gridW * gridH);
    var cellGridXY = new Uint16Array(0);
    var cellPixelCounts = new Uint16Array(0);
    var requiredOccupiedPixels = 0;
    var completedOccupiedPixels = 0;

    var uGrid = new Float32Array(GRID * GRID);
    var vGrid = new Float32Array(GRID * GRID);

    var px = new Float32Array(MAX_CPU_PARTICLES);
    var py = new Float32Array(MAX_CPU_PARTICLES);
    var vx = new Float32Array(MAX_CPU_PARTICLES);
    var vy = new Float32Array(MAX_CPU_PARTICLES);
    var tx = new Float32Array(MAX_CPU_PARTICLES);
    var ty = new Float32Array(MAX_CPU_PARTICLES);
    var baseRGB = new Uint8Array(MAX_CPU_PARTICLES * 3);
    var pState = new Uint8Array(MAX_CPU_PARTICLES);
    var mass = new Float32Array(MAX_CPU_PARTICLES);

    function getBaker() { return root.DigitalMatterLedgerBakerV7 || root.DigitalMatterBakerV5 || root.DigitalMatterBakerV4; }

    function applyStartup(mode, spread) {
      var st = mode === "crt" && getBaker().createCrtEmergenceStartupState
        ? getBaker().createCrtEmergenceStartupState(MAX_CPU_PARTICLES, spread || 0.22, 0xC470E517)
        : getBaker().createConcordStartupState(MAX_CPU_PARTICLES, 0x51A70C0D);
      for (var i = 0; i < MAX_CPU_PARTICLES; i++) {
        px[i] = st.pos[i * 2]; py[i] = st.pos[i * 2 + 1];
        vx[i] = st.vel[i * 2]; vy[i] = st.vel[i * 2 + 1];
        mass[i] = 0.80 + ((i * 3571) % 100) / 220;
      }
    }
    applyStartup("concord");

    var simTime = 0, energy = 0, fragRadius = 2.0, origin = [0.5, 0.5];
    var activeElapsed = 0, transitionWallStart = 0;
    var lastWallConvergenceMs = null, lastArtisticConvergenceSec = null;
    var hasOutgoing = false, isComplete = false, isSleeping = false;
    var dissolveMode = false, dissolveElapsed = 0, dissolveCallback = null;
    var lifecycleState = "INIT", sleepReason = "NONE", swirlDir = 1;
    var destroyed = false, rafId = null, lastNow = 0;
    var pointer = [0.5, 0.5], pointerActive = false;
    var touchPos = [0.5, 0.5], touchImpulseAmt = 0;
    var sensorState = { tiltX: 0, tiltY: 0, inertiaX: 0, inertiaY: 0 };
    var settledTiltX = 0, settledTiltY = 0, sensorActivity = 0, sensorDetach = 0;
    var detailMode = false, detailRadius = 0.242;
    var instabilityAmt = 0, simSpeedBoost = 1.0;
    var currentBaked = null;

    function reallocBuffers(newW, newH) {
      if (newW === bufW && newH === bufH) return;
      bufW = newW; bufH = newH;
      canvas.width = bufW; canvas.height = bufH;
      imgData = ctx.createImageData(bufW, bufH);
      out32 = new Uint32Array(imgData.data.buffer);
      outBaked32 = new Uint32Array(bufW * bufH);
      inBaked32 = new Uint32Array(bufW * bufH);
    }

    function setLifecycle(state, reason) {
      lifecycleState = state; sleepReason = reason || "NONE";
      if (typeof opts.onLifecycleChange === "function") {
        opts.onLifecycleChange(reason && reason !== "NONE" ? state + " (" + reason + ")" : state, state, sleepReason);
      }
    }

    function enterSleep(reason) {
      isSleeping = true;
      detailMode = false;
      sensorActivity = 0;
      sensorDetach = 0;
      settledTiltX = sensorState.tiltX;
      settledTiltY = sensorState.tiltY;
      if (rafId !== null && typeof cancelAnimationFrame === "function") { cancelAnimationFrame(rafId); rafId = null; }
      setLifecycle("SLEEPING", reason || "RECONSTRUCTION_COMPLETE");
    }

    function wake() {
      if (destroyed || stepMode || hidden) return;
      isSleeping = false;
      setLifecycle("ACTIVE", "NONE");
      if (rafId === null && typeof requestAnimationFrame === "function") {
        lastNow = typeof performance !== "undefined" ? performance.now() : Date.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function updateSharedVelocityGrid(t) {
      var scale = params.flowScale, ts = t * params.flowSpeed;
      for (var gy = 0; gy < GRID; gy++) {
        var ny = (gy / (GRID - 1) - 0.5) * scale;
        for (var gx = 0; gx < GRID; gx++) {
          var nx = (gx / (GRID - 1) - 0.5) * scale;
          var dPsiDy = -1.7 * Math.sin(nx * 2.1 + ts * 0.9) * Math.sin(ny * 1.7 - ts * 0.65) + 0.55 * 3.3 * Math.cos((nx + ny) * 3.3 + ts * 1.15);
          var dPsiDx = 2.1 * Math.cos(nx * 2.1 + ts * 0.9) * Math.cos(ny * 1.7 - ts * 0.65) + 0.55 * 3.3 * Math.cos((nx + ny) * 3.3 + ts * 1.15);
          var idx = gy * GRID + gx;
          uGrid[idx] = dPsiDy; vGrid[idx] = -dPsiDx;
        }
      }
    }

    function hashNoise2D(x, y) {
      var s = Math.sin(Math.floor(x * 128) * 127.1 + Math.floor(y * 128) * 311.7) * 43758.5453;
      return s - Math.floor(s);
    }

    function rasterizeBakedToRgba(baked, targetW, targetH) {
      if (baked.imageData && baked.imageData.width === targetW && baked.imageData.height === targetH) return baked.imageData.data;
      if (typeof document !== "undefined" && document.createElement && baked.canvas) {
        var tmp = document.createElement("canvas");
        tmp.width = targetW; tmp.height = targetH;
        var tctx = tmp.getContext("2d", { willReadFrequently: true });
        if (tctx && tctx.drawImage && tctx.getImageData) {
          tctx.clearRect(0, 0, targetW, targetH);
          tctx.drawImage(baked.canvas, 0, 0, targetW, targetH);
          return tctx.getImageData(0, 0, targetW, targetH).data;
        }
      }
      var src = baked.imageData.data, sW = baked.width || baked.size, sH = baked.height || baked.size;
      var dst = new Uint8ClampedArray(targetW * targetH * 4);
      for (var y = 0; y < targetH; y++) {
        var sy = Math.min(sH - 1, Math.floor((y / targetH) * sH));
        for (var x = 0; x < targetW; x++) {
          var sx = Math.min(sW - 1, Math.floor((x / targetW) * sW));
          var so = (sy * sW + sx) * 4, dOff = (y * targetW + x) * 4;
          dst[dOff] = src[so]; dst[dOff + 1] = src[so + 1]; dst[dOff + 2] = src[so + 2]; dst[dOff + 3] = src[so + 3];
        }
      }
      return dst;
    }

    function setBakedTarget(baked, triggerDisruption, ox, oy, transitionOpts) {
      var tOpts = transitionOpts || {};
      var hadPrev = Boolean(currentBaked) && !tOpts.forceFreshStartup;
      var prevWasComplete = isComplete;
      var srcW = baked.width || baked.size || 512;
      var srcH = baked.height || baked.size || 512;
      var scaleDown = Math.min(1, 512 / Math.max(srcW, srcH));
      var targetW = Math.max(128, (Math.round(srcW * scaleDown) & ~1));
      var targetH = Math.max(128, (Math.round(srcH * scaleDown) & ~1));
      var sameDims = (targetW === bufW && targetH === bufH);

      if (hadPrev && sameDims) {
        if (prevWasComplete) {
          outBaked32.set(inBaked32);
          hasOutgoing = true;
        } else {
          outBaked32.fill(0);
          for (var sy = 0; sy < bufH; sy++) {
            var sgRow = ((sy / cellSize) | 0) * gridW;
            var sRow = sy * bufW;
            for (var sx = 0; sx < bufW; sx++) {
              if (cellOccupied[sgRow + ((sx / cellSize) | 0)]) outBaked32[sRow + sx] = inBaked32[sRow + sx];
            }
          }
          hasOutgoing = true;
        }
      } else {
        reallocBuffers(targetW, targetH);
        outBaked32.fill(0);
        hasOutgoing = false;
      }

      currentBaked = baked;
      dissolveMode = false; dissolveCallback = null;
      activeFragImpulse = params.fragImpulse;
      activeReleaseVariation = params.releaseVariation;

      var rgba = rasterizeBakedToRgba(baked, bufW, bufH);
      for (var p = 0; p < bufW * bufH; p++) {
        var o = p * 4;
        inBaked32[p] = rgba[o + 3] >= 48 ? packABGR(rgba[o], rgba[o + 1], rgba[o + 2], 255) : 0;
      }

      var alloc = getBaker().allocateMaterialCells(rgba, bufW, bufH, particleBudget, 0x43415448 + (baked.configIndex || 0) * 9973, 48);
      cellSize = alloc.cellSize; gridW = alloc.gridW; gridH = alloc.gridH;
      activeCount = Math.min(MAX_CPU_PARTICLES, alloc.activeCount);
      cellGridXY = alloc.cellGridXY; cellPixelCounts = alloc.cellPixelCounts;
      requiredOccupiedPixels = alloc.requiredOccupiedPixels;
      cellOccupied = new Uint8Array(gridW * gridH);
      completedOccupiedPixels = 0;

      for (var i = 0; i < activeCount; i++) {
        tx[i] = alloc.targetsPos[i * 2]; ty[i] = alloc.targetsPos[i * 2 + 1];
        baseRGB[i * 3] = Math.round(alloc.targetsCol[i * 3] * 255);
        baseRGB[i * 3 + 1] = Math.round(alloc.targetsCol[i * 3 + 1] * 255);
        baseRGB[i * 3 + 2] = Math.round(alloc.targetsCol[i * 3 + 2] * 255);
      }

      if (reducedMotion) {
        hasOutgoing = false; fragRadius = 2.0; energy = 0; isComplete = true;
        completedOccupiedPixels = requiredOccupiedPixels;
        for (var r = 0; r < activeCount; r++) {
          px[r] = tx[r]; py[r] = ty[r]; vx[r] = 0; vy[r] = 0; pState[r] = 1;
          cellOccupied[cellGridXY[r * 2 + 1] * gridW + cellGridXY[r * 2]] = 1;
        }
        renderOnce(0.016, false);
        enterSleep("REDUCED_MOTION");
        return;
      }

      if (triggerDisruption) {
        instabilityAmt = tOpts.unstableManifestation ? Math.max(0, Math.min(1.0, Number(tOpts.instability != null ? tOpts.instability : 0.78))) : 0;
        simSpeedBoost = Number.isFinite(tOpts.speedMultiplier) ? Math.max(0.5, Math.min(3.0, tOpts.speedMultiplier)) : 1.0;
        var isCoreDetail = Boolean(tOpts.transitionStyle === "core_detail" && hadPrev && sameDims);
        detailMode = isCoreDetail;
        if (isCoreDetail && Number.isFinite(tOpts.coreRadius)) {
          detailRadius = Math.max(0.14, Math.min(0.32, tOpts.coreRadius));
        }
        cellOccupied.fill(0); completedOccupiedPixels = 0; isComplete = false;
        activeElapsed = 0; transitionWallStart = typeof performance !== "undefined" ? performance.now() : Date.now();
        swirlDir = -swirlDir;

        if (isCoreDetail) {
          energy = 0.58; origin = [0.5, 0.5]; fragRadius = 0.0;
          for (var cd = 0; cd < activeCount; cd++) {
            var rCd = Math.hypot(tx[cd] - 0.5, ty[cd] - 0.5);
            if (rCd <= detailRadius) {
              var angCd = Math.atan2(ty[cd] - 0.5, tx[cd] - 0.5);
              var spdCd = 0.14 + ((cd * 3571) % 100) / 600;
              px[cd] = tx[cd]; py[cd] = ty[cd];
              vx[cd] = -Math.sin(angCd) * swirlDir * spdCd;
              vy[cd] = Math.cos(angCd) * swirlDir * spdCd;
              pState[cd] = 0;
            } else {
              px[cd] = tx[cd]; py[cd] = ty[cd]; vx[cd] = 0; vy[cd] = 0; pState[cd] = 1;
              var cIdxCd = cellGridXY[cd * 2 + 1] * gridW + cellGridXY[cd * 2];
              if (!cellOccupied[cIdxCd]) { cellOccupied[cIdxCd] = 1; completedOccupiedPixels += cellPixelCounts[cd]; }
            }
          }
          if (ox != null && oy != null && Math.hypot(ox - 0.5, oy - 0.5) > detailRadius) {
            touchPos = [ox, oy]; touchImpulseAmt = 0.34;
          }
          if (stepMode) { setLifecycle("PAUSED_STEP", "STEP_MODE"); renderOnce(0.016, true); }
          else wake();
          return;
        }

        energy = 1.0; origin = [ox != null ? ox : 0.5, oy != null ? oy : 0.5];

        if (!hadPrev || !sameDims) {
          applyStartup(tOpts.startupMode, tOpts.emergenceSpread);
          fragRadius = 1.5;
          for (var s = 0; s < activeCount; s++) pState[s] = 0;
        } else if (prevWasComplete) {
          fragRadius = 0.0;
          for (var w = 0; w < activeCount; w++) { pState[w] = 2; vx[w] = 0; vy[w] = 0; }
        } else {
          fragRadius = 0.0;
          for (var f = 0; f < activeCount; f++) pState[f] = 0;
        }

        if (stepMode) { setLifecycle("PAUSED_STEP", "STEP_MODE"); renderOnce(0.016, true); }
        else wake();
      }
    }

    function runPhysicsSubstep(subDt) {
      simTime += subDt; activeElapsed += subDt;
      if (dissolveMode) dissolveElapsed += subDt;
      if (fragRadius < 1.5) fragRadius += subDt * (2.6 * params.waveSpeed);
      energy *= Math.pow(0.24, subDt / params.fluidPhase);
      if (energy < 0.003) energy = 0;
      if (touchImpulseAmt > 0) touchImpulseAmt = Math.max(0, touchImpulseAmt - subDt * 6.0);
      if (sensorDetach > 0) sensorDetach = Math.max(0, sensorDetach - subDt * 3.8);
      if (sensorActivity > 0) sensorActivity = Math.max(0, sensorActivity - subDt * 1.15);

      updateSharedVelocityGrid(simTime);

      var sfX = reducedMotion ? 0 : Math.max(-1.45, Math.min(1.45, sensorState.tiltX * Math.max(0.45, physParams.gravityInfluence * 2.2) + sensorState.inertiaX * Math.max(0.45, physParams.motionInertia * 2.4)));
      var sfY = reducedMotion ? 0 : Math.max(-1.45, Math.min(1.45, sensorState.tiltY * Math.max(0.45, physParams.gravityInfluence * 2.2) + sensorState.inertiaY * Math.max(0.45, physParams.motionInertia * 2.4)));
      var sfMag = Math.hypot(sfX, sfY);

      var waitingCount = 0, fluidCount = 0, crysCount = 0;
      for (var i = 0; i < activeCount; i++) {
        var st = pState[i], x = px[i], y = py[i], effMass = Math.max(0.35, mass[i] * params.momentum);

        if (dissolveMode) {
          if (st === 1) {
            var cD = cellGridXY[i * 2 + 1] * gridW + cellGridXY[i * 2];
            if (cellOccupied[cD]) { cellOccupied[cD] = 0; completedOccupiedPixels -= cellPixelCounts[i]; }
          }
          pState[i] = 0;
          var dcx0 = 0.5 - x, dcy0 = 0.5 - y;
          vx[i] += (dcx0 * (24 / effMass) - dcy0 * 4.5 * swirlDir - vx[i] * 5.2) * subDt;
          vy[i] += (dcy0 * (24 / effMass) + dcx0 * 4.5 * swirlDir - vy[i] * 5.2) * subDt;
          px[i] = Math.max(0.01, Math.min(0.99, x + vx[i] * subDt));
          py[i] = Math.max(0.01, Math.min(0.99, y + vy[i] * subDt));
          fluidCount += 1;
          continue;
        }

        if (st === 2) {
          var dxO = x - origin[0], dyO = y - origin[1], dOrig = Math.sqrt(dxO * dxO + dyO * dyO);
          var jitter = (hashNoise2D(x, y) - 0.5) * activeReleaseVariation;
          if (fragRadius >= 1.35 || (dOrig + jitter) <= fragRadius) {
            pState[i] = 0; st = 0;
            var nx = dxO / (dOrig + 0.03), ny = dyO / (dOrig + 0.03);
            var dcx = x - 0.5, dcy = y - 0.5, dcl = Math.sqrt(dcx * dcx + dcy * dcy) + 0.03;
            var j2 = 0.70 + 0.55 * Math.abs(Math.sin(i * 0.37 + simTime * 5.3));
            var vSign = params.vortexStrength >= 0 ? swirlDir : -swirlDir;
            var vMix = 0.40 + 0.55 * Math.abs(params.vortexStrength);
            vx[i] = (nx * 0.44 + (-dcy / dcl) * vMix * vSign) * (0.66 * activeFragImpulse * j2 / effMass);
            vy[i] = (ny * 0.44 + (dcx / dcl) * vMix * vSign) * (0.66 * activeFragImpulse * j2 / effMass);
          } else { waitingCount += 1; continue; }
        }

        if (st === 1) {
          if (touchImpulseAmt > 0.05) {
            var tdx = x - touchPos[0], tdy = y - touchPos[1], td = Math.sqrt(tdx * tdx + tdy * tdy);
            if (td < 0.095) {
              pState[i] = 0;
              var cIdxT = cellGridXY[i * 2 + 1] * gridW + cellGridXY[i * 2];
              if (cellOccupied[cIdxT]) { cellOccupied[cIdxT] = 0; completedOccupiedPixels -= cellPixelCounts[i]; }
              vx[i] = (tdx / (td + 0.001)) * 0.28 * touchImpulseAmt;
              vy[i] = (tdy / (td + 0.001)) * 0.28 * touchImpulseAmt;
              fluidCount += 1; continue;
            }
          }
          if (pointerActive) {
            var pdx = x - pointer[0], pdy = y - pointer[1], pdist = Math.sqrt(pdx * pdx + pdy * pdy);
            if (pdist < 0.075) {
              pState[i] = 0;
              var cIdxD = cellGridXY[i * 2 + 1] * gridW + cellGridXY[i * 2];
              if (cellOccupied[cIdxD]) { cellOccupied[cIdxD] = 0; completedOccupiedPixels -= cellPixelCounts[i]; }
              vx[i] = (pdx / (pdist + 0.001)) * 0.30 * activeFragImpulse;
              vy[i] = (pdy / (pdist + 0.001)) * 0.30 * activeFragImpulse;
              fluidCount += 1; continue;
            }
          }
          if (sensorDetach > 0.05 && sfMag > 0.04) {
            var sNoise = hashNoise2D(x * 1.3 + simTime, y * 1.3);
            if (sNoise < Math.min(0.60, sensorDetach * 0.55)) {
              pState[i] = 0;
              var cIdxS = cellGridXY[i * 2 + 1] * gridW + cellGridXY[i * 2];
              if (cellOccupied[cIdxS]) { cellOccupied[cIdxS] = 0; completedOccupiedPixels -= cellPixelCounts[i]; }
              vx[i] = sfX * (0.36 + 0.30 * sNoise);
              vy[i] = sfY * (0.36 + 0.30 * sNoise);
              fluidCount += 1; continue;
            }
          }
          if (instabilityAmt > 0.05) {
            var pWave = hashNoise2D(Math.floor(x * 18) + Math.floor(simTime * 5.2), Math.floor(y * 18) + 3.7);
            if (pWave < (0.24 * instabilityAmt) && hashNoise2D(x * 110 + simTime, y * 110) < (0.55 * instabilityAmt)) {
              pState[i] = 0;
              var cIdxI = cellGridXY[i * 2 + 1] * gridW + cellGridXY[i * 2];
              if (cellOccupied[cIdxI]) { cellOccupied[cIdxI] = 0; completedOccupiedPixels -= cellPixelCounts[i]; }
              vx[i] = (hashNoise2D(x * 97 + simTime, y * 53) - 0.5) * 0.24 * instabilityAmt;
              vy[i] = (hashNoise2D(x * 53, y * 131 - simTime) - 0.5) * 0.24 * instabilityAmt;
              fluidCount += 1; continue;
            }
          }
          crysCount += 1; continue;
        }

        var gx = Math.max(0, Math.min(GRID - 1, (x * (GRID - 1)) | 0));
        var gy = Math.max(0, Math.min(GRID - 1, (y * (GRID - 1)) | 0));
        var gIdx = gy * GRID + gx;
        var dtx = tx[i] - x, dty = ty[i] - y, dist = Math.sqrt(dtx * dtx + dty * dty);
        var tFade = Math.max(0, Math.min(1, (dist - 0.014) / (0.145 - 0.014)));
        var distFade = tFade * tFade * (3 - 2 * tFade);
        var sFade = Math.max(0, Math.min(1, (dist - 0.010) / (0.12 - 0.010)));
        var sensorGate = Math.max(energy, sensorActivity) * sFade * sFade * (3 - 2 * sFade) * 1.35;

        var fcx = x - 0.5, fcy = y - 0.5, rC = Math.sqrt(fcx * fcx + fcy * fcy) + 0.04;
        var vorAmp = params.vortexStrength * swirlDir * energy * 1.15 * distFade;
        var curlAmp = energy * 0.72 * params.turbulence * distFade;
        var k = ((18.0 + (1.0 - energy) * 28.0) * params.targetAttraction) / effMass;
        var c = ((0.68 + 0.44 * (1.0 - energy)) * params.damping) * 2.0 * Math.sqrt(k);

        var ax = uGrid[gIdx] * curlAmp + (-fcy / rC) * vorAmp + sfX * sensorGate + dtx * k - vx[i] * c;
        var ay = vGrid[gIdx] * curlAmp + (fcx / rC) * vorAmp + sfY * sensorGate + dty * k - vy[i] * c;

        if (touchImpulseAmt > 0.05) {
          var tdx2 = x - touchPos[0], tdy2 = y - touchPos[1], td2 = Math.sqrt(tdx2 * tdx2 + tdy2 * tdy2);
          if (td2 < 0.16 && td2 > 0.002) {
            var tp = (1 - td2 / 0.16) * 1.45 * touchImpulseAmt;
            ax += (tdx2 / td2) * tp; ay += (tdy2 / td2) * tp;
          }
        }

        var pointerNear = false;
        if (pointerActive) {
          var rx = x - pointer[0], ry = y - pointer[1], rd = Math.sqrt(rx * rx + ry * ry);
          if (rd < 0.11 && rd > 0.001) {
            pointerNear = true;
            var push = (1.0 - rd / 0.11) * 1.65;
            ax += (rx / rd - (ry / rd) * 0.55) * push;
            ay += (ry / rd + (rx / rd) * 0.55) * push;
          }
        }

        vx[i] += ax * subDt; vy[i] += ay * subDt;
        var spd = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
        if (spd > 2.5) { vx[i] *= 2.5 / spd; vy[i] *= 2.5 / spd; }
        x += vx[i] * subDt; y += vy[i] * subDt;
        if (x < 0.005) { x = 0.005; vx[i] *= -0.35; }
        if (x > 0.995) { x = 0.995; vx[i] *= -0.35; }
        if (y < 0.005) { y = 0.005; vy[i] *= -0.35; }
        if (y > 0.995) { y = 0.995; vy[i] *= -0.35; }

        var dtxA = tx[i] - x, dtyA = ty[i] - y;
        var distAfter = Math.sqrt(dtxA * dtxA + dtyA * dtyA);
        var speedAfter = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
        if (!pointerNear && energy < 0.55 && distAfter < 0.0045 && speedAfter < 0.055) {
          px[i] = tx[i]; py[i] = ty[i]; vx[i] = 0; vy[i] = 0; pState[i] = 1;
          var cIdxC = cellGridXY[i * 2 + 1] * gridW + cellGridXY[i * 2];
          if (!cellOccupied[cIdxC]) { cellOccupied[cIdxC] = 1; completedOccupiedPixels += cellPixelCounts[i]; }
          crysCount += 1;
        } else { px[i] = x; py[i] = y; fluidCount += 1; }
      }
      return { waitingCount: waitingCount, fluidCount: fluidCount, crysCount: crysCount };
    }

    function renderOnce(dt, advanceSim) {
      var t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      out32.fill(BG_PIXEL);
      var counts = { waitingCount: 0, fluidCount: 0, crysCount: 0 };

      if (advanceSim && !reducedMotion && activeCount > 0) {
        var totalEffDt = Math.min(0.033, Math.max(0.002, dt)) * params.simSpeed * simSpeedBoost;
        var substeps = Math.max(1, Math.min(6, Math.ceil(totalEffDt / MAX_SUBSTEP)));
        var subDt = totalEffDt / substeps;
        for (var s = 0; s < substeps; s++) counts = runPhysicsSubstep(subDt);
      } else {
        for (var k = 0; k < activeCount; k++) {
          if (pState[k] === 2) counts.waitingCount += 1;
          else if (pState[k] === 1) counts.crysCount += 1;
          else counts.fluidCount += 1;
        }
      }

      if (debugLayer !== 1) {
        var showOut = hasOutgoing && fragRadius < 1.35;
        for (var y = 0; y < bufH; y++) {
          var row = y * bufW, gyRow = ((y / cellSize) | 0) * gridW, ny = y / bufH;
          for (var x = 0; x < bufW; x++) {
            var idx = row + x, occ = cellOccupied[gyRow + ((x / cellSize) | 0)];
            if (debugLayer === 3) { if (occ) out32[idx] = OCC_PIXEL; continue; }
            if (debugLayer === 5) { if (inBaked32[idx]) out32[idx] = inBaked32[idx]; continue; }
            if (debugLayer === 4) {
              if (showOut && outBaked32[idx] && Math.hypot(x / bufW - origin[0], ny - origin[1]) > fragRadius) out32[idx] = outBaked32[idx];
              continue;
            }
            if (debugLayer === 2) { if (occ && inBaked32[idx]) out32[idx] = inBaked32[idx]; continue; }
            if (occ && inBaked32[idx]) out32[idx] = inBaked32[idx];
            else if (showOut && outBaked32[idx] && Math.hypot(x / bufW - origin[0], ny - origin[1]) > fragRadius) out32[idx] = outBaked32[idx];
          }
        }
      }

      // Draw fluid particles with improved Canvas 2D color-weight parity (Section 51)
      if ((debugLayer === 0 || debugLayer === 1) && !reducedMotion) {
        var half = Math.max(1, Math.round(params.clusterScale));
        var gBoost = Math.max(0, (params.goldIntensity - 0.8) * 0.25);
        var cBoost = Math.max(0, (params.concordIntensity - 0.8) * 0.25);
        var eBoost = Math.min(0.45, params.emberIntensity * 0.18);
        var lum = params.glowLuminosity;

        for (var j = 0; j < activeCount; j++) {
          if (pState[j] !== 0) continue;
          var sx = Math.max(1, Math.min(bufW - 2, (px[j] * bufW) | 0));
          var sy = Math.max(1, Math.min(bufH - 2, (py[j] * bufH) | 0));
          var sp = Math.sqrt(vx[j] * vx[j] + vy[j] * vy[j]);
          var col;
          if ((sp * params.rgbPersistence + energy * 0.4) * params.rgbSeparation > 0.30) {
            col = RGB_PIXELS[j % 3];
          } else {
            var r = baseRGB[j * 3], g = baseRGB[j * 3 + 1], b = baseRGB[j * 3 + 2];
            r = Math.min(255, Math.round((r + (197 - r) * gBoost + (200 - r) * eBoost * (j % 2)) * lum));
            g = Math.min(255, Math.round((g + (162 - g) * gBoost + (184 - g) * cBoost) * lum));
            b = Math.min(255, Math.round((b + (215 - b) * cBoost) * lum));
            col = packABGR(r, g, b, 255);
          }
          for (var oy = 0; oy < half; oy++) {
            var ry = sy + oy; if (ry >= bufH) break;
            for (var ox = 0; ox < half; ox++) {
              var rx = sx + ox; if (rx < bufW) out32[ry * bufW + rx] = col;
            }
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      var allDone = !dissolveMode && activeCount > 0 && counts.waitingCount === 0 && counts.fluidCount === 0 && completedOccupiedPixels === requiredOccupiedPixels;
      return { cpuSubmitMs: (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0, gpuMs: null, completedNow: allDone };
    }

    function tick(now) {
      if (destroyed || isSleeping || stepMode || hidden) { rafId = null; return; }
      var rafMs = now - lastNow; lastNow = now;
      var dt = Math.min(0.033, Math.max(0.004, rafMs / 1000));
      var perf = renderOnce(dt, true);
      if (typeof opts.onFrame === "function") {
        opts.onFrame({ rafMs: rafMs, cpuSubmitMs: perf.cpuSubmitMs, gpuMs: null, gpuTimerSupported: false, artisticSimSec: activeElapsed, wallElapsedMs: transitionWallStart ? (now - transitionWallStart) : 0, sleeping: false });
      }
      if (dissolveMode) {
        if (dissolveElapsed >= 0.34) {
          dissolveMode = false; var cb = dissolveCallback; dissolveCallback = null;
          enterSleep("DISSOLVED_TO_CRT");
          if (typeof cb === "function") cb();
          return;
        }
        rafId = requestAnimationFrame(tick); return;
      }
      if (perf.completedNow && !pointerActive) {
        isComplete = true; hasOutgoing = false;
        lastArtisticConvergenceSec = activeElapsed;
        lastWallConvergenceMs = transitionWallStart ? ((typeof performance !== "undefined" ? performance.now() : Date.now()) - transitionWallStart) : null;
        renderOnce(0.016, false);
        enterSleep("RECONSTRUCTION_COMPLETE");
        return;
      }
      var watchdogSimSec = Math.max(14.0, 12.0 * params.fluidPhase);
      if (activeElapsed > watchdogSimSec && !pointerActive) {
        isSleeping = true;
        if (rafId !== null && typeof cancelAnimationFrame === "function") { cancelAnimationFrame(rafId); rafId = null; }
        setLifecycle("STALLED_WATCHDOG", "CONVERGENCE_TIMEOUT");
        return;
      }
      rafId = requestAnimationFrame(tick);
    }

    function sampleDiagnostics() {
      if (destroyed || !currentBaked) return null;
      var waiting = 0, fluid = 0, crys = 0;
      for (var i = 0; i < activeCount; i++) {
        if (pState[i] === 2) waiting += 1; else if (pState[i] === 1) crys += 1; else fluid += 1;
      }
      var remPx = Math.max(0, requiredOccupiedPixels - completedOccupiedPixels);
      return {
        totalActiveParticles: activeCount, waitingParticles: waiting, fluidParticles: fluid, crystallizedParticles: crys,
        requiredOccupiedPixels: requiredOccupiedPixels, completedOccupiedPixels: completedOccupiedPixels,
        remainingUnconstructedPixels: remPx,
        requiredCoveragePct: requiredOccupiedPixels > 0 ? ((completedOccupiedPixels / requiredOccupiedPixels) * 100).toFixed(2) + "%" : "100.00%",
        cellSize: cellSize, gridW: gridW, gridH: gridH, lifecycleState: lifecycleState, sleepReason: sleepReason,
        energy: energy.toFixed(3), activeElapsed: activeElapsed.toFixed(2) + "s",
        wallConvergenceMs: lastWallConvergenceMs, artisticConvergenceSec: lastArtisticConvergenceSec, contextLossCount: 0
      };
    }

    return {
      name: "V5 Canvas 2D (Adaptive Fallback)",
      maxParticles: MAX_CPU_PARTICLES,
      hasGpuTimer: false,
      setBakedTarget: setBakedTarget,
      updateQuietInPlace: function (baked) {
        if (!baked || destroyed) return;
        currentBaked = baked;
        activeCount = Math.min(MAX_CPU_PARTICLES, baked.activeCount);
        gridW = baked.gridW || baked.gridDim;
        gridH = baked.gridH || baked.gridDim;
        cellSize = baked.cellSize || 1;
        cellGridXY = baked.cellGridXY;
        cellPixelCounts = baked.cellPixelCounts;
        requiredOccupiedPixels = baked.requiredOccupiedPixels;
        if (!cellOccupied || cellOccupied.length !== gridW * gridH) cellOccupied = new Uint8Array(gridW * gridH);
        if (isComplete || isSleeping || reducedMotion) {
          hasOutgoing = false;
          completedOccupiedPixels = requiredOccupiedPixels;
          cellOccupied.fill(0);
          for (var r = 0; r < activeCount; r++) {
            tx[r] = baked.targetsPos[r * 2]; ty[r] = baked.targetsPos[r * 2 + 1];
            px[r] = tx[r]; py[r] = ty[r]; vx[r] = 0; vy[r] = 0; pState[r] = 1;
            cellOccupied[cellGridXY[r * 2 + 1] * gridW + cellGridXY[r * 2]] = 1;
          }
          renderOnce(0.016, false);
        }
      },
      setArtisticParams: function (next) {
        params = Presets ? Presets.sanitizeArtistic(Object.assign({}, params, next || {})).params : Object.assign({}, params, next || {});
        if (isSleeping && !destroyed) renderOnce(0.016, false);
      },
      setPhysicalParams: function (next) {
        physParams = Presets ? Presets.sanitizePhysical(Object.assign({}, physParams, next || {})).params : Object.assign({}, physParams, next || {});
      },
      setSensorForces: function (f) {
        if (!f) return;
        sensorState.tiltX = Number(f.tiltX) || 0; sensorState.tiltY = Number(f.tiltY) || 0;
        sensorState.inertiaX = Number(f.inertiaX) || 0; sensorState.inertiaY = Number(f.inertiaY) || 0;
        if (reducedMotion || destroyed || hidden || stepMode) return;
        var tiltDisp = Math.hypot(sensorState.tiltX - settledTiltX, sensorState.tiltY - settledTiltY);
        var inertiaMag = Math.hypot(sensorState.inertiaX, sensorState.inertiaY);
        if (isSleeping && (tiltDisp >= 0.12 || inertiaMag >= 0.16)) {
          settledTiltX = sensorState.tiltX; settledTiltY = sensorState.tiltY;
          sensorActivity = Math.min(1.0, Math.max(0.58, tiltDisp * 1.45 + inertiaMag * 1.25));
          sensorDetach = Math.min(1.0, Math.max(0.42, tiltDisp * 1.20 + inertiaMag * 1.15));
          detailMode = false; isComplete = false; activeElapsed = 0;
          wake();
        } else if (!isSleeping && (tiltDisp >= 0.10 || inertiaMag >= 0.15)) {
          settledTiltX += (sensorState.tiltX - settledTiltX) * 0.35;
          settledTiltY += (sensorState.tiltY - settledTiltY) * 0.35;
          sensorActivity = Math.max(sensorActivity, Math.min(1.0, tiltDisp * 1.2 + inertiaMag * 1.1));
        }
      },
      triggerTouchImpulse: function (nx, ny, strength) {
        if (reducedMotion || destroyed) return;
        touchPos = [nx, ny];
        touchImpulseAmt = Math.min(1.5, Math.max(0, Number(strength != null ? strength : physParams.touchImpulse)));
        if (touchImpulseAmt > 0.05 && isSleeping && !stepMode) { isComplete = false; activeElapsed = 0; wake(); }
      },
      triggerDissolveToPoint: function (onDone) {
        if (reducedMotion || destroyed || activeCount === 0) { if (typeof onDone === "function") onDone(); return; }
        dissolveMode = true; dissolveElapsed = 0; dissolveCallback = onDone; hasOutgoing = false; isComplete = false; wake();
      },
      setHidden: function (isHid) {
        hidden = Boolean(isHid);
        if (hidden && rafId !== null && typeof cancelAnimationFrame === "function") { cancelAnimationFrame(rafId); rafId = null; }
        else if (!hidden && !isSleeping && !stepMode && !destroyed && rafId === null && typeof requestAnimationFrame === "function") {
          lastNow = typeof performance !== "undefined" ? performance.now() : Date.now();
          rafId = requestAnimationFrame(tick);
        }
      },
      setParticleCount: function (n) { particleBudget = Math.min(MAX_CPU_PARTICLES, Math.max(500, Math.round(n))); },
      setDebugMode: function (m) { debugLayer = m | 0; renderOnce(0.016, false); },
      setStepMode: function (on) {
        stepMode = Boolean(on);
        if (stepMode) { isSleeping = true; if (rafId !== null && typeof cancelAnimationFrame === "function") { cancelAnimationFrame(rafId); rafId = null; } setLifecycle("PAUSED_STEP", "STEP_MODE"); }
        else if (!isComplete && !reducedMotion) wake();
      },
      stepSingleFrame: function () { renderOnce(0.016, true); },
      setReducedMotion: function (rm) {
        reducedMotion = Boolean(rm);
        if (reducedMotion && currentBaked) {
          hasOutgoing = false; fragRadius = 2.0; energy = 0; isComplete = true; dissolveMode = false;
          completedOccupiedPixels = requiredOccupiedPixels;
          for (var r = 0; r < activeCount; r++) {
            px[r] = tx[r]; py[r] = ty[r]; vx[r] = 0; vy[r] = 0; pState[r] = 1;
            cellOccupied[cellGridXY[r * 2 + 1] * gridW + cellGridXY[r * 2]] = 1;
          }
          renderOnce(0.016, false); enterSleep("REDUCED_MOTION");
        }
      },
      setPointer: function (nx, ny, active) {
        pointer = [nx, ny]; pointerActive = Boolean(active);
        if (pointerActive && isSleeping && !reducedMotion && !stepMode && !hidden) { isComplete = false; activeElapsed = 0; wake(); }
      },
      resize: function () { return 0; },
      estimateMemoryMb: function () { return (bufW * bufH * 12 + MAX_CPU_PARTICLES * 36 + gridW * gridH) / (1024 * 1024); },
      sampleDiagnostics: sampleDiagnostics,
      simulateContextLoss: function () { return false; },
      isSleeping: function () { return isSleeping; },
      isComplete: function () { return isComplete; },
      getLifecycleState: function () { return lifecycleState; },
      getSleepReason: function () { return sleepReason; },
      _testInspect: function () {
        return {
          out32: out32, BG_PIXEL: BG_PIXEL,
          get activeCount() { return activeCount; },
          renderOnce: renderOnce,
          stepFrame: function (dt) {
            var perf = renderOnce(dt || 0.016, true);
            if (perf.completedNow && !pointerActive) { isComplete = true; hasOutgoing = false; renderOnce(0.016, false); enterSleep("RECONSTRUCTION_COMPLETE"); }
            return perf;
          }
        };
      },
      destroy: function () {
        destroyed = true; isSleeping = true;
        if (rafId !== null && typeof cancelAnimationFrame === "function") { cancelAnimationFrame(rafId); rafId = null; }
      }
    };
  }

  root.DigitalMatterCanvas2DV5 = { createRenderer: createCanvas2DV5Renderer };
})(typeof globalThis !== "undefined" ? globalThis : window);
