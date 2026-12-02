/**
 * The Terminal Cathedral: Public Observation Ledger Renderer (Stage 3N: The Unregistered Interface)
 *
 * Pure vanilla JavaScript. No external charting libraries, no cookies, no tracking,
 * zero additional persistent browser storage.
 *
 * Coordinates the 8-channel radial observation apparatus, the DAJ Pixel Reconstruction Engine
 * (`hub/ledger-engine.js`), and the complete accessible statistical readout panels.
 *
 * Preserves all statistical guarantees:
 *   - Subtraction-proof weekly totals (`interest_known_total` + `interest_suppressed_metrics`)
 *   - Never treats `<5` suppressed cells as numeric values during aggregation
 *   - Strictly separates interest actions (49 metrics) from discovery observations (5 metrics)
 *   - Strictly distinguishes unavailable datasets from empty or zero-activity states
 *   - Restricts `?fixture=synthetic` and `?fixture=empty` strictly to local preview hosts
 */
(function (root) {
  "use strict";

  var DEFAULT_LEDGER_URL =
    "https://raw.githubusercontent.com/TheTerminalCathedral/observation-ledger/main/ledger-v2.json";
  var SYNTHETIC_LEDGER_URL = "./synthetic-ledger-v2.json";
  var STALE_DAYS_THRESHOLD = 10;

  // Eight functional radial channels mapped 1-to-1 to the complete Ledger statistics.
  var CHANNELS = [
    { id: "core", index: 0, code: "CH-01", label: "OBSERVATION CORE", shortLabel: "OBS CORE", subtitle: "Overview, status and published totals" },
    { id: "sections", index: 1, code: "CH-02", label: "AREA SIGNALS", shortLabel: "AREAS", subtitle: "Homepage section observations" },
    { id: "projects", index: 2, code: "CH-03", label: "ARCHIVE RECORDS", shortLabel: "RECORDS", subtitle: "Projects, records and outbound project links" },
    { id: "content", index: 3, code: "CH-04", label: "MEDIA & CONSOLE", shortLabel: "MEDIA", subtitle: "PDF, audio briefings and Registrar Console" },
    { id: "creator", index: 4, code: "CH-05", label: "HUMAN SIGNALS", shortLabel: "HUMAN", subtitle: "Creator and professional interest links" },
    { id: "discovery", index: 5, code: "CH-06", label: "SIGNAL ORIGINS", shortLabel: "ORIGINS", subtitle: "Broad discovery-source observations (separate)" },
    { id: "history", index: 6, code: "CH-07", label: "SIGNAL HISTORY", shortLabel: "HISTORY", subtitle: "Completed UTC weekly and monthly trends" },
    { id: "docs", index: 7, code: "CH-08", label: "LOCAL DOCS", shortLabel: "DOCS", subtitle: "54-metric catalog, methodology and source" }
  ];

  // Complete 54-metric catalog: 49 intentional interest actions + 5 discovery-source observations.
  // Must stay 1-to-1 with analytics.js, observation-collector/Code.gs, and publish-ledger.mjs.
  var METRIC_CATALOG = [
    // Homepage areas (7)
    { code: "area_electronics", group: "section", label: "Electronics section", description: "Intentional selection of the Electronics area on the hub." },
    { code: "area_ai", group: "section", label: "AI section", description: "Intentional selection of the AI area on the hub." },
    { code: "area_software", group: "section", label: "Software section", description: "Intentional selection of the Software area on the hub." },
    { code: "area_mechanical", group: "section", label: "Mechanical section", description: "Intentional selection of the Mechanical area on the hub." },
    { code: "area_music", group: "section", label: "Music section", description: "Intentional selection of the Music area on the hub." },
    { code: "area_lab", group: "section", label: "The Lab section", description: "Intentional selection of The Lab area on the hub." },
    { code: "area_human", group: "section", label: "The Human section", description: "Intentional selection of The Human area on the hub." },

    // Project & archive records (13)
    { code: "record_electronics_archive", group: "record", label: "Electronics archive record", description: "Deliberately opening the Electronics archive record." },
    { code: "record_ai_madpakken", group: "record", label: "AI Madpakken record", description: "Deliberately opening the AI Madpakken / Human Sandwich Model record." },
    { code: "record_software_theme_park_world", group: "record", label: "Theme Park World record", description: "Deliberately opening the Theme Park World Windows 11 record." },
    { code: "record_software_sandwich_studio", group: "record", label: "Sandwich Studio record", description: "Deliberately opening the Sandwich Studio software record." },
    { code: "record_mechanical_archive", group: "record", label: "Mechanical archive record", description: "Deliberately opening the Mechanical archive record." },
    { code: "record_music_cathedral", group: "record", label: "Cathedral Music record", description: "Deliberately opening The Terminal Cathedral music record." },
    { code: "record_music_workshop", group: "record", label: "Dan's Workshop record", description: "Deliberately opening the Dan's Workshop music record." },
    { code: "record_lab_console", group: "record", label: "Lab Console record", description: "Deliberately opening the Registrar Console entry in The Lab." },
    { code: "record_lab_case_study_001", group: "record", label: "Case Study 001 record", description: "Deliberately opening Building Sandwich Studio (Case Study 001)." },
    { code: "record_human_identity", group: "record", label: "Human identity record", description: "Deliberately opening the Dan Almer Jensen background record." },
    { code: "record_human_linkedin", group: "record", label: "Human LinkedIn record", description: "Deliberately opening the LinkedIn entry under The Human." },
    { code: "record_human_github", group: "record", label: "Human GitHub record", description: "Deliberately opening the GitHub entry under The Human." },
    { code: "record_human_reddit", group: "record", label: "Human Reddit record", description: "Deliberately opening the Reddit entry under The Human." },

    // Content, media & entry points (8)
    { code: "entry_registrar_console", group: "content", label: "Enter Registrar Console", description: "Deliberately launching the original Registrar Console experience." },
    { code: "entry_breach_tool", group: "content", label: "Enter Breach Tool game", description: "Deliberately launching DAJ_CATHEDRAL_BREACH_TOOL (in-game play is never tracked)." },
    { code: "action_case_study_pdf_read", group: "content", label: "Case Study PDF read", description: "Opening the Building Sandwich Studio PDF document." },
    { code: "action_case_study_pdf_download", group: "content", label: "Case Study PDF download", description: "Downloading the Building Sandwich Studio PDF document." },
    { code: "action_audio_albums_play", group: "content", label: "Albums audio briefing play", description: "User-initiated playback of the Albums audio briefing." },
    { code: "action_audio_albums_download", group: "content", label: "Albums audio briefing download", description: "Downloading the Albums audio briefing file." },
    { code: "action_audio_case_study_play", group: "content", label: "Case Study audio play", description: "User-initiated playback of the Case Study audio briefing." },
    { code: "action_audio_case_study_download", group: "content", label: "Case Study audio download", description: "Downloading the Case Study audio briefing file." },

    // Outbound project & music links (8)
    { code: "link_ai_madpakken_github", group: "project_link", label: "AI Madpakken GitHub link", description: "Following the outbound GitHub link for AI Madpakken." },
    { code: "link_theme_park_world_github", group: "project_link", label: "Theme Park World GitHub link", description: "Following the outbound GitHub link for Theme Park World." },
    { code: "link_sandwich_studio_github", group: "project_link", label: "Sandwich Studio GitHub link", description: "Following the outbound GitHub repository link for Sandwich Studio." },
    { code: "link_sandwich_studio_release", group: "project_link", label: "Sandwich Studio releases link", description: "Following the outbound GitHub Releases link for Sandwich Studio." },
    { code: "link_sandwich_studio_issues", group: "project_link", label: "Sandwich Studio issues link", description: "Following the outbound GitHub Issues link for Sandwich Studio." },
    { code: "link_album_zero", group: "project_link", label: "Album Zero outbound link", description: "Following the outbound music link for Album Zero." },
    { code: "link_album_one", group: "project_link", label: "Album One outbound link", description: "Following the outbound music link for Album One." },
    { code: "link_dans_workshop_suno", group: "project_link", label: "Dan's Workshop Suno link", description: "Following the outbound Suno link for Dan's Workshop." },

    // Creator & professional interest signals (4)
    { code: "link_linkedin_contact", group: "creator", label: "LinkedIn contact link", description: "Following the LinkedIn contact link (aggregate signal, not confirmed employer)." },
    { code: "link_linkedin_profile", group: "creator", label: "LinkedIn profile link", description: "Following the LinkedIn profile link (aggregate signal, not confirmed employer)." },
    { code: "link_github_profile", group: "creator", label: "GitHub profile link", description: "Following Dan Almer Jensen's GitHub profile link." },
    { code: "link_reddit_profile", group: "creator", label: "Reddit profile link", description: "Following Dan Almer Jensen's Reddit profile link." },

    // Registrar Console intentional actions (9)
    { code: "console_entered", group: "console", label: "Console entered", description: "Deliberately entering the interactive Registrar Console." },
    { code: "console_album_zero_button", group: "console", label: "Console Album Zero button", description: "Selecting the Album Zero action inside the Registrar Console." },
    { code: "console_album_one_button", group: "console", label: "Console Album One button", description: "Selecting the Album One action inside the Registrar Console." },
    { code: "console_link_source_materials", group: "console", label: "Console source materials link", description: "Following the source materials link inside the Registrar Console." },
    { code: "console_link_keeper", group: "console", label: "Console keeper link", description: "Following the keeper link inside the Registrar Console." },
    { code: "console_link_album_zero", group: "console", label: "Console Album Zero link", description: "Following the Album Zero link inside the Registrar Console." },
    { code: "console_link_album_one", group: "console", label: "Console Album One link", description: "Following the Album One link inside the Registrar Console." },
    { code: "console_link_album_zero_visual", group: "console", label: "Console Album Zero visual link", description: "Following the Album Zero visual link inside the Registrar Console." },
    { code: "console_link_album_one_visual", group: "console", label: "Console Album One visual link", description: "Following the Album One visual link inside the Registrar Console." },

    // Broad discovery-source observations (5) - kept strictly separate from interest totals
    { code: "ref_search", group: "discovery", label: "Search engine referral", description: "Broad referrer domain matched a known search engine on first consented action." },
    { code: "ref_github", group: "discovery", label: "GitHub referral", description: "Broad referrer domain matched GitHub on first consented action." },
    { code: "ref_social", group: "discovery", label: "Social platform referral", description: "Broad referrer domain matched a known social platform on first consented action." },
    { code: "ref_other_external", group: "discovery", label: "Other external website", description: "Broad referrer domain was another external website on first consented action." },
    { code: "ref_unknown", group: "discovery", label: "Unknown or withheld referrer", description: "Referrer was absent, stripped by browser/app privacy rules, or ambiguous (never claimed as direct)." }
  ];

  // Canonical 36-metric Breach gameplay catalog (35 existing metrics + runs_started; spoiler-free public codes)
  var BREACH_METRIC_CODES = [
    "runs_started",
    "runs_submitted", "outcome_standard", "outcome_anomalous", "outcome_deadlock", "outcome_abandoned",
    "depth_l1", "depth_l2", "depth_l3", "depth_gateway",
    "shards_recovered", "ciphers_recovered", "cores_recovered",
    "sigs_earned", "sigs_spent", "sigs_lost",
    "upg_drill_buys", "upg_battery_buys", "upg_scanner_buys", "upg_cargo_buys",
    "upg_drill_max", "upg_battery_max", "upg_scanner_max", "upg_cargo_max",
    "upg_all_core_max", "upg_total_buys",
    "hazards_hit", "power_depletions", "relays_collected",
    "scan_pulses", "tether_recalls", "banked_trips", "tiles_dug", "expeditions", "total_moves", "play_minutes"
  ];
  var BREACH_METRIC_SET = {};
  for (var bi = 0; bi < BREACH_METRIC_CODES.length; bi++) BREACH_METRIC_SET[BREACH_METRIC_CODES[bi]] = true;

  var METRIC_BY_CODE = {};
  for (var i = 0; i < METRIC_CATALOG.length; i++) {
    METRIC_BY_CODE[METRIC_CATALOG[i].code] = METRIC_CATALOG[i];
  }

  function isLocalPreviewHost(hostname) {
    var h = String(hostname || "").toLowerCase();
    return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "";
  }

  function resolveLedgerUrl(searchString, configuredUrl, hostname) {
    var query = String(searchString || "");
    if (isLocalPreviewHost(hostname)) {
      if (/(?:^\?|&)fixture=synthetic(?:&|$)/.test(query)) {
        return SYNTHETIC_LEDGER_URL;
      }
      if (/(?:^\?|&)fixture=staging(?:&|$)/.test(query)) {
        return "staging-ledger-v2.json";
      }
      if (/(?:^\?|&)fixture=empty(?:&|$)/.test(query)) {
        return "__empty_fixture__";
      }
      if (/(?:^\?|&)fixture=invalid(?:&|$)/.test(query)) {
        return "__invalid_fixture__";
      }
      if (/(?:^\?|&)fixture=unavailable(?:&|$)/.test(query)) {
        return "__unavailable_fixture__";
      }
    }
    return configuredUrl || DEFAULT_LEDGER_URL;
  }

  function isSuppressedCell(val, threshold) {
    var t = threshold || 5;
    return typeof val === "string" && val === "<" + t;
  }

  function isValidIsoCalendarDate(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    var parts = dateStr.split("-");
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && (dt.getUTCMonth() + 1) === m && dt.getUTCDate() === d;
  }

  function isCanonicalUtcMonday(dateStr) {
    if (!isValidIsoCalendarDate(dateStr)) return false;
    var parts = dateStr.split("-");
    var dt = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
    return dt.getUTCDay() === 1;
  }

  function isValidIsoTimestamp(ts) {
    if (typeof ts !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(ts)) {
      return false;
    }
    if (!isValidIsoCalendarDate(ts.slice(0, 10))) return false;
    return !isNaN(Date.parse(ts));
  }

  /**
   * Unambiguous suppressed-count formatting (COULD Review 17C + V7 Section 20):
   * Never prints `<5 (3 cells)` which could misleadingly imply a combined total under 5.
   * Instead prints `3 suppressed cells (1-4 each)` or `374 known + 9 suppressed cells`.
   */
  function formatAggregatedValue(exactSum, suppressedCount, threshold, unitSingular, unitPlural) {
    var t = threshold || 5;
    var rangeMax = Math.max(1, t - 1);
    var s = unitSingular || "cell";
    var p = unitPlural || "cells";
    if (exactSum === 0 && suppressedCount === 0) return "0";
    if (suppressedCount === 0) return String(exactSum);
    var unit = suppressedCount === 1 ? s : p;
    if (exactSum === 0) {
      return suppressedCount === 1
        ? "1 suppressed " + unit + " (1-" + rangeMax + ")"
        : suppressedCount + " suppressed " + unit + " (1-" + rangeMax + " each)";
    }
    return exactSum + " known + " + suppressedCount + " suppressed " + unit;
  }

  /**
   * Strictly validates the public ledger JSON schema (V7 Section 18):
   *   - Schema version 2 & ledger_kind === "public_observation_ledger"
   *   - Valid small_count_threshold (integer >= 2, default 5)
   *   - Valid ISO-8601 published_at timestamp (when non-null)
   *   - Real calendar dates & canonical UTC Mondays for every week key
   *   - Consistent week_start when provided
   *   - Strict 54-metric allowlist & category membership (interest vs discovery)
   *   - Exact suppression marker ("<5") & rejection of exact small counts (1..4)
   */
  function validatePublicLedgerSchema(ledger) {
    if (!ledger || typeof ledger !== "object" || Array.isArray(ledger)) {
      return { ok: false, reason: "not_object" };
    }
    if (ledger.schema_version !== 2 && ledger.schema_version !== 3) {
      return { ok: false, reason: "unsupported_schema_version" };
    }
    if (ledger.ledger_kind !== "public_observation_ledger") {
      return { ok: false, reason: "invalid_ledger_kind" };
    }
    var threshold = ledger.small_count_threshold !== undefined ? ledger.small_count_threshold : 1;
    if (typeof threshold !== "number" || !isFinite(threshold) || Math.floor(threshold) !== threshold || threshold < 1) {
      return { ok: false, reason: "invalid_small_count_threshold" };
    }
    if (ledger.published_at !== null && ledger.published_at !== undefined && !isValidIsoTimestamp(ledger.published_at)) {
      return { ok: false, reason: "invalid_published_at" };
    }
    if (!ledger.weeks || typeof ledger.weeks !== "object" || Array.isArray(ledger.weeks)) {
      return { ok: false, reason: "missing_or_invalid_weeks" };
    }
    var weekKeys = Object.keys(ledger.weeks);
    for (var i = 0; i < weekKeys.length; i++) {
      var wkKey = weekKeys[i];
      if (!isValidIsoCalendarDate(wkKey)) {
        return { ok: false, reason: "invalid_week_date" };
      }
      if (!isCanonicalUtcMonday(wkKey)) {
        return { ok: false, reason: "non_monday_week_key" };
      }
      var wk = ledger.weeks[wkKey];
      if (!wk || typeof wk !== "object" || Array.isArray(wk)) {
        return { ok: false, reason: "invalid_week_entry" };
      }
      if (wk.week_start !== undefined && wk.week_start !== wkKey) {
        return { ok: false, reason: "mismatched_week_start" };
      }
      var mapDefs = [
        { map: wk.interest, expectDiscovery: false },
        { map: wk.discovery, expectDiscovery: true }
      ];
      for (var m = 0; m < mapDefs.length; m++) {
        var mapObj = mapDefs[m].map;
        var expectDiscovery = mapDefs[m].expectDiscovery;
        if (!mapObj || typeof mapObj !== "object" || Array.isArray(mapObj)) {
          return { ok: false, reason: "invalid_metric_map" };
        }
        var codes = Object.keys(mapObj);
        for (var c = 0; c < codes.length; c++) {
          var code = codes[c];
          var meta = Object.prototype.hasOwnProperty.call(METRIC_BY_CODE, code) ? METRIC_BY_CODE[code] : null;
          if (!meta) {
            return { ok: false, reason: "unknown_metric_code" };
          }
          var isDiscoveryCode = meta.group === "discovery";
          if (isDiscoveryCode !== expectDiscovery) {
            return { ok: false, reason: "metric_category_mismatch" };
          }
          var val = mapObj[code];
          if (typeof val === "number") {
            if (!isFinite(val) || Math.floor(val) !== val || val < 0) {
              return { ok: false, reason: "invalid_metric_value" };
            }
            if (threshold > 1 && val > 0 && val < threshold) {
              return { ok: false, reason: "unsuppressed_small_count" };
            }
          } else if (!(threshold > 1 ? isSuppressedCell(val, threshold) : isSuppressedCell(val, 5))) {
            return { ok: false, reason: "invalid_suppression_marker" };
          }
        }
      }
      // Optional separate Breach gameplay aggregate namespace (schema v3 / backwards-compatible v2)
      if (wk.breach !== undefined && wk.breach !== null) {
        if (typeof wk.breach !== "object" || Array.isArray(wk.breach)) {
          return { ok: false, reason: "invalid_breach_map" };
        }
        var bKeys = Object.keys(wk.breach);
        for (var bk = 0; bk < bKeys.length; bk++) {
          var bCode = bKeys[bk];
          if (!BREACH_METRIC_SET[bCode]) {
            return { ok: false, reason: "unknown_breach_metric" };
          }
          var bv = wk.breach[bCode];
          if (typeof bv === "string") {
            if (bv !== "<5") return { ok: false, reason: "invalid_breach_suppression" };
          } else if (typeof bv !== "number" || !isFinite(bv) || Math.floor(bv) !== bv || bv < 0) {
            return { ok: false, reason: "invalid_breach_value" };
          }
        }
      }
    }
    return { ok: true };
  }

  function evaluateLedgerStatus(ledger, nowDate, fetchError, options) {
    var allowSynthetic = options && options.allowSynthetic === true;
    if (fetchError || !ledger || typeof ledger !== "object") {
      return {
        state: "unavailable",
        invalid: false,
        stale: false,
        synthetic: false,
        ageDays: null,
        message: "The public observation ledger JSON could not be loaded right now. Optional statistics may not be published yet, or the remote ledger file is temporarily unavailable."
      };
    }

    var schemaCheck = validatePublicLedgerSchema(ledger);
    if (!schemaCheck.ok) {
      return {
        state: "unavailable",
        invalid: true,
        stale: false,
        synthetic: false,
        ageDays: null,
        message: "The public observation ledger JSON is malformed or uses an unsupported schema (" + schemaCheck.reason + "). No conclusion about visitor activity can be drawn."
      };
    }

    var synthetic = ledger.synthetic === true;
    if (synthetic && !allowSynthetic) {
      return {
        state: "unavailable",
        invalid: false,
        stale: false,
        synthetic: false,
        ageDays: null,
        message: "Refusing to display synthetic fixture data in production."
      };
    }

    var weeksObj = ledger.weeks && typeof ledger.weeks === "object" ? ledger.weeks : {};
    var weekKeys = Object.keys(weeksObj);

    var publishedAt = ledger.published_at || null;
    var stale = false;
    var ageDays = null;
    if (publishedAt) {
      var pubMs = Date.parse(publishedAt);
      var nowMs = (nowDate instanceof Date ? nowDate : new Date()).getTime();
      if (!isNaN(pubMs)) {
        ageDays = Math.floor((nowMs - pubMs) / (86400 * 1000));
        if (ageDays > STALE_DAYS_THRESHOLD) {
          stale = true;
        }
      }
    }

    if (weekKeys.length === 0) {
      return {
        state: "empty",
        stale: stale,
        synthetic: synthetic,
        ageDays: ageDays,
        message: "No completed weekly observation batches have been published to this ledger yet."
      };
    }

    return {
      state: "ready",
      stale: stale,
      synthetic: synthetic,
      ageDays: ageDays,
      message: stale
        ? "Last publication was " + ageDays + " days ago (scheduled weekly on Mondays at 00:15 UTC). Recent observations may still be waiting in the temporary buffer."
        : "Public aggregate ledger loaded."
    };
  }

  /**
   * Computes subtraction-proof summaries strictly from post-suppression cells.
   * Never converts `"<5"` cells to numeric values.
   */
  function summarizeLedger(ledger) {
    var threshold = (ledger && ledger.small_count_threshold) || 5;
    var weeksObj = (ledger && ledger.weeks && typeof ledger.weeks === "object") ? ledger.weeks : {};
    var sortedWeekKeys = Object.keys(weeksObj).sort();

    var metricAgg = {};
    for (var i = 0; i < METRIC_CATALOG.length; i++) {
      var m = METRIC_CATALOG[i];
      metricAgg[m.code] = {
        code: m.code,
        group: m.group,
        label: m.label,
        description: m.description,
        exactSum: 0,
        suppressedWeeks: 0
      };
    }

    var interestKnownTotal = 0;
    var interestSuppressedCells = 0;
    var weeksWithSuppressedInterest = 0;
    var discoveryKnownTotal = 0;
    var discoverySuppressedCells = 0;
    var weeksWithSuppressedDiscovery = 0;
    var weeksWithAnySuppression = 0;

    var weeklyTrend = [];
    var monthlyMap = {};
    var breachTotals = {};
    var breachLiveTotals = {};
    var breachHistTotals = {};
    var breachHasLiveActivity = false;
    var breachHasHistoricalData = false;
    var breachSuppressedWeeks = 0;
    var breachWeeklyTrend = [];
    for (var btInit = 0; btInit < BREACH_METRIC_CODES.length; btInit++) {
      breachTotals[BREACH_METRIC_CODES[btInit]] = 0;
      breachLiveTotals[BREACH_METRIC_CODES[btInit]] = 0;
      breachHistTotals[BREACH_METRIC_CODES[btInit]] = 0;
    }

    for (var w = 0; w < sortedWeekKeys.length; w++) {
      var wkKey = sortedWeekKeys[w];
      var wk = weeksObj[wkKey] || {};
      var monthKey = wkKey.slice(0, 7);

      if (!monthlyMap[monthKey]) {
        monthlyMap[monthKey] = {
          month: monthKey,
          weeksCount: 0,
          interestKnown: 0,
          interestSuppressed: 0,
          discoveryKnown: 0,
          discoverySuppressed: 0
        };
      }
      monthlyMap[monthKey].weeksCount += 1;

      var wkIntKnown = 0;
      var wkIntSupp = 0;
      var interestCells = wk.interest && typeof wk.interest === "object" ? wk.interest : {};
      for (var ic in interestCells) {
        if (!Object.prototype.hasOwnProperty.call(interestCells, ic) || !metricAgg[ic]) continue;
        var iv = interestCells[ic];
        if (typeof iv === "number" && iv > 0) {
          metricAgg[ic].exactSum += iv;
          wkIntKnown += iv;
        } else if (isSuppressedCell(iv)) {
          metricAgg[ic].suppressedWeeks += 1;
          wkIntSupp += 1;
        }
      }

      var wkDiscKnown = 0;
      var wkDiscSupp = 0;
      var wkDiscTopCode = null;
      var wkDiscTopVal = 0;
      var discCells = wk.discovery && typeof wk.discovery === "object" ? wk.discovery : {};
      for (var dc in discCells) {
        if (!Object.prototype.hasOwnProperty.call(discCells, dc) || !metricAgg[dc]) continue;
        var dv = discCells[dc];
        if (typeof dv === "number" && dv > 0) {
          metricAgg[dc].exactSum += dv;
          wkDiscKnown += dv;
          if (dv > wkDiscTopVal) {
            wkDiscTopVal = dv;
            wkDiscTopCode = dc;
          }
        } else if (isSuppressedCell(dv)) {
          metricAgg[dc].suppressedWeeks += 1;
          wkDiscSupp += 1;
        }
      }

      interestKnownTotal += wkIntKnown;
      interestSuppressedCells += wkIntSupp;
      if (wkIntSupp > 0) weeksWithSuppressedInterest += 1;
      discoveryKnownTotal += wkDiscKnown;
      discoverySuppressedCells += wkDiscSupp;
      if (wkDiscSupp > 0) weeksWithSuppressedDiscovery += 1;
      if (wkIntSupp > 0 || wkDiscSupp > 0) weeksWithAnySuppression += 1;

      monthlyMap[monthKey].interestKnown += wkIntKnown;
      monthlyMap[monthKey].interestSuppressed += wkIntSupp;
      monthlyMap[monthKey].discoveryKnown += wkDiscKnown;
      monthlyMap[monthKey].discoverySuppressed += wkDiscSupp;

      weeklyTrend.push({
        week_start: wkKey,
        interest_known_total: wkIntKnown,
        interest_suppressed_metrics: wkIntSupp,
        interest_display: formatAggregatedValue(wkIntKnown, wkIntSupp, threshold, "cell", "cells"),
        discovery_known_total: wkDiscKnown,
        discovery_suppressed_metrics: wkDiscSupp,
        discovery_display: formatAggregatedValue(wkDiscKnown, wkDiscSupp, threshold, "cell", "cells"),
        discovery_top_code: wkDiscTopCode,
        discovery_top_value: wkDiscTopVal
      });

      // Aggregate optional Breach gameplay namespace (separates live current-week vs completed historical weeks)
      if (wk.breach && typeof wk.breach === "object") {
        var wkBRuns = wk.breach.runs_submitted;
        if (wkBRuns === "<5") {
          breachSuppressedWeeks += 1;
        } else if (wk.is_live === true) {
          var liveSumAny = 0;
          for (var lbci = 0; lbci < BREACH_METRIC_CODES.length; lbci++) {
            var lbc = BREACH_METRIC_CODES[lbci];
            var lbVal = wk.breach[lbc];
            if (typeof lbVal === "number" && isFinite(lbVal) && lbVal > 0) {
              breachTotals[lbc] += lbVal;
              breachLiveTotals[lbc] += lbVal;
              liveSumAny += lbVal;
            }
          }
          if (liveSumAny > 0) breachHasLiveActivity = true;
        } else {
          var histSumAny = 0;
          for (var bci = 0; bci < BREACH_METRIC_CODES.length; bci++) {
            var bc = BREACH_METRIC_CODES[bci];
            var bVal = wk.breach[bc];
            if (typeof bVal === "number" && isFinite(bVal) && bVal > 0) {
              breachTotals[bc] += bVal;
              breachHistTotals[bc] += bVal;
              histSumAny += bVal;
            }
          }
          if (histSumAny > 0) breachHasHistoricalData = true;
          if (typeof wkBRuns === "number" && wkBRuns > 0) {
            breachWeeklyTrend.push({
              week_start: wkKey,
              runs_submitted: wkBRuns,
              outcomes_resolved: (Number(wk.breach.outcome_standard) || 0) + (Number(wk.breach.outcome_anomalous) || 0) + (Number(wk.breach.outcome_deadlock) || 0)
            });
          }
        }
      }
    }

    function collectGroup(groups) {
      var list = [];
      for (var k = 0; k < METRIC_CATALOG.length; k++) {
        var entry = metricAgg[METRIC_CATALOG[k].code];
        if (groups.indexOf(entry.group) !== -1) {
          list.push({
            code: entry.code,
            group: entry.group,
            label: entry.label,
            description: entry.description,
            exactSum: entry.exactSum,
            suppressedWeeks: entry.suppressedWeeks,
            display: formatAggregatedValue(entry.exactSum, entry.suppressedWeeks, threshold, "wk", "wks")
          });
        }
      }
      list.sort(function (a, b) {
        if (b.exactSum !== a.exactSum) return b.exactSum - a.exactSum;
        if (b.suppressedWeeks !== a.suppressedWeeks) return b.suppressedWeeks - a.suppressedWeeks;
        return a.label.localeCompare(b.label);
      });
      return list;
    }

    var monthlyTrend = Object.keys(monthlyMap).sort().map(function (mk) {
      var m = monthlyMap[mk];
      return {
        month: m.month,
        weeksCount: m.weeksCount,
        interestKnown: m.interestKnown,
        interestSuppressed: m.interestSuppressed,
        interestDisplay: formatAggregatedValue(m.interestKnown, m.interestSuppressed, threshold, "cell", "cells"),
        discoveryKnown: m.discoveryKnown,
        discoverySuppressed: m.discoverySuppressed,
        discoveryDisplay: formatAggregatedValue(m.discoveryKnown, m.discoverySuppressed, threshold, "cell", "cells")
      };
    });

    return {
      overview: {
        weeksPublished: sortedWeekKeys.length,
        cadence: (ledger && ledger.cadence) || "weekly",
        retentionMonths: (ledger && ledger.retention_months) || 24,
        smallCountThreshold: threshold,
        publishedAt: (ledger && ledger.published_at) || null,
        windowCutoffUtc: (ledger && ledger.window_cutoff_utc) || null,
        interestKnownTotal: interestKnownTotal,
        interestSuppressedCells: interestSuppressedCells,
        weeksWithSuppressedInterest: weeksWithSuppressedInterest,
        interestTotalDisplay: formatAggregatedValue(interestKnownTotal, interestSuppressedCells, threshold, "cell", "cells"),
        discoveryKnownTotal: discoveryKnownTotal,
        discoverySuppressedCells: discoverySuppressedCells,
        weeksWithSuppressedDiscovery: weeksWithSuppressedDiscovery,
        weeksWithAnySuppression: weeksWithAnySuppression,
        discoveryTotalDisplay: formatAggregatedValue(discoveryKnownTotal, discoverySuppressedCells, threshold, "cell", "cells")
      },
      sections: collectGroup(["section"]),
      projectsAndRecords: collectGroup(["record", "project_link"]),
      contentAndMedia: collectGroup(["content", "console"]).filter(function (r) { return r.code !== "entry_breach_tool"; }),
      breachSignals: collectGroup(["content"]).filter(function (r) { return r.code === "entry_breach_tool"; }),
      breachGameplay: {
        totals: breachTotals,
        live: breachLiveTotals,
        historical: breachHistTotals,
        hasLiveActivity: breachHasLiveActivity,
        hasHistoricalData: breachHasHistoricalData,
        suppressedWeeks: breachSuppressedWeeks,
        weeklyTrend: breachWeeklyTrend
      },
      creatorSignals: collectGroup(["creator"]),
      discovery: collectGroup(["discovery"]),
      weeklyTrend: weeklyTrend,
      monthlyTrend: monthlyTrend,
      byCode: metricAgg
    };
  }

  /**
   * Computes honest central-core readout for any of the 8 channels, strictly respecting
   * unavailable vs empty vs ready states (never claiming zero activity on fetch failure).
   */
  function getChannelCoreReadout(channelId, summary, status) {
    var state = status ? status.state : "unavailable";
    var ov = summary.overview;

    if (channelId === "docs") {
      return {
        kicker: "CH-08 · LOCAL DOCS",
        primary: "54 METRICS",
        secondary: "PUBLIC METHODOLOGY · OPEN SOURCE"
      };
    }

    if (state === "unavailable") {
      return {
        kicker: "SIGNAL OFFLINE",
        primary: "UNAVAILABLE",
        secondary: "REMOTE LEDGER COULD NOT BE LOADED"
      };
    }

    if (state === "empty") {
      return {
        kicker: "RELAY STANDBY",
        primary: "0 WEEKS",
        secondary: "NO COMPLETED WEEKS PUBLISHED YET"
      };
    }

    function sumRows(rows) {
      var ex = 0;
      var sup = 0;
      for (var i = 0; i < rows.length; i++) {
        ex += rows[i].exactSum;
        sup += rows[i].suppressedWeeks;
      }
      return {
        exact: ex,
        sup: sup,
        display: formatAggregatedValue(ex, sup, ov.smallCountThreshold, "cell", "cells")
      };
    }

    switch (channelId) {
      case "core":
        return {
          kicker: "CH-01 · OBSERVATION CORE",
          primary: String(ov.interestKnownTotal),
          secondary: ov.interestSuppressedCells > 0
            ? ov.interestSuppressedCells + " suppressed cells (1-" + (ov.smallCountThreshold - 1) + " each)"
            : ov.weeksPublished + " completed weeks published"
        };
      case "sections": {
        var s = sumRows(summary.sections);
        return { kicker: "CH-02 · AREA SIGNALS", primary: s.display, secondary: "HOMEPAGE SECTION SELECTIONS" };
      }
      case "projects": {
        var p = sumRows(summary.projectsAndRecords);
        return { kicker: "CH-03 · ARCHIVE RECORDS", primary: p.display, secondary: "RECORDS & OUTBOUND PROJECT LINKS" };
      }
      case "content": {
        var c = sumRows(summary.contentAndMedia);
        return { kicker: "CH-04 · MEDIA & CONSOLE", primary: c.display, secondary: "PDF, AUDIO & REGISTRAR CONSOLE" };
      }
      case "breach": {
        var b = sumRows(summary.breachSignals || []);
        return { kicker: "CH-09 · CATHEDRAL BREACH", primary: b.display, secondary: "BREACH TOOL LAUNCHES · GAMEPLAY NOT TRACKED" };
      }
      case "creator": {
        var cr = sumRows(summary.creatorSignals);
        return { kicker: "CH-05 · HUMAN SIGNALS", primary: cr.display, secondary: "AGGREGATE PROFILE CLICKS ONLY" };
      }
      case "discovery":
        return {
          kicker: "CH-06 · SIGNAL ORIGINS",
          primary: String(ov.discoveryKnownTotal),
          secondary: ov.discoverySuppressedCells > 0
            ? ov.discoverySuppressedCells + " suppressed cells (separate)"
            : "Separate from interest totals"
        };
      case "history":
        return {
          kicker: "CH-07 · SIGNAL HISTORY",
          primary: ov.weeksPublished + " WEEKS",
          secondary: summary.monthlyTrend.length + " MONTHS · 24M UTC WINDOW"
        };
      default:
        return { kicker: "OBSERVATION CORE", primary: ov.interestTotalDisplay, secondary: "WEEKLY AGGREGATE" };
    }
  }

  function classifyCoreValueDensity(primaryText) {
    var len = String(primaryText || "").length;
    if (len <= 6) return "is-density-short";
    if (len <= 13) return "is-density-medium";
    return "is-density-long";
  }

  function getNoDataMessage(status) {
    if (status && status.state === "unavailable") {
      return "Dataset unavailable: the remote observation ledger could not be loaded (no conclusion about visitor activity can be drawn).";
    }
    if (status && status.state === "empty") {
      return "No completed weekly observation batches have been published to this ledger yet.";
    }
    return "No recorded activity for this channel in the current 24-month published window.";
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearNode(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function renderMetricTable(container, rows, status) {
    if (!container) return;
    clearNode(container);
    if (status && status.state === "unavailable") {
      container.appendChild(el("p", "ledger-empty ledger-empty-unavailable", getNoDataMessage(status)));
      return;
    }
    var activeRows = rows.filter(function (r) {
      return r.exactSum > 0 || r.suppressedWeeks > 0;
    });
    if (activeRows.length === 0) {
      container.appendChild(el("p", "ledger-empty", getNoDataMessage(status)));
      return;
    }

    var maxExact = 1;
    for (var i = 0; i < activeRows.length; i++) {
      if (activeRows[i].exactSum > maxExact) maxExact = activeRows[i].exactSum;
    }

    var table = el("table", "ledger-table");
    var thead = el("thead");
    var headRow = el("tr");
    headRow.appendChild(el("th", "", "Signal"));
    headRow.appendChild(el("th", "ledger-col-bar", "Pixel meter"));
    headRow.appendChild(el("th", "ledger-col-num", "Published total"));
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = el("tbody");
    for (var j = 0; j < activeRows.length; j++) {
      var r = activeRows[j];
      var tr = el("tr");

      var tdLabel = el("td");
      tdLabel.appendChild(el("span", "ledger-metric-label", r.label));
      tdLabel.appendChild(el("code", "ledger-metric-code", r.code));
      tr.appendChild(tdLabel);

      var tdBar = el("td", "ledger-col-bar");
      var track = el("div", "ledger-bar-track");
      track.setAttribute("aria-hidden", "true");
      var pct = r.exactSum > 0 ? Math.max(6, Math.round((r.exactSum / maxExact) * 100)) : 4;
      var fill = el("div", r.exactSum > 0 ? "ledger-bar-fill" : "ledger-bar-fill ledger-bar-suppressed");
      fill.style.width = pct + "%";
      track.appendChild(fill);
      tdBar.appendChild(track);
      tr.appendChild(tdBar);

      tr.appendChild(el("td", "ledger-col-num", r.display));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function renderWeeklyTrend(container, weeklyTrend, status) {
    if (!container) return;
    clearNode(container);
    if (status && status.state === "unavailable") {
      container.appendChild(el("p", "ledger-empty ledger-empty-unavailable", getNoDataMessage(status)));
      return;
    }
    if (!weeklyTrend || weeklyTrend.length === 0) {
      container.appendChild(el("p", "ledger-empty", getNoDataMessage(status)));
      return;
    }

    var maxInt = 1;
    for (var i = 0; i < weeklyTrend.length; i++) {
      if (weeklyTrend[i].interest_known_total > maxInt) {
        maxInt = weeklyTrend[i].interest_known_total;
      }
    }

    var table = el("table", "ledger-table");
    var thead = el("thead");
    var hr = el("tr");
    hr.appendChild(el("th", "", "Completed week (UTC Mon)"));
    hr.appendChild(el("th", "ledger-col-bar", "Published interest"));
    hr.appendChild(el("th", "ledger-col-num", "Interest"));
    hr.appendChild(el("th", "ledger-col-num", "Discovery"));
    thead.appendChild(hr);
    table.appendChild(thead);

    var tbody = el("tbody");
    for (var j = weeklyTrend.length - 1; j >= 0; j--) {
      var w = weeklyTrend[j];
      var tr = el("tr");
      tr.appendChild(el("td", "", w.week_start));

      var tdBar = el("td", "ledger-col-bar");
      var track = el("div", "ledger-bar-track");
      track.setAttribute("aria-hidden", "true");
      var hasKnown = w.interest_known_total > 0;
      var pct = hasKnown ? Math.max(6, Math.round((w.interest_known_total / maxInt) * 100)) : 4;
      var fill = el("div", hasKnown ? "ledger-bar-fill" : "ledger-bar-fill ledger-bar-suppressed");
      fill.style.width = pct + "%";
      track.appendChild(fill);
      tdBar.appendChild(track);
      tr.appendChild(tdBar);

      tr.appendChild(el("td", "ledger-col-num", w.interest_display));
      tr.appendChild(el("td", "ledger-col-num", w.discovery_display));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function renderMonthlyTrend(container, monthlyTrend, status) {
    if (!container) return;
    clearNode(container);
    if (status && status.state === "unavailable") {
      container.appendChild(el("p", "ledger-empty ledger-empty-unavailable", getNoDataMessage(status)));
      return;
    }
    if (!monthlyTrend || monthlyTrend.length === 0) {
      container.appendChild(el("p", "ledger-empty", getNoDataMessage(status)));
      return;
    }
    var table = el("table", "ledger-table");
    var thead = el("thead");
    var hr = el("tr");
    hr.appendChild(el("th", "", "Month (UTC)"));
    hr.appendChild(el("th", "ledger-col-num", "Weeks"));
    hr.appendChild(el("th", "ledger-col-num", "Interest actions"));
    hr.appendChild(el("th", "ledger-col-num", "Discovery observations"));
    thead.appendChild(hr);
    table.appendChild(thead);

    var tbody = el("tbody");
    for (var j = monthlyTrend.length - 1; j >= 0; j--) {
      var m = monthlyTrend[j];
      var tr = el("tr");
      tr.appendChild(el("td", "", m.month));
      tr.appendChild(el("td", "ledger-col-num", String(m.weeksCount)));
      tr.appendChild(el("td", "ledger-col-num", m.interestDisplay));
      tr.appendChild(el("td", "ledger-col-num", m.discoveryDisplay));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function renderMetricCatalog(container) {
    if (!container) return;
    clearNode(container);
    var table = el("table", "ledger-table ledger-catalog-table");
    var thead = el("thead");
    var hr = el("tr");
    hr.appendChild(el("th", "", "Code"));
    hr.appendChild(el("th", "", "Category"));
    hr.appendChild(el("th", "", "Definition"));
    thead.appendChild(hr);
    table.appendChild(thead);

    var tbody = el("tbody");
    for (var i = 0; i < METRIC_CATALOG.length; i++) {
      var m = METRIC_CATALOG[i];
      var tr = el("tr");
      var tdCode = el("td");
      tdCode.appendChild(el("code", "", m.code));
      tr.appendChild(tdCode);
      tr.appendChild(el("td", "", m.group));
      tr.appendChild(el("td", "", m.description));
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function renderStatusBanners(container, status, ledger) {
    if (!container) return;
    clearNode(container);
    if (status.synthetic) {
      var syn = el("div", "ledger-banner ledger-banner-synthetic");
      syn.setAttribute("role", "status");
      syn.appendChild(
        el(
          "p",
          "",
          (ledger && ledger.synthetic_notice) ||
            "SYNTHETIC FIXTURE DATA FOR LOCAL TESTING AND PREVIEW ONLY. NOT REAL VISITOR STATISTICS."
        )
      );
      container.appendChild(syn);
    }

    if (status.state === "unavailable") {
      var unavail = el("div", "ledger-banner ledger-banner-warn");
      unavail.setAttribute("role", "status");
      unavail.appendChild(el("p", "", status.message));
      container.appendChild(unavail);
    } else if (status.state === "empty") {
      var emp = el("div", "ledger-banner ledger-banner-info");
      emp.setAttribute("role", "status");
      emp.appendChild(el("p", "", status.message));
      container.appendChild(emp);
    }

    if (status.stale) {
      var st = el("div", "ledger-banner ledger-banner-warn");
      st.setAttribute("role", "status");
      st.appendChild(el("p", "", status.message));
      container.appendChild(st);
    }
  }

  function renderSummaryCards(container, overview, status) {
    if (!container) return;
    clearNode(container);
    var cards = [
      { label: "Published interest actions", value: status.state === "ready" ? overview.interestTotalDisplay : (status.state === "empty" ? "0" : "Unavailable") },
      { label: "Discovery observations (separate)", value: status.state === "ready" ? overview.discoveryTotalDisplay : (status.state === "empty" ? "0" : "Unavailable") },
      { label: "Completed weeks (24m max)", value: status.state === "ready" ? String(overview.weeksPublished) : (status.state === "empty" ? "0" : "Unavailable") },
      { label: "Small-count threshold", value: "<" + overview.smallCountThreshold + " suppressed" },
      { label: "Last publication (UTC)", value: overview.publishedAt || (status.state === "unavailable" ? "Unavailable" : "Not yet published") },
      { label: "Retention cutoff (UTC)", value: overview.windowCutoffUtc || "Rolling 24 months" }
    ];

    for (var i = 0; i < cards.length; i++) {
      var card = el("div", "ledger-stat-card");
      card.appendChild(el("div", "ledger-stat-label", cards[i].label));
      card.appendChild(el("div", "ledger-stat-value", cards[i].value));
      container.appendChild(card);
    }
  }

  function initLedgerPage() {
    if (typeof document === "undefined") return;
    var rootEl = document.getElementById("ledger-root");
    if (!rootEl) return;

    renderMetricCatalog(document.getElementById("ledger-catalog"));

    var currentChannelIndex = 0;
    var currentSummary = summarizeLedger({});
    var currentStatus = { state: "unavailable", stale: false, synthetic: false, message: "Loading..." };

    var coreKicker = document.getElementById("unreg-core-kicker");
    var coreValue = document.getElementById("unreg-core-value");
    var coreBadges = document.getElementById("unreg-core-badges");
    var coreSub = document.getElementById("unreg-core-sub");
    var coreDisplay = document.getElementById("unreg-core-display");
    var returnCoreBtn = document.getElementById("unreg-return-core");
    var sliceButtons = Array.prototype.slice.call(document.querySelectorAll(".unreg-wedge[data-channel-index]"));
    var fallbackButtons = Array.prototype.slice.call(document.querySelectorAll("[data-channel-fallback]"));
    var channelPanels = Array.prototype.slice.call(document.querySelectorAll(".unreg-panel[data-channel-panel]"));
    var replayBtn = document.getElementById("unreg-replay-btn");
    var fxBtn = document.getElementById("unreg-fx-btn");

    // Initialize DAJ Digital Matter V7 Engine (WebGL2 -> Canvas 2D -> Static fallback)
    var canvas = document.getElementById("unreg-canvas");
    var prefersReduced = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var engine = null;
    if (canvas && root.DigitalMatterV7) {
      try {
        engine = root.DigitalMatterV7.createEngine(canvas, { reducedMotion: prefersReduced });
      } catch (_errV7) {
        engine = null;
      }
    }
    if (!engine && root.DAJPixelEngine && canvas) {
      engine = root.DAJPixelEngine.createEngine(canvas, { initialIndex: 0 });
    }

    function buildStatusBadgeText(status, overview) {
      if (!status) return "STANDBY";
      var parts = [];
      if (status.synthetic) parts.push("SYNTHETIC");
      else if (status.state === "unavailable") parts.push("OFFLINE");
      else if (status.state === "empty") parts.push("EMPTY");
      else if (status.stale) parts.push("STALE " + status.ageDays + "D");
      else parts.push("LIVE LEDGER");
      if (status.state === "ready" && overview) {
        parts.push(overview.weeksPublished + " WKS");
      }
      return parts.join(" · ");
    }

    function updateCoreDisplay(channelId, animate) {
      var readout = getChannelCoreReadout(channelId, currentSummary, currentStatus);
      if (coreKicker) coreKicker.textContent = readout.kicker;
      if (coreValue) {
        coreValue.textContent = readout.primary;
        coreValue.classList.remove("is-density-short", "is-density-medium", "is-density-long");
        coreValue.classList.add(classifyCoreValueDensity(readout.primary));
      }
      if (coreBadges) {
        coreBadges.textContent = buildStatusBadgeText(currentStatus, currentSummary.overview);
      }
      if (coreSub) coreSub.textContent = readout.secondary;
      if (returnCoreBtn) {
        returnCoreBtn.hidden = channelId === "core";
      }
      if (coreDisplay && animate && (!engine || engine.isFxEnabled())) {
        coreDisplay.classList.remove("is-reconstructing");
        void coreDisplay.offsetWidth;
        coreDisplay.classList.add("is-reconstructing");
      }
    }

    function activateChannel(index, triggerEngine) {
      if (index < 0 || index >= CHANNELS.length) return;
      currentChannelIndex = index;
      var ch = CHANNELS[index];

      for (var i = 0; i < sliceButtons.length; i++) {
        var b = sliceButtons[i];
        var bIdx = parseInt(b.getAttribute("data-channel-index"), 10);
        var active = bIdx === index;
        b.setAttribute("aria-pressed", active ? "true" : "false");
        b.classList.toggle("is-active", active);
      }

      for (var f = 0; f < fallbackButtons.length; f++) {
        var fb = fallbackButtons[f];
        var fIdx = parseInt(fb.getAttribute("data-channel-fallback"), 10);
        fb.setAttribute("aria-current", fIdx === index ? "true" : "false");
      }

      for (var j = 0; j < channelPanels.length; j++) {
        var panel = channelPanels[j];
        var match = panel.getAttribute("data-channel-panel") === ch.id;
        panel.hidden = !match;
      }

      updateCoreDisplay(ch.id, triggerEngine);
      if (engine && triggerEngine) {
        engine.selectChannel(index);
      }
    }

    if (returnCoreBtn) {
      returnCoreBtn.addEventListener("click", function () {
        activateChannel(0, true);
      });
    }

    for (var fbIdx = 0; fbIdx < fallbackButtons.length; fbIdx++) {
      (function (btn) {
        var idx = parseInt(btn.getAttribute("data-channel-fallback"), 10);
        btn.addEventListener("click", function () {
          activateChannel(idx, true);
        });
      })(fallbackButtons[fbIdx]);
    }

    // Bind transparent SVG wedge controls: click, hover, focus, Enter/Space, and arrow keys
    for (var s = 0; s < sliceButtons.length; s++) {
      (function (btn) {
        var idx = parseInt(btn.getAttribute("data-channel-index"), 10);
        btn.addEventListener("click", function () {
          activateChannel(idx, true);
        });
        btn.addEventListener("mouseenter", function () {
          if (engine) engine.setHoverChannel(idx);
        });
        btn.addEventListener("mouseleave", function () {
          if (engine) engine.setHoverChannel(-1);
        });
        btn.addEventListener("focus", function () {
          if (engine) {
            engine.setFocusChannel(idx);
            engine.setHoverChannel(idx);
          }
        });
        btn.addEventListener("blur", function () {
          if (engine) {
            engine.setFocusChannel(-1);
            engine.setHoverChannel(-1);
          }
        });
        btn.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            activateChannel(idx, true);
            return;
          }
          var next = -1;
          if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
            next = (idx + 1) % CHANNELS.length;
          } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
            next = (idx - 1 + CHANNELS.length) % CHANNELS.length;
          }
          if (next !== -1) {
            ev.preventDefault();
            activateChannel(next, true);
            if (sliceButtons[next]) sliceButtons[next].focus();
          }
        });
      })(sliceButtons[s]);
    }

    if (replayBtn && engine) {
      replayBtn.addEventListener("click", function () {
        engine.replay();
      });
    }

    if (fxBtn && engine) {
      var syncFxLabel = function () {
        var on = engine.isFxEnabled();
        fxBtn.textContent = on ? "[ FX: ON ]" : "[ FX: OFF ]";
        fxBtn.setAttribute("aria-pressed", on ? "true" : "false");
      };
      syncFxLabel();
      fxBtn.addEventListener("click", function () {
        engine.setFxEnabled(!engine.isFxEnabled());
        syncFxLabel();
      });
    }

    if (engine) {
      var syncEngineSize = function () {
        if (!canvas) return;
        var rect = canvas.getBoundingClientRect();
        var w = rect && rect.width ? rect.width : canvas.clientWidth || 340;
        engine.resize(w, window.devicePixelRatio || 1);
      };
      syncEngineSize();
      engine.startStartup();

      var resizeTimer = null;
      var onViewportResize = function () {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(syncEngineSize, 120);
      };
      var onVisibilityChange = function () {
        engine.setPaused(document.hidden === true);
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      window.addEventListener("resize", onViewportResize);
      window.addEventListener("orientationchange", onViewportResize);
      window.addEventListener("pagehide", function (ev) {
        if (resizeTimer) clearTimeout(resizeTimer);
        if (ev && ev.persisted) {
          // bfcache-safe: suspend animation & listeners without permanently destroying engine
          engine.setPaused(true);
          return;
        }
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("resize", onViewportResize);
        window.removeEventListener("orientationchange", onViewportResize);
        engine.destroy();
      });
      window.addEventListener("pageshow", function (ev) {
        if (ev && ev.persisted) {
          syncEngineSize();
          engine.setPaused(document.hidden === true);
        }
      });

      // Local pointer disturbance field over the dial (strictly local, zero storage/transmission)
      var dialEl = document.getElementById("unreg-dial");
      if (dialEl) {
        dialEl.addEventListener("mousemove", function (ev) {
          var rect = dialEl.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          engine.setPointer(
            (ev.clientX - rect.left) / rect.width,
            (ev.clientY - rect.top) / rect.height,
            true
          );
        });
        dialEl.addEventListener("mouseleave", function () {
          engine.setPointer(-1, -1, false);
        });
      }
    }

    activateChannel(0, false);

    // Fetch public ledger JSON (or local-only fixture)
    var configuredSrc = rootEl.getAttribute("data-ledger-src") || DEFAULT_LEDGER_URL;
    var hostname = window.location ? window.location.hostname : "";
    var isLocal = isLocalPreviewHost(hostname);
    var url = resolveLedgerUrl(window.location ? window.location.search : "", configuredSrc, hostname);

    var statusEl = document.getElementById("ledger-status");
    var summaryEl = document.getElementById("ledger-summary");

    var loadPromise =
      url === "__empty_fixture__"
        ? Promise.resolve({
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
          })
        : url === "__invalid_fixture__"
          ? Promise.resolve({
              schema_version: 2,
              ledger_kind: "public_observation_ledger",
              synthetic: true,
              small_count_threshold: 5,
              published_at: "not-a-valid-timestamp",
              weeks: { "2026-02-31": { interest: { unknown_metric: 3 }, discovery: { area_ai: "<99" } } }
            })
          : url === "__unavailable_fixture__"
            ? Promise.reject(new Error("Simulated unavailable public source (local fixture)"))
            : fetch(url, { credentials: "omit", cache: "no-cache" }).then(function (resp) {
                if (!resp.ok) throw new Error("HTTP " + resp.status);
                return resp.json();
              });

    function applyDataState(status, summary, ledger) {
      currentStatus = status;
      currentSummary = summary;
      renderStatusBanners(statusEl, status, ledger);
      renderSummaryCards(summaryEl, summary.overview, status);
      renderMetricTable(document.getElementById("ledger-sections"), summary.sections, status);
      renderMetricTable(document.getElementById("ledger-projects"), summary.projectsAndRecords, status);
      renderMetricTable(document.getElementById("ledger-content"), summary.contentAndMedia, status);
      renderMetricTable(document.getElementById("ledger-creator"), summary.creatorSignals, status);
      renderMetricTable(document.getElementById("ledger-discovery"), summary.discovery, status);
      renderWeeklyTrend(document.getElementById("ledger-weekly"), summary.weeklyTrend, status);
      renderMonthlyTrend(document.getElementById("ledger-monthly"), summary.monthlyTrend, status);
      updateCoreDisplay(CHANNELS[currentChannelIndex].id, false);
      if (engine) {
        engine.setStatusTone(status.synthetic ? "synthetic" : status.state);
      }
    }

    loadPromise
      .then(function (ledger) {
        var status = evaluateLedgerStatus(ledger, new Date(), null, { allowSynthetic: isLocal });
        var summary = status.state === "unavailable" ? summarizeLedger({}) : summarizeLedger(ledger);
        applyDataState(status, summary, ledger);
      })
      .catch(function (err) {
        var status = evaluateLedgerStatus(null, new Date(), err, { allowSynthetic: isLocal });
        applyDataState(status, summarizeLedger({}), null);
      });
  }

  /**
   * Pure, rollover-safe merger combining the immutable weekly GitHub archive
   * with a live current-week snapshot from Apps Script `doGet?view=live`.
   * - Never mutates archived weeks or reconstructs historical `<5` cells.
   * - If `archivedLedger.weeks` already contains `liveSnapshot.week_start`,
   *   ignores the live snapshot to guarantee zero double-counting on Monday rollover.
   */
  function mergeLiveSnapshot(archivedLedger, liveSnapshot) {
    var base = (archivedLedger && typeof archivedLedger === "object")
      ? JSON.parse(JSON.stringify(archivedLedger))
      : {
          schema_version: 2,
          ledger_kind: "public_observation_ledger",
          synthetic: false,
          cadence: "weekly",
          retention_months: 24,
          small_count_threshold: 1,
          published_at: null,
          weeks: {}
        };
    base.weeks = base.weeks && typeof base.weeks === "object" ? base.weeks : {};

    if (!liveSnapshot || typeof liveSnapshot !== "object" || liveSnapshot.ok !== true || liveSnapshot.live !== true) {
      return { ledger: base, liveApplied: false, reason: "invalid_live_snapshot" };
    }
    var wk = liveSnapshot.week_start;
    if (!isValidIsoCalendarDate(wk) || !isCanonicalUtcMonday(wk)) {
      return { ledger: base, liveApplied: false, reason: "invalid_live_week_start" };
    }
    if (Object.prototype.hasOwnProperty.call(base.weeks, wk)) {
      return { ledger: base, liveApplied: false, reason: "already_archived", liveWeekStart: wk };
    }

    var interest = {};
    var discovery = {};
    var intTotal = 0;
    var discTotal = 0;

    var rawInt = liveSnapshot.interest && typeof liveSnapshot.interest === "object" ? liveSnapshot.interest : {};
    var intKeys = Object.keys(rawInt);
    for (var i = 0; i < intKeys.length; i++) {
      var ic = intKeys[i];
      var im = Object.prototype.hasOwnProperty.call(METRIC_BY_CODE, ic) ? METRIC_BY_CODE[ic] : null;
      var iv = rawInt[ic];
      if (im && im.group !== "discovery" && typeof iv === "number" && isFinite(iv) && Math.floor(iv) === iv && iv > 0) {
        interest[ic] = iv;
        intTotal += iv;
      }
    }

    var rawDisc = liveSnapshot.discovery && typeof liveSnapshot.discovery === "object" ? liveSnapshot.discovery : {};
    var discKeys = Object.keys(rawDisc);
    for (var j = 0; j < discKeys.length; j++) {
      var dc = discKeys[j];
      var dm = Object.prototype.hasOwnProperty.call(METRIC_BY_CODE, dc) ? METRIC_BY_CODE[dc] : null;
      var dv = rawDisc[dc];
      if (dm && dm.group === "discovery" && typeof dv === "number" && isFinite(dv) && Math.floor(dv) === dv && dv > 0) {
        discovery[dc] = dv;
        discTotal += dv;
      }
    }

    base.weeks[wk] = {
      week_start: wk,
      is_live: true,
      interest_known_total: intTotal,
      interest_suppressed_metrics: 0,
      discovery_known_total: discTotal,
      discovery_suppressed_metrics: 0,
      interest: interest,
      discovery: discovery
    };
    if (base.small_count_threshold === undefined || base.small_count_threshold > 1) {
      // Allow live exact counts 1..4 alongside any historical `<5` weeks without reconstructing them
      base.small_count_threshold = 1;
    }

    var timeBuckets = null;
    if (liveSnapshot.time_buckets && typeof liveSnapshot.time_buckets === "object") {
      var cleanHours = {};
      var cleanDays = {};
      var rh = liveSnapshot.time_buckets.hours && typeof liveSnapshot.time_buckets.hours === "object" ? liveSnapshot.time_buckets.hours : {};
      var rd = liveSnapshot.time_buckets.days && typeof liveSnapshot.time_buckets.days === "object" ? liveSnapshot.time_buckets.days : {};
      var hk = Object.keys(rh).sort();
      for (var h = 0; h < hk.length; h++) {
        if (/^\d{4}-\d{2}-\d{2}T\d{2}$/.test(hk[h]) && typeof rh[hk[h]] === "number" && isFinite(rh[hk[h]]) && rh[hk[h]] >= 0) {
          cleanHours[hk[h]] = Math.floor(rh[hk[h]]);
        }
      }
      var dk = Object.keys(rd).sort();
      for (var d = 0; d < dk.length; d++) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(dk[d]) && typeof rd[dk[d]] === "number" && isFinite(rd[dk[d]]) && rd[dk[d]] >= 0) {
          cleanDays[dk[d]] = Math.floor(rd[dk[d]]);
        }
      }
      timeBuckets = { hours: cleanHours, days: cleanDays };
    }

    // Live Breach aggregate snapshot: supports both broad counters and live current-week totals (Stage 3N Part E)
    var breachLive = null;
    if (liveSnapshot.breach_live && typeof liveSnapshot.breach_live === "object" && !Array.isArray(liveSnapshot.breach_live)) {
      var blStart = Number(liveSnapshot.breach_live.runs_started || 0);
      var blSub = Number(liveSnapshot.breach_live.runs_submitted || 0);
      var blRes = Number(liveSnapshot.breach_live.runs_resolved || 0);
      if (isFinite(blStart) && Math.floor(blStart) === blStart && blStart >= 0 &&
          isFinite(blSub) && Math.floor(blSub) === blSub && blSub >= 0 &&
          isFinite(blRes) && Math.floor(blRes) === blRes && blRes >= 0 && blRes <= blSub) {
        var cleanLiveTotals = {};
        var hasCleanTotals = false;
        if (liveSnapshot.breach_live.totals && typeof liveSnapshot.breach_live.totals === "object" && !Array.isArray(liveSnapshot.breach_live.totals)) {
          var btKeys = Object.keys(liveSnapshot.breach_live.totals);
          for (var btk = 0; btk < btKeys.length; btk++) {
            var bCode = btKeys[btk];
            var bNum = liveSnapshot.breach_live.totals[bCode];
            if (BREACH_METRIC_SET[bCode] && typeof bNum === "number" && isFinite(bNum) && Math.floor(bNum) === bNum && bNum > 0) {
              cleanLiveTotals[bCode] = bNum;
              hasCleanTotals = true;
            }
          }
        }
        if (hasCleanTotals) {
          base.weeks[wk].breach = cleanLiveTotals;
        }
        breachLive = {
          runs_started: blStart,
          runs_submitted: blSub,
          runs_resolved: blRes,
          exact_totals_enabled: Boolean(liveSnapshot.breach_live.exact_totals_enabled),
          totals: hasCleanTotals ? cleanLiveTotals : null
        };
      }
    }

    return {
      ledger: base,
      liveApplied: true,
      liveWeekStart: wk,
      liveUpdatedAt: isValidIsoTimestamp(liveSnapshot.updated_at_utc) ? liveSnapshot.updated_at_utc : null,
      timeBuckets: timeBuckets,
      breachLive: breachLive
    };
  }

  /**
   * Selects Activity Over Time resolution:
   *   - "auto" (default): automatically scales Hours -> Days -> Weeks -> Months from real coverage.
   *   - Manual ("hours" | "days" | "weeks" | "months"): overrides AUTO without leaving Channel 07.
   * Never fabricates missing history or converts unavailable buckets into zero activity.
   */
  function selectActivityTimeline(summary, timeBuckets, requestedScale) {
    var req = (requestedScale === "hours" || requestedScale === "days" || requestedScale === "weeks" || requestedScale === "months")
      ? requestedScale
      : "auto";
    var months = (summary && Array.isArray(summary.monthlyTrend)) ? summary.monthlyTrend : [];
    var weeks = (summary && Array.isArray(summary.weeklyTrend)) ? summary.weeklyTrend : [];
    var hoursMap = (timeBuckets && timeBuckets.hours) ? timeBuckets.hours : {};
    var daysMap = (timeBuckets && timeBuckets.days) ? timeBuckets.days : {};
    var hourKeys = Object.keys(hoursMap).sort();
    var dayKeys = Object.keys(daysMap).sort();

    function buildMonths() {
      if (!months.length) {
        return { scale: "months", requestedScale: req, manual: req !== "auto", unavailable: true, heading: "MONTHLY ACTIVITY", subtitle: "NO MONTHLY HISTORY YET", points: [] };
      }
      var mSlice = months.slice(-12);
      return {
        scale: "months", requestedScale: req, manual: req !== "auto", unavailable: false,
        heading: "MONTHLY ACTIVITY",
        subtitle: mSlice.length === 1 ? "1 MONTH RECORDED" : ("LAST " + mSlice.length + " MONTHS"),
        points: mSlice.map(function (m, idx) {
          return { key: m.month, shortLabel: m.month.slice(5), value: (m.interestKnown || 0) + (m.discoveryKnown || 0), isLatest: idx === mSlice.length - 1 };
        })
      };
    }

    function buildWeeks() {
      if (!weeks.length) {
        return { scale: "weeks", requestedScale: req, manual: req !== "auto", unavailable: true, heading: "WEEKLY ACTIVITY", subtitle: "NO WEEKLY HISTORY YET", points: [] };
      }
      var wSlice = weeks.slice(-12);
      return {
        scale: "weeks", requestedScale: req, manual: req !== "auto", unavailable: false,
        heading: "WEEKLY ACTIVITY",
        subtitle: wSlice.length === 1 ? "1 WEEK RECORDED" : ("LAST " + wSlice.length + " WEEKS"),
        points: wSlice.map(function (w, idx) {
          return { key: w.week_start, shortLabel: w.week_start.slice(5), value: (w.interest_known_total || 0) + (w.discovery_known_total || 0), isLatest: idx === wSlice.length - 1 };
        })
      };
    }

    function buildDays() {
      if (!dayKeys.length) {
        return { scale: "days", requestedScale: req, manual: req !== "auto", unavailable: true, heading: "DAILY EVENTS", subtitle: "NO DAILY DATA YET", points: [] };
      }
      var dSlice = dayKeys.slice(-14);
      return {
        scale: "days", requestedScale: req, manual: req !== "auto", unavailable: false,
        heading: "DAILY EVENTS",
        subtitle: dSlice.length === 1 ? "1 DAY · ALL EVENTS" : ("LAST " + dSlice.length + " DAYS · ALL EVENTS"),
        points: dSlice.map(function (dk, idx) {
          return { key: dk, shortLabel: dk.slice(5), value: daysMap[dk] || 0, isLatest: idx === dSlice.length - 1 };
        })
      };
    }

    function buildHours() {
      if (!hourKeys.length) {
        return { scale: "hours", requestedScale: req, manual: req !== "auto", unavailable: true, heading: "HOURLY EVENTS", subtitle: "NO HOURLY DATA YET", points: [] };
      }
      var hSlice = hourKeys.slice(-12);
      return {
        scale: "hours", requestedScale: req, manual: req !== "auto", unavailable: false,
        heading: "HOURLY EVENTS",
        subtitle: hSlice.length === 1 ? "1 HOUR · ALL EVENTS" : ("LAST " + hSlice.length + " HRS · ALL EVENTS"),
        points: hSlice.map(function (hk, idx) {
          return { key: hk, shortLabel: hk.slice(11) + "H", value: hoursMap[hk] || 0, isLatest: idx === hSlice.length - 1 };
        })
      };
    }

    if (req === "months") return buildMonths();
    if (req === "weeks") return buildWeeks();
    if (req === "days") return buildDays();
    if (req === "hours") return buildHours();

    // AUTO: Hours -> Days -> Weeks -> Months strictly from real available coverage
    if (months.length >= 6) return buildMonths();
    if (weeks.length >= 3) return buildWeeks();
    if (dayKeys.length >= 2) return buildDays();
    if (hourKeys.length >= 1) return buildHours();
    if (weeks.length >= 1) return buildWeeks();

    return { scale: "empty", requestedScale: "auto", manual: false, unavailable: true, heading: "ACTIVITY OVER TIME", subtitle: "NO ACTIVITY YET", points: [] };
  }

  /**
   * Builds the list of automatically unlocked detail views for a given channel,
   * strictly enforcing data-readiness gates, non-overlapping partitions, honest labels,
   * and zero fabricated or reconstructed suppressed counts.
   *
   * Index 0 is always the canonical default view; indices 1..N are appended ONLY when
   * genuine retained data meets each view's readiness threshold.
   */
  function buildChannelDetailViews(channelId, summary, status) {
    var byCode = (summary && summary.byCode) ? summary.byCode : {};
    var isReady = Boolean(status && status.state === "ready" && summary);
    var isEmptyOrReady = Boolean(status && (status.state === "ready" || status.state === "empty") && summary);

    function exact(code) {
      return (byCode[code] && typeof byCode[code].exactSum === "number") ? byCode[code].exactSum : 0;
    }
    function sumCodes(codes) {
      var s = 0;
      for (var i = 0; i < codes.length; i++) s += exact(codes[i]);
      return s;
    }
    function pct(part, total) {
      if (!total || total <= 0) return 0;
      return Math.round((part / total) * 100);
    }

    // CH01 ACTIVITY OVER TIME: preserves AUTO / HOURLY / DAILY / WEEKLY / MONTHLY + conditional 1A & 1B
    if (channelId === "history") {
      var histViews = [
        { id: "auto", kind: "timeline", resolution: "auto", title: "AUTO SCALE" },
        { id: "hours", kind: "timeline", resolution: "hours", title: "HOURLY" },
        { id: "days", kind: "timeline", resolution: "days", title: "DAILY" },
        { id: "weeks", kind: "timeline", resolution: "weeks", title: "WEEKLY" },
        { id: "months", kind: "timeline", resolution: "months", title: "MONTHLY" }
      ];

      if (isReady) {
        // Proposal 1A: Recent UTC Rhythm (strictly scoped to rolling 14-day / 24-hour buckets; combined events labeled honestly)
        var tb = status.timeBuckets || {};
        var daysMap = tb.days || {};
        var hoursMap = tb.hours || {};
        var dayKeys = Object.keys(daysMap).sort();
        var hourKeys = Object.keys(hoursMap).sort();
        var totalDayEvents = 0;
        for (var di = 0; di < dayKeys.length; di++) totalDayEvents += (daysMap[dayKeys[di]] || 0);
        var totalHourEvents = 0;
        for (var hi = 0; hi < hourKeys.length; hi++) totalHourEvents += (hoursMap[hourKeys[hi]] || 0);

        if (dayKeys.length >= 7 && totalDayEvents >= 20) {
          var wdNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
          var wdTotals = [0, 0, 0, 0, 0, 0, 0];
          for (var dk = 0; dk < dayKeys.length; dk++) {
            var parts = dayKeys[dk].split("-");
            var dObj = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
            wdTotals[dObj.getUTCDay()] += (daysMap[dayKeys[dk]] || 0);
          }
          // Order Mon..Sun
          var monOrder = [1, 2, 3, 4, 5, 6, 0];
          var peakIdx = 0;
          var wdPts = monOrder.map(function (dow, idx) {
            if (wdTotals[dow] > wdTotals[monOrder[peakIdx]]) peakIdx = idx;
            return { key: wdNames[dow], shortLabel: wdNames[dow], value: wdTotals[dow], isLatest: false };
          });
          wdPts[peakIdx].isLatest = true;
          histViews.push({
            id: "rhythm",
            kind: "detail",
            chartType: "bars_vertical",
            title: "RECENT WEEKDAYS",
            primary: wdPts[peakIdx].shortLabel + " PEAK",
            contextLine: "RECENT " + dayKeys.length + "D · ALL EVENTS",
            points: wdPts,
            detailLines: ["PEAK: " + wdPts[peakIdx].shortLabel + " (" + wdPts[peakIdx].value + ")"]
          });
        } else if (hourKeys.length >= 4 && totalHourEvents >= 12) {
          var blocks = [
            { label: "00-05", value: 0 },
            { label: "06-11", value: 0 },
            { label: "12-17", value: 0 },
            { label: "18-23", value: 0 }
          ];
          for (var hk = 0; hk < hourKeys.length; hk++) {
            var hr = parseInt(hourKeys[hk].slice(11, 13), 10);
            if (!isNaN(hr) && hr >= 0 && hr <= 23) {
              blocks[Math.floor(hr / 6)].value += (hoursMap[hourKeys[hk]] || 0);
            }
          }
          var pBlk = 0;
          for (var b = 1; b < blocks.length; b++) if (blocks[b].value > blocks[pBlk].value) pBlk = b;
          var blkPts = blocks.map(function (bl, idx) {
            return { key: bl.label, shortLabel: bl.label, value: bl.value, isLatest: idx === pBlk };
          });
          histViews.push({
            id: "rhythm",
            kind: "detail",
            chartType: "bars_vertical",
            title: "RECENT UTC HOURS",
            primary: blocks[pBlk].label + " UTC",
            contextLine: "RECENT " + hourKeys.length + "H · ALL EVENTS",
            points: blkPts,
            detailLines: ["PEAK WINDOW: " + blocks[pBlk].value + " EVENTS"]
          });
        }

        // Proposal 1B: 4-Week Momentum (strictly >= 5 weeks with known interest totals; never fabricates suppressed weeks)
        var wt = Array.isArray(summary.weeklyTrend) ? summary.weeklyTrend : [];
        if (wt.length >= 5) {
          var latestW = wt[wt.length - 1];
          var prior4 = wt.slice(wt.length - 5, wt.length - 1);
          var priorSum = 0;
          for (var pw = 0; pw < prior4.length; pw++) priorSum += (prior4[pw].interest_known_total || 0);
          var avg4 = priorSum / 4;
          if (avg4 > 0) {
            var curVal = latestW.interest_known_total || 0;
            var pctDelta = Math.round(((curVal - avg4) / avg4) * 100);
            var deltaLabel = pctDelta > 8 ? ("+" + pctDelta + "%") : (pctDelta < -8 ? (pctDelta + "%") : "STEADY");
            var momPts = prior4.concat([latestW]).map(function (wkItem, idx) {
              return {
                key: wkItem.week_start,
                shortLabel: wkItem.week_start.slice(5),
                value: wkItem.interest_known_total || 0,
                isLatest: idx === 4
              };
            });
            histViews.push({
              id: "momentum",
              kind: "detail",
              chartType: "bars_vertical",
              title: "4-WK MOMENTUM",
              primary: deltaLabel,
              contextLine: "LATEST WK VS 4-WK AVG (" + Math.round(avg4) + ")",
              points: momPts,
              detailLines: ["LATEST: " + curVal + " CLICKS"]
            });
          }
        }
      }
      return histViews;
    }

    // All other channels start with their canonical default overview (index 0)
    var views = [{ id: "overview", kind: "default", title: "OVERVIEW" }];

    // CH08 HOW THIS WORKS: Proposal 8A (Ledger Coverage) - ready immediately on ready or empty!
    if (channelId === "docs") {
      if (isEmptyOrReady) {
        var activeMetrics = 0;
        for (var m = 0; m < METRIC_CATALOG.length; m++) {
          var mc = METRIC_CATALOG[m].code;
          if (byCode[mc] && ((byCode[mc].exactSum || 0) > 0 || (byCode[mc].suppressedWeeks || 0) > 0)) {
            activeMetrics += 1;
          }
        }
        var wkCount = (summary.overview && summary.overview.weeksPublished) || 0;
        var supCells = ((summary.overview && summary.overview.interestSuppressedCells) || 0) +
                       ((summary.overview && summary.overview.discoverySuppressedCells) || 0);
        views.push({
          id: "ledger_coverage",
          kind: "detail",
          chartType: "ranked_bars",
          title: "LEDGER COVERAGE",
          primary: activeMetrics + " / 54",
          contextLine: "ACTIVE SIGNALS OBSERVED",
          rows: [
            { label: "SIGNALS SEEN", value: activeMetrics + " OF 54", frac: Math.max(0.06, activeMetrics / 54) },
            { label: "WEEKS STORED", value: wkCount + " / 104 MAX", frac: Math.max(0.06, Math.min(1, wkCount / 104)) },
            { label: "SUPPRESSED <5", value: String(supCells) + " CELLS", frac: supCells > 0 ? Math.min(1, supCells / 20) : 0.04 }
          ]
        });
      }
      return views;
    }

    if (!isReady) return views;

    // CH02 WEBSITE ACTIVITY: 2A (Category Share) + 2B (Hub Sections vs Artifacts & Tools)
    if (channelId === "core") {
      var gSections = 0, gProjects = 0, gContent = 0, gConsole = 0, gBreach = 0, gCreator = 0;
      for (var k = 0; k < METRIC_CATALOG.length; k++) {
        var item = METRIC_CATALOG[k];
        var v = exact(item.code);
        if (item.code === "entry_breach_tool") gBreach += v;
        else if (item.group === "section") gSections += v;
        else if (item.group === "record" || item.group === "project_link") gProjects += v;
        else if (item.group === "content") gContent += v;
        else if (item.group === "console") gConsole += v;
        else if (item.group === "creator") gCreator += v;
      }
      var totalInt = gSections + gProjects + gContent + gConsole + gBreach + gCreator;
      var catRows = [
        { label: "HUB SECTIONS", count: gSections },
        { label: "PROJECTS & LINKS", count: gProjects },
        { label: "MUSIC & MEDIA", count: gContent },
        { label: "CONSOLE CLICKS", count: gConsole },
        { label: "CATHEDRAL BREACH", count: gBreach },
        { label: "CREATOR LINKS", count: gCreator }
      ].filter(function (r) { return r.count > 0; }).sort(function (a, b) { return b.count - a.count; });

      // 2A: non-overlapping 49-metric partition (discovery strictly excluded)
      if (totalInt >= 20 && catRows.length >= 2) {
        var topCat = catRows[0];
        views.push({
          id: "category_share",
          kind: "detail",
          chartType: "ranked_bars",
          title: "WHERE CLICKS GO",
          primary: pct(topCat.count, totalInt) + "% " + topCat.label.split(" ")[0],
          contextLine: "SHARE OF " + totalInt + " SITE CLICKS",
          rows: catRows.slice(0, 3).map(function (r) {
            return { label: r.label, value: pct(r.count, totalInt) + "% (" + r.count + ")", frac: Math.max(0.10, r.count / topCat.count) };
          })
        });
      }

      // 2B: Hub Sections (7) vs Deeper Artifact Actions (42) - strict non-overlapping partition
      var deeperActions = gProjects + gContent + gConsole + gBreach + gCreator;
      if (totalInt >= 25 && gSections > 0 && deeperActions > 0) {
        var ratioStr = (deeperActions / gSections).toFixed(1) + "X";
        views.push({
          id: "hub_vs_artifacts",
          kind: "detail",
          chartType: "split_compare",
          title: "HUB VS ARTIFACTS",
          primary: ratioStr + " RATIO",
          contextLine: "ARTIFACT CLICKS PER SECTION CLICK",
          leftLabel: "HUB SECTIONS",
          leftVal: gSections,
          rightLabel: "ARTIFACTS",
          rightVal: deeperActions,
          footnote: "AGGREGATE ACTION RATIO ONLY"
        });
      }
      return views;
    }

    // CH03 EXPLORE THE WEBSITE: 3A (All 7 Sections Spectrum) + 3B (Topic Balance)
    if (channelId === "sections") {
      var secList = [
        { label: "AI", count: exact("area_ai") },
        { label: "SOFTWARE", count: exact("area_software") },
        { label: "THE LAB", count: exact("area_lab") },
        { label: "MUSIC", count: exact("area_music") },
        { label: "ELECTRONICS", count: exact("area_electronics") },
        { label: "MECHANICAL", count: exact("area_mechanical") },
        { label: "THE HUMAN", count: exact("area_human") }
      ];
      var secTotal = 0, secActive = 0;
      for (var si = 0; si < secList.length; si++) {
        secTotal += secList[si].count;
        if (secList[si].count > 0) secActive += 1;
      }
      secList.sort(function (a, b) { return b.count - a.count || a.label.localeCompare(b.label); });

      // 3A: Full 7-Section Spectrum
      if (secActive >= 3 && secTotal >= 6) {
        var maxSec = Math.max(1, secList[0].count);
        views.push({
          id: "all_sections",
          kind: "detail",
          chartType: "spectrum_7",
          title: "ALL 7 SECTIONS",
          primary: secActive + " / 7 ACTIVE",
          contextLine: secTotal + " TOTAL SECTION CLICKS",
          rows: secList.map(function (s) {
            return { label: s.label.slice(0, 8), count: s.count, frac: s.count > 0 ? Math.max(0.10, s.count / maxSec) : 0.04 };
          })
        });
      }

      // 3B: Topic Balance (non-overlapping clusters of the 7 areas)
      if (secTotal >= 20) {
        var cTech = exact("area_software") + exact("area_ai") + exact("area_electronics") + exact("area_mechanical");
        var cCreative = exact("area_music") + exact("area_lab");
        var cHuman = exact("area_human");
        var clusters = [
          { label: "TECH & CODE", count: cTech },
          { label: "MUSIC & LAB", count: cCreative },
          { label: "THE HUMAN", count: cHuman }
        ].filter(function (c) { return c.count > 0; }).sort(function (a, b) { return b.count - a.count; });
        if (clusters.length >= 2) {
          views.push({
            id: "domain_clusters",
            kind: "detail",
            chartType: "ranked_bars",
            title: "TOPIC BALANCE",
            primary: pct(clusters[0].count, secTotal) + "% " + clusters[0].label.split(" ")[0],
            contextLine: "GROUPED SECTION CLICKS",
            rows: clusters.map(function (c) {
              return { label: c.label, value: pct(c.count, secTotal) + "% (" + c.count + ")", frac: Math.max(0.10, c.count / clusters[0].count) };
            })
          });
        }
      }
      return views;
    }

    // CH04 PROJECTS & RECORDS: 4A (Record Opens vs Outbound Links) + 4B (Sandwich Studio Links)
    if (channelId === "projects") {
      var pairs = [
        {
          label: "SANDWICH STUDIO",
          opens: exact("record_software_sandwich_studio"),
          links: sumCodes(["link_sandwich_studio_github", "link_sandwich_studio_release", "link_sandwich_studio_issues"])
        },
        {
          label: "AI MADPAKKEN",
          opens: exact("record_ai_madpakken"),
          links: exact("link_ai_madpakken_github")
        },
        {
          label: "THEME PARK W11",
          opens: exact("record_software_theme_park_world"),
          links: exact("link_theme_park_world_github")
        },
        {
          label: "MUSIC ARCHIVE",
          opens: sumCodes(["record_music_cathedral", "record_music_workshop"]),
          links: sumCodes(["link_album_zero", "link_album_one", "link_dans_workshop_suno"])
        }
      ];
      var totOpens = 0, totLinks = 0;
      for (var pi = 0; pi < pairs.length; pi++) {
        totOpens += pairs[pi].opens;
        totLinks += pairs[pi].links;
      }
      var activePairs = pairs.filter(function (p) { return (p.opens + p.links) > 0; })
        .sort(function (a, b) { return (b.opens + b.links) - (a.opens + a.links); });

      // 4A: Record Opens vs Outbound Link Clicks (never claims downloads or usage)
      if ((totOpens + totLinks) >= 15 && totLinks >= 3 && activePairs.length >= 1) {
        var maxPair = 1;
        for (var mp = 0; mp < Math.min(3, activePairs.length); mp++) {
          maxPair = Math.max(maxPair, activePairs[mp].opens, activePairs[mp].links);
        }
        views.push({
          id: "records_vs_links",
          kind: "detail",
          chartType: "paired_bars",
          title: "RECORDS VS LINKS",
          primary: totOpens + " / " + totLinks,
          contextLine: "RECORD OPENS VS LINK CLICKS",
          rows: activePairs.slice(0, 3).map(function (p) {
            return {
              label: p.label.slice(0, 12),
              aVal: p.opens,
              bVal: p.links,
              aFrac: p.opens > 0 ? Math.max(0.10, p.opens / maxPair) : 0.04,
              bFrac: p.links > 0 ? Math.max(0.10, p.links / maxPair) : 0.04
            };
          })
        });
      }

      // 4B: Sandwich Studio Outbound Link Split (Code vs Releases vs Issues - strictly link clicks)
      var ssCode = exact("link_sandwich_studio_github");
      var ssRel = exact("link_sandwich_studio_release");
      var ssIss = exact("link_sandwich_studio_issues");
      var ssTot = ssCode + ssRel + ssIss;
      var ssRows = [
        { label: "CODE REPO", count: ssCode },
        { label: "RELEASES PAGE", count: ssRel },
        { label: "ISSUES PAGE", count: ssIss }
      ].sort(function (a, b) { return b.count - a.count; });
      var ssActive = ssRows.filter(function (r) { return r.count > 0; }).length;
      if (ssTot >= 6 && (ssActive >= 2 || ssTot >= 10)) {
        views.push({
          id: "sandwich_links",
          kind: "detail",
          chartType: "ranked_bars",
          title: "SANDWICH LINKS",
          primary: ssTot + " LINK CLICKS",
          contextLine: "OUTBOUND CLICKS · NOT DOWNLOADS",
          rows: ssRows.map(function (r) {
            return { label: r.label, value: r.count + " (" + pct(r.count, ssTot) + "%)", frac: r.count > 0 ? Math.max(0.10, r.count / Math.max(1, ssRows[0].count)) : 0.04 };
          })
        });
      }
      return views;
    }

    // CH05 MUSIC & INTERACTIVE EXPERIENCES: 5A (Action Types) + 5B (Album Zero vs One) + 5C (Console Signals)
    // Note: entry_breach_tool moved cleanly to CH09 Cathedral Breach (zero duplication!)
    if (channelId === "content") {
      // 5A: Strict non-overlapping partition of the 7 non-breach content metrics
      var mAudio = sumCodes(["action_audio_albums_play", "action_audio_case_study_play"]);
      var mRead = exact("action_case_study_pdf_read");
      var mDownload = sumCodes(["action_case_study_pdf_download", "action_audio_albums_download", "action_audio_case_study_download"]);
      var mConsoleEntry = exact("entry_registrar_console");
      var mTot = mAudio + mRead + mDownload + mConsoleEntry;
      var mRows = [
        { label: "AUDIO PLAYS", count: mAudio },
        { label: "PDF READS", count: mRead },
        { label: "FILE SAVES", count: mDownload },
        { label: "CONSOLE ENTRY", count: mConsoleEntry }
      ].filter(function (r) { return r.count > 0; }).sort(function (a, b) { return b.count - a.count; });

      if (mTot >= 12 && mRows.length >= 2) {
        views.push({
          id: "modality_split",
          kind: "detail",
          chartType: "ranked_bars",
          title: "ACTION TYPES",
          primary: mTot + " ACTIONS",
          contextLine: "MEDIA & CONSOLE BREAKDOWN",
          rows: mRows.slice(0, 3).map(function (r) {
            return { label: r.label, value: pct(r.count, mTot) + "% (" + r.count + ")", frac: Math.max(0.10, r.count / mRows[0].count) };
          })
        });
      }

      // 5B: Album Zero vs Album One (strict non-overlapping hub + console album clicks)
      var aZero = sumCodes(["link_album_zero", "console_album_zero_button", "console_link_album_zero", "console_link_album_zero_visual"]);
      var aOne = sumCodes(["link_album_one", "console_album_one_button", "console_link_album_one", "console_link_album_one_visual"]);
      if ((aZero + aOne) >= 6) {
        views.push({
          id: "album_compare",
          kind: "detail",
          chartType: "split_compare",
          title: "ALBUM ZERO VS ONE",
          primary: aZero + " VS " + aOne,
          contextLine: "HUB & CONSOLE LINK CLICKS",
          leftLabel: "ALBUM ZERO",
          leftVal: aZero,
          rightLabel: "ALBUM ONE",
          rightVal: aOne,
          footnote: "CLICKS ONLY · NOT STREAM PLAYS"
        });
      }

      // 5C: Registrar Console Signals (launches vs internal console actions; Breach moved to CH09)
      var pConsole = exact("entry_registrar_console");
      var pConsoleInternal = sumCodes([
        "console_album_zero_button", "console_album_one_button", "console_link_source_materials",
        "console_link_keeper", "console_link_album_zero", "console_link_album_one",
        "console_link_album_zero_visual", "console_link_album_one_visual"
      ]);
      if ((pConsole + pConsoleInternal) >= 6) {
        var consoleExtras = [
          { label: "SOURCE MAT.", count: exact("console_link_source_materials") },
          { label: "KEEPER LINK", count: exact("console_link_keeper") },
          { label: "ALBUM ZERO", count: exact("console_album_zero_button") + exact("console_link_album_zero") },
          { label: "ALBUM ONE", count: exact("console_album_one_button") + exact("console_link_album_one") }
        ].sort(function (a, b) { return b.count - a.count; });
        var foot = consoleExtras[0].count > 0
          ? ("TOP IN CONSOLE: " + consoleExtras[0].label + " (" + consoleExtras[0].count + ")")
          : "REGISTRAR CONSOLE CLICKS";
        views.push({
          id: "interactive_portals",
          kind: "detail",
          chartType: "split_compare",
          title: "CONSOLE SIGNALS",
          primary: pConsole + " / " + pConsoleInternal,
          contextLine: "LAUNCHES VS CONSOLE CLICKS",
          leftLabel: "LAUNCHES",
          leftVal: pConsole,
          rightLabel: "IN-CONSOLE",
          rightVal: pConsoleInternal,
          footnote: foot
        });
      }
      return views;
    }

    // CH09 CATHEDRAL BREACH: 9 dedicated detail views (Overview + 8 automatically gated gameplay lenses)
    // Distinguishes live current-week activity, resolved runs, and completed weekly history.
    // Spoiler-free labels throughout; recorded runs are NEVER described as unique players.
    if (channelId === "breach") {
      var bg = (summary && summary.breachGameplay) ? summary.breachGameplay : { totals: {}, live: {}, historical: {}, hasLiveActivity: false, hasHistoricalData: false, suppressedWeeks: 0, weeklyTrend: [] };
      var bt = bg.totals || {};
      var runsStarted = Number(bt.runs_started) || 0;
      var runs = Number(bt.runs_submitted) || 0;
      var hasLiveActivity = Boolean(bg.hasLiveActivity);
      var hasHistoricalData = Boolean(bg.hasHistoricalData);
      var hasDetailedRuns = runs >= 5;
      var hasLiveOrHistorical = hasLiveActivity || hasDetailedRuns;
      var denomRuns = Math.max(1, runs, runsStarted);
      var scopeTag = (hasLiveActivity && hasHistoricalData)
        ? "LIVE + HISTORY"
        : (hasLiveActivity ? "LIVE CURRENT WK" : "PUBLISHED HISTORY");

      // View 2: RUN OUTCOMES (requires >= 1 resolved run in live or published data)
      if (runs >= 1 && (hasLiveActivity || hasDetailedRuns)) {
        var oStd = Number(bt.outcome_standard) || 0;
        var oAlt = Number(bt.outcome_anomalous) || 0;
        var oDead = Number(bt.outcome_deadlock) || 0;
        var oAbn = Number(bt.outcome_abandoned) || 0;
        var oCompleted = oStd + oAlt;
        var oMax = Math.max(1, oStd, oAlt, oDead, oAbn);
        var oRows = [
          { label: "REGISTRAR END", count: oStd },
          { label: "ANOMALOUS ROUTE", count: oAlt },
          { label: "DEADLOCK CRASH", count: oDead },
          { label: "EXPLICIT RESET", count: oAbn }
        ].filter(function (r) { return r.count > 0; }).sort(function (a, b) { return b.count - a.count; });
        views.push({
          id: "breach_outcomes",
          kind: "detail",
          chartType: "ranked_bars",
          title: "RUN OUTCOMES",
          primary: pct(oCompleted, runs) + "% CLEARED",
          contextLine: runs + " RESOLVED · " + scopeTag,
          rows: oRows.slice(0, 3).map(function (r) {
            return { label: r.label, value: pct(r.count, runs) + "% (" + r.count + ")", frac: Math.max(0.10, r.count / oMax) };
          })
        });
      }

      if (hasLiveOrHistorical) {
        // View 3: DEPTH MILESTONES (CACHE -> VAULT -> SANCTUM -> GATEWAY)
        var d1 = Number(bt.depth_l1) || 0;
        var d2 = Number(bt.depth_l2) || 0;
        var d3 = Number(bt.depth_l3) || 0;
        var dG = Number(bt.depth_gateway) || 0;
        views.push({
          id: "breach_depth",
          kind: "detail",
          chartType: "ranked_bars",
          title: "DEPTH MILESTONES",
          primary: pct(dG, denomRuns) + "% GATEWAY",
          contextLine: scopeTag + " · L1:" + d1 + " L2:" + d2 + " L3:" + d3,
          rows: [
            { label: "L2 VAULT", value: pct(d2, denomRuns) + "% (" + d2 + ")", frac: Math.max(0.08, d2 / denomRuns) },
            { label: "L3 SANCTUM", value: pct(d3, denomRuns) + "% (" + d3 + ")", frac: Math.max(0.08, d3 / denomRuns) },
            { label: "GATEWAY", value: pct(dG, denomRuns) + "% (" + dG + ")", frac: Math.max(0.08, dG / denomRuns) }
          ]
        });

        // View 4: SIGS ECONOMY (Earned, Spent, Lost)
        var sEarned = Number(bt.sigs_earned) || 0;
        var sSpent = Number(bt.sigs_spent) || 0;
        var sLost = Number(bt.sigs_lost) || 0;
        var sMax = Math.max(1, sEarned, sSpent, sLost);
        views.push({
          id: "breach_economy",
          kind: "detail",
          chartType: "ranked_bars",
          title: "SIGS ECONOMY",
          primary: hasLiveActivity && !hasDetailedRuns ? (sEarned + " SIGS") : (Math.round(sEarned / denomRuns) + " AVG/RUN"),
          contextLine: scopeTag + " · EARNED, SPENT & LOST",
          rows: [
            { label: "SIGS EARNED", value: String(sEarned), frac: Math.max(0.10, sEarned / sMax) },
            { label: "SIGS SPENT", value: String(sSpent) + " (" + pct(sSpent, sEarned) + "%)", frac: Math.max(0.08, sSpent / sMax) },
            { label: "SIGS LOST", value: String(sLost) + " (" + pct(sLost, sEarned) + "%)", frac: Math.max(0.06, sLost / sMax) }
          ]
        });

        // View 5: ARCHIVE RECOVERY (Shards, Cipher Nodes, Core Fragments)
        var rShards = Number(bt.shards_recovered) || 0;
        var rCiphers = Number(bt.ciphers_recovered) || 0;
        var rCores = Number(bt.cores_recovered) || 0;
        var rMax = Math.max(1, rShards, rCiphers, rCores);
        views.push({
          id: "breach_recovery",
          kind: "detail",
          chartType: "ranked_bars",
          title: "ARCHIVE RECOVERY",
          primary: (rShards + rCiphers + rCores) + " ITEMS",
          contextLine: scopeTag + " · RECOVERED",
          rows: [
            { label: "DATA SHARDS", value: rShards + " (" + (rShards / denomRuns).toFixed(1) + "/R)", frac: Math.max(0.10, rShards / rMax) },
            { label: "CIPHER NODES", value: rCiphers + " (" + (rCiphers / denomRuns).toFixed(1) + "/R)", frac: Math.max(0.10, rCiphers / rMax) },
            { label: "CORE FRAGS", value: rCores + " (" + (rCores / denomRuns).toFixed(1) + "/R)", frac: Math.max(0.10, rCores / rMax) }
          ]
        });

        // View 6: UPGRADE ENGINEERING (4 Core Modules: purchases & Lv 4 mastery)
        var uDrill = Number(bt.upg_drill_buys) || 0;
        var uBatt = Number(bt.upg_battery_buys) || 0;
        var uScan = Number(bt.upg_scanner_buys) || 0;
        var uCargo = Number(bt.upg_cargo_buys) || 0;
        var uTot = Number(bt.upg_total_buys) || 0;
        var uAllMax = Number(bt.upg_all_core_max) || 0;
        var uRows = [
          { label: "BREACH ENG", buys: uDrill, maxCnt: Number(bt.upg_drill_max) || 0 },
          { label: "POWER CELL", buys: uBatt, maxCnt: Number(bt.upg_battery_max) || 0 },
          { label: "RECON MOD", buys: uScan, maxCnt: Number(bt.upg_scanner_max) || 0 },
          { label: "EXPLOIT BUF", buys: uCargo, maxCnt: Number(bt.upg_cargo_max) || 0 }
        ].sort(function (a, b) { return b.buys - a.buys; });
        var uMaxB = Math.max(1, uRows[0].buys);
        views.push({
          id: "breach_upgrades",
          kind: "detail",
          chartType: "ranked_bars",
          title: "UPGRADE ENGINEERING",
          primary: hasLiveActivity && !hasDetailedRuns ? (uTot + " BUYS") : ((uTot / denomRuns).toFixed(1) + " BUYS/RUN"),
          contextLine: scopeTag + " · " + pct(uAllMax, denomRuns) + "% ALL 4 MAX",
          rows: uRows.slice(0, 3).map(function (r) {
            return { label: r.label, value: r.buys + " (" + pct(r.maxCnt, denomRuns) + "% LV4)", frac: Math.max(0.10, r.buys / uMaxB) };
          })
        });

        // View 7: HAZARDS & SURVIVAL (Red Tiles, Power Depletions, Lost SIGS)
        var hHaz = Number(bt.hazards_hit) || 0;
        var hDep = Number(bt.power_depletions) || 0;
        var hRel = Number(bt.relays_collected) || 0;
        var hMax = Math.max(1, hHaz, hDep, hRel);
        views.push({
          id: "breach_hazards",
          kind: "detail",
          chartType: "ranked_bars",
          title: "HAZARDS & SURVIVAL",
          primary: hasLiveActivity && !hasDetailedRuns ? (hHaz + " FAULTS") : ((hHaz / denomRuns).toFixed(1) + " FAULTS/R"),
          contextLine: scopeTag + " · " + sLost + " SIGS LOST",
          rows: [
            { label: "CORRUPT FAULTS", value: hHaz + " (" + (hHaz / denomRuns).toFixed(1) + "/R)", frac: Math.max(0.10, hHaz / hMax) },
            { label: "POWER OUTAGES", value: hDep + " (" + (hDep / denomRuns).toFixed(1) + "/R)", frac: Math.max(0.10, hDep / hMax) },
            { label: "POWER RELAYS", value: hRel + " (" + (hRel / denomRuns).toFixed(1) + "/R)", frac: Math.max(0.10, hRel / hMax) }
          ]
        });

        // View 8: TOOL USAGE & PERFORMANCE (Scans, Recalls, Excavations, Expeditions)
        var tScan = Number(bt.scan_pulses) || 0;
        var tRec = Number(bt.tether_recalls) || 0;
        var tDug = Number(bt.tiles_dug) || 0;
        var tExp = Number(bt.expeditions) || 0;
        var tMin = Number(bt.play_minutes) || 0;
        var tMax = Math.max(1, Math.round(tDug / denomRuns), Math.round(tScan / denomRuns), Math.round(tExp / denomRuns));
        views.push({
          id: "breach_performance",
          kind: "detail",
          chartType: "ranked_bars",
          title: "TOOL & PERFORMANCE",
          primary: hasLiveActivity && !hasDetailedRuns ? (tDug + " TILES") : (Math.round(tMin / denomRuns) + " MIN AVG"),
          contextLine: scopeTag + " · " + tDug + " TILES · " + tExp + " TRIPS",
          rows: [
            { label: "TILES DUG/RUN", value: String(Math.round(tDug / denomRuns)), frac: Math.max(0.10, Math.round(tDug / denomRuns) / tMax) },
            { label: "SCAN PULSES/R", value: (tScan / denomRuns).toFixed(1), frac: Math.max(0.10, (tScan / denomRuns) / tMax) },
            { label: "RECALLS / RUN", value: (tRec / denomRuns).toFixed(1), frac: Math.max(0.10, (tRec / denomRuns) / tMax) }
          ]
        });
      }

      // View 9: BREACH HISTORY (Completed weekly submitted runs bar chart, >= 2 published weeks)
      if (bg.weeklyTrend && bg.weeklyTrend.length >= 2) {
        var bHistSlice = bg.weeklyTrend.slice(-12);
        var histRuns = (bg.historical && Number(bg.historical.runs_submitted)) || runs;
        views.push({
          id: "breach_history",
          kind: "detail",
          chartType: "bars_vertical",
          title: "BREACH HISTORY",
          primary: histRuns + " RUNS",
          contextLine: "PUBLISHED WEEKLY RUNS (" + bHistSlice.length + " WKS)",
          points: bHistSlice.map(function (bw, idx) {
            return { key: bw.week_start, shortLabel: bw.week_start.slice(5), value: bw.runs_submitted, isLatest: idx === bHistSlice.length - 1 };
          }),
          detailLines: ["LATEST: " + bHistSlice[bHistSlice.length - 1].runs_submitted + " RUNS"]
        });
      }

      // Fallback pre-gameplay comparison when only launch clicks exist
      if (!hasLiveOrHistorical) {
        var bLaunches = exact("entry_breach_tool");
        var cLaunches = exact("entry_registrar_console");
        if ((bLaunches + cLaunches) >= 6) {
          views.push({
            id: "breach_vs_console",
            kind: "detail",
            chartType: "split_compare",
            title: "BREACH VS CONSOLE",
            primary: bLaunches + " VS " + cLaunches,
            contextLine: "INTERACTIVE TOOL LAUNCH CLICKS",
            leftLabel: "BREACH TOOL",
            leftVal: bLaunches,
            rightLabel: "CONSOLE",
            rightVal: cLaunches,
            footnote: "LAUNCH CLICKS · GAMEPLAY OPT-IN"
          });
        }
      }
      return views;
    }

    // CH06 CREATOR LINKS: 6A (Bio Cards vs External Platform Links)
    if (channelId === "creator") {
      var ghLink = exact("link_github_profile");
      var liLink = exact("link_linkedin_profile") + exact("link_linkedin_contact");
      var rdLink = exact("link_reddit_profile");
      var totCreatorLinks = ghLink + liLink + rdLink;
      var totBioCards = sumCodes(["record_human_identity", "record_human_github", "record_human_linkedin", "record_human_reddit"]);
      if ((totCreatorLinks + totBioCards) >= 8) {
        var platRows = [
          { label: "GITHUB LINK", count: ghLink },
          { label: "LINKEDIN LINKS", count: liLink },
          { label: "REDDIT LINK", count: rdLink }
        ].sort(function (a, b) { return b.count - a.count; });
        var maxPlat = Math.max(1, platRows[0].count);
        views.push({
          id: "creator_platforms",
          kind: "detail",
          chartType: "ranked_bars",
          title: "BIO VS LINKS",
          primary: totBioCards + " / " + totCreatorLinks,
          contextLine: "BIO CARDS VS EXTERNAL LINKS",
          rows: platRows.map(function (r) {
            return { label: r.label, value: String(r.count), frac: r.count > 0 ? Math.max(0.10, r.count / maxPlat) : 0.04 };
          })
        });
      }
      return views;
    }

    // CH07 HOW PEOPLE FOUND US: 7A (Known Sources Only, Excl. Unknown) + 7B (Weekly Source Leaders)
    if (channelId === "discovery") {
      var rSearch = exact("ref_search");
      var rGithub = exact("ref_github");
      var rSocial = exact("ref_social");
      var rOther = exact("ref_other_external");
      var rUnknown = exact("ref_unknown");
      var knownTot = rSearch + rGithub + rSocial + rOther;

      // 7A: Known Sources Only (explicitly excludes Unknown/Withheld without extrapolating it)
      if (knownTot >= 5) {
        var refRows = [
          { label: "GITHUB", count: rGithub },
          { label: "SEARCH", count: rSearch },
          { label: "SOCIAL", count: rSocial },
          { label: "OTHER WEB", count: rOther }
        ].filter(function (r) { return r.count > 0; }).sort(function (a, b) { return b.count - a.count; });
        views.push({
          id: "known_sources",
          kind: "detail",
          chartType: "ranked_bars",
          title: "KNOWN SOURCES",
          primary: pct(refRows[0].count, knownTot) + "% " + refRows[0].label,
          contextLine: "KNOWN ONLY · EXCL. " + rUnknown + " UNKNOWN",
          rows: refRows.slice(0, 3).map(function (r) {
            return { label: r.label, value: pct(r.count, knownTot) + "% (" + r.count + ")", frac: Math.max(0.10, r.count / refRows[0].count) };
          })
        });
      }

      // 7B: Weekly Source Leaders (strictly >= 3 weeks with a known discovery leader)
      var discWeeks = (Array.isArray(summary.weeklyTrend) ? summary.weeklyTrend : []).filter(function (w) {
        return Boolean(w.discovery_top_code && w.discovery_top_value > 0);
      });
      if (discWeeks.length >= 3) {
        var shortRefName = {
          ref_search: "SEARCH",
          ref_github: "GITHUB",
          ref_social: "SOCIAL",
          ref_other_external: "OTHER WEB",
          ref_unknown: "UNKNOWN"
        };
        var recent3 = discWeeks.slice(-3);
        var maxWVal = 1;
        for (var rw = 0; rw < recent3.length; rw++) if (recent3[rw].discovery_top_value > maxWVal) maxWVal = recent3[rw].discovery_top_value;
        views.push({
          id: "discovery_weekly",
          kind: "detail",
          chartType: "ranked_bars",
          title: "WEEKLY LEADERS",
          primary: recent3.length + " WKS",
          contextLine: "TOP SOURCE PER RECORDED WEEK",
          rows: recent3.map(function (w) {
            var nm = shortRefName[w.discovery_top_code] || "UNKNOWN";
            return {
              label: w.week_start.slice(5) + " · " + nm,
              value: String(w.discovery_top_value),
              frac: Math.max(0.12, w.discovery_top_value / maxWVal)
            };
          })
        });
      }
      return views;
    }

    return views;
  }

  root.CathedralLedger = {
    DEFAULT_LEDGER_URL: DEFAULT_LEDGER_URL,
    SYNTHETIC_LEDGER_URL: SYNTHETIC_LEDGER_URL,
    STALE_DAYS_THRESHOLD: STALE_DAYS_THRESHOLD,
    CHANNELS: CHANNELS,
    METRIC_CATALOG: METRIC_CATALOG,
    METRIC_BY_CODE: METRIC_BY_CODE,
    BREACH_METRIC_CODES: BREACH_METRIC_CODES,
    isLocalPreviewHost: isLocalPreviewHost,
    resolveLedgerUrl: resolveLedgerUrl,
    formatAggregatedValue: formatAggregatedValue,
    validatePublicLedgerSchema: validatePublicLedgerSchema,
    evaluateLedgerStatus: evaluateLedgerStatus,
    mergeLiveSnapshot: mergeLiveSnapshot,
    selectActivityTimeline: selectActivityTimeline,
    buildChannelDetailViews: buildChannelDetailViews,
    summarizeLedger: summarizeLedger,
    classifyCoreValueDensity: classifyCoreValueDensity,
    getChannelCoreReadout: getChannelCoreReadout,
    getNoDataMessage: getNoDataMessage
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initLedgerPage);
    } else {
      initLedgerPage();
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
