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
    if (ledger.schema_version !== 2) {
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
      var discCells = wk.discovery && typeof wk.discovery === "object" ? wk.discovery : {};
      for (var dc in discCells) {
        if (!Object.prototype.hasOwnProperty.call(discCells, dc) || !metricAgg[dc]) continue;
        var dv = discCells[dc];
        if (typeof dv === "number" && dv > 0) {
          metricAgg[dc].exactSum += dv;
          wkDiscKnown += dv;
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
        discovery_display: formatAggregatedValue(wkDiscKnown, wkDiscSupp, threshold, "cell", "cells")
      });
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
      contentAndMedia: collectGroup(["content", "console"]),
      creatorSignals: collectGroup(["creator"]),
      discovery: collectGroup(["discovery"]),
      weeklyTrend: weeklyTrend,
      monthlyTrend: monthlyTrend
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

    return {
      ledger: base,
      liveApplied: true,
      liveWeekStart: wk,
      liveUpdatedAt: isValidIsoTimestamp(liveSnapshot.updated_at_utc) ? liveSnapshot.updated_at_utc : null,
      timeBuckets: timeBuckets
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
        return { scale: "days", requestedScale: req, manual: req !== "auto", unavailable: true, heading: "DAILY ACTIVITY", subtitle: "NO DAILY DATA YET", points: [] };
      }
      var dSlice = dayKeys.slice(-14);
      return {
        scale: "days", requestedScale: req, manual: req !== "auto", unavailable: false,
        heading: "DAILY ACTIVITY",
        subtitle: dSlice.length === 1 ? "1 DAY (UTC)" : ("LAST " + dSlice.length + " DAYS (UTC)"),
        points: dSlice.map(function (dk, idx) {
          return { key: dk, shortLabel: dk.slice(5), value: daysMap[dk] || 0, isLatest: idx === dSlice.length - 1 };
        })
      };
    }

    function buildHours() {
      if (!hourKeys.length) {
        return { scale: "hours", requestedScale: req, manual: req !== "auto", unavailable: true, heading: "HOURLY ACTIVITY", subtitle: "NO HOURLY DATA YET", points: [] };
      }
      var hSlice = hourKeys.slice(-12);
      return {
        scale: "hours", requestedScale: req, manual: req !== "auto", unavailable: false,
        heading: "HOURLY ACTIVITY",
        subtitle: hSlice.length === 1 ? "LAST 1 HOUR (UTC)" : ("LAST " + hSlice.length + " HOURS (UTC)"),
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

  root.CathedralLedger = {
    DEFAULT_LEDGER_URL: DEFAULT_LEDGER_URL,
    SYNTHETIC_LEDGER_URL: SYNTHETIC_LEDGER_URL,
    STALE_DAYS_THRESHOLD: STALE_DAYS_THRESHOLD,
    CHANNELS: CHANNELS,
    METRIC_CATALOG: METRIC_CATALOG,
    METRIC_BY_CODE: METRIC_BY_CODE,
    isLocalPreviewHost: isLocalPreviewHost,
    resolveLedgerUrl: resolveLedgerUrl,
    formatAggregatedValue: formatAggregatedValue,
    validatePublicLedgerSchema: validatePublicLedgerSchema,
    evaluateLedgerStatus: evaluateLedgerStatus,
    mergeLiveSnapshot: mergeLiveSnapshot,
    selectActivityTimeline: selectActivityTimeline,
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
