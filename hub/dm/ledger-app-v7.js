/**
 * The Terminal Cathedral: Public Observation Ledger V7
 * Pure-Black Immersive Digital Matter Instrument Controller
 *
 * Restores the actual approved V5 Digital Matter Engine (renderer-webgl2-v5.js,
 * renderer-canvas2d-v5.js, presets-v5.js, quality-v5.js, sensors-v5.js) and
 * connects it directly to the public Ledger data model (hub/ledger.js).
 *
 * - Exact Beyond Interpretation defaults (all 37 parameters preserved in presets-v5.js;
 *   creator tuning UI hidden from ordinary visitors).
 * - Pure-black full-viewport immersive instrument (no legacy headers/cards/footers).
 * - Mutually exclusive explicit readable text fallback (#v7-text-fallback).
 * - CRT emergence on entrance + dissolution -> CRT power-on return on exit / Escape.
 * - Zero new tracking, zero persistent storage, zero innerHTML injection.
 */
(function () {
  "use strict";

  var Presets = window.DigitalMatterPresetsV5;
  var Quality = window.DigitalMatterQualityV5;
  var Sensors = window.DigitalMatterSensorsV5;
  var Geo = window.DigitalMatterLedgerGeoV7;
  var Baker = window.DigitalMatterLedgerBakerV7;
  var Ledger = window.CathedralLedger;

  var stageEl = document.getElementById("v7-instrument-stage");
  var canvasHostEl = document.getElementById("v7-canvas-host");
  var canvasEl = document.getElementById("v7-canvas");
  var semanticNavEl = document.getElementById("v7-semantic-nav");
  var liveRegionEl = document.getElementById("v7-live-region");
  var textFallbackEl = document.getElementById("v7-text-fallback");
  var textDynamicEl = document.getElementById("v7-text-dynamic");
  var crtOverlayEl = document.getElementById("v7-crt-overlay");
  var crtBeamEl = document.getElementById("v7-crt-beam");

  var btnTextView = document.getElementById("v7-btn-text-view");
  var btnExitCorner = document.getElementById("v7-btn-exit");
  var btnSensors = document.getElementById("v7-btn-sensors");
  var btnReturnInstrument = document.getElementById("v7-btn-return-instrument");
  var btnTextExit = document.getElementById("v7-btn-text-exit");

  var reducedMotion = Boolean(
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  var enteredViaCrt = window.location.hash === "#crt-enter" || window.location.hash === "#breach-enter";
  var enteredFromBreachGame = window.location.hash === "#breach-enter";
  var currentView = 0; // 01 ACTIVITY OVER TIME (promoted default entry across all paths)
  var currentTimelineResolution = "auto";
  var currentDetailIndexByView = {};
  var currentLayout = null;
  var qualityCtrl = null;
  var diagOverlayEl = null;
  var diagModeEnabled = Boolean(window.location && /(?:^\?|&)diag=1(?:&|$)/.test(window.location.search || ""));
  var currentSummary = null;
  var currentStatus = { state: "loading", synthetic: false, message: "Reading published observation ledger." };
  var archivedLedgerRaw = null;
  var isStagingFixtureActive = false;
  var liveEndpointUrl = "";
  var livePollTimer = null;
  var liveBackoffMs = 8000;
  var lastDataFingerprint = "";
  var liveStats = { pollCount: 0, quietUpdateCount: 0, errorCount: 0, lastLatencyMs: null, lastUpdatedUtc: null };
  var renderer = null;
  var rendererKind = "none";
  var sensorCtrl = null;
  var isExiting = false;
  var isTextFallbackOpen = false;
  var isGlimpseActive = false;
  var isGlimpseConverged = false;
  var glimpseMode = "none"; // "none" | "entrance" | "channel"
  var glimpseToken = 0;
  var pendingTargetView = 0;
  var pendingOrigin = [0.5, 0.5];
  var glimpseTimer = null;
  var glimpseSafetyTimer = null;
  var GLIMPSE_HOLD_AFTER_CONVERGE_MS = 420;
  var GLIMPSE_ENTRANCE_MS = 1550; // Approved fleeting entrance duration (more unstable, incomplete convergence)
  var GLIMPSE_CHANNEL_MS = 250; // Snappy 250ms procedural manifestation on main channel transitions
  // Independently tunable manifestation presets (entrance vs main channel transitions)
  var MANIFESTATION_PRESETS = {
    entrance: {
      durationMs: GLIMPSE_ENTRANCE_MS,
      instability: 0.94,
      rgbSpread: 1.38,
      speedMultiplier: 1.50,
      holdAfterConvergeMs: GLIMPSE_HOLD_AFTER_CONVERGE_MS
    },
    channel: {
      durationMs: GLIMPSE_CHANNEL_MS,
      instability: 0.82,
      rgbSpread: 1.00,
      speedMultiplier: 3.10,
      holdAfterConvergeMs: 100
    }
  };
  var userDisabledMotion = false;
  var entranceGlimpseSeed = null;
  var lastGlimpseSeed = null;
  var glimpseSeedSeq = 0;
  var resizeTimer = null;
  var lastBakeKey = "";

  function generateFreshTransientSeed() {
    glimpseSeedSeq += 1;
    var s = (((Date.now() & 0xFFFFFFFF) ^ Math.floor(Math.random() * 0xFFFFFFFF) ^ Math.imul(glimpseSeedSeq, 2654435761)) >>> 0) || 0xCA74ED41;
    return s;
  }

  function resolveEntranceGlimpseSeed() {
    if (entranceGlimpseSeed !== null) return entranceGlimpseSeed;
    // Optional deterministic ?seed=<uint> for debugging & reproducibility (never stored or transmitted)
    if (window.location && window.location.search) {
      var sm = window.location.search.match(/(?:^\?|&)seed=(\d+)(?:&|$)/);
      if (sm && sm[1]) {
        var parsed = parseInt(sm[1], 10) >>> 0;
        if (parsed > 0) {
          entranceGlimpseSeed = parsed;
          return entranceGlimpseSeed;
        }
      }
    }
    entranceGlimpseSeed = generateFreshTransientSeed();
    return entranceGlimpseSeed;
  }

  function announce(msg) {
    if (!liveRegionEl || !msg) return;
    liveRegionEl.textContent = "";
    window.setTimeout(function () {
      liveRegionEl.textContent = msg;
    }, 20);
  }

  function computeStageDimensions() {
    var vw = Math.max(300, window.innerWidth || 1024);
    var vh = Math.max(300, window.innerHeight || 768);
    var mode = Geo.selectGeometryMode(vw, vh, "auto");
    // Strictly square 1:1 stage across desktop, portrait, and landscape -> mathematically circular everywhere!
    // Full-bleed on mobile (pad=0) with pure-black void canvas eliminates rectangular framing and maximizes viewport usage.
    var pad = mode === "desktop" ? 16 : 0;
    var side = Math.max(280, Math.round(Math.min(vw - pad, vh - pad, 1024)));
    return { vw: vw, vh: vh, mode: mode, cssW: side, cssH: side };
  }

  function applyCanvasSize(dims) {
    if (!canvasHostEl || !canvasEl) return;
    canvasHostEl.style.width = dims.cssW + "px";
    canvasHostEl.style.height = dims.cssH + "px";
    var maxDpr = qualityCtrl ? (qualityCtrl.getProfile().maxDpr || 2.0) : 2.0;
    var dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
    var pxSide = Math.max(320, Math.round(dims.cssW * dpr));
    if (canvasEl.width !== pxSide || canvasEl.height !== pxSide) {
      canvasEl.width = pxSide;
      canvasEl.height = pxSide;
    }
  }

  function renderSemanticControls(layout) {
    if (!semanticNavEl || !layout) return;
    while (semanticNavEl.firstChild) semanticNavEl.removeChild(semanticNavEl.firstChild);

    for (var i = 0; i < layout.controls.length; i++) {
      (function (ctrl) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "v7-semantic-btn";
        btn.setAttribute("aria-label", ctrl.ariaLabel || ctrl.lines.join(" "));
        btn.dataset.controlId = ctrl.id;

        var geom = Geo.getSemanticButtonGeometry(ctrl);
        btn.style.left = geom.leftPct.toFixed(2) + "%";
        btn.style.top = geom.topPct.toFixed(2) + "%";
        btn.style.width = geom.widthPct.toFixed(2) + "%";
        btn.style.height = geom.heightPct.toFixed(2) + "%";
        if (geom.clipPath && geom.clipPath !== "none") {
          btn.style.clipPath = geom.clipPath;
        }

        btn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          activateControl(ctrl, ctrl.cx, ctrl.cy);
        });
        semanticNavEl.appendChild(btn);
      })(layout.controls[i]);
    }
  }

  var currentProfile = null;
  var lastBaked = null;

  function resolveQualityProfile(dims) {
    var caps = Quality.probeRuntimeCapabilities(canvasEl, dims.vw, dims.vh, window.devicePixelRatio || 1);
    if (!qualityCtrl && typeof Quality.createQualityController === "function") {
      qualityCtrl = Quality.createQualityController(caps);
    }
    var prof = qualityCtrl ? qualityCtrl.getProfile() : Quality.selectInitialProfile(caps);
    currentProfile = { caps: caps, profile: prof };
    return currentProfile;
  }

  function bakeAndRender(viewIndex, triggerDisruption, ox, oy, extraOpts) {
    if (!renderer || isTextFallbackOpen) return;
    if (qualityCtrl && (!extraOpts || !extraOpts.quietInPlace)) {
      qualityCtrl.applyPendingBetweenReconstructions();
    }
    var dims = computeStageDimensions();
    var q = resolveQualityProfile(dims);
    applyCanvasSize(dims);
    var prof = q.profile;
    var baseRes = prof.bakedResolution || 768;
    var budget = Math.min(renderer.maxParticles || prof.particleCount || 16000, prof.particleCount || 16000);

    var activeDetailIdx = currentDetailIndexByView[viewIndex] || 0;
    var baked = Baker.bakeLedgerView(
      viewIndex,
      currentSummary,
      currentStatus,
      baseRes,
      budget,
      dims.mode,
      dims.cssW,
      dims.cssH,
      currentTimelineResolution,
      activeDetailIdx
    );
    if (baked && baked.info && typeof baked.info.activeDetailIndex === "number") {
      currentDetailIndexByView[viewIndex] = baked.info.activeDetailIndex;
    }

    lastBaked = baked;
    currentView = viewIndex;
    currentLayout = baked.layout;
    lastBakeKey = dims.mode + ":" + dims.cssW + "x" + dims.cssH;

    renderSemanticControls(currentLayout);
    if (extraOpts && extraOpts.quietInPlace && typeof renderer.updateQuietInPlace === "function") {
      renderer.updateQuietInPlace(baked);
      liveStats.quietUpdateCount += 1;
    } else {
      renderer.setBakedTarget(
        baked,
        Boolean(triggerDisruption),
        ox != null ? ox : 0.5,
        oy != null ? oy : 0.5,
        extraOpts || {}
      );
      if (baked.info) {
        announce(baked.info.code + " " + baked.info.title + ": " + baked.info.primary + ". " + baked.info.sub);
      }
    }
  }

  function activateControl(ctrl, ox, oy) {
    if (!ctrl || isExiting) return;
    if (ctrl.action === "channel" && typeof ctrl.targetView === "number") {
      // Main channel change: current interface -> fragmentation -> brief unstable procedural Cathedral -> selected channel
      transitionToChannel(ctrl.targetView, ox != null ? ox : 0.5, oy != null ? oy : 0.5);
    } else if (ctrl.action === "detail_step" && typeof ctrl.targetDetailIndex === "number") {
      // Detail view change (CH02..08): subtle Magic 8-Ball central material transformation + small control impulse
      currentDetailIndexByView[currentView] = ctrl.targetDetailIndex;
      var coreRD = currentLayout && currentLayout.core ? currentLayout.core.r : 0.242;
      bakeAndRender(currentView, true, ox != null ? ox : ctrl.cx, oy != null ? oy : ctrl.cy, {
        transitionStyle: "core_detail",
        coreRadius: coreRD
      });
      if (lastBaked && lastBaked.info) {
        announce(lastBaked.info.title + ": " + lastBaked.info.primary + ". " + lastBaked.info.contextLine);
      }
    } else if (ctrl.action === "resolution_step" && ctrl.targetResolution) {
      // Detail change (CH01 scales + conditional 1A/1B): subtle Magic 8-Ball central material transformation + small control impulse
      currentTimelineResolution = ctrl.targetResolution;
      var coreR = currentLayout && currentLayout.core ? currentLayout.core.r : 0.242;
      bakeAndRender(currentView, true, ox != null ? ox : ctrl.cx, oy != null ? oy : ctrl.cy, {
        transitionStyle: "core_detail",
        coreRadius: coreR
      });
      announce("Timeline view set to " + ctrl.targetResolution + ".");
    } else if (ctrl.action === "resolution" && ctrl.resolution) {
      if (currentTimelineResolution !== ctrl.resolution) {
        currentTimelineResolution = ctrl.resolution;
        var coreR2 = currentLayout && currentLayout.core ? currentLayout.core.r : 0.242;
        bakeAndRender(currentView, true, ox != null ? ox : 0.5, oy != null ? oy : 0.5, {
          transitionStyle: "core_detail",
          coreRadius: coreR2
        });
        announce("Timeline resolution set to " + ctrl.resolution + ".");
      }
    } else if (ctrl.action === "href" && ctrl.href) {
      window.location.assign(ctrl.href);
    } else if (ctrl.action === "exit") {
      exitToWebsite();
    }
  }

  function navigateBackOrHome() {
    // Secret game ending (#breach-enter) MUST return to the main website, NOT back into the game!
    if (enteredFromBreachGame) {
      window.location.assign("../../");
      return;
    }
    if (enteredViaCrt && window.history.length > 1) {
      window.history.back();
      window.setTimeout(function () {
        if (/\/records\/observation-ledger\/?/.test(window.location.pathname)) {
          window.location.assign("../../");
        }
      }, 360);
    } else {
      window.location.assign("../../");
    }
  }

  function exitToWebsite() {
    if (isExiting) return;
    isExiting = true;
    clearGlimpseTimer();
    isGlimpseActive = false;
    stopLivePolling();

    if (sensorCtrl) sensorCtrl.setInstrumentOpen(false);

    if (reducedMotion || isTextFallbackOpen || !renderer || typeof renderer.triggerDissolveToPoint !== "function") {
      navigateBackOrHome();
      return;
    }

    var crtParams = Presets.getDefaultCrt();
    var startedPowerOn = false;

    function runCrtPowerOn() {
      if (startedPowerOn) return;
      startedPowerOn = true;
      if (crtOverlayEl && crtBeamEl) {
        crtOverlayEl.classList.add("is-active");
        window.setTimeout(function () {
          crtBeamEl.classList.add("is-line");
        }, 50);
        window.setTimeout(function () {
          crtBeamEl.classList.add("is-open");
        }, Math.max(120, Math.round(crtParams.exitMs * 0.45)));
      }
      window.setTimeout(function () {
        navigateBackOrHome();
      }, Math.min(480, Math.max(220, crtParams.exitMs)));
    }

    renderer.triggerDissolveToPoint(runCrtPowerOn);
    // Bounded safety recovery so dissolution can never trap the visitor
    window.setTimeout(runCrtPowerOn, 520);
  }

  function showTextFallback(open) {
    isTextFallbackOpen = Boolean(open);
    if (isTextFallbackOpen) {
      clearGlimpseTimer();
      isGlimpseActive = false;
      if (stageEl) stageEl.hidden = true;
      if (textFallbackEl) textFallbackEl.hidden = false;
      document.body.classList.remove("v7-instrument-active");
      if (renderer && typeof renderer.setHidden === "function") renderer.setHidden(true);
      if (sensorCtrl) sensorCtrl.setInstrumentOpen(false);
      renderTextFallbackContent();
      announce("Switched to explicit readable text ledger.");
      if (btnReturnInstrument) btnReturnInstrument.focus();
    } else {
      if (textFallbackEl) textFallbackEl.hidden = true;
      if (stageEl) stageEl.hidden = false;
      document.body.classList.add("v7-instrument-active");
      if (renderer && typeof renderer.setHidden === "function") renderer.setHidden(false);
      if (sensorCtrl) sensorCtrl.setInstrumentOpen(true);
      bakeAndRender(currentView, false, 0.5, 0.5);
      announce("Returned to Digital Matter instrument.");
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = String(text);
    return node;
  }

  function renderTextFallbackContent() {
    if (!textDynamicEl) return;
    while (textDynamicEl.firstChild) textDynamicEl.removeChild(textDynamicEl.firstChild);

    var statusBox = el("div", "v7-text-status");
    if (currentStatus.state === "loading") {
      statusBox.textContent = "Status: Reading published observation ledger.";
    } else if (currentStatus.invalid) {
      statusBox.textContent = "Status: Schema mismatch detected. " + (currentStatus.message || "Unverified data is not displayed.");
    } else if (currentStatus.state === "unavailable") {
      statusBox.textContent = "Status: Published ledger unavailable. " + (currentStatus.message || "Retry later.");
    } else if (currentStatus.state === "empty") {
      statusBox.textContent =
        (currentStatus.synthetic ? "PREVIEW MODE (SYNTHETIC EMPTY FIXTURE): " : "Status: ") +
        "Awaiting first completed UTC week. No completed weekly rows published yet.";
    } else if (currentStatus.staging && currentSummary && currentSummary.overview) {
      var sov = currentSummary.overview;
      statusBox.textContent =
        "STAGING TEST DATA (SYNTHETIC STAGING PIPELINE): " +
        sov.weeksPublished + " completed UTC weeks | " +
        "Interest: " + sov.interestTotalDisplay + " | " +
        "Discovery: " + sov.discoveryTotalDisplay + " | " +
        sov.weeksWithAnySuppression + " weeks with <5 suppressed cells.";
    } else if (currentSummary && currentSummary.overview) {
      var ov = currentSummary.overview;
      statusBox.textContent =
        (currentStatus.synthetic ? "PREVIEW MODE (SYNTHETIC DATA): " : "LIVE PUBLISHED LEDGER: ") +
        ov.weeksPublished + " completed UTC weeks | " +
        "Interest: " + ov.interestTotalDisplay + " | " +
        "Discovery: " + ov.discoveryTotalDisplay + " | " +
        ov.weeksWithAnySuppression + " weeks with <5 suppressed cells.";
    }
    textDynamicEl.appendChild(statusBox);

    if (!currentSummary || currentStatus.state !== "ready") return;

    if (currentSummary.weeklyTrend && currentSummary.weeklyTrend.length) {
      var histSec = el("section", "v7-text-section");
      histSec.appendChild(el("h2", "", "01 · Activity Over Time"));
      histSec.appendChild(el("p", "", "Weekly totals of recorded interactions (archived completed weeks plus the live current week when active)."));
      var hTable = el("table", "v7-text-table");
      var hHead = document.createElement("thead");
      var hTr = document.createElement("tr");
      hTr.appendChild(el("th", "", "Week Starting (UTC)"));
      hTr.appendChild(el("th", "", "Site Interactions"));
      hTr.appendChild(el("th", "", "Discovery Sources"));
      hTr.appendChild(el("th", "", "Historical <5 Items"));
      hHead.appendChild(hTr);
      hTable.appendChild(hHead);

      var hBody = document.createElement("tbody");
      for (var w = 0; w < currentSummary.weeklyTrend.length; w++) {
        var wk = currentSummary.weeklyTrend[w];
        var wTr = document.createElement("tr");
        wTr.appendChild(el("td", "", wk.week_start));
        wTr.appendChild(el("td", "", wk.interest_display));
        wTr.appendChild(el("td", "", wk.discovery_display));
        wTr.appendChild(el("td", "", String((wk.interest_suppressed_metrics || 0) + (wk.discovery_suppressed_metrics || 0))));
        hBody.appendChild(wTr);
      }
      hTable.appendChild(hBody);
      histSec.appendChild(hTable);
      textDynamicEl.appendChild(histSec);
    }

    var channelDefs = [
      { code: "03", title: "Explore the Website", desc: "Consented clicks on the main website sections (counts clicks, not people).", rows: currentSummary.sections },
      { code: "04", title: "Projects & Records", desc: "Consented opens of specific projects, software, and archive records.", rows: currentSummary.projectsAndRecords },
      { code: "05", title: "Music & Interactive Experiences", desc: "Audio plays, document reads, downloads, and interactive console sessions.", rows: currentSummary.contentAndMedia },
      { code: "06", title: "Creator Links", desc: "Consented clicks on Dan's external profile and contact links.", rows: currentSummary.creatorSignals },
      { code: "07", title: "How People Found Us", desc: "Broad referring category on first consented action (never stores full URLs).", rows: currentSummary.discovery },
      { code: "09", title: "Cathedral Breach", desc: "Consented launches of DAJ Cathedral Breach Tool (in-game play is never tracked).", rows: currentSummary.breachSignals }
    ];

    for (var c = 0; c < channelDefs.length; c++) {
      var def = channelDefs[c];
      var sec = el("section", "v7-text-section");
      sec.appendChild(el("h2", "", def.code + " · " + def.title));
      sec.appendChild(el("p", "", def.desc));

      if (!def.rows || !def.rows.length) {
        sec.appendChild(el("p", "", "No interactions recorded in this topic yet."));
      } else {
        var table = el("table", "v7-text-table");
        var thead = document.createElement("thead");
        var hr = document.createElement("tr");
        hr.appendChild(el("th", "", "Action"));
        hr.appendChild(el("th", "", "Recorded Interactions"));
        thead.appendChild(hr);
        table.appendChild(thead);

        var tbody = document.createElement("tbody");
        for (var r = 0; r < def.rows.length; r++) {
          var tr = document.createElement("tr");
          tr.appendChild(el("td", "", def.rows[r].label));
          tr.appendChild(el("td", "", def.rows[r].display));
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        sec.appendChild(table);
      }
      textDynamicEl.appendChild(sec);
    }
  }

  function clearGlimpseTimer() {
    if (glimpseTimer !== null) {
      window.clearTimeout(glimpseTimer);
      glimpseTimer = null;
    }
    if (glimpseSafetyTimer !== null) {
      window.clearTimeout(glimpseSafetyTimer);
      glimpseSafetyTimer = null;
    }
  }

  /**
   * Simplification / Interpretation Collapse Transition.
   * Destabilizes the unstable procedural Cathedral manifestation and reorganizes its
   * pixel matter directly into the target approved Ledger channel (normal stable physics).
   */
  function finishGlimpseToLedger() {
    if (!isGlimpseActive) return false;
    isGlimpseActive = false;
    isGlimpseConverged = false;
    glimpseMode = "none";
    glimpseToken += 1;
    clearGlimpseTimer();
    var targetV = pendingTargetView;
    var ox = pendingOrigin[0], oy = pendingOrigin[1];
    if (!isTextFallbackOpen && renderer && !isExiting) {
      currentDetailIndexByView[targetV] = 0;
      bakeAndRender(targetV, true, ox, oy);
    }
    return true;
  }

  function onGlimpseConverged() {
    if (!isGlimpseActive || isGlimpseConverged) return;
    isGlimpseConverged = true;
    clearGlimpseTimer();
    var myTok = glimpseToken;
    var preset = MANIFESTATION_PRESETS[glimpseMode] || MANIFESTATION_PRESETS.entrance;
    glimpseTimer = window.setTimeout(function () {
      if (myTok === glimpseToken) finishGlimpseToLedger();
    }, preset.holdAfterConvergeMs);
  }

  /**
   * Starts a fleeting, physically unstable procedural Cathedral manifestation using
   * independent entrance vs main-channel presets.
   * Interruption-safe: any rapid switch cancels previous timers with zero queued animations.
   */
  function startProceduralManifestation(modeKind, targetViewIdx, ox, oy) {
    if (!renderer || reducedMotion || typeof Baker.bakeTrueCathedralGlimpse !== "function") {
      return false;
    }
    clearGlimpseTimer();
    glimpseToken += 1;
    var myTok = glimpseToken;

    var dims = computeStageDimensions();
    var q = resolveQualityProfile(dims);
    applyCanvasSize(dims);
    var prof = q.profile;
    var baseRes = prof.bakedResolution || 768;
    var budget = Math.min(renderer.maxParticles || prof.particleCount || 16000, prof.particleCount || 16000);

    var isEntrance = (modeKind === "entrance");
    var preset = isEntrance ? MANIFESTATION_PRESETS.entrance : MANIFESTATION_PRESETS.channel;
    var seed = isEntrance ? resolveEntranceGlimpseSeed() : generateFreshTransientSeed();
    lastGlimpseSeed = seed;

    var glimpseBaked = Baker.bakeTrueCathedralGlimpse(
      baseRes,
      budget,
      dims.mode,
      seed,
      isEntrance ? { paletteMode: "album_one" } : null
    );

    lastBaked = glimpseBaked;
    currentLayout = glimpseBaked.layout;
    lastBakeKey = dims.mode + ":" + dims.cssW + "x" + dims.cssH;
    isGlimpseActive = true;
    isGlimpseConverged = false;
    glimpseMode = modeKind;
    pendingTargetView = typeof targetViewIdx === "number" ? targetViewIdx : currentView;
    pendingOrigin = [ox != null ? ox : 0.5, oy != null ? oy : 0.5];
    renderSemanticControls(currentLayout);

    renderer.setBakedTarget(glimpseBaked, true, pendingOrigin[0], pendingOrigin[1], {
      forceFreshStartup: isEntrance,
      startupMode: isEntrance ? (enteredViaCrt ? "crt" : "concord") : undefined,
      unstableManifestation: true,
      instability: preset.instability,
      rgbSpread: preset.rgbSpread,
      speedMultiplier: preset.speedMultiplier
    });

    if (isEntrance) {
      announce("Native structure unresolved. Engaging local interpretive reconstruction.");
    }

    glimpseSafetyTimer = window.setTimeout(function () {
      if (myTok === glimpseToken) finishGlimpseToLedger();
    }, preset.durationMs);
    return true;
  }

  function transitionToChannel(targetViewIdx, ox, oy) {
    if (isExiting) return;
    currentDetailIndexByView[targetViewIdx] = 0;
    if (reducedMotion || isTextFallbackOpen || !renderer) {
      clearGlimpseTimer();
      isGlimpseActive = false;
      glimpseMode = "none";
      bakeAndRender(targetViewIdx, true, ox != null ? ox : 0.5, oy != null ? oy : 0.5);
      return;
    }
    // Current interface -> pixel fragmentation -> fresh procedural Cathedral manifestation -> simplification -> target channel
    if (!startProceduralManifestation("channel", targetViewIdx, ox, oy)) {
      bakeAndRender(targetViewIdx, true, ox != null ? ox : 0.5, oy != null ? oy : 0.5);
    }
  }

  function startTrueCathedralGlimpse() {
    return startProceduralManifestation("entrance", 0, 0.5, 0.5);
  }

  function initRenderer() {
    var dims = computeStageDimensions();
    applyCanvasSize(dims);
    var q = resolveQualityProfile(dims);
    var beyondParams = Presets.getBuiltinPreset("beyond-interpretation").params;
    var physParams = Presets.getDefaultPhysical();

    var commonOpts = {
      maxParticles: q.profile.particleCount || 16000,
      particleCount: q.profile.particleCount || 16000,
      artisticParams: beyondParams,
      physicalParams: physParams,
      reducedMotion: reducedMotion,
      onLifecycleChange: function (_label, state, reason) {
        if (isGlimpseActive && !isGlimpseConverged && state === "SLEEPING" && reason === "RECONSTRUCTION_COMPLETE") {
          onGlimpseConverged();
        }
      },
      onFrame: function (f) {
        if (qualityCtrl && f && Number.isFinite(f.rafMs)) qualityCtrl.recordFrameMs(f.rafMs);
        updateDiagOverlay();
      },
      onContextLost: function () {
        announce("Graphics context lost. Waiting to restore or switch to text view.");
      }
    };

    if (q.caps.hasWebGL2 && window.DigitalMatterWebGL2V5) {
      try {
        renderer = window.DigitalMatterWebGL2V5.createRenderer(canvasEl, commonOpts);
        rendererKind = "webgl2-v5";
      } catch (_err) {
        renderer = null;
      }
    }

    if (!renderer && window.DigitalMatterCanvas2DV5) {
      try {
        renderer = window.DigitalMatterCanvas2DV5.createRenderer(canvasEl, commonOpts);
        rendererKind = "canvas2d-v5";
      } catch (_err2) {
        renderer = null;
      }
    }

    if (!renderer) {
      rendererKind = "static-text";
      showTextFallback(true);
      return false;
    }

    // Phase 2: Brief True Terminal Cathedral Glimpse on CRT / Breach entrance (skipped cleanly under Reduced Motion)
    if (enteredViaCrt && startTrueCathedralGlimpse()) {
      return true;
    }

    // Direct entry or Reduced Motion: emerge directly into approved 01 Activity Over Time Ledger
    bakeAndRender(0, true, 0.5, 0.5, {
      forceFreshStartup: true,
      startupMode: enteredViaCrt ? "crt" : "concord"
    });
    return true;
  }

  function syncSensorButtonUi() {
    if (!btnSensors || !sensorCtrl) return;
    var st = sensorCtrl.getState();
    if (st === "ACTIVE") {
      btnSensors.textContent = "MOTION: ON";
      btnSensors.setAttribute("aria-pressed", "true");
    } else if (st === "LISTENING") {
      btnSensors.textContent = "MOTION: WAIT";
      btnSensors.setAttribute("aria-pressed", "false");
    } else if (st === "DENIED") {
      btnSensors.textContent = "MOTION: DENIED";
      btnSensors.setAttribute("aria-pressed", "false");
    } else if (st === "UNSUPPORTED" || st === "UNAVAILABLE") {
      btnSensors.textContent = "MOTION: N/A";
      btnSensors.setAttribute("aria-pressed", "false");
    } else {
      btnSensors.textContent = "MOTION: OFF";
      btnSensors.setAttribute("aria-pressed", "false");
    }
  }

  function initSensors() {
    if (!Sensors || !renderer) return;
    function applyForces(forces) {
      if (renderer && typeof renderer.setSensorForces === "function") {
        renderer.setSensorForces(forces);
      }
      updateDiagOverlay();
    }
    sensorCtrl = Sensors.createSensorController({
      reducedMotion: reducedMotion,
      onUpdate: applyForces,
      onForces: applyForces,
      onStateChange: function () {
        syncSensorButtonUi();
        updateDiagOverlay();
      }
    });
    sensorCtrl.setInstrumentOpen(true);

    var caps = sensorCtrl.getCapability();
    var isTouchCapable = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
    if (btnSensors && isTouchCapable && !reducedMotion && caps.supported) {
      btnSensors.hidden = false;
      syncSensorButtonUi();

      // Enable local motion by default on supported smartphones:
      // 1. Where explicit permission is not required (Android/Chrome), activate immediately on load.
      // 2. Where explicit browser permission is required (iOS Safari), request on first user gesture
      //    unless the visitor explicitly toggled MOTION: OFF.
      if (caps.isSecureContext && !caps.requiresExplicitPermission) {
        sensorCtrl.requestAndEnable().then(function () {
          syncSensorButtonUi();
          updateDiagOverlay();
        });
      } else if (caps.isSecureContext && caps.requiresExplicitPermission && canvasEl) {
        var onFirstGesture = function () {
          canvasEl.removeEventListener("pointerdown", onFirstGesture);
          if (userDisabledMotion || reducedMotion || !sensorCtrl) return;
          var stNow = sensorCtrl.getState();
          if (stNow === "IDLE" || stNow === "SUSPENDED") {
            sensorCtrl.requestAndEnable().then(function () {
              syncSensorButtonUi();
              updateDiagOverlay();
            });
          }
        };
        canvasEl.addEventListener("pointerdown", onFirstGesture, { passive: true });
      }

      btnSensors.addEventListener("click", function () {
        var curSt = sensorCtrl.getState();
        if (curSt === "ACTIVE" || curSt === "LISTENING") {
          userDisabledMotion = true;
          sensorCtrl.disable();
          syncSensorButtonUi();
          updateDiagOverlay();
        } else {
          userDisabledMotion = false;
          sensorCtrl.requestAndEnable().then(function () {
            syncSensorButtonUi();
            updateDiagOverlay();
          });
        }
      });
    }
  }

  function getDiagnostics() {
    var prof = qualityCtrl ? qualityCtrl.getProfile() : (currentProfile ? currentProfile.profile : null);
    var metrics = qualityCtrl && typeof qualityCtrl.getMetrics === "function" ? qualityCtrl.getMetrics() : null;
    return {
      backend: rendererKind,
      qualityTier: prof ? prof.id : "unknown",
      particleBudget: prof ? prof.particleCount : 0,
      activeParticles: lastBaked ? lastBaked.activeCount : 0,
      cellSize: lastBaked ? lastBaked.cellSize : 0,
      bakedSize: lastBaked ? (lastBaked.width + "x" + lastBaked.height) : "none",
      canvasPx: canvasEl ? (canvasEl.width + "x" + canvasEl.height) : "none",
      dpr: window.devicePixelRatio || 1,
      geometryMode: lastBaked ? lastBaked.geometryMode : "unknown",
      timelineResolution: currentTimelineResolution,
      frameMetrics: metrics,
      sensorState: sensorCtrl ? sensorCtrl.getState() : "NONE",
      sensorForces: sensorCtrl ? sensorCtrl.getBoundedForces() : null,
      liveStats: Object.assign({}, liveStats)
    };
  }

  function updateDiagOverlay() {
    if (!diagModeEnabled || typeof document === "undefined" || !document.body) return;
    if (!diagOverlayEl) {
      diagOverlayEl = document.createElement("div");
      diagOverlayEl.id = "v7-local-diag";
      diagOverlayEl.style.cssText =
        "position:fixed;left:8px;bottom:8px;z-index:40;pointer-events:none;font-family:Consolas,monospace;" +
        "font-size:10px;line-height:1.45;color:#E4F4FF;background:rgba(5,8,12,0.82);border:1px solid rgba(131,184,215,0.3);" +
        "padding:6px 8px;border-radius:3px;max-width:92vw;white-space:pre-wrap;";
      document.body.appendChild(diagOverlayEl);
    }
    var d = getDiagnostics();
    var p90 = d.frameMetrics && d.frameMetrics.p90Ms != null ? (d.frameMetrics.p90Ms + "ms") : "-";
    var tilt = d.sensorForces ? (d.sensorForces.tiltX.toFixed(2) + "," + d.sensorForces.tiltY.toFixed(2)) : "0,0";
    diagOverlayEl.textContent =
      "BACKEND: " + d.backend + " | TIER: " + d.qualityTier.toUpperCase() + " (" + d.activeParticles + "/" + d.particleBudget + ")\n" +
      "CELL: " + d.cellSize + "px | BAKE: " + d.bakedSize + " | CANVAS: " + d.canvasPx + " | DPR: " + d.dpr + "\n" +
      "FRAME p90: " + p90 + " | MOTION: " + d.sensorState + " (" + tilt + ") | SCALE: " + d.timelineResolution.toUpperCase();
  }

  function bindCanvasInteractions() {
    if (!canvasEl) return;

    function getNormPoint(ev) {
      var rect = canvasEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return { nx: 0.5, ny: 0.5 };
      return {
        nx: (ev.clientX - rect.left) / rect.width,
        ny: (ev.clientY - rect.top) / rect.height
      };
    }

    canvasEl.addEventListener("pointermove", function (ev) {
      if (!currentLayout || isTextFallbackOpen) return;
      var pt = getNormPoint(ev);
      var hit = Geo.hitTestLayout(currentLayout, pt.nx, pt.ny);
      canvasEl.style.cursor = hit ? "pointer" : "default";
      if (renderer && typeof renderer.setPointer === "function") {
        renderer.setPointer(pt.nx, pt.ny, true);
      }
    });

    canvasEl.addEventListener("pointerleave", function () {
      canvasEl.style.cursor = "default";
      if (renderer && typeof renderer.setPointer === "function") {
        renderer.setPointer(0.5, 0.5, false);
      }
    });

    canvasEl.addEventListener("pointerdown", function (ev) {
      if (!currentLayout || isTextFallbackOpen || ev.button > 0) return;
      if (isGlimpseActive) {
        finishGlimpseToLedger();
        return;
      }
      var pt = getNormPoint(ev);
      var hit = Geo.hitTestLayout(currentLayout, pt.nx, pt.ny);
      if (hit) {
        activateControl(hit, pt.nx, pt.ny);
      } else if (renderer && typeof renderer.triggerTouchImpulse === "function") {
        // Decorative material responds physically but NEVER navigates
        renderer.triggerTouchImpulse(pt.nx, pt.ny);
      }
    });
  }

  function loadLedgerData() {
    if (!Ledger) return Promise.resolve();
    var hostname = window.location ? window.location.hostname : "";
    var isLocal = Ledger.isLocalPreviewHost(hostname);
    var url = Ledger.resolveLedgerUrl(
      window.location ? window.location.search : "",
      Ledger.DEFAULT_LEDGER_URL,
      hostname
    );

    var loadPromise;
    var isStagingFixture = url === "staging-ledger-v2.json";
    var hasExplicitQueryFixture = window.location && /(?:^\?|&)fixture=/.test(window.location.search || "");

    if (url === "__empty_fixture__") {
      loadPromise = Promise.resolve({
        schema_version: 2,
        ledger_kind: "public_observation_ledger",
        synthetic: true,
        synthetic_notice: "SYNTHETIC EMPTY FIXTURE FOR LOCAL PREVIEW ONLY. NOT REAL VISITOR STATISTICS.",
        cadence: "weekly",
        retention_months: 24,
        small_count_threshold: 5,
        published_at: null,
        window_cutoff_utc: null,
        applied_batches: {},
        weeks: {}
      });
    } else if (url === "__invalid_fixture__") {
      loadPromise = Promise.resolve({
        schema_version: 2,
        ledger_kind: "public_observation_ledger",
        synthetic: true,
        small_count_threshold: 5,
        published_at: "not-a-valid-timestamp",
        weeks: { "2026-02-31": { interest: { unknown_metric: 3 }, discovery: { area_ai: "<99" } } }
      });
    } else if (url === "__unavailable_fixture__") {
      loadPromise = Promise.reject(new Error("Simulated unavailable public source (local fixture)"));
    } else {
      loadPromise = fetch(url, { credentials: "omit", cache: "no-store" })
        .then(function (resp) {
          if (!resp.ok) throw new Error("HTTP " + resp.status);
          return resp.json();
        })
        .catch(function (primaryErr) {
          // Local preview ONLY (before production repo exists): if default remote ledger returns 404,
          // check whether local out-of-repo staging-ledger-v2.json is available and mark it STAGING TEST DATA.
          if (isLocal && !hasExplicitQueryFixture && url === Ledger.DEFAULT_LEDGER_URL) {
            return fetch("staging-ledger-v2.json", { credentials: "omit", cache: "no-store" })
              .then(function (stResp) {
                if (!stResp.ok) throw primaryErr;
                isStagingFixture = true;
                isStagingFixtureActive = true;
                return stResp.json();
              });
          }
          throw primaryErr;
        });
    }

    isStagingFixtureActive = isStagingFixture;
    liveEndpointUrl = resolveLiveEndpointUrl(isLocal, url);

    return loadPromise
      .then(function (data) {
        var evaluated = Ledger.evaluateLedgerStatus(data, new Date(), null, { allowSynthetic: isLocal });
        if (isStagingFixture && evaluated && evaluated.state === "ready") {
          evaluated = Object.assign({}, evaluated, { staging: true });
        }
        currentStatus = evaluated;
        if (evaluated.state === "ready" || evaluated.state === "empty") {
          archivedLedgerRaw = data;
          currentSummary = Ledger.summarizeLedger(data);
          lastDataFingerprint = computeSummaryFingerprint(currentSummary, currentStatus);
        } else {
          archivedLedgerRaw = null;
          currentSummary = Ledger.summarizeLedger({});
          lastDataFingerprint = "";
        }
        if (isTextFallbackOpen) {
          renderTextFallbackContent();
        } else if (!isGlimpseActive) {
          bakeAndRender(currentView, true, 0.5, 0.5);
        }
        if (liveEndpointUrl && !isExiting && !document.hidden) {
          return pollLiveSnapshotOnce().then(function () {
            scheduleNextLivePoll();
          });
        }
      })
      .catch(function (err) {
        archivedLedgerRaw = null;
        currentStatus = Ledger.evaluateLedgerStatus(null, new Date(), err, { allowSynthetic: isLocal });
        currentSummary = Ledger.summarizeLedger({});
        if (isTextFallbackOpen) {
          renderTextFallbackContent();
        } else if (!isGlimpseActive) {
          bakeAndRender(currentView, true, 0.5, 0.5);
        }
      });
  }

  var PROD_LIVE_ENDPOINT_URL = "https://script.google.com/macros/s/AKfycbwTQY_2uICo5QALZULcZ9jIwcwi02-HXpV9VDSsIVtmbiHaJRhS4Q5_B5igbRmrNTyGLQ/exec?view=live";

  function resolveLiveEndpointUrl(isLocal, ledgerUrl) {
    if (isLocal) {
      if (!window.location || !window.location.search) return "";
      var m = window.location.search.match(/(?:^\?|&)live=([^&]+)/);
      if (!m || !m[1]) return "";
      try {
        var decoded = decodeURIComponent(m[1]).trim();
        if (/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(decoded)) {
          return decoded + "?view=live";
        }
        if (/^\/[a-zA-Z0-9_./-]+(?:\?view=live)?$/.test(decoded)) {
          return decoded;
        }
      } catch (_e) {
        return "";
      }
      return "";
    }
    return ledgerUrl === Ledger.DEFAULT_LEDGER_URL ? PROD_LIVE_ENDPOINT_URL : "";
  }

  function computeSummaryFingerprint(summary, status) {
    if (!summary || !summary.overview) return "";
    var ov = summary.overview;
    var bg = summary.breachGameplay || {};
    var bt = bg.totals || {};
    var bCodes = (Ledger && Array.isArray(Ledger.BREACH_METRIC_CODES)) ? Ledger.BREACH_METRIC_CODES : Object.keys(bt).sort();
    var bDigest = [];
    for (var bi = 0; bi < bCodes.length; bi++) {
      var bv = bt[bCodes[bi]] || 0;
      if (bv) bDigest.push(bCodes[bi] + ":" + bv);
    }
    return [
      ov.weeksPublished,
      ov.interestKnownTotal,
      ov.interestSuppressedCells,
      ov.discoveryKnownTotal,
      ov.discoverySuppressedCells,
      bg.hasLiveActivity ? 1 : 0,
      bg.suppressedWeeks || 0,
      bDigest.join(","),
      status && status.liveApplied ? 1 : 0,
      status && status.livePaused ? 1 : 0
    ].join("|");
  }

  function stopLivePolling() {
    if (livePollTimer) {
      window.clearTimeout(livePollTimer);
      livePollTimer = null;
    }
  }

  function scheduleNextLivePoll() {
    stopLivePolling();
    if (!liveEndpointUrl || isExiting || document.hidden) return;
    livePollTimer = window.setTimeout(function () {
      livePollTimer = null;
      if (isExiting || document.hidden) return;
      pollLiveSnapshotOnce().then(function () {
        scheduleNextLivePoll();
      });
    }, liveBackoffMs);
  }

  function pollLiveSnapshotOnce() {
    if (!liveEndpointUrl || !Ledger || typeof Ledger.mergeLiveSnapshot !== "function" || isExiting) {
      return Promise.resolve(false);
    }
    var t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    liveStats.pollCount += 1;

    return fetch(liveEndpointUrl, { credentials: "omit", cache: "no-store" })
      .then(function (resp) {
        if (!resp.ok) throw new Error("HTTP " + resp.status);
        return resp.json();
      })
      .then(function (snap) {
        liveStats.lastLatencyMs = Math.max(0, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0));
        liveBackoffMs = 8000;
        var merged = Ledger.mergeLiveSnapshot(archivedLedgerRaw, snap);
        var nextStatus = Object.assign({}, currentStatus, {
          state: Object.keys(merged.ledger.weeks || {}).length > 0 ? "ready" : currentStatus.state,
          liveApplied: Boolean(merged.liveApplied),
          livePaused: false,
          staging: isStagingFixtureActive || currentStatus.staging,
          timeBuckets: merged.timeBuckets || currentStatus.timeBuckets || null
        });
        var nextSummary = Ledger.summarizeLedger(merged.ledger);
        if (merged.liveUpdatedAt) liveStats.lastUpdatedUtc = merged.liveUpdatedAt;

        var fp = computeSummaryFingerprint(nextSummary, nextStatus);
        currentStatus = nextStatus;
        currentSummary = nextSummary;
        if (fp !== lastDataFingerprint) {
          lastDataFingerprint = fp;
          var onStaticArchive = currentView === 7 && lastBaked && lastBaked.info && lastBaked.info.activeDetail && lastBaked.info.activeDetail.isFictionalArchive;
          if (isTextFallbackOpen) renderTextFallbackContent();
          else if (!isGlimpseActive && !onStaticArchive) bakeAndRender(currentView, false, 0.5, 0.5, { quietInPlace: true });
        }
        return true;
      })
      .catch(function () {
        liveStats.errorCount += 1;
        liveBackoffMs = Math.min(60000, liveBackoffMs * 2);
        if (currentStatus && !currentStatus.livePaused) {
          currentStatus = Object.assign({}, currentStatus, { liveApplied: false, livePaused: true });
          var fp = computeSummaryFingerprint(currentSummary, currentStatus);
          if (fp !== lastDataFingerprint) {
            lastDataFingerprint = fp;
            if (isTextFallbackOpen) renderTextFallbackContent();
            else bakeAndRender(currentView, false, 0.5, 0.5, { quietInPlace: true });
          }
        }
        return false;
      });
  }

  function bindGlobalEvents() {
    if (btnTextView) {
      btnTextView.addEventListener("click", function () {
        showTextFallback(true);
      });
    }
    if (btnReturnInstrument) {
      btnReturnInstrument.addEventListener("click", function () {
        if (renderer) showTextFallback(false);
      });
    }
    if (btnExitCorner) {
      btnExitCorner.addEventListener("click", exitToWebsite);
    }
    if (btnTextExit) {
      btnTextExit.addEventListener("click", function (ev) {
        ev.preventDefault();
        exitToWebsite();
      });
    }

    window.addEventListener("keydown", function (ev) {
      if (isGlimpseActive && (ev.key === " " || ev.key === "Enter")) {
        ev.preventDefault();
        finishGlimpseToLedger();
        return;
      }
      if (ev.key === "Escape") {
        clearGlimpseTimer();
        isGlimpseActive = false;
        if (isTextFallbackOpen && renderer) {
          showTextFallback(false);
        } else {
          exitToWebsite();
        }
      }
    });

    document.addEventListener("visibilitychange", function () {
      var hid = document.hidden;
      if (renderer && typeof renderer.setHidden === "function") renderer.setHidden(hid);
      if (sensorCtrl) {
        if (hid) sensorCtrl.suspend();
        else sensorCtrl.resume();
      }
      if (hid) stopLivePolling();
      else if (liveEndpointUrl && !isExiting) scheduleNextLivePoll();
    });

    window.addEventListener("pagehide", function () {
      stopLivePolling();
      if (renderer && typeof renderer.setHidden === "function") renderer.setHidden(true);
      if (sensorCtrl) sensorCtrl.setInstrumentOpen(false);
    });

    window.addEventListener("pageshow", function (ev) {
      if (ev.persisted) {
        isExiting = false;
        if (crtOverlayEl) crtOverlayEl.classList.remove("is-active");
        if (crtBeamEl) {
          crtBeamEl.classList.remove("is-line");
          crtBeamEl.classList.remove("is-open");
        }
        if (!isTextFallbackOpen && renderer) {
          if (typeof renderer.setHidden === "function") renderer.setHidden(false);
          if (sensorCtrl) sensorCtrl.setInstrumentOpen(true);
          bakeAndRender(currentView, false, 0.5, 0.5);
        }
      }
    });

    window.addEventListener("resize", function () {
      if (isTextFallbackOpen || !renderer || isGlimpseActive) return;
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        if (isGlimpseActive) return;
        var dims = computeStageDimensions();
        var nextKey = dims.mode + ":" + dims.cssW + "x" + dims.cssH;
        if (nextKey !== lastBakeKey) {
          bakeAndRender(currentView, false, 0.5, 0.5);
        }
      }, 140);
    });
  }

  // Boot
  if (initRenderer()) {
    initSensors();
    bindCanvasInteractions();
  }
  bindGlobalEvents();
  var readyPromise = loadLedgerData();

  // Read-only diagnostic handle for local inspection & integrated runtime tests (no creator UI exposed)
  window.CathedralLedgerV7Runtime = {
    getRendererKind: function () { return rendererKind; },
    getCurrentView: function () { return currentView; },
    getStatus: function () { return currentStatus; },
    getCurrentSummary: function () { return currentSummary; },
    getCurrentLayout: function () { return currentLayout; },
    getLastBaked: function () { return lastBaked; },
    getLiveStats: function () { return Object.assign({}, liveStats); },
    getDiagnostics: getDiagnostics,
    getTimelineResolution: function () { return currentTimelineResolution; },
    setTimelineResolution: function (res) {
      currentTimelineResolution = res || "auto";
      var coreR = currentLayout && currentLayout.core ? currentLayout.core.r : 0.242;
      bakeAndRender(currentView, true, 0.5, 0.5, { transitionStyle: "core_detail", coreRadius: coreR });
    },
    getDetailIndex: function () { return currentDetailIndexByView[currentView] || 0; },
    setDetailIndex: function (idx) {
      currentDetailIndexByView[currentView] = Math.max(0, Number(idx) || 0);
      var coreR = currentLayout && currentLayout.core ? currentLayout.core.r : 0.242;
      bakeAndRender(currentView, true, 0.5, 0.5, { transitionStyle: "core_detail", coreRadius: coreR });
    },
    pollLiveSnapshotOnce: pollLiveSnapshotOnce,
    isTextFallbackOpen: function () { return isTextFallbackOpen; },
    isGlimpseActive: function () { return isGlimpseActive; },
    isGlimpseConverged: function () { return isGlimpseConverged; },
    getGlimpseMode: function () { return glimpseMode; },
    getGlimpseSeed: function () { return lastGlimpseSeed !== null ? lastGlimpseSeed : entranceGlimpseSeed; },
    skipGlimpse: finishGlimpseToLedger,
    transitionToChannel: transitionToChannel,
    navigateToChannel: function (viewIdx) {
      clearGlimpseTimer();
      isGlimpseActive = false;
      glimpseMode = "none";
      currentDetailIndexByView[viewIdx] = 0;
      bakeAndRender(viewIdx, true, 0.5, 0.5);
    },
    readyPromise: readyPromise
  };
})();
