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
    var spread = Math.max(0.10, Math.min(0.45, Number(spreadRadius) || 0.22));
    var pos = new Float32Array(capacity * 2), vel = new Float32Array(capacity * 2), col = new Float32Array(capacity * 3);
    for (var i = 0; i < capacity; i++) {
      var u = rand(), v = rand(), x, y, vx, vy, r, g, b;
      if (i % 100 < 30) {
        var t = (u - 0.5) * 2.0, sign = t >= 0 ? 1 : -1;
        x = 0.5 + sign * (0.035 + Math.abs(t) * spread * 1.4);
        y = 0.5 + (v - 0.5) * 0.05;
        vx = sign * (0.28 + rand() * 0.36); vy = (v - 0.5) * 0.55;
        r = 0.62 + rand() * 0.28; g = 0.80 + rand() * 0.16; b = 0.92 + rand() * 0.08;
      } else {
        var a = u * Math.PI * 2, rad = 0.045 + Math.sqrt(v) * spread;
        x = 0.5 + Math.cos(a) * rad; y = 0.5 + Math.sin(a) * rad;
        var os = 0.26 + rand() * 0.42, ts = 0.18 + rand() * 0.26;
        vx = Math.cos(a) * os - Math.sin(a) * ts; vy = Math.sin(a) * os + Math.cos(a) * ts;
        var band = i % 3;
        r = band === 0 ? 0.84 : (band === 1 ? 0.54 : 0.82);
        g = band === 0 ? 0.66 : (band === 1 ? 0.76 : 0.48);
        b = band === 0 ? 0.40 : (band === 1 ? 0.88 : 0.24);
      }
      pos[i * 2] = Math.max(0.02, Math.min(0.98, x)); pos[i * 2 + 1] = Math.max(0.02, Math.min(0.98, y));
      vel[i * 2] = vx; vel[i * 2 + 1] = vy; col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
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
        code: "TOPICS", title: "ALL TOPICS", shortTitle: "ALL TOPICS", primary: "8 TOPICS",
        contextLine: "CHOOSE A SECTOR",
        sub: badge, detailLines: ["SELECT ANY TOPIC", "2 SECTORS UNASSEMBLED"], bars: [],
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
        sub: badge,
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
        : null;
      if (rows) {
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
    // Subtle dashed indicators for the 2 intentionally unassembled fictional sectors (left & right equator)
    // Whenever left/right radial controls are active (CH01 scales or unlocked CH02..08 detail views), those sectors host them!
    var hasEqControls = layout.controls.some(function (c) { return Boolean(c.isResolutionControl || c.isDetailControl); });
    if (!hasEqControls) {
      drawPixelArc(ctx, coreCx, coreCy, w * 0.354, -18 * DEG, 18 * DEG, fine, P.goldDim, 10);
      drawPixelArc(ctx, coreCx, coreCy, w * 0.354, 162 * DEG, 198 * DEG, fine, P.goldDim, 10);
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

  root.DigitalMatterLedgerBakerV7 = {
    allocateMaterialCells: allocateMaterialCells,
    createConcordStartupState: createConcordStartupState,
    createCrtEmergenceStartupState: createCrtEmergenceStartupState,
    formatCompactRowValue: formatCompactRowValue,
    formatCompactPrimary: formatCompactPrimary,
    extractCoreInfo: extractCoreInfo,
    bakeLedgerView: bakeLedgerView
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
