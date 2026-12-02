/**
 * The Terminal Cathedral: Public Observation Ledger V7
 * Adaptive Physical Geometry Engine (Built directly on Approved V5 Geometry Architecture)
 *
 * Maps the 8 canonical Public Observation Ledger channels + Channel Index onto:
 *   - Desktop Radial Astrolabe (approved V5 circular Cathedral geometry)
 *   - Smartphone Portrait (compact upper core + large beveled lower control deck)
 *   - Smartphone Landscape (central core flanked by horizontal mechanical wings)
 *
 * Exact geometry-matched hit testing (`hitTestLayout`) ensures decorative material NEVER navigates.
 */
(function (root) {
  "use strict";

  var DEG = Math.PI / 180;

  var PALETTE = {
    black: "#080D12",
    steel: "#243746",
    steelDeep: "#0D161E",
    steelLight: "#3F5B72",
    concord: "#83B8D7",
    concordBright: "#E4F4FF",
    gold: "#C5A267",
    goldDim: "#6E5835",
    goldBright: "#F8E7BE",
    ember: "#C87832",
    emberBright: "#F5B36E"
  };

  // Canonical 9 Ledger channels (01 Activity Over Time default + 09 Cathedral Breach activated!) + auxiliary All Topics view
  var CHANNEL_VIEWS = [
    { id: "history", index: 0, code: "01", title: "ACTIVITY OVER TIME", shortTitle: "TIMELINE", accent: PALETTE.emberBright },
    { id: "core", index: 1, code: "02", title: "WEBSITE ACTIVITY", shortTitle: "ACTIVITY", accent: PALETTE.concordBright },
    { id: "sections", index: 2, code: "03", title: "EXPLORE THE WEBSITE", shortTitle: "EXPLORE", accent: PALETTE.goldBright },
    { id: "projects", index: 3, code: "04", title: "PROJECTS & RECORDS", shortTitle: "PROJECTS", accent: PALETTE.goldBright },
    { id: "content", index: 4, code: "05", title: "MUSIC & EXPERIENCES", shortTitle: "MUSIC", fullTitle: "Music & Interactive Experiences", accent: PALETTE.concordBright },
    { id: "creator", index: 5, code: "06", title: "CREATOR LINKS", shortTitle: "CREATOR", accent: PALETTE.emberBright },
    { id: "discovery", index: 6, code: "07", title: "HOW PEOPLE FOUND US", shortTitle: "FOUND US", accent: PALETTE.concordBright },
    { id: "docs", index: 7, code: "08", title: "HOW THIS WORKS", shortTitle: "HOW IT WORKS", accent: PALETTE.goldBright },
    { id: "breach", index: 8, code: "09", title: "CATHEDRAL BREACH", shortTitle: "BREACH", accent: PALETTE.emberBright },
    { id: "index", index: 9, code: "TOPICS", title: "ALL TOPICS", shortTitle: "ALL TOPICS", auxiliary: true, accent: PALETTE.concordBright }
  ];

  function getControlsForView(viewIndex) {
    if (viewIndex === 0) {
      // 01 ACTIVITY OVER TIME: spacious 4-arc V5 primary layout (+ left/right equatorial scale controls)
      return [
        { id: "nav-activity", lines: ["WEBSITE", "ACTIVITY"], ariaLabel: "Open 02 Website Activity", action: "channel", targetView: 1, accent: PALETTE.concordBright },
        { id: "nav-records", lines: ["PROJECTS", "& RECORDS"], ariaLabel: "Open 04 Projects & Records", action: "channel", targetView: 3, accent: PALETTE.goldBright },
        { id: "nav-index", lines: ["ALL", "TOPICS"], ariaLabel: "Open All Topics auxiliary view", action: "channel", targetView: 9, accent: PALETTE.concordBright },
        { id: "exit-surface", lines: ["RETURN", "TO SITE"], ariaLabel: "Disconnect and return to ordinary website", action: "exit", accent: PALETTE.goldBright, isExit: true }
      ];
    }
    if (viewIndex === 9) {
      // ALL TOPICS (9 assembled sectors out of 10 -> 1 final unassembled fictional sector preserved intact!)
      return [
        { id: "ch-core", lines: ["02", "ACTIVITY"], ariaLabel: "Open 02 Website Activity", action: "channel", targetView: 1, accent: PALETTE.concordBright },
        { id: "ch-sections", lines: ["03", "EXPLORE"], ariaLabel: "Open 03 Explore the Website", action: "channel", targetView: 2, accent: PALETTE.goldBright },
        { id: "ch-projects", lines: ["04", "PROJECTS"], ariaLabel: "Open 04 Projects & Records", action: "channel", targetView: 3, accent: PALETTE.goldBright },
        { id: "ch-content", lines: ["05", "MUSIC"], ariaLabel: "Open 05 Music & Interactive Experiences", action: "channel", targetView: 4, accent: PALETTE.concordBright },
        { id: "ch-creator", lines: ["06", "CREATOR"], ariaLabel: "Open 06 Creator Links", action: "channel", targetView: 5, accent: PALETTE.emberBright },
        { id: "ch-discovery", lines: ["07", "FOUND US"], ariaLabel: "Open 07 How People Found Us", action: "channel", targetView: 6, accent: PALETTE.concordBright },
        { id: "ch-docs", lines: ["08", "HOW IT WORKS"], ariaLabel: "Open 08 How This Works", action: "channel", targetView: 7, accent: PALETTE.goldBright },
        { id: "ch-breach", lines: ["09", "BREACH"], ariaLabel: "Open 09 Cathedral Breach", action: "channel", targetView: 8, accent: PALETTE.emberBright },
        { id: "exit-surface", lines: ["RETURN", "TO SITE"], ariaLabel: "Disconnect and return to ordinary website", action: "exit", accent: PALETTE.goldBright, isExit: true }
      ];
    }
    if (viewIndex === 7) {
      // 08 HOW THIS WORKS: grounded links + Timeline / Return
      return [
        { id: "link-breach", lines: ["BREACH", "TOOL"], ariaLabel: "Open related utility DAJ Cathedral Breach Tool", action: "href", href: "../../archive-probe/", accent: PALETTE.emberBright },
        { id: "link-privacy", lines: ["PRIVACY", "NOTICE"], ariaLabel: "Open Privacy and Storage notice", action: "href", href: "../../privacy/", accent: PALETTE.goldBright },
        { id: "return-core", lines: ["01", "TIMELINE"], ariaLabel: "Return to 01 Activity Over Time", action: "channel", targetView: 0, accent: PALETTE.emberBright },
        { id: "exit-surface", lines: ["RETURN", "TO SITE"], ariaLabel: "Disconnect and return to ordinary website", action: "exit", accent: PALETTE.goldBright, isExit: true }
      ];
    }
    // Contextual data topics (02..07 & 09): Previous / Next Topic + 01 Timeline + Return to Site
    var prevIdx = viewIndex === 1 ? 8 : viewIndex - 1;
    var nextIdx = viewIndex === 8 ? 1 : viewIndex + 1;
    return [
      { id: "nav-prev", lines: ["PREV", CHANNEL_VIEWS[prevIdx].shortTitle], ariaLabel: "Previous topic: " + CHANNEL_VIEWS[prevIdx].title, action: "channel", targetView: prevIdx, accent: PALETTE.goldBright },
      { id: "nav-next", lines: ["NEXT", CHANNEL_VIEWS[nextIdx].shortTitle], ariaLabel: "Next topic: " + CHANNEL_VIEWS[nextIdx].title, action: "channel", targetView: nextIdx, accent: PALETTE.emberBright },
      { id: "return-core", lines: ["01", "TIMELINE"], ariaLabel: "Return to 01 Activity Over Time", action: "channel", targetView: 0, accent: PALETTE.emberBright },
      { id: "exit-surface", lines: ["RETURN", "TO SITE"], ariaLabel: "Disconnect and return to ordinary website", action: "exit", accent: PALETTE.goldBright, isExit: true }
    ];
  }

  function selectGeometryMode(width, height, override) {
    if (override === "desktop" || override === "portrait" || override === "landscape") return override;
    var w = Math.max(240, Number(width) || 1024);
    var h = Math.max(240, Number(height) || 800);
    var aspect = w / h;
    if (aspect < 0.82 || (w <= 560 && h >= w)) return "portrait";
    if (aspect > 1.38 && h <= 540) return "landscape";
    return "desktop";
  }

  var TIMELINE_RESOLUTION_ORDER = ["auto", "hours", "days", "weeks", "months"];

  function buildPhysicalLayout(viewIndex, geometryMode, cssWidth, cssHeight, activeResolution, detailMeta) {
    var view = CHANNEL_VIEWS[viewIndex] || CHANNEL_VIEWS[0];
    var mode = selectGeometryMode(cssWidth, cssHeight, geometryMode);
    var ctrls = getControlsForView(viewIndex);
    var placed = [];
    var isCompactTouch = (mode === "portrait" || mode === "landscape");
    var isHistoryView = (view.id === "history");
    var dMeta = detailMeta && typeof detailMeta === "object" ? detailMeta : null;

    // Mathematically circular 1:1 Cathedral radial astrolabe across ALL viewports (desktop, portrait, landscape)!
    var coreCy = 0.5;
    var coreR = isCompactTouch ? 0.240 : 0.242;

    if (ctrls.length >= 8) {
      // 10-sector Cathedral ring: 9 assembled sectors (02..09 + Return) with 1 final intentionally unassembled sector!
      var stepDeg = 36;
      var baseDeg = -162;
      var rMin8 = isCompactTouch ? 0.270 : 0.274;
      var rMax8 = isCompactTouch ? 0.454 : 0.442;
      var rMid8 = (rMin8 + rMax8) * 0.5;
      for (var k = 0; k < ctrls.length; k++) {
        var a0 = baseDeg + k * stepDeg + 3;
        var a1 = baseDeg + (k + 1) * stepDeg - 3;
        var aMid = ((a0 + a1) * 0.5) * DEG;
        placed.push(Object.assign({}, ctrls[k], {
          shape: "arc", coreCx: 0.5, coreCy: coreCy, rMin: rMin8, rMax: rMax8, aStartDeg: a0, aEndDeg: a1,
          cx: 0.5 + Math.cos(aMid) * rMid8, cy: coreCy + Math.sin(aMid) * rMid8
        }));
      }
    } else {
      // Approved V5 spacious 4-arc radial layout preserved on both desktop and mobile
      var rMin4 = isCompactTouch ? 0.264 : 0.268;
      var rMax4 = isCompactTouch ? 0.450 : 0.436;
      var slots = [
        { rMin: rMin4, rMax: rMax4, aStartDeg: -158, aEndDeg: -96 },
        { rMin: rMin4, rMax: rMax4, aStartDeg: -84, aEndDeg: -22 },
        { rMin: rMin4, rMax: rMax4, aStartDeg: 22, aEndDeg: 84 },
        { rMin: rMin4, rMax: rMax4, aStartDeg: 96, aEndDeg: 158 }
      ];
      for (var i = 0; i < ctrls.length; i++) {
        var s = slots[i % slots.length];
        var am = ((s.aStartDeg + s.aEndDeg) * 0.5) * DEG;
        var rm = (s.rMin + s.rMax) * 0.5;
        placed.push(Object.assign({}, ctrls[i], {
          shape: "arc", coreCx: 0.5, coreCy: coreCy, rMin: s.rMin, rMax: s.rMax, aStartDeg: s.aStartDeg, aEndDeg: s.aEndDeg,
          cx: 0.5 + Math.cos(am) * rm, cy: coreCy + Math.sin(am) * rm
        }));
      }
    }

    // Channel 01 (Activity Over Time): 2 mechanical radial arc controls in the left & right equatorial spaces!
    // Left radial control = previous scale/view; Right radial control = next scale/view.
    // Zero external buttons outside the circular instrument.
    var eqRMin = isCompactTouch ? 0.264 : 0.268;
    var eqRMax = isCompactTouch ? 0.450 : 0.436;
    var eqRMid = (eqRMin + eqRMax) * 0.5;
    var leftMidRad = 180 * DEG;
    var rightMidRad = 0;

    if (isHistoryView) {
      var orderList = (dMeta && Array.isArray(dMeta.ids) && dMeta.ids.length > 1) ? dMeta.ids : TIMELINE_RESOLUTION_ORDER;
      var curRes = activeResolution || "auto";
      var curIdx = orderList.indexOf(curRes);
      if (curIdx < 0) curIdx = 0;
      var prevRes = orderList[(curIdx - 1 + orderList.length) % orderList.length];
      var nextRes = orderList[(curIdx + 1) % orderList.length];

      placed.push({
        id: "res-prev",
        lines: ["< PREV", "SCALE"],
        ariaLabel: "Previous time view (" + prevRes + ")",
        action: "resolution_step",
        step: -1,
        targetResolution: prevRes,
        isResolutionControl: true,
        accent: PALETTE.concordBright,
        shape: "arc",
        coreCx: 0.5,
        coreCy: coreCy,
        rMin: eqRMin,
        rMax: eqRMax,
        aStartDeg: 164,
        aEndDeg: 196,
        cx: 0.5 + Math.cos(leftMidRad) * eqRMid,
        cy: coreCy + Math.sin(leftMidRad) * eqRMid
      });

      placed.push({
        id: "res-next",
        lines: ["NEXT >", "SCALE"],
        ariaLabel: "Next time view (" + nextRes + ")",
        action: "resolution_step",
        step: 1,
        targetResolution: nextRes,
        isResolutionControl: true,
        accent: PALETTE.concordBright,
        shape: "arc",
        coreCx: 0.5,
        coreCy: coreCy,
        rMin: eqRMin,
        rMax: eqRMax,
        aStartDeg: -16,
        aEndDeg: 16,
        cx: 0.5 + Math.cos(rightMidRad) * eqRMid,
        cy: coreCy + Math.sin(rightMidRad) * eqRMid
      });
    } else if (view.id !== "index" && dMeta && dMeta.count > 1) {
      // Channels 02..08: show left/right mechanical controls ONLY when multiple meaningful detail views are unlocked!
      var prevIdxD = (dMeta.index - 1 + dMeta.count) % dMeta.count;
      var nextIdxD = (dMeta.index + 1) % dMeta.count;

      placed.push({
        id: "detail-prev",
        lines: ["< PREV", "VIEW"],
        ariaLabel: "Previous detail view (" + (prevIdxD + 1) + " of " + dMeta.count + ")",
        action: "detail_step",
        step: -1,
        targetDetailIndex: prevIdxD,
        isDetailControl: true,
        accent: PALETTE.concordBright,
        shape: "arc",
        coreCx: 0.5,
        coreCy: coreCy,
        rMin: eqRMin,
        rMax: eqRMax,
        aStartDeg: 164,
        aEndDeg: 196,
        cx: 0.5 + Math.cos(leftMidRad) * eqRMid,
        cy: coreCy + Math.sin(leftMidRad) * eqRMid
      });

      placed.push({
        id: "detail-next",
        lines: ["NEXT >", "VIEW"],
        ariaLabel: "Next detail view (" + (nextIdxD + 1) + " of " + dMeta.count + ")",
        action: "detail_step",
        step: 1,
        targetDetailIndex: nextIdxD,
        isDetailControl: true,
        accent: PALETTE.concordBright,
        shape: "arc",
        coreCx: 0.5,
        coreCy: coreCy,
        rMin: eqRMin,
        rMax: eqRMax,
        aStartDeg: -16,
        aEndDeg: 16,
        cx: 0.5 + Math.cos(rightMidRad) * eqRMid,
        cy: coreCy + Math.sin(rightMidRad) * eqRMid
      });
    }

    return { mode: mode, view: view, aspectRatio: 1.0, core: { cx: 0.5, cy: coreCy, r: coreR }, controls: placed };
  }

  function normDeg(d) { var a = d % 360; if (a > 180) a -= 360; if (a <= -180) a += 360; return a; }

  function hitTestLayout(layout, nx, ny) {
    if (!layout || !layout.controls || nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
    for (var i = 0; i < layout.controls.length; i++) {
      var c = layout.controls[i];
      if (c.shape === "rect") {
        if (nx >= c.x && nx <= c.x + c.w && ny >= c.y && ny <= c.y + c.h) return c;
      } else if (c.shape === "arc") {
        var dx = nx - c.coreCx, dy = ny - c.coreCy, r = Math.sqrt(dx * dx + dy * dy);
        if (r >= c.rMin && r <= c.rMax) {
          var deg = Math.atan2(dy, dx) / DEG, a0 = normDeg(c.aStartDeg), a1 = normDeg(c.aEndDeg);
          if (a0 <= a1 ? (deg >= a0 && deg <= a1) : (deg >= a0 || deg <= a1)) return c;
        }
      }
    }
    return null;
  }

  function getSemanticButtonGeometry(ctrl) {
    if (ctrl.shape === "rect") {
      return { leftPct: ctrl.x * 100, topPct: ctrl.y * 100, widthPct: ctrl.w * 100, heightPct: ctrl.h * 100, clipPath: "none" };
    }
    var pts = [], steps = 8, a0 = ctrl.aStartDeg * DEG, a1 = ctrl.aEndDeg * DEG;
    var minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (var i = 0; i <= steps; i++) {
      var a = a0 + (i / steps) * (a1 - a0);
      var ox = ctrl.coreCx + Math.cos(a) * ctrl.rMax, oy = ctrl.coreCy + Math.sin(a) * ctrl.rMax;
      pts.push([ox, oy]);
      if (ox < minX) minX = ox; if (ox > maxX) maxX = ox; if (oy < minY) minY = oy; if (oy > maxY) maxY = oy;
    }
    for (var j = steps; j >= 0; j--) {
      var b = a0 + (j / steps) * (a1 - a0);
      var ix = ctrl.coreCx + Math.cos(b) * ctrl.rMin, iy = ctrl.coreCy + Math.sin(b) * ctrl.rMin;
      pts.push([ix, iy]);
      if (ix < minX) minX = ix; if (ix > maxX) maxX = ix; if (iy < minY) minY = iy; if (iy > maxY) maxY = iy;
    }
    var w = Math.max(0.01, maxX - minX), h = Math.max(0.01, maxY - minY);
    var poly = pts.map(function (pt) {
      return (((pt[0] - minX) / w) * 100).toFixed(1) + "% " + (((pt[1] - minY) / h) * 100).toFixed(1) + "%";
    }).join(", ");
    return { leftPct: minX * 100, topPct: minY * 100, widthPct: w * 100, heightPct: h * 100, clipPath: "polygon(" + poly + ")" };
  }

  root.DigitalMatterLedgerGeoV7 = {
    PALETTE: PALETTE,
    CHANNEL_VIEWS: CHANNEL_VIEWS,
    TIMELINE_RESOLUTION_ORDER: TIMELINE_RESOLUTION_ORDER,
    selectGeometryMode: selectGeometryMode,
    buildPhysicalLayout: buildPhysicalLayout,
    hitTestLayout: hitTestLayout,
    getSemanticButtonGeometry: getSemanticButtonGeometry
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
