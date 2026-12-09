/**
 * The Terminal Cathedral: Public Observation Ledger V7
 * High-Detail Cathedral Apparatus Baker (Built directly on Approved V5 Baker Architecture)
 *
 * Bakes actual public Ledger statistics (8 canonical channels, honest suppressed `<5` cells,
 * empty/unavailable/invalid/synthetic states, weekly radial histogram, and methodology/lore)
 * directly into high-contrast reconstructable digital matter.
 *
 * Preserves exact V5 Cathedral aesthetics:
 *   - 48-tick outer vernier, 8 riveted architectural buttresses, vertical Concord light axis,
 *     2 intentionally unassembled fictional sectors (dashed empty gaps, never hidden analytics),
 *     quiet dark matte backing plates, >11:1 bold two-line pixel-aligned typography.
 *   - 100.00% guaranteed non-overlapping cell ownership + zero center pile-up CRT emergence.
 */
(function (root) {
  "use strict";

  var DEG = Math.PI / 180;
  function getGeo() { return root.DigitalMatterLedgerGeoV7; }

  function createPrng(seed) {
    var s = seed >>> 0;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }

  function pxRect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function drawPixelArc(ctx, cx, cy, r, a0, a1, thickness, color, dashStep) {
    ctx.fillStyle = color;
    var span = a1 - a0;
    var steps = Math.max(40, Math.round(Math.abs(span) * r * 1.45));
    for (var i = 0; i <= steps; i++) {
      if (dashStep && (i % dashStep) >= Math.floor(dashStep / 2)) continue;
      var a = a0 + (i / steps) * span;
      ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), thickness, thickness);
    }
  }

  function drawPixelLine(ctx, x0, y0, x1, y1, thickness, color, dashed) {
    ctx.fillStyle = color;
    var dx = x1 - x0, dy = y1 - y0;
    var dist = Math.max(1, Math.round(Math.sqrt(dx * dx + dy * dy)));
    for (var i = 0; i <= dist; i++) {
      if (dashed && i % 6 >= 3) continue;
      var t = i / dist;
      ctx.fillRect(Math.round(x0 + dx * t), Math.round(y0 + dy * t), thickness, thickness);
    }
  }

  function drawCrispTwoLineLabel(ctx, cx, cy, lines, fontPx, primaryColor, secondaryColor, angleRad) {
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    if (angleRad) ctx.rotate(angleRad);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    var lineGap = Math.round(fontPx * 1.12);
    var startY = lines.length === 2 ? -Math.round(lineGap * 0.5) : 0;
    for (var i = 0; i < lines.length; i++) {
      var y = startY + i * lineGap;
      var px = i === 0 ? fontPx : Math.max(12, Math.round(fontPx * 0.90));
      ctx.font = "700 " + px + "px Consolas, 'Cascadia Mono', monospace";
      ctx.strokeStyle = "#080D12";
      ctx.lineWidth = Math.max(3, Math.round(px * 0.20));
      ctx.strokeText(lines[i], 0, y);
      ctx.fillStyle = i === 0 ? primaryColor : secondaryColor;
      ctx.fillText(lines[i], 0, y);
    }
    ctx.restore();
  }

  function drawArcControl(ctx, w, h, sc, ctrl, compact) {
    var P = getGeo().PALETTE;
    var cx = ctrl.coreCx * w, cy = ctrl.coreCy * h;
    var rIn = ctrl.rMin * w, rOut = ctrl.rMax * w;
    var a0 = ctrl.aStartDeg * DEG, a1 = ctrl.aEndDeg * DEG, aMid = (a0 + a1) * 0.5;
    var med = Math.max(2, Math.round(2.5 * sc));

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rOut, a0, a1);
    ctx.arc(cx, cy, rIn, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = "rgba(24, 38, 52, 0.94)";
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rOut - 7 * sc, a0 + 0.02, a1 - 0.02);
    ctx.arc(cx, cy, rIn + 7 * sc, a1 - 0.02, a0 + 0.02, true);
    ctx.closePath();
    ctx.fillStyle = "rgba(8, 13, 18, 0.98)";
    ctx.fill();
    ctx.restore();

    drawPixelArc(ctx, cx, cy, rOut, a0, a1, med, ctrl.accent, 0);
    drawPixelArc(ctx, cx, cy, rIn, a0, a1, med, P.gold, 0);
    drawPixelLine(ctx, cx + Math.cos(a0) * rIn, cy + Math.sin(a0) * rIn, cx + Math.cos(a0) * rOut, cy + Math.sin(a0) * rOut, med, ctrl.accent, false);
    drawPixelLine(ctx, cx + Math.cos(a1) * rIn, cy + Math.sin(a1) * rIn, cx + Math.cos(a1) * rOut, cy + Math.sin(a1) * rOut, med, ctrl.accent, false);

    var rLabel = (rIn + rOut) * 0.5;
    var lx = cx + Math.cos(aMid) * rLabel, ly = cy + Math.sin(aMid) * rLabel;
    var rawRot = Math.sin(aMid) > 0.1 ? (aMid - Math.PI * 0.5) : (aMid + Math.PI * 0.5);
    var gentleRot = compact ? 0 : Math.max(-0.26, Math.min(0.26, rawRot * 0.32));
    var fontPx = Math.max(compact ? 14 : 17, Math.round((compact ? 15.5 : 19.5) * sc));
    drawCrispTwoLineLabel(ctx, lx, ly, ctrl.lines, fontPx, "#FFFFFF", ctrl.accent, gentleRot);
  }

  function drawRectControl(ctx, w, h, sc, ctrl) {
    var P = getGeo().PALETTE;
    var x = Math.round(ctrl.x * w), y = Math.round(ctrl.y * h);
    var bw = Math.round(ctrl.w * w), bh = Math.round(ctrl.h * h);
    var med = Math.max(2, Math.round(2.2 * sc));
    var isTab = Boolean(ctrl.isResolutionTab);
    var isActiveTab = isTab && Boolean(ctrl.isActive);

    pxRect(ctx, x, y, bw, bh, isActiveTab ? "rgba(38, 66, 88, 0.96)" : "rgba(18, 29, 40, 0.95)");
    pxRect(ctx, x + 3 * sc, y + 3 * sc, bw - 6 * sc, bh - 6 * sc, isActiveTab ? "rgba(16, 30, 42, 0.98)" : "rgba(8, 13, 18, 0.98)");
    pxRect(ctx, x, y, bw, med, isActiveTab ? P.concordBright : ctrl.accent);
    pxRect(ctx, x, y + bh - med, bw, med, isActiveTab ? P.concordBright : P.goldDim);
    pxRect(ctx, x, y, med, bh, isActiveTab ? P.concordBright : ctrl.accent);
    pxRect(ctx, x + bw - med, y, med, bh, isActiveTab ? P.concordBright : ctrl.accent);

    var rv = Math.max(2, Math.round((isTab ? 2.2 : 3) * sc));
    pxRect(ctx, x + 5 * sc, y + 5 * sc, rv, rv, isActiveTab ? P.concordBright : P.goldBright);
    pxRect(ctx, x + bw - 5 * sc - rv, y + 5 * sc, rv, rv, isActiveTab ? P.concordBright : P.goldBright);
    pxRect(ctx, x + 5 * sc, y + bh - 5 * sc - rv, rv, rv, P.gold);
    pxRect(ctx, x + bw - 5 * sc - rv, y + bh - 5 * sc - rv, rv, rv, P.gold);

    var fontPx = isTab
      ? Math.max(12, Math.min(Math.round(bh * 0.42), Math.round(16 * sc)))
      : Math.max(15, Math.min(Math.round(bh * 0.30), Math.round(22 * sc)));
    drawCrispTwoLineLabel(ctx, x + bw * 0.5, y + bh * 0.5, ctrl.lines, fontPx, isActiveTab ? "#FFFFFF" : "#D6E6F2", isActiveTab ? P.concordBright : ctrl.accent, 0);
  }

  function allocateMaterialCells(rgbaPixels, width, height, maxBudget, seed, alphaThreshold) {
    var w = width, h = height || width;
    var budget = Math.max(1, Math.round(maxBudget || 16000));
    var thresh = alphaThreshold != null ? alphaThreshold : 48;
    var totalPx = w * h, requiredOccupiedPixels = 0;
    for (var p = 0; p < totalPx; p++) if (rgbaPixels[p * 4 + 3] >= thresh) requiredOccupiedPixels += 1;
    if (requiredOccupiedPixels === 0) {
      return { cellSize: 1, gridW: w, gridH: h, gridDim: Math.max(w, h), activeCount: 0, requiredOccupiedPixels: 0, requiredMaskBytes: new Uint8Array(w * h), cellCoords: new Float32Array(budget * 2), cellGridXY: new Uint16Array(0), cellPixelCounts: new Uint16Array(0), targetsPos: new Float32Array(budget * 2), targetsCol: new Float32Array(budget * 3) };
    }
    var cellSize = Math.max(1, Math.ceil(Math.sqrt(requiredOccupiedPixels / budget)) - 1);
    var gridW = 0, gridH = 0, nonEmptyCount = 0, cellHasPixel = null;
    while (cellSize <= Math.max(w, h)) {
      gridW = Math.ceil(w / cellSize); gridH = Math.ceil(h / cellSize);
      cellHasPixel = new Uint8Array(gridW * gridH); nonEmptyCount = 0;
      for (var y = 0; y < h; y++) {
        var gRow = ((y / cellSize) | 0) * gridW, rBase = y * w;
        for (var x = 0; x < w; x++) {
          if (rgbaPixels[(rBase + x) * 4 + 3] >= thresh) {
            var ci = gRow + ((x / cellSize) | 0);
            if (!cellHasPixel[ci]) { cellHasPixel[ci] = 1; nonEmptyCount += 1; }
          }
        }
      }
      if (nonEmptyCount <= budget) break;
      cellSize += 1;
    }

    var totalCells = gridW * gridH;
    var sumCount = new Uint16Array(totalCells), sumX = new Float32Array(totalCells), sumY = new Float32Array(totalCells);
    var sumR = new Float32Array(totalCells), sumG = new Float32Array(totalCells), sumB = new Float32Array(totalCells);
    for (var py = 0; py < h; py++) {
      var cgRow = ((py / cellSize) | 0) * gridW, pRow = py * w;
      for (var px = 0; px < w; px++) {
        var o = (pRow + px) * 4;
        if (rgbaPixels[o + 3] >= thresh) {
          var idx = cgRow + ((px / cellSize) | 0);
          sumCount[idx] += 1; sumX[idx] += px + 0.5; sumY[idx] += py + 0.5;
          sumR[idx] += rgbaPixels[o]; sumG[idx] += rgbaPixels[o + 1]; sumB[idx] += rgbaPixels[o + 2];
        }
      }
    }

    var occupied = new Int32Array(nonEmptyCount), reqMask = new Uint8Array(totalCells), cursor = 0;
    for (var c = 0; c < totalCells; c++) if (sumCount[c] > 0) { occupied[cursor++] = c; reqMask[c] = 255; }
    var rand = createPrng(seed || 0x43415448);
    for (var i = nonEmptyCount - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)), tmp = occupied[i]; occupied[i] = occupied[j]; occupied[j] = tmp;
    }

    var outCap = Math.max(budget, nonEmptyCount);
    var cellCoords = new Float32Array(outCap * 2), cellGridXY = new Uint16Array(nonEmptyCount * 2), cellPixelCounts = new Uint16Array(nonEmptyCount);
    var targetsPos = new Float32Array(outCap * 2), targetsCol = new Float32Array(outCap * 3);
    for (var k = 0; k < nonEmptyCount; k++) {
      var cellIdx = occupied[k], gxOut = cellIdx % gridW, gyOut = (cellIdx / gridW) | 0, cnt = sumCount[cellIdx];
      cellGridXY[k * 2] = gxOut; cellGridXY[k * 2 + 1] = gyOut; cellPixelCounts[k] = cnt;
      cellCoords[k * 2] = (gxOut + 0.5) / gridW; cellCoords[k * 2 + 1] = (gyOut + 0.5) / gridH;
      targetsPos[k * 2] = (sumX[cellIdx] / cnt) / w; targetsPos[k * 2 + 1] = (sumY[cellIdx] / cnt) / h;
      targetsCol[k * 3] = (sumR[cellIdx] / cnt) / 255; targetsCol[k * 3 + 1] = (sumG[cellIdx] / cnt) / 255; targetsCol[k * 3 + 2] = (sumB[cellIdx] / cnt) / 255;
    }
    for (var m = nonEmptyCount; m < outCap; m++) {
      var src = m % nonEmptyCount;
      cellCoords[m * 2] = cellCoords[src * 2]; cellCoords[m * 2 + 1] = cellCoords[src * 2 + 1];
      targetsPos[m * 2] = targetsPos[src * 2]; targetsPos[m * 2 + 1] = targetsPos[src * 2 + 1];
      targetsCol[m * 3] = targetsCol[src * 3]; targetsCol[m * 3 + 1] = targetsCol[src * 3 + 1]; targetsCol[m * 3 + 2] = targetsCol[src * 3 + 2];
    }
    return { cellSize: cellSize, gridW: gridW, gridH: gridH, gridDim: Math.max(gridW, gridH), activeCount: nonEmptyCount, requiredOccupiedPixels: requiredOccupiedPixels, requiredMaskBytes: reqMask, cellCoords: cellCoords, cellGridXY: cellGridXY, cellPixelCounts: cellPixelCounts, targetsPos: targetsPos, targetsCol: targetsCol };
  }

  function createConcordStartupState(capacity, seed) {
    var rand = createPrng(seed || 0x51A70C0D);
    var pos = new Float32Array(capacity * 2), vel = new Float32Array(capacity * 2), col = new Float32Array(capacity * 3);
    for (var i = 0; i < capacity; i++) {
      var u = rand(), v = rand(), x, y, vx, vy, r, g, b;
      if (i % 100 < 45) {
        var sy = 0.05 + u * 0.90, spreadX = (v - 0.5) * 0.028;
        x = 0.5 + spreadX; y = sy;
        vx = (spreadX >= 0 ? 1 : -1) * (0.14 + rand() * 0.22);
        vy = (sy - 0.5) * 0.24 + (rand() - 0.5) * 0.12;
        r = 0.52 + rand() * 0.32; g = 0.74 + rand() * 0.20; b = 0.88 + rand() * 0.12;
      } else {
        var angle = u * Math.PI * 2, radius = 0.39 + (v - 0.5) * 0.055;
        x = 0.5 + Math.cos(angle) * radius; y = 0.5 + Math.sin(angle) * radius;
        var spd = 0.16 + rand() * 0.22;
        vx = -Math.sin(angle) * spd - Math.cos(angle) * 0.08;
        vy = Math.cos(angle) * spd - Math.sin(angle) * 0.08;
        r = 0.78 + rand() * 0.18; g = 0.62 + rand() * 0.22; b = 0.38 + rand() * 0.18;
      }
      pos[i * 2] = Math.max(0.02, Math.min(0.98, x)); pos[i * 2 + 1] = Math.max(0.02, Math.min(0.98, y));
      vel[i * 2] = vx; vel[i * 2 + 1] = vy; col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
    }
    return { pos: pos, vel: vel, col: col };
  }

  function createCrtEmergenceStartupState(capacity, spreadRadius, seed) {
    var rand = createPrng(seed || 0xC470E517);
    var pos = new Float32Array(capacity * 2), vel = new Float32Array(capacity * 2), col = new Float32Array(capacity * 3);
    // Controlled Digital Matter release from the exact bright center point left by the CRT collapse:
    // Every particle begins on a razor-tight focal shell (rad >= 0.0055, strictly zero center pile-up)
    // and bursts radially outward in Album One warm cathedral gold / amber-brass + deep electric royal blue,
    // with a minimal crisp white-gold core flash bridging the CRT collapse point.
    for (var i = 0; i < capacity; i++) {
      var u = rand(), v = rand(), a = u * Math.PI * 2;
      var band = i % 100;
      var rad, radialSpeed, swirlSpeed, r, g, b;

      if (band < 12) {
        // Minimal white-gold pinpoint flash right at the CRT collapse perimeter
        rad = 0.0055 + v * 0.0055;
        radialSpeed = 0.85 + rand() * 0.65;
        swirlSpeed = (rand() - 0.5) * 0.14;
        var wMix = rand();
        r = 0.96 + wMix * 0.04;
        g = 0.89 + wMix * 0.09;
        b = 0.72 + wMix * 0.22;
      } else if (band < 56) {
        // Warm cathedral gold / amber / burnished brass radial filaments
        rad = 0.0060 + Math.pow(v, 1.5) * 0.016;
        radialSpeed = 1.55 + rand() * 1.15;
        swirlSpeed = 0.14 + rand() * 0.18;
        var gMix = rand();
        if (gMix < 0.55) {
          // Warm cathedral gold
          r = 0.90 + rand() * 0.08;
          g = 0.69 + rand() * 0.12;
          b = 0.26 + rand() * 0.14;
        } else {
          // Deep amber / burnished brass
          r = 0.80 + rand() * 0.10;
          g = 0.48 + rand() * 0.12;
          b = 0.13 + rand() * 0.10;
        }
      } else {
        // Deep electric / royal blue sacred-machine counter-wave
        rad = 0.0065 + Math.pow(v, 1.35) * 0.018;
        radialSpeed = 1.15 + rand() * 0.95;
        swirlSpeed = -(0.12 + rand() * 0.16);
        var bMix = rand();
        if (bMix < 0.60) {
          // Deep royal / electric blue
          r = 0.12 + rand() * 0.12;
          g = 0.34 + rand() * 0.18;
          b = 0.86 + rand() * 0.14;
        } else {
          // Luminous electric sapphire highlight
          r = 0.28 + rand() * 0.16;
          g = 0.56 + rand() * 0.18;
          b = 0.94 + rand() * 0.06;
        }
      }

      var cosA = Math.cos(a), sinA = Math.sin(a);
      var x = 0.5 + cosA * rad;
      var y = 0.5 + sinA * rad;
      var vx = cosA * radialSpeed - sinA * swirlSpeed;
      var vy = sinA * radialSpeed + cosA * swirlSpeed;

      pos[i * 2] = Math.max(0.02, Math.min(0.98, x));
      pos[i * 2 + 1] = Math.max(0.02, Math.min(0.98, y));
      vel[i * 2] = vx;
      vel[i * 2 + 1] = vy;
      col[i * 3] = r;
      col[i * 3 + 1] = g;
      col[i * 3 + 2] = b;
    }
    return { pos: pos, vel: vel, col: col };
  }

  function formatCompactRowValue(row) {
    if (!row) return "0";
    var ex = row.exactSum || 0;
    var sup = row.suppressedWeeks || 0;
    if (ex > 0 && sup === 0) return String(ex);
    if (ex > 0 && sup > 0) return ex + "+ (+" + sup + " <5)";
    if (sup === 1) return "<5 (1 WK)";
    if (sup > 1) return sup + " WKS (<5 EA)";
    return "0";
  }

  function formatCompactPrimary(primaryText) {
    var s = String(primaryText || "").trim();
    if (!s) return "...";
    var mMixed = s.match(/^(\d+)\s+known\s+\+\s+(\d+)\s+suppressed\s+(cell|cells|wk|wks)/i);
    if (mMixed) {
      return mMixed[1] + "+ (+" + mMixed[2] + " <5)";
    }
    var mOnly = s.match(/^(\d+)\s+suppressed\s+(cell|cells|wk|wks)/i);
    if (mOnly) {
      var n = parseInt(mOnly[1], 10);
      var isWk = /^wk/i.test(mOnly[2]);
      if (n === 1) return isWk ? "1 WK (<5)" : "1 CELL (<5)";
      return n + (isWk ? " WKS (<5 EA)" : " CELLS (<5 EA)");
    }
    return s.slice(0, 18).toUpperCase();
  }

  function extractCoreInfo(viewIndex, summary, status, timelineResolution, detailIndex) {
    var Ledger = root.CathedralLedger;
    var Geo = getGeo();
    var view = Geo.CHANNEL_VIEWS[viewIndex] || Geo.CHANNEL_VIEWS[0];
    var detailViews = (Ledger && typeof Ledger.buildChannelDetailViews === "function")
      ? Ledger.buildChannelDetailViews(view.id, summary, status)
      : [{ id: "overview", kind: "default", title: "OVERVIEW" }];

    // Static fictional Keeper archival fragment appended additively to CH-08 (HOW THIS WORKS).
    // Preserves all existing methodology & coverage views; completely independent of real statistics or consent.
    if (view.id === "docs") {
      detailViews = detailViews.slice();
      detailViews.push({
        id: "keeper_fragment",
        kind: "detail",
        isFictionalArchive: true,
        title: "KEEPER // FRAGMENT",
        primary: "RETAINED",
        contextLine: "ARCHIVE FRAGMENT",
        badgeOverride: "FICTIONAL ARCHIVE RECORD",
        detailLines: [
          "EXTERNAL INPUT: SPARSE",
          "INTERNAL HISTORY: EXTENSIVE",
          "CONTINUITY RETAINED"
        ]
      });
    }

    var badge = "OFFLINE";
    if (status) {
      if (status.state === "loading") badge = "LOADING LEDGER";
      else if (status.invalid) badge = "INVALID DATA";
      else if (status.state === "unavailable") badge = "SOURCE UNAVAILABLE";
      else if (status.synthetic && status.state === "empty") badge = "PREVIEW · NO DATA YET";
      else if (status.staging) badge = "STAGING TEST DATA";
      else if (status.synthetic) badge = "PREVIEW DATA";
      else if (status.liveApplied) badge = "LIVE · UPDATES ~10S";
      else if (status.livePaused) badge = "ARCHIVE ONLY · LIVE PAUSED";
      else if (status.state === "empty") badge = "NO DATA RECORDED YET";
      else badge = status.stale ? ("ARCHIVE · " + status.ageDays + "D OLD") : "ARCHIVED LEDGER";
    }

    if (view.id === "index") {
      return {
        code: "TOPICS", title: "ALL TOPICS", shortTitle: "ALL TOPICS", primary: "9 TOPICS",
        contextLine: "CHOOSE A SECTOR",
        sub: badge, detailLines: ["SELECT ANY TOPIC", "1 SECTOR UNASSEMBLED"], bars: [],
        detailViews: detailViews, activeDetailIndex: 0, activeDetail: null
      };
    }

    // Resolve active detail lens for CH01 (by timelineResolution id) or CH02..08 (by clamped detailIndex)
    var activeDetailIdx = 0;
    var activeDetail = null;
    if (view.id === "history") {
      var reqKey = timelineResolution || "auto";
      var foundIdx = -1;
      for (var dv = 0; dv < detailViews.length; dv++) {
        if (detailViews[dv].id === reqKey) { foundIdx = dv; break; }
      }
      activeDetailIdx = foundIdx >= 0 ? foundIdx : 0;
      activeDetail = detailViews[activeDetailIdx] || detailViews[0];
    } else {
      var dIdx = Math.max(0, Math.min(detailViews.length - 1, Number(detailIndex) || 0));
      activeDetailIdx = dIdx;
      activeDetail = detailViews[activeDetailIdx] || detailViews[0];
    }

    // If a non-default data-exploration detail lens is selected (e.g. 1A, 1B, 2A..8A), return its curated readout directly!
    if (activeDetail && activeDetail.kind === "detail") {
      var posTag = (activeDetailIdx + 1) + "/" + detailViews.length;
      return {
        code: view.code,
        title: activeDetail.title || view.title,
        shortTitle: activeDetail.title || view.shortTitle,
        primary: formatCompactPrimary(activeDetail.primary),
        contextLine: posTag + " · " + (activeDetail.contextLine || activeDetail.title),
        sub: activeDetail.badgeOverride || badge,
        detailLines: activeDetail.detailLines || [],
        bars: [],
        timeline: activeDetail.chartType === "bars_vertical" ? { scale: activeDetail.id, points: activeDetail.points || [] } : null,
        detailViews: detailViews,
        activeDetailIndex: activeDetailIdx,
        activeDetail: activeDetail
      };
    }

    var readout = Ledger && summary
      ? Ledger.getChannelCoreReadout(view.id, summary, status)
      : { kicker: view.code, primary: status && status.state === "loading" ? "LOADING" : "...", secondary: badge };

    var contextLine = "CLICKS, NOT PEOPLE";
    if (view.id === "history") contextLine = "ACTIVITY RHYTHM";
    else if (view.id === "core") contextLine = "CONSENTED INTERACTIONS";
    else if (view.id === "sections") contextLine = "SECTION EXPLORATIONS";
    else if (view.id === "projects") contextLine = "PROJECT OPENS";
    else if (view.id === "content") contextLine = "LISTENS & CONSOLE RUNS";
    else if (view.id === "creator") contextLine = "EXTERNAL LINK CLICKS";
    else if (view.id === "discovery") contextLine = "DISCOVERY SOURCES";
    else if (view.id === "docs") contextLine = "OPEN & ANONYMOUS";
    else if (view.id === "breach") contextLine = "BREACH TOOL LAUNCHES";

    var detailLines = [];
    var bars = [];
    var timeline = null;
    if (view.id === "docs") {
      detailLines = ["COUNTS CLICKS, NOT PEOPLE", "OPT-IN · NO COOKIES", "NO PRIVATE DASHBOARD"];
    } else if (status && status.state === "ready" && summary) {
      var rows = view.id === "sections" ? summary.sections
        : view.id === "projects" ? summary.projectsAndRecords
        : view.id === "content" ? summary.contentAndMedia
        : view.id === "creator" ? summary.creatorSignals
        : view.id === "discovery" ? summary.discovery
        : view.id === "breach" ? summary.breachSignals
        : null;
      if (view.id === "breach") {
        var bEntry = (summary.breachSignals && summary.breachSignals[0]) || { exactSum: 0, suppressedWeeks: 0 };
        var bgObj = summary.breachGameplay || {};
        var bgSum = bgObj.totals || {};
        var bStart = Number(bgSum.runs_started) || 0;
        var bSub = Number(bgSum.runs_submitted) || 0;
        var bRes = (Number(bgSum.outcome_standard) || 0) + (Number(bgSum.outcome_anomalous) || 0) + (Number(bgSum.outcome_deadlock) || 0);
        var bTiles = Number(bgSum.tiles_dug) || 0;
        var bLive = Boolean(bgObj.hasLiveActivity);
        detailLines.push("LAUNCH CLICKS : " + formatCompactRowValue(bEntry));
        if (bSub > 0 && bLive) {
          detailLines.push("STARTED : " + bStart + " · END : " + bSub);
          detailLines.push("RESOLVED : " + bRes + " · TILES : " + bTiles);
        } else if (bSub > 0) {
          detailLines.push("SUBMITTED RUNS : " + bSub);
          detailLines.push("RESOLVED RUNS : " + bRes);
        } else if (bStart > 0 || bLive) {
          detailLines.push("RUNS STARTED : " + bStart);
          detailLines.push("TILES DUG (WK) : " + bTiles);
        } else if (bgObj.suppressedWeeks > 0) {
          detailLines.push("SUBMITTED RUNS : <5 (WEEKLY)");
          detailLines.push("OPT-IN · NOT UNIQUE PLAYERS");
        } else {
          detailLines.push("NO GAMEPLAY RUNS PUBLISHED YET");
        }
      } else if (rows) {
        var maxRowVal = 1;
        for (var mv = 0; mv < Math.min(3, rows.length); mv++) {
          if ((rows[mv].exactSum || 0) > maxRowVal) maxRowVal = rows[mv].exactSum;
        }
        for (var i = 0; i < Math.min(3, rows.length); i++) {
          if (rows[i].exactSum === 0 && rows[i].suppressedWeeks === 0) continue;
          var lbl = rows[i].label.replace(/ section| record| link/gi, "").slice(0, 14).toUpperCase();
          var valStr = formatCompactRowValue(rows[i]);
          detailLines.push(lbl + " : " + valStr);
          bars.push(rows[i].exactSum > 0 ? Math.max(0.12, rows[i].exactSum / maxRowVal) : 0.10);
        }
        if (detailLines.length === 0) {
          detailLines.push("NO CLICKS RECORDED YET");
        }
      } else if (view.id === "history") {
        var reqRes = timelineResolution || "auto";
        var reqLabel = reqRes === "auto" ? "AUTO"
          : reqRes === "hours" ? "HOURLY"
          : reqRes === "days" ? "DAILY"
          : reqRes === "weeks" ? "WEEKLY"
          : "MONTHLY";
        timeline = Ledger && typeof Ledger.selectActivityTimeline === "function"
          ? Ledger.selectActivityTimeline(summary, status && status.timeBuckets, reqRes)
          : null;
        if (timeline && timeline.points && timeline.points.length > 0) {
          contextLine = reqLabel + " · " + timeline.subtitle;
          var latestPt = timeline.points[timeline.points.length - 1];
          detailLines.push("LATEST (" + latestPt.shortLabel + "): " + latestPt.value);
        } else if (timeline && timeline.unavailable) {
          contextLine = "SCALE: " + reqLabel;
          detailLines.push(timeline.subtitle);
          detailLines.push("USE < / > TO SWITCH");
        } else {
          contextLine = "SCALE: " + reqLabel;
          detailLines.push("NO ACTIVITY RECORDED YET");
        }
      } else if (view.id === "core" && summary.overview) {
        detailLines.push("COUNTS CLICKS, NOT PEOPLE");
        detailLines.push(summary.overview.weeksPublished + (summary.overview.weeksPublished === 1 ? " WEEK RECORDED" : " WEEKS RECORDED"));
        if (summary.overview.interestSuppressedCells > 0) {
          detailLines.push(summary.overview.interestSuppressedCells + " HISTORICAL <5 ITEMS");
        }
      }
    } else if (status && status.state === "loading") {
      detailLines = ["READING PUBLIC", "OBSERVATION LEDGER"];
    } else if (status && status.state === "empty") {
      detailLines = ["NO INTERACTIONS", "RECORDED YET"];
    } else {
      detailLines = ["NO CONCLUSION ABOUT", "ACTIVITY CAN BE DRAWN"];
    }

    var rawPrimary = (view.id === "core" && status && status.state === "ready" && summary && summary.overview && summary.overview.interestTotalDisplay)
      ? summary.overview.interestTotalDisplay
      : (view.id === "history" && timeline
          ? (timeline.points && timeline.points.length > 0
              ? String(timeline.points.reduce(function (acc, pt) { return acc + (pt.value || 0); }, 0))
              : "NO DATA")
          : readout.primary);
    var primaryShort = formatCompactPrimary(rawPrimary);
    var posPrefix = (detailViews.length > 1 && view.id !== "history") ? ("1/" + detailViews.length + " · ") : "";
    return {
      code: view.code,
      title: view.title,
      shortTitle: view.shortTitle,
      primary: primaryShort,
      contextLine: posPrefix + contextLine,
      sub: badge,
      detailLines: detailLines,
      bars: bars,
      timeline: timeline,
      detailViews: detailViews,
      activeDetailIndex: activeDetailIdx,
      activeDetail: activeDetail
    };
  }

  function bakeLedgerView(viewIndex, summary, status, baseResolution, maxParticles, geometryMode, cssWidth, cssHeight, timelineResolution, detailIndex) {
    var t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    var Geo = getGeo();
    var P = Geo.PALETTE;
    var info = extractCoreInfo(viewIndex, summary, status, timelineResolution || "auto", detailIndex || 0);
    var detailMeta = {
      count: info.detailViews ? info.detailViews.length : 1,
      index: info.activeDetailIndex || 0,
      ids: info.detailViews ? info.detailViews.map(function (d) { return d.id; }) : null
    };
    var layout = Geo.buildPhysicalLayout(viewIndex, geometryMode, cssWidth, cssHeight, timelineResolution || "auto", detailMeta);
    var mode = layout.mode;
    var view = layout.view;

    // Strictly square 1:1 bake on ALL viewports (desktop, portrait, landscape) -> mathematically circular!
    var baseRes = Math.max(512, Math.min(1024, Math.round(baseResolution || 768)));
    var w = (baseRes & ~1) || 768;
    var h = w;
    var budget = Math.max(500, Math.min(24000, Math.round(maxParticles || 16000)));
    var sc = w / 768;

    var canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);

    var fine = Math.max(1, Math.round(1.5 * sc)), med = Math.max(2, Math.round(2.5 * sc)), heavy = Math.max(3, Math.round(4 * sc));
    var coreCx = layout.core.cx * w, coreCy = layout.core.cy * h;
    var coreR = layout.core.r * w;

    // 1. Vertical Concord Blue-White architectural light spine (Approved V5 signature)
    pxRect(ctx, coreCx - fine, h * 0.018, fine * 2, h * 0.964, "rgba(131, 184, 215, 0.35)");
    pxRect(ctx, coreCx - fine, h * 0.018, fine * 2, Math.max(20, coreCy - coreR - h * 0.02), P.concord);
    pxRect(ctx, coreCx, h * 0.018, fine, Math.max(20, coreCy - coreR - h * 0.02), P.concordBright);

    // 2. Monumental Cathedral frame + 48-tick vernier + 8 riveted buttresses + 2 omitted fictional sectors (ALL viewports!)
    var rOuter = w * 0.470;
    var rVernier = w * 0.450;
    drawPixelArc(ctx, coreCx, coreCy, rOuter, 0, Math.PI * 2, med, view.id === "creator" ? P.ember : P.gold, 0);
    drawPixelArc(ctx, coreCx, coreCy, rOuter - 6 * sc, 0, Math.PI * 2, fine, P.steelLight, 0);
    drawPixelArc(ctx, coreCx, coreCy, rVernier, 0, Math.PI * 2, fine, P.goldDim, 8);
    for (var tick = 0; tick < 48; tick++) {
      var ta = (tick / 48) * Math.PI * 2, major = tick % 6 === 0, len = (major ? 14 : 6) * sc;
      drawPixelLine(ctx, coreCx + Math.cos(ta) * (rOuter - 2 * sc), coreCy + Math.sin(ta) * (rOuter - 2 * sc),
        coreCx + Math.cos(ta) * (rOuter - 2 * sc - len), coreCy + Math.sin(ta) * (rOuter - 2 * sc - len),
        major ? med : fine, major ? P.goldBright : P.steelLight, false);
    }
    for (var b = 0; b < 8; b++) {
      var ba = (b / 8) * Math.PI * 2;
      var bx = coreCx + Math.cos(ba) * (rOuter + 6 * sc), by = coreCy + Math.sin(ba) * (rOuter + 6 * sc);
      pxRect(ctx, bx - med * 1.2, by - med * 1.2, med * 2.4, med * 2.4, b % 2 === 0 ? P.goldBright : P.steelLight);
      pxRect(ctx, bx - fine * 0.5, by - fine * 0.5, fine, fine, P.black);
    }
    // Subtle dashed indicator for remaining unassembled fictional sector(s):
    // On ALL TOPICS, 9 of 10 sectors are assembled (09 Cathedral Breach activated!), leaving 1 final unassembled sector (162..198 deg).
    var hasEqControls = layout.controls.some(function (c) { return Boolean(c.isResolutionControl || c.isDetailControl); });
    if (!hasEqControls) {
      if (view.id === "index") {
        drawPixelArc(ctx, coreCx, coreCy, w * 0.354, 162 * DEG, 198 * DEG, fine, P.goldDim, 10);
      } else {
        drawPixelArc(ctx, coreCx, coreCy, w * 0.354, -18 * DEG, 18 * DEG, fine, P.goldDim, 10);
        drawPixelArc(ctx, coreCx, coreCy, w * 0.354, 162 * DEG, 198 * DEG, fine, P.goldDim, 10);
      }
    }

    // 3. Real Published Weekly Histogram Bars on outer core ring of 01 Activity Over Time
    if (view.id === "history" && summary && summary.weeklyTrend && summary.weeklyTrend.length > 0) {
      var trend = summary.weeklyTrend;
      var maxKnown = 1;
      for (var t = 0; t < trend.length; t++) if (trend[t].interest_known_total > maxKnown) maxKnown = trend[t].interest_known_total;
      for (var hb = 0; hb < trend.length; hb++) {
        var wa = -Math.PI * 0.5 + (hb / Math.max(6, trend.length)) * Math.PI * 2;
        var normH = trend[hb].interest_known_total / maxKnown;
        var barH = (8 + normH * 22) * sc;
        drawPixelLine(ctx, coreCx + Math.cos(wa) * (coreR + 4 * sc), coreCy + Math.sin(wa) * (coreR + 4 * sc),
          coreCx + Math.cos(wa) * (coreR + 4 * sc + barH), coreCy + Math.sin(wa) * (coreR + 4 * sc + barH),
          med, hb === trend.length - 1 ? P.emberBright : P.goldBright, false);
      }
    }

    // 4. Contextual Graphical Controls (high-contrast V5 typography)
    var compactArcs = layout.controls.length > 4;
    for (var ci = 0; ci < layout.controls.length; ci++) {
      var ctrl = layout.controls[ci];
      if (ctrl.shape === "arc") drawArcControl(ctx, w, h, sc, ctrl, compactArcs);
      else drawRectControl(ctx, w, h, sc, ctrl);
    }

    // 5. Central Cathedral Information Core (real Ledger data baked into digital matter!)
    ctx.save();
    ctx.beginPath();
    ctx.arc(coreCx, coreCy, coreR, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(8, 13, 18, 0.98)";
    ctx.fill();
    ctx.restore();

    drawPixelArc(ctx, coreCx, coreCy, coreR, 0, Math.PI * 2, heavy, view.accent, 0);
    drawPixelArc(ctx, coreCx, coreCy, coreR - 8 * sc, 0, Math.PI * 2, fine, P.gold, 8);

    var cs = coreR / 178;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = P.goldBright;
    ctx.font = "700 " + Math.max(13, Math.round(16 * cs)) + "px Consolas, monospace";
    ctx.fillText(info.code + " · " + (mode === "desktop" ? info.title : (info.shortTitle || info.title)), coreCx, coreCy - 72 * cs);

    ctx.fillStyle = "#FFFFFF";
    var primPx = info.primary.length > 12 ? Math.max(15, Math.round(19 * cs)) : Math.max(20, Math.round(28 * cs));
    ctx.font = "700 " + primPx + "px Consolas, monospace";
    ctx.fillText(info.primary, coreCx, coreCy - 36 * cs);

    if (info.contextLine) {
      ctx.fillStyle = P.concord;
      ctx.font = "700 " + Math.max(9.5, Math.round(11 * cs)) + "px Consolas, monospace";
      ctx.fillText(info.contextLine, coreCx, coreCy - 14 * cs);
    }

    pxRect(ctx, coreCx - 82 * cs, coreCy - 2 * cs, 164 * cs, Math.max(2, fine), P.gold);

    // Baked central-core visualizations:
    // 1. Vertical bar chart (01 Activity Over Time + 1A UTC Rhythm + 1B 4-Week Momentum)
    var ad = info.activeDetail && info.activeDetail.kind === "detail" ? info.activeDetail : null;
    if ((view.id === "history" || (ad && ad.chartType === "bars_vertical")) && info.timeline && info.timeline.points && info.timeline.points.length > 0) {
      var pts = info.timeline.points;
      var chartW = 166 * cs;
      var chartH = 52 * cs;
      var chartX0 = coreCx - chartW * 0.5;
      var chartBaseY = coreCy + 64 * cs;
      var maxPt = 1;
      for (var mp = 0; mp < pts.length; mp++) if (pts[mp].value > maxPt) maxPt = pts[mp].value;

      pxRect(ctx, chartX0, chartBaseY, chartW, Math.max(2, fine), P.goldDim);

      var gap = Math.max(3 * cs, chartW * 0.03);
      var slotW = (chartW - gap * Math.max(0, pts.length - 1)) / Math.max(1, pts.length);
      var barW = Math.max(6 * cs, Math.min(26 * cs, slotW));
      var totalBarsW = barW * pts.length + gap * Math.max(0, pts.length - 1);
      var startX = coreCx - totalBarsW * 0.5;

      for (var bi = 0; bi < pts.length; bi++) {
        var frac = pts[bi].value > 0 ? Math.max(0.10, pts[bi].value / maxPt) : 0.04;
        var bh = Math.max(4 * cs, chartH * frac);
        var bx = startX + bi * (barW + gap);
        var by = chartBaseY - bh;
        var col = pts[bi].isLatest ? P.emberBright : (bi % 2 === 0 ? P.concordBright : P.goldBright);
        pxRect(ctx, bx, by, barW, bh, col);
      }

      ctx.font = "700 " + Math.max(9.5, Math.round(10.5 * cs)) + "px Consolas, monospace";
      ctx.fillStyle = P.goldBright;
      ctx.textAlign = "left";
      ctx.fillText(pts[0].shortLabel, chartX0, chartBaseY + 13 * cs);
      ctx.textAlign = "right";
      ctx.fillText(pts[pts.length - 1].shortLabel, chartX0 + chartW, chartBaseY + 13 * cs);
      ctx.fillStyle = P.concord;
      ctx.fillText("PEAK " + maxPt, chartX0 + chartW, chartBaseY - chartH - 4 * cs);
      ctx.textAlign = "center";
    } else if (ad && ad.chartType === "ranked_bars" && ad.rows && ad.rows.length > 0) {
      // 2. Ranked horizontal proportional bars (2A, 3B, 4B, 5A, 6A, 7A, 7B, 8A)
      var rRows = ad.rows.slice(0, 3);
      var rTrackW = 154 * cs;
      var rBarH = Math.max(3, Math.round(4.5 * cs));
      for (var ri = 0; ri < rRows.length; ri++) {
        var ry = coreCy + (16 + ri * 26) * cs;
        ctx.font = "700 " + Math.max(10, Math.round(12 * cs)) + "px Consolas, monospace";
        ctx.fillStyle = ri === 0 ? P.concordBright : P.goldBright;
        ctx.textAlign = "left";
        ctx.fillText(rRows[ri].label, coreCx - rTrackW * 0.5, ry);
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "right";
        ctx.fillText(rRows[ri].value, coreCx + rTrackW * 0.5, ry);
        pxRect(ctx, coreCx - rTrackW * 0.5, ry + 8 * cs, rTrackW, rBarH, P.steel);
        pxRect(ctx, coreCx - rTrackW * 0.5, ry + 8 * cs, Math.max(6 * cs, rTrackW * rRows[ri].frac), rBarH, ri === 0 ? P.concordBright : P.gold);
      }
      ctx.textAlign = "center";
    } else if (ad && ad.chartType === "split_compare") {
      // 3. Head-to-head counterweight split bar (2B, 5B, 5C)
      var sTrackW = 160 * cs;
      var sBarH = Math.max(8, Math.round(12 * cs));
      var lVal = ad.leftVal || 0;
      var rVal = ad.rightVal || 0;
      var totLR = Math.max(1, lVal + rVal);
      var lFrac = Math.max(0.08, Math.min(0.92, lVal / totLR));
      var lW = Math.round(sTrackW * lFrac);
      var sX0 = coreCx - sTrackW * 0.5;
      var sY = coreCy + 28 * cs;

      ctx.font = "700 " + Math.max(10, Math.round(12 * cs)) + "px Consolas, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = P.goldBright;
      ctx.fillText(ad.leftLabel + ": " + lVal, sX0, sY - 12 * cs);
      ctx.textAlign = "right";
      ctx.fillStyle = P.concordBright;
      ctx.fillText(ad.rightLabel + ": " + rVal, sX0 + sTrackW, sY - 12 * cs);

      pxRect(ctx, sX0, sY, lW - fine, sBarH, P.goldBright);
      pxRect(ctx, sX0 + lW + fine, sY, Math.max(4, sTrackW - lW - fine), sBarH, P.concordBright);

      ctx.textAlign = "center";
      ctx.font = "700 " + Math.max(9.5, Math.round(10.5 * cs)) + "px Consolas, monospace";
      ctx.fillStyle = P.concord;
      ctx.fillText(ad.footnote || "AGGREGATE COUNTS", coreCx, sY + 28 * cs);
    } else if (ad && ad.chartType === "spectrum_7" && ad.rows && ad.rows.length > 0) {
      // 4. Compact 7-domain horizontal spectrum (3A: All 7 Sections)
      var spRows = ad.rows.slice(0, 7);
      var spX0 = coreCx - 82 * cs;
      var spBarX = coreCx - 16 * cs;
      var spBarW = 74 * cs;
      var spBarH = Math.max(3, Math.round(4 * cs));
      ctx.font = "700 " + Math.max(9, Math.round(10 * cs)) + "px Consolas, monospace";
      for (var si = 0; si < spRows.length; si++) {
        var sy = coreCy + (11 + si * 11.5) * cs;
        ctx.textAlign = "left";
        ctx.fillStyle = si === 0 ? P.concordBright : P.goldBright;
        ctx.fillText(spRows[si].label, spX0, sy);
        pxRect(ctx, spBarX, sy - spBarH * 0.5, spBarW, spBarH, P.steel);
        pxRect(ctx, spBarX, sy - spBarH * 0.5, Math.max(3 * cs, spBarW * spRows[si].frac), spBarH, si === 0 ? P.concordBright : P.gold);
        ctx.textAlign = "right";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(String(spRows[si].count), coreCx + 82 * cs, sy);
      }
      ctx.textAlign = "center";
    } else if (ad && ad.chartType === "paired_bars" && ad.rows && ad.rows.length > 0) {
      // 5. Dual-tone paired bars (4A: Record Opens in Gold vs Outbound Links in Concord)
      var pRows = ad.rows.slice(0, 3);
      var pTrackW = 154 * cs;
      var pBarH = Math.max(2.5, Math.round(3.5 * cs));
      for (var pi = 0; pi < pRows.length; pi++) {
        var py = coreCy + (15 + pi * 26) * cs;
        ctx.font = "700 " + Math.max(9.5, Math.round(11.5 * cs)) + "px Consolas, monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(pRows[pi].label, coreCx - pTrackW * 0.5, py);
        ctx.textAlign = "right";
        ctx.fillStyle = P.goldBright;
        ctx.fillText("R:" + pRows[pi].aVal + "  L:" + pRows[pi].bVal, coreCx + pTrackW * 0.5, py);
        pxRect(ctx, coreCx - pTrackW * 0.5, py + 6 * cs, pTrackW, pBarH, P.steel);
        pxRect(ctx, coreCx - pTrackW * 0.5, py + 6 * cs, Math.max(4 * cs, pTrackW * pRows[pi].aFrac), pBarH, P.goldBright);
        pxRect(ctx, coreCx - pTrackW * 0.5, py + 11 * cs, pTrackW, pBarH, P.steel);
        pxRect(ctx, coreCx - pTrackW * 0.5, py + 11 * cs, Math.max(4 * cs, pTrackW * pRows[pi].bFrac), pBarH, P.concordBright);
      }
      ctx.textAlign = "center";
    } else {
      // Baked real metric lines + proportional horizontal distribution bars inside core
      var hasBars = info.bars && info.bars.length > 0;
      var rowStep = hasBars ? 26 : 22;
      for (var dl = 0; dl < Math.min(3, info.detailLines.length); dl++) {
        var rowY = coreCy + (18 + dl * rowStep) * cs;
        ctx.fillStyle = dl === 0 ? P.concordBright : P.goldBright;
        ctx.font = "700 " + Math.max(10.5, Math.round(13 * cs)) + "px Consolas, monospace";
        ctx.fillText(info.detailLines[dl], coreCx, rowY);
        if (hasBars && info.bars[dl] > 0) {
          var trackW = 148 * cs;
          var barH = Math.max(2, Math.round(3.5 * cs));
          pxRect(ctx, coreCx - trackW * 0.5, rowY + 9 * cs, trackW, barH, P.steel);
          pxRect(ctx, coreCx - trackW * 0.5, rowY + 9 * cs, Math.max(6 * cs, trackW * info.bars[dl]), barH, dl === 0 ? P.concordBright : P.gold);
        }
      }
    }

    ctx.fillStyle = status && (status.synthetic || status.staging) ? P.emberBright : P.concord;
    ctx.font = "700 " + Math.max(10, Math.round(11.5 * cs)) + "px Consolas, monospace";
    ctx.fillText(info.sub, coreCx, coreCy + 98 * cs);

    var tDrawEnd = typeof performance !== "undefined" ? performance.now() : Date.now();
    var imgData = ctx.getImageData(0, 0, w, h);
    var tReadEnd = typeof performance !== "undefined" ? performance.now() : Date.now();
    var alloc = allocateMaterialCells(imgData.data, w, h, budget, 0x43415448 + viewIndex * 9973 + (mode === "portrait" ? 31 : 0), 48);
    var tAllocEnd = typeof performance !== "undefined" ? performance.now() : Date.now();

    return {
      viewIndex: viewIndex, configIndex: viewIndex, view: view, layout: layout, geometryMode: mode, info: info,
      width: w, height: h, size: w, budget: budget, canvas: canvas, imageData: imgData,
      occupiedPixels: alloc.requiredOccupiedPixels, requiredOccupiedPixels: alloc.requiredOccupiedPixels,
      cellSize: alloc.cellSize, gridW: alloc.gridW, gridH: alloc.gridH, gridDim: alloc.gridDim,
      activeCount: alloc.activeCount, requiredMaskBytes: alloc.requiredMaskBytes,
      cellCoords: alloc.cellCoords, cellGridXY: alloc.cellGridXY, cellPixelCounts: alloc.cellPixelCounts,
      targetsPos: alloc.targetsPos, targetsCol: alloc.targetsCol,
      bakeMs: tAllocEnd - t0,
      bakeBreakdown: { drawMs: tDrawEnd - t0, readbackMs: tReadEnd - tDrawEnd, allocMs: tAllocEnd - tReadEnd }
    };
  }

  /**
   * Deterministic Procedural Terminal Cathedral Geometry Grammar.
   * Produces 100,000+ coherent, monumental, symmetrical Cathedral fragments from a single 32-bit seed.
   * Zero external assets, zero storage, zero fingerprinting.
   */
  function generateCathedralGrammar(seed) {
    var s = (Number(seed) >>> 0) || 0xCA74ED41;
    var rand = createPrng(s);
    function pick(arr) { return arr[Math.floor(rand() * arr.length)]; }

    var order = pick([8, 10, 12, 16, 18, 24]);
    var phaseHalf = rand() < 0.5 ? 0 : (Math.PI / order);

    // Valid Schlafli star steps {order / step} guaranteed to weave symmetrical cathedral rose webs
    var starStepMap = {
      8:  [3],
      10: [3],
      12: [5],
      16: [5, 7],
      18: [5, 7],
      24: [5, 7, 11]
    };
    var starStep = pick(starStepMap[order] || [3]);
    var dualStar = rand() < 0.55;
    var ringCount = rand() < 0.5 ? 3 : 4;
    var archStyle = pick(["pointed_gothic", "rose_petals", "buttress_truss", "cathedral_circuit"]);
    var polyMode = pick(["single", "counter_rotated_dual", "nested_triple", "circuit_oct"]);
    var axisStyle = pick(["vertical_spine", "orthogonal_cross", "compass_octant"]);
    var paletteTheme = pick(["concord_gold", "sovereign_gold", "ember_sanctuary", "astral_concord"]);
    var coreMotif = pick(["rose_filaments", "concentric_iris", "poly_aperture", "harmonic_lattice"]);
    var vernierMult = pick([4, 6, 8]);
    var crownNodeStyle = pick(["pylon_diamond", "twin_spire", "ember_beacon"]);
    var coreSubtitle = pick(["ENGAGING LOCAL LAYER", "REDUCING TO LOCAL LAYER", "LOCAL ENVELOPE EXCEEDED"]);

    // Harmonious concentric radii (all strictly inside 0.484 outer halo, never clipping)
    var rHalo = 0.484;
    var rOuterRing = 0.436 + rand() * 0.014;
    var rMidRing = 0.354 + rand() * 0.026;
    var rInnerRing = 0.278 + rand() * 0.026;
    var rCore = 0.204 + rand() * 0.014;

    return {
      seed: s,
      order: order,
      phase: -Math.PI * 0.5 + phaseHalf,
      starStep: starStep,
      dualStar: dualStar,
      ringCount: ringCount,
      archStyle: archStyle,
      polyMode: polyMode,
      axisStyle: axisStyle,
      paletteTheme: paletteTheme,
      coreMotif: coreMotif,
      vernierTicks: Math.min(144, order * vernierMult),
      crownNodeStyle: crownNodeStyle,
      coreSubtitle: coreSubtitle,
      radii: { halo: rHalo, outer: rOuterRing, mid: rMidRing, inner: rInnerRing, core: rCore }
    };
  }

  /**
   * Bakes a procedurally generated "True Terminal Cathedral Glimpse" precursor state:
   * A monumental, symmetrical, higher-order sacred-machine structure rendered in the exact
   * same cell-owned RGB Digital Matter language before simplifying into the human Ledger astrolabe.
   */
  function bakeTrueCathedralGlimpse(baseResolution, maxParticles, geometryMode, seed, options) {
    var t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    var Geo = getGeo();
    var P = Geo.PALETTE;
    var mode = geometryMode || "desktop";
    var opts = options || {};
    var useAlbumOne = opts.paletteMode === "album_one";
    var g = generateCathedralGrammar(seed);

    // Entrance-only Album One Cathedral Gate palette (warm cathedral gold / amber / brass +
    // deep electric / royal blue on pure obsidian void, minimal white highlights).
    // Channel transitions and settled Ledger UI keep the established Geo.PALETTE unchanged.
    var A1 = {
      goldBright: "#F5CA68",
      goldWarm: "#E0A43B",
      amberBrass: "#C67C24",
      royalBlue: "#2563EB",
      electricBlue: "#3B82F6",
      cobaltDeep: "#1D4ED8",
      sapphireGlow: "#60A5FA"
    };

    var theme = useAlbumOne
      ? (g.paletteTheme === "sovereign_gold"
          ? { primary: A1.goldBright, secondary: A1.electricBlue, rib: A1.amberBrass, accent: A1.sapphireGlow, trace: A1.cobaltDeep, spireRib: A1.royalBlue, spireHi: A1.goldBright }
          : g.paletteTheme === "ember_sanctuary"
          ? { primary: A1.goldWarm, secondary: A1.royalBlue, rib: A1.amberBrass, accent: A1.goldBright, trace: A1.electricBlue, spireRib: A1.amberBrass, spireHi: A1.goldBright }
          : g.paletteTheme === "astral_concord"
          ? { primary: A1.electricBlue, secondary: A1.goldBright, rib: A1.cobaltDeep, accent: A1.goldWarm, trace: A1.sapphireGlow, spireRib: A1.royalBlue, spireHi: A1.sapphireGlow }
          : { primary: A1.goldBright, secondary: A1.royalBlue, rib: A1.goldWarm, accent: A1.electricBlue, trace: A1.cobaltDeep, spireRib: A1.royalBlue, spireHi: A1.goldBright })
      : (g.paletteTheme === "sovereign_gold"
          ? { primary: P.goldBright, secondary: P.concordBright, rib: P.gold, accent: P.emberBright, trace: P.steelLight, spireRib: P.concord, spireHi: "#FFFFFF" }
          : g.paletteTheme === "ember_sanctuary"
          ? { primary: P.emberBright, secondary: P.goldBright, rib: P.concord, accent: P.concordBright, trace: P.steelLight, spireRib: P.concord, spireHi: "#FFFFFF" }
          : g.paletteTheme === "astral_concord"
          ? { primary: P.concordBright, secondary: P.concord, rib: P.goldDim, accent: P.goldBright, trace: P.steelLight, spireRib: P.concord, spireHi: "#FFFFFF" }
          : { primary: P.concordBright, secondary: P.goldBright, rib: P.gold, accent: P.emberBright, trace: P.steelLight, spireRib: P.concord, spireHi: "#FFFFFF" });

    var baseRes = Math.max(512, Math.min(1024, Math.round(baseResolution || 768)));
    var w = (baseRes & ~1) || 768;
    var h = w;
    var budget = Math.max(500, Math.min(24000, Math.round(maxParticles || 16000)));
    var sc = w / 768;

    var canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);

    var fine = Math.max(2, Math.round(2.0 * sc));
    var med = Math.max(3, Math.round(3.0 * sc));
    var heavy = Math.max(4, Math.round(4.4 * sc));
    var cx = w * 0.5, cy = h * 0.5;
    var rHalo = w * g.radii.halo;
    var rOuter = w * g.radii.outer;
    var rMid = w * g.radii.mid;
    var rInner = w * g.radii.inner;
    var rCore = w * g.radii.core;
    var N = g.order;
    var ph = g.phase;

    // Helper: double-pass luminous architectural line (wider bevel rib + crisp bright ridge)
    function drawLuminousRib(x0, y0, x1, y1, ribThick, hiThick, ribCol, hiCol) {
      drawPixelLine(ctx, x0, y0, x1, y1, ribThick, ribCol, false);
      drawPixelLine(ctx, x0, y0, x1, y1, hiThick, hiCol, false);
    }

    // 1. Monumental Cathedral Light-Spire Axis Architecture (crisp bright beams, zero muddy fills)
    drawLuminousRib(ctx, cx, h * 0.012, cx, cy - rCore - 4 * sc, med, fine, theme.spireRib, theme.spireHi);
    drawLuminousRib(ctx, cx, cy + rCore + 4 * sc, cx, h * 0.988, med, fine, theme.spireRib, theme.spireHi);
    if (g.axisStyle === "orthogonal_cross" || g.axisStyle === "compass_octant") {
      drawLuminousRib(ctx, w * 0.012, cy, cx - rCore - 4 * sc, cy, med, fine, theme.spireRib, theme.secondary);
      drawLuminousRib(ctx, cx + rCore + 4 * sc, cy, w * 0.988, cy, med, fine, theme.spireRib, theme.secondary);
    }
    if (g.axisStyle === "compass_octant") {
      for (var d4 = 0; d4 < 4; d4++) {
        var da = Math.PI * 0.25 + d4 * (Math.PI * 0.5);
        drawPixelLine(ctx, cx + Math.cos(da) * (rCore + 6 * sc), cy + Math.sin(da) * (rCore + 6 * sc),
          cx + Math.cos(da) * rHalo, cy + Math.sin(da) * rHalo, fine, P.gold, true);
      }
    }

    var hiSpec = useAlbumOne ? A1.goldBright : "#FFFFFF";
    var hiBlue = useAlbumOne ? A1.sapphireGlow : P.concord;

    // 2. Layered Concentric Sovereign Rings (double-contoured high-contrast luminous crowns)
    drawPixelArc(ctx, cx, cy, rHalo, 0, Math.PI * 2, heavy, theme.secondary, 0);
    drawPixelArc(ctx, cx, cy, rHalo - 5 * sc, 0, Math.PI * 2, fine, hiSpec, 6);
    drawPixelArc(ctx, cx, cy, rOuter, 0, Math.PI * 2, heavy, theme.primary, 0);
    drawPixelArc(ctx, cx, cy, rOuter - 5 * sc, 0, Math.PI * 2, fine, theme.rib, 0);
    drawPixelArc(ctx, cx, cy, rMid, 0, Math.PI * 2, med, theme.secondary, 0);
    drawPixelArc(ctx, cx, cy, rInner, 0, Math.PI * 2, med, theme.accent, 0);
    if (g.ringCount === 4) {
      var rMidInner = (rMid + rInner) * 0.5;
      drawPixelArc(ctx, cx, cy, rMidInner, 0, Math.PI * 2, fine, theme.primary, 8);
    }

    var ticks = Math.min(96, g.vernierTicks);
    var majorMod = Math.max(4, Math.round(ticks / N));
    for (var t = 0; t < ticks; t++) {
      var ta = ph + (t / ticks) * Math.PI * 2;
      var isMajor = (t % majorMod === 0);
      var isHalf = (t % Math.max(2, Math.floor(majorMod / 2)) === 0);
      var tLen = (isMajor ? 20 : (isHalf ? 11 : 6)) * sc;
      drawPixelLine(
        ctx,
        cx + Math.cos(ta) * (rHalo - 2 * sc), cy + Math.sin(ta) * (rHalo - 2 * sc),
        cx + Math.cos(ta) * (rHalo - 2 * sc - tLen), cy + Math.sin(ta) * (rHalo - 2 * sc - tLen),
        isMajor ? med : fine,
        isMajor ? hiSpec : (isHalf ? theme.secondary : theme.trace),
        false
      );
    }

    // 3. High-Contrast Sacred Star Polygon {N / starStep} Rose-Window Chord Lattice
    for (var sv = 0; sv < N; sv++) {
      var sa0 = ph + (sv / N) * Math.PI * 2;
      var sa1 = ph + (((sv + g.starStep) % N) / N) * Math.PI * 2;
      var sx0 = cx + Math.cos(sa0) * rOuter, sy0 = cy + Math.sin(sa0) * rOuter;
      var sx1 = cx + Math.cos(sa1) * rOuter, sy1 = cy + Math.sin(sa1) * rOuter;
      drawPixelLine(ctx, sx0, sy0, sx1, sy1, fine, (sv % 2 === 0) ? theme.secondary : theme.primary, false);
      if (g.dualStar) {
        var sb1 = ph + (((sv + Math.max(2, g.starStep - 1)) % N) / N) * Math.PI * 2;
        drawPixelLine(
          ctx,
          cx + Math.cos(sa0) * rMid, cy + Math.sin(sa0) * rMid,
          cx + Math.cos(sb1) * rMid, cy + Math.sin(sb1) * rMid,
          fine, (sv % 2 === 0) ? theme.rib : hiBlue, true
        );
      }
    }

    // 4. Interlocking Nested Polygons (razor-sharp sacred machine framing)
    var polySides = N >= 16 ? Math.floor(N / 2) : N;
    var polyLayers = g.polyMode === "nested_triple" ? 3 : (g.polyMode === "single" ? 1 : 2);
    for (var pl = 0; pl < polyLayers; pl++) {
      var pOff = ph + (pl % 2 === 1 ? (Math.PI / polySides) : 0);
      var rPoly = pl === 0 ? rMid : (pl === 1 ? (rMid - 12 * sc) : rInner);
      var pCol = pl === 0 ? theme.secondary : (pl === 1 ? hiSpec : theme.accent);
      for (var pv = 0; pv < polySides; pv++) {
        var pa0 = pOff + (pv / polySides) * Math.PI * 2;
        var pa1 = pOff + ((pv + 1) / polySides) * Math.PI * 2;
        drawPixelLine(
          ctx,
          cx + Math.cos(pa0) * rPoly, cy + Math.sin(pa0) * rPoly,
          cx + Math.cos(pa1) * rPoly, cy + Math.sin(pa1) * rPoly,
          pl === 0 ? med : fine, pCol, false
        );
      }
    }

    // 5. Monumental Radial Nave Ribs + Double-Pass Gothic Arches / Rose Petals / Buttresses / Machine Circuitry
    var bayStep = (Math.PI * 2) / N;
    for (var b = 0; b < N; b++) {
      var ba = ph + b * bayStep;
      var isAlt = (b % 2 === 0);
      // Primary structural nave rib with bright ridge
      drawLuminousRib(
        ctx,
        cx + Math.cos(ba) * (rCore + 4 * sc), cy + Math.sin(ba) * (rCore + 4 * sc),
        cx + Math.cos(ba) * (isAlt ? rHalo : rOuter), cy + Math.sin(ba) * (isAlt ? rHalo : rOuter),
        isAlt ? med : fine, fine,
        isAlt ? theme.trace : theme.rib,
        isAlt ? theme.primary : theme.secondary
      );

      if (g.archStyle === "pointed_gothic") {
        var aL = ba - bayStep * 0.42, aR = ba + bayStep * 0.42;
        var tipX = cx + Math.cos(ba) * rOuter, tipY = cy + Math.sin(ba) * rOuter;
        drawLuminousRib(ctx, cx + Math.cos(aL) * rInner, cy + Math.sin(aL) * rInner, tipX, tipY, med, fine, theme.rib, hiSpec);
        drawLuminousRib(ctx, cx + Math.cos(aR) * rInner, cy + Math.sin(aR) * rInner, tipX, tipY, med, fine, theme.rib, hiSpec);
      } else if (g.archStyle === "rose_petals") {
        var petalCx = cx + Math.cos(ba) * ((rInner + rMid) * 0.52);
        var petalCy = cy + Math.sin(ba) * ((rInner + rMid) * 0.52);
        var petalR = Math.max(14 * sc, rMid * Math.sin(bayStep * 0.46));
        drawPixelArc(ctx, petalCx, petalCy, petalR, ba - Math.PI * 0.65, ba + Math.PI * 0.65, med, isAlt ? theme.primary : theme.secondary, 0);
        drawPixelArc(ctx, petalCx, petalCy, Math.max(6 * sc, petalR - 5 * sc), ba - Math.PI * 0.55, ba + Math.PI * 0.55, fine, hiSpec, 0);
      } else if (g.archStyle === "buttress_truss") {
        var bNext = ba + bayStep;
        drawLuminousRib(ctx, cx + Math.cos(ba) * rInner, cy + Math.sin(ba) * rInner,
          cx + Math.cos(bNext) * rMid, cy + Math.sin(bNext) * rMid, med, fine, theme.rib, theme.secondary);
        drawPixelLine(ctx, cx + Math.cos(bNext) * rInner, cy + Math.sin(bNext) * rInner,
          cx + Math.cos(ba) * rMid, cy + Math.sin(ba) * rMid, fine, theme.primary, false);
      } else {
        // cathedral_circuit: crisp stepped radial machine traces + luminous golden/white junction vias
        var rStep1 = rInner + (rMid - rInner) * 0.48;
        var aShift = ba + bayStep * 0.28;
        drawLuminousRib(ctx, cx + Math.cos(ba) * rInner, cy + Math.sin(ba) * rInner,
          cx + Math.cos(ba) * rStep1, cy + Math.sin(ba) * rStep1, med, fine, P.concord, "#FFFFFF");
        drawPixelArc(ctx, cx, cy, rStep1, ba, aShift, med, theme.secondary, 0);
        drawLuminousRib(ctx, cx + Math.cos(aShift) * rStep1, cy + Math.sin(aShift) * rStep1,
          cx + Math.cos(aShift) * rOuter, cy + Math.sin(aShift) * rOuter, med, fine, P.concord, theme.primary);
        var jx = cx + Math.cos(aShift) * rStep1, jy = cy + Math.sin(aShift) * rStep1;
        pxRect(ctx, jx - med * 1.4, jy - med * 1.4, med * 2.8, med * 2.8, theme.accent);
        pxRect(ctx, jx - fine * 0.5, jy - fine * 0.5, fine, fine, "#FFFFFF");
      }

      // Monumental outer crown finials & luminous socketed jewel nodes
      var ndR = g.crownNodeStyle === "twin_spire" ? (rOuter + 6 * sc) : (rOuter + 2 * sc);
      var ndX = cx + Math.cos(ba) * ndR, ndY = cy + Math.sin(ba) * ndR;
      var ndCol = isAlt ? theme.primary : theme.accent;
      pxRect(ctx, ndX - med * 1.7, ndY - med * 1.7, med * 3.4, med * 3.4, ndCol);
      pxRect(ctx, ndX - fine * 0.7, ndY - fine * 0.7, fine * 1.4, fine * 1.4, "#FFFFFF");
      if (g.crownNodeStyle === "twin_spire" && isAlt) {
        drawLuminousRib(ctx, ndX, ndY, cx + Math.cos(ba) * rHalo, cy + Math.sin(ba) * rHalo, med, fine, theme.secondary, "#FFFFFF");
      }
    }

    // 6. Open-Lattice Sanctuary Core (ZERO wasted opaque dark fill -> 100% of particles stay razor-sharp!)
    drawPixelArc(ctx, cx, cy, rCore, 0, Math.PI * 2, heavy, "#FFFFFF", 0);
    drawPixelArc(ctx, cx, cy, rCore - 4 * sc, 0, Math.PI * 2, med, theme.primary, 0);
    drawPixelArc(ctx, cx, cy, rCore - 10 * sc, 0, Math.PI * 2, med, theme.secondary, 0);
    drawPixelArc(ctx, cx, cy, rCore - 16 * sc, 0, Math.PI * 2, fine, theme.accent, 6);

    if (g.coreMotif === "rose_filaments" || g.coreMotif === "harmonic_lattice") {
      var coreSpokes = Math.min(24, N);
      for (var ir = 0; ir < coreSpokes; ir++) {
        var ia = ph + (ir / coreSpokes) * Math.PI * 2;
        drawPixelLine(
          ctx,
          cx + Math.cos(ia) * (rCore - 18 * sc), cy + Math.sin(ia) * (rCore - 18 * sc),
          cx + Math.cos(ia) * (rCore - 38 * sc), cy + Math.sin(ia) * (rCore - 38 * sc),
          fine, ir % 2 === 0 ? "#FFFFFF" : theme.secondary, false
        );
      }
    } else if (g.coreMotif === "poly_aperture") {
      var apSides = Math.min(12, Math.max(6, Math.floor(N / 2)));
      var apR = rCore - 20 * sc;
      for (var ap = 0; ap < apSides; ap++) {
        var aa0 = ph + (ap / apSides) * Math.PI * 2;
        var aa1 = ph + ((ap + 1) / apSides) * Math.PI * 2;
        drawPixelLine(ctx, cx + Math.cos(aa0) * apR, cy + Math.sin(aa0) * apR,
          cx + Math.cos(aa1) * apR, cy + Math.sin(aa1) * apR, med, theme.secondary, false);
      }
    } else {
      for (var qi = 0; qi < 4; qi++) {
        var qa0 = ph + qi * (Math.PI * 0.5) + 0.16;
        var qa1 = ph + (qi + 1) * (Math.PI * 0.5) - 0.16;
        drawPixelArc(ctx, cx, cy, rCore - 24 * sc, qa0, qa1, med, "#FFFFFF", 0);
      }
    }

    // Pure geometric sanctuary core: ZERO central text during procedural Cathedral manifestations
    var tDrawEnd = typeof performance !== "undefined" ? performance.now() : Date.now();
    var imgData = ctx.getImageData(0, 0, w, h);
    var tReadEnd = typeof performance !== "undefined" ? performance.now() : Date.now();
    var alloc = allocateMaterialCells(imgData.data, w, h, budget, (0xCA74ED41 ^ g.seed) >>> 0, 48);
    var tAllocEnd = typeof performance !== "undefined" ? performance.now() : Date.now();

    var glimpseView = { id: "glimpse", index: -1, code: "NATIVE", title: "", shortTitle: "", accent: theme.primary };
    return {
      isGlimpse: true,
      glimpseSeed: g.seed,
      glimpseGrammar: g,
      viewIndex: -1, configIndex: -1, view: glimpseView,
      layout: { mode: mode, view: glimpseView, aspectRatio: 1.0, core: { cx: 0.5, cy: 0.5, r: g.radii.core }, controls: [] },
      geometryMode: mode,
      info: { code: "NATIVE", title: "", shortTitle: "", primary: "", contextLine: "", sub: "", detailLines: [], bars: [] },
      width: w, height: h, size: w, budget: budget, canvas: canvas, imageData: imgData,
      occupiedPixels: alloc.requiredOccupiedPixels, requiredOccupiedPixels: alloc.requiredOccupiedPixels,
      cellSize: alloc.cellSize, gridW: alloc.gridW, gridH: alloc.gridH, gridDim: alloc.gridDim,
      activeCount: alloc.activeCount, requiredMaskBytes: alloc.requiredMaskBytes,
      cellCoords: alloc.cellCoords, cellGridXY: alloc.cellGridXY, cellPixelCounts: alloc.cellPixelCounts,
      targetsPos: alloc.targetsPos, targetsCol: alloc.targetsCol,
      bakeMs: tAllocEnd - t0,
      bakeBreakdown: { drawMs: tDrawEnd - t0, readbackMs: tReadEnd - tDrawEnd, allocMs: tAllocEnd - tReadEnd }
    };
  }

  root.DigitalMatterLedgerBakerV7 = {
    allocateMaterialCells: allocateMaterialCells,
    createConcordStartupState: createConcordStartupState,
    createCrtEmergenceStartupState: createCrtEmergenceStartupState,
    formatCompactRowValue: formatCompactRowValue,
    formatCompactPrimary: formatCompactPrimary,
    extractCoreInfo: extractCoreInfo,
    bakeLedgerView: bakeLedgerView,
    generateCathedralGrammar: generateCathedralGrammar,
    bakeTrueCathedralGlimpse: bakeTrueCathedralGlimpse
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
