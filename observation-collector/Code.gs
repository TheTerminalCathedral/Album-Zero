/**
 * The Terminal Cathedral — Registrar Observation Protocol (Stage 3N v2)
 * Private Google Apps Script Aggregate Collector, Observation Console & Retention Maintenance
 *
 * Guiding principle: "We count what interests people. We don't keep track of people."
 *
 * Storage model:
 *   DailyCounters sheet: date (UTC YYYY-MM-DD) | metric_code | count
 *   No raw event log, no visitor IDs, no session IDs, no IP addresses, no URLs, no timestamps.
 *
 * Retention policy:
 *   Detailed daily aggregate counters are retained for 24 calendar months (UTC), then deleted
 *   by runRetentionCleanup() via an owner-installed monthly Apps Script trigger.
 */

var SCHEMA_VERSION = 2;
var MAX_PAYLOAD_BYTES = 128;
var MAX_EVENTS_PER_MINUTE = 600;
var MAX_DAILY_METRIC_COUNT = 100000;
var LOCK_TIMEOUT_MS = 5000;
var RETENTION_MONTHS = 24;

var SHEET_COUNTERS = "DailyCounters";
var SHEET_CATALOG = "MetricCatalog";
var SHEET_OVERVIEW = "Overview";
var SHEET_TRENDS = "Trends";
var SHEET_GOVERNANCE = "SetupAndGovernance";

/**
 * Authoritative Stage 3N v2 metric allowlist (49 intentional interest actions + 5 discovery observations = 54).
 * Must stay synchronized 1-to-1 with analytics.js ALLOWED_METRICS_LIST.
 * Columns: [metric_code, kind, category, group, label, description]
 *   kind: "interest" (counted in Interest Action totals) | "discovery" (reported separately; never inflates interest totals)
 */
var METRIC_CATALOG = [
  // Homepage Sections (7)
  ["area_electronics", "interest", "Sections", "Navigation", "Section: 01 Electronics", "Homepage sidebar selection of Electronics"],
  ["area_ai", "interest", "Sections", "Navigation", "Section: 02 AI", "Homepage sidebar selection of AI"],
  ["area_software", "interest", "Sections", "Navigation", "Section: 03 Software", "Homepage sidebar selection of Software"],
  ["area_mechanical", "interest", "Sections", "Navigation", "Section: 04 Mechanical", "Homepage sidebar selection of Mechanical"],
  ["area_music", "interest", "Sections", "Navigation", "Section: 05 Music", "Homepage sidebar selection of Music"],
  ["area_lab", "interest", "Sections", "Navigation", "Section: 06 The Lab", "Homepage sidebar selection of The Lab"],
  ["area_human", "interest", "Sections", "Creator", "Section: 07 The Human", "Homepage sidebar selection of The Human"],

  // Homepage Expandable Records (13)
  ["record_electronics_archive", "interest", "Records", "Hardware", "Expand: Electronics Archive", "Expanded Electronics damaged archive record"],
  ["record_ai_madpakken", "interest", "Records", "AI", "Expand: AI Madpakken", "Expanded AI Madpakken project record"],
  ["record_software_theme_park_world", "interest", "Records", "Software", "Expand: Theme Park World", "Expanded Theme Park World software record"],
  ["record_software_sandwich_studio", "interest", "Records", "Software", "Expand: Sandwich Studio", "Expanded Sandwich Studio software record"],
  ["record_mechanical_archive", "interest", "Records", "Hardware", "Expand: Mechanical Archive", "Expanded Mechanical damaged archive record"],
  ["record_music_cathedral", "interest", "Records", "Music", "Expand: The Terminal Cathedral", "Expanded synthwave albums project record"],
  ["record_music_workshop", "interest", "Records", "Music", "Expand: Dan's Workshop", "Expanded playlist CV project record"],
  ["record_lab_console", "interest", "Records", "Lab", "Expand: Original Registrar Console", "Expanded preserved Registrar Console record"],
  ["record_lab_case_study_001", "interest", "Records", "Lab", "Expand: Case Study 001", "Expanded Building Sandwich Studio case study record"],
  ["record_human_identity", "interest", "Records", "Creator", "Expand: Dan Almer Jensen", "Expanded creator identity and background record"],
  ["record_human_linkedin", "interest", "Records", "Professional", "Expand: LinkedIn", "Expanded LinkedIn profile record"],
  ["record_human_github", "interest", "Records", "Professional", "Expand: GitHub", "Expanded GitHub profile record"],
  ["record_human_reddit", "interest", "Records", "Professional", "Expand: Reddit", "Expanded Reddit profile record"],

  // Content, Media & Entry-Point Actions (16)
  ["entry_registrar_console", "interest", "Entries", "Lab", "Enter: Original Registrar Console", "Followed Lab link to /terminal-cathedral/"],
  ["entry_breach_tool", "interest", "Entries", "Game", "Enter: DAJ_CATHEDRAL_BREACH_TOOL", "Clicked EXECUTE to enter /archive-probe/ (no gameplay tracked)"],
  ["action_case_study_pdf_read", "interest", "Media", "Articles", "PDF Read: Building Sandwich Studio", "Opened Case Study 001 PDF in browser"],
  ["action_case_study_pdf_download", "interest", "Media", "Articles", "PDF Download: Building Sandwich Studio", "Downloaded Case Study 001 PDF"],
  ["action_audio_albums_play", "interest", "Media", "Audio", "Audio Play: Behind the Albums", "Started audio playback of Behind the Albums"],
  ["action_audio_albums_download", "interest", "Media", "Audio", "Audio Download: Behind the Albums", "Downloaded Behind the Albums M4A"],
  ["action_audio_case_study_play", "interest", "Media", "Audio", "Audio Play: Governing AI", "Started audio playback of Audio Briefing 001"],
  ["action_audio_case_study_download", "interest", "Media", "Audio", "Audio Download: Governing AI", "Downloaded Audio Briefing 001 M4A"],
  ["link_ai_madpakken_github", "interest", "Outbound", "Projects", "GitHub: AI-Madpakken", "Followed link to TheTerminalCathedral/AI-Madpakken"],
  ["link_theme_park_world_github", "interest", "Outbound", "Projects", "GitHub: Theme Park World", "Followed link to TheTerminalCathedral/theme-park-world-win11"],
  ["link_sandwich_studio_github", "interest", "Outbound", "Projects", "GitHub: Sandwich Studio", "Followed link to TheTerminalCathedral/sandwich-studio"],
  ["link_sandwich_studio_release", "interest", "Outbound", "Projects", "Release: Sandwich Studio beta", "Followed link to Sandwich Studio public beta release"],
  ["link_sandwich_studio_issues", "interest", "Outbound", "Projects", "Issues: Sandwich Studio", "Followed link to Sandwich Studio GitHub Issues"],
  ["link_album_zero", "interest", "Outbound", "Music", "Listen: Album Zero", "Followed DistroKid link for Album Zero"],
  ["link_album_one", "interest", "Outbound", "Music", "Listen: Album One", "Followed DistroKid link for Album One"],
  ["link_dans_workshop_suno", "interest", "Outbound", "Music", "Listen: Dan's Workshop", "Followed Suno playlist link"],

  // Creator & Professional Interest Signals (4)
  ["link_linkedin_contact", "interest", "Professional", "Contact", "Signal: Contact via LinkedIn", "Clicked Contact via LinkedIn (interest signal, not confirmed employer)"],
  ["link_linkedin_profile", "interest", "Professional", "Profile", "Signal: LinkedIn Profile", "Clicked LinkedIn profile link (interest signal, not unique person)"],
  ["link_github_profile", "interest", "Professional", "Profile", "Signal: GitHub Profile", "Clicked GitHub organization profile link"],
  ["link_reddit_profile", "interest", "Professional", "Profile", "Signal: Reddit Profile", "Clicked DanDoesElectronics Reddit profile link"],

  // Original Registrar Console Intentional User Actions (9)
  ["console_entered", "interest", "Console", "Interaction", "Console: Entered Terminal", "Clicked Enter the Terminal on /terminal-cathedral/"],
  ["console_album_zero_button", "interest", "Console", "Music", "Console: Album Zero Button", "Clicked Begin with Album Zero on /terminal-cathedral/"],
  ["console_album_one_button", "interest", "Console", "Music", "Console: Album One Button", "Clicked Continue with Album One on /terminal-cathedral/"],
  ["console_link_source_materials", "interest", "Console", "Outbound", "Console: Source Materials", "Followed source materials link in console"],
  ["console_link_keeper", "interest", "Console", "Outbound", "Console: Keeper of the Records", "Followed Keeper of the Records link in console"],
  ["console_link_album_zero", "interest", "Console", "Outbound", "Console: Album Zero Link", "Followed Album Zero link inside console"],
  ["console_link_album_one", "interest", "Console", "Outbound", "Console: Album One Link", "Followed Album One link inside console"],
  ["console_link_album_zero_visual", "interest", "Console", "Outbound", "Console: Album Zero Visual", "Followed Album Zero visual companion link"],
  ["console_link_album_one_visual", "interest", "Console", "Outbound", "Console: Album One Visual", "Followed Album One visual companion link"],

  // Broad Discovery Sources (5 — reported separately from Interest Action totals)
  ["ref_search", "discovery", "Discovery", "Referrer", "Discovery: Search Engine", "Arrived from a search engine hostname (recorded on first consented action)"],
  ["ref_github", "discovery", "Discovery", "Referrer", "Discovery: GitHub", "Arrived from github.com or github.io (recorded on first consented action)"],
  ["ref_social", "discovery", "Discovery", "Referrer", "Discovery: Social / Community", "Arrived from Reddit, LinkedIn, or social hostname (recorded on first consented action)"],
  ["ref_other_external", "discovery", "Discovery", "Referrer", "Discovery: Other External", "Arrived from another external website (recorded on first consented action)"],
  ["ref_unknown", "discovery", "Discovery", "Referrer", "Discovery: Unknown (Direct or Referrer Withheld)", "Missing, withheld, or ambiguous referrer (browsers and apps frequently strip referrers)"]
];

var ALLOWED_METRICS = (function () {
  var map = {};
  for (var i = 0; i < METRIC_CATALOG.length; i++) {
    map[METRIC_CATALOG[i][0]] = true;
  }
  return map;
})();

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Health check only. Never exposes spreadsheet contents.
 */
function doGet() {
  return jsonResponse({
    ok: true,
    status: "collector_active",
    schemaVersion: SCHEMA_VERSION
  });
}

/**
 * Validates raw POST body against strict v2 aggregate schema.
 */
function validateRequestBody(rawBody) {
  if (typeof rawBody !== "string" || !rawBody.length) {
    return { ok: false, reason: "empty_body" };
  }
  if (rawBody.length > MAX_PAYLOAD_BYTES) {
    return { ok: false, reason: "payload_too_large" };
  }
  var parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch (err) {
    return { ok: false, reason: "invalid_json" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "not_object" };
  }
  var keys = Object.keys(parsed);
  if (keys.length !== 2 || keys.indexOf("v") === -1 || keys.indexOf("m") === -1) {
    return { ok: false, reason: "unexpected_fields" };
  }
  if (parsed.v !== SCHEMA_VERSION) {
    return { ok: false, reason: "unsupported_version" };
  }
  if (typeof parsed.m !== "string" || !ALLOWED_METRICS[parsed.m]) {
    return { ok: false, reason: "unknown_metric" };
  }
  return { ok: true, metric: parsed.m };
}

/**
 * Privacy-safe global per-minute circuit breaker (no IP addresses, no visitor IDs).
 */
function checkGlobalRateLimit() {
  var cache = CacheService.getScriptCache();
  var bucket = "rl_" + Math.floor(Date.now() / 60000);
  var current = parseInt(cache.get(bucket) || "0", 10);
  if (current >= MAX_EVENTS_PER_MINUTE) {
    return false;
  }
  cache.put(bucket, String(current + 1), 90);
  return true;
}

/**
 * Receives one consented aggregate increment: {"v":2,"m":"<metric_code>"}.
 * Uses ScriptLock to prevent lost concurrent increments.
 */
function doPost(e) {
  var rawBody = e && e.postData && typeof e.postData.contents === "string"
    ? e.postData.contents
    : "";
  var validation = validateRequestBody(rawBody);
  if (!validation.ok) {
    return jsonResponse({ ok: false, error: validation.reason });
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return jsonResponse({ ok: false, error: "busy" });
  }

  try {
    if (!checkGlobalRateLimit()) {
      return jsonResponse({ ok: false, error: "rate_limited" });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_COUNTERS);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_COUNTERS);
      sheet.appendRow(["date", "metric_code", "count"]);
    }

    var todayUtc = Utilities.formatDate(new Date(), "UTC", "yyyy-MM-dd");
    var metric = validation.metric;
    var lastRow = sheet.getLastRow();

    if (lastRow >= 2) {
      var values = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
      for (var i = values.length - 1; i >= 0; i--) {
        var rowDate = normalizeCellDate_(values[i][0]);
        if (rowDate === todayUtc && String(values[i][1]) === metric) {
          var currentCount = Number(values[i][2]) || 0;
          if (currentCount >= MAX_DAILY_METRIC_COUNT) {
            return jsonResponse({ ok: false, error: "daily_cap_reached" });
          }
          sheet.getRange(i + 2, 3).setValue(currentCount + 1);
          return jsonResponse({ ok: true });
        }
      }
    }

    sheet.appendRow(["'" + todayUtc, metric, 1]);
    return jsonResponse({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

// ---- 24-Month UTC Retention Maintenance ----

function normalizeCellDate_(cell) {
  if (cell instanceof Date && !isNaN(cell.getTime())) {
    return Utilities.formatDate(cell, "UTC", "yyyy-MM-dd");
  }
  return String(cell || "").trim();
}

function isValidIsoDate_(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return false;
  }
  var parts = str.split("-");
  var y = Number(parts[0]);
  var m = Number(parts[1]);
  var d = Number(parts[2]);
  var dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && (dt.getUTCMonth() + 1) === m && dt.getUTCDate() === d;
}

/**
 * Computes UTC YYYY-MM-DD cutoff exactly `months` calendar months before `nowDate`,
 * clamping month-end days cleanly (e.g., 2028-02-29 minus 24 months -> 2026-02-28).
 * Rows with date < cutoffDate are eligible for deletion; rows with date >= cutoffDate are kept.
 */
function computeRetentionCutoffUtc_(nowDate, months) {
  var ref = nowDate instanceof Date ? nowDate : new Date();
  var mCount = typeof months === "number" ? months : RETENTION_MONTHS;
  var totalMonths = ref.getUTCFullYear() * 12 + ref.getUTCMonth() - mCount;
  var targetYear = Math.floor(totalMonths / 12);
  var targetMonth = ((totalMonths % 12) + 12) % 12; // 0..11
  var maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  var targetDay = Math.min(ref.getUTCDate(), maxDay);
  var yyyy = String(targetYear).padStart(4, "0");
  var mm = String(targetMonth + 1).padStart(2, "0");
  var dd = String(targetDay).padStart(2, "0");
  return yyyy + "-" + mm + "-" + dd;
}

/**
 * Safe manual dry-run preview of 24-month retention cleanup. Deletes nothing.
 */
function previewRetentionCleanup(nowDate) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_COUNTERS);
  var cutoffDate = computeRetentionCutoffUtc_(nowDate || new Date(), RETENTION_MONTHS);
  if (!sheet || sheet.getLastRow() < 2) {
    var emptySummary = { cutoffDate: cutoffDate, totalRows: 0, eligibleCount: 0, invalidDateCount: 0 };
    Logger.log(JSON.stringify(emptySummary));
    return emptySummary;
  }
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
  var eligibleCount = 0;
  var invalidDateCount = 0;
  for (var i = 0; i < values.length; i++) {
    var d = normalizeCellDate_(values[i][0]);
    if (!isValidIsoDate_(d)) {
      invalidDateCount += 1;
    } else if (d < cutoffDate) {
      eligibleCount += 1;
    }
  }
  var summary = {
    cutoffDate: cutoffDate,
    totalRows: values.length,
    eligibleCount: eligibleCount,
    invalidDateCount: invalidDateCount
  };
  Logger.log(JSON.stringify(summary));
  return summary;
}

/**
 * Deletes rows in DailyCounters older than 24 calendar months (UTC: date < cutoffDate).
 * Invalid date rows are never silently deleted; other sheets and external workbooks are never touched.
 */
function runRetentionCleanup(nowDate) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    throw new Error("Could not acquire ScriptLock for retention cleanup.");
  }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(SHEET_COUNTERS);
    var cutoffDate = computeRetentionCutoffUtc_(nowDate || new Date(), RETENTION_MONTHS);
    if (!sheet || sheet.getLastRow() < 2) {
      return { cutoffDate: cutoffDate, deletedRows: 0, retainedRows: 0, invalidDateRows: 0 };
    }
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    var deletedRows = 0;
    var retainedRows = 0;
    var invalidDateRows = 0;

    // Delete bottom-up so row indices remain valid
    for (var i = values.length - 1; i >= 0; i--) {
      var d = normalizeCellDate_(values[i][0]);
      if (!isValidIsoDate_(d)) {
        invalidDateRows += 1;
      } else if (d < cutoffDate) {
        sheet.deleteRow(i + 2);
        deletedRows += 1;
      } else {
        retainedRows += 1;
      }
    }
    var result = {
      cutoffDate: cutoffDate,
      deletedRows: deletedRows,
      retainedRows: retainedRows,
      invalidDateRows: invalidDateRows
    };
    Logger.log(JSON.stringify(result));
    return result;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Installs a monthly owner-controlled Apps Script trigger for runRetentionCleanup()
 * on the 1st of each month (03:00-04:00). Idempotent: removes duplicate triggers first.
 */
function installRetentionTrigger() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === "runRetentionCleanup") {
      ScriptApp.deleteTrigger(existing[i]);
    }
  }
  ScriptApp.newTrigger("runRetentionCleanup")
    .timeBased()
    .onMonthDay(1)
    .atHour(3)
    .create();
}

// ---- One-Click Dashboard Initializer ----

/**
 * Builds/refreshes the private 5-tab Google Sheets dashboard.
 * Safe to re-run: NEVER deletes existing data rows in DailyCounters.
 */
function setupObservationConsole() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. DailyCounters (preserve existing counts)
  var counters = ss.getSheetByName(SHEET_COUNTERS);
  if (!counters) {
    counters = ss.insertSheet(SHEET_COUNTERS);
    counters.appendRow(["date", "metric_code", "count"]);
  }
  counters.setFrozenRows(1);
  counters.getRange("A1:C1").setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  counters.getRange("A:A").setNumberFormat("@");
  counters.getRange("C:C").setNumberFormat("#,##0");

  // 2. MetricCatalog
  var catalog = resetSheet_(ss, SHEET_CATALOG);
  catalog.appendRow(["metric_code", "kind", "category", "group", "label", "description", "active"]);
  var catalogRows = METRIC_CATALOG.map(function (row) {
    return [row[0], row[1], row[2], row[3], row[4], row[5], "YES"];
  });
  catalog.getRange(2, 1, catalogRows.length, 7).setValues(catalogRows);
  catalog.setFrozenRows(1);
  catalog.getRange("A1:G1").setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  catalog.autoResizeColumns(1, 7);

  // 3. Overview Dashboard
  var overview = resetSheet_(ss, SHEET_OVERVIEW);
  overview.setHiddenGridlines(true);
  overview.getRange("A1").setValue("REGISTRAR OBSERVATION CONSOLE · THE TERMINAL CATHEDRAL").setFontSize(14).setFontWeight("bold");
  overview.getRange("A2").setValue("Recorded consented interest actions (not unique visitors, employers, customers, or people). Discovery observations are excluded from interest totals.").setFontStyle("italic");

  // KPI strip: STRICTLY excludes ref_* discovery observations
  overview.getRange("A4:D4").setValues([["All-Time Interest Actions", "Today Interest Actions (UTC)", "Last 7 Days Interest Actions", "Last 30 Days Interest Actions"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  overview.getRange("A5:D5").setFormulas([[
    '=SUMIFS(DailyCounters!C2:C, DailyCounters!B2:B, "<>ref_*")',
    '=SUMIFS(DailyCounters!C2:C, DailyCounters!B2:B, "<>ref_*", DailyCounters!A2:A, TEXT(TODAY(),"yyyy-mm-dd"))',
    '=SUMIFS(DailyCounters!C2:C, DailyCounters!B2:B, "<>ref_*", DailyCounters!A2:A, ">="&TEXT(TODAY()-6,"yyyy-mm-dd"))',
    '=SUMIFS(DailyCounters!C2:C, DailyCounters!B2:B, "<>ref_*", DailyCounters!A2:A, ">="&TEXT(TODAY()-29,"yyyy-mm-dd"))'
  ]]).setFontSize(13).setFontWeight("bold").setNumberFormat("#,##0");

  // Top Projects & Content (Interest Actions)
  overview.getRange("A7:C7").setValues([["Top Content & Projects (Interest Actions)", "Metric Code", "Recorded Actions"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var contentMetrics = [
    ["Sandwich Studio (Homepage Record)", "record_software_sandwich_studio"],
    ["Sandwich Studio (GitHub Repo)", "link_sandwich_studio_github"],
    ["Sandwich Studio (Beta Release)", "link_sandwich_studio_release"],
    ["Sandwich Studio (Issues)", "link_sandwich_studio_issues"],
    ["Building Sandwich Studio (Case Study)", "record_lab_case_study_001"],
    ["Case Study PDF Read", "action_case_study_pdf_read"],
    ["Case Study PDF Download", "action_case_study_pdf_download"],
    ["AI Madpakken (Homepage Record)", "record_ai_madpakken"],
    ["AI Madpakken (GitHub)", "link_ai_madpakken_github"],
    ["Theme Park World (Homepage Record)", "record_software_theme_park_world"],
    ["Theme Park World (GitHub)", "link_theme_park_world_github"],
    ["The Terminal Cathedral (Music Record)", "record_music_cathedral"],
    ["Audio Play: Behind the Albums", "action_audio_albums_play"],
    ["Audio Play: Governing AI", "action_audio_case_study_play"],
    ["DAJ_CATHEDRAL_BREACH_TOOL (Entry)", "entry_breach_tool"],
    ["Original Registrar Console (Entry)", "entry_registrar_console"]
  ];
  var contentRows = contentMetrics.map(function (item, idx) {
    var r = 8 + idx;
    return [item[0], item[1], '=SUMIF(DailyCounters!$B$2:$B, B' + r + ', DailyCounters!$C$2:$C)'];
  });
  overview.getRange(8, 1, contentRows.length, 3).setValues(contentRows);
  overview.getRange(8, 3, contentRows.length, 1).setNumberFormat("#,##0");

  // Creator & Professional Interest Signals (Columns E:G)
  overview.getRange("E7:G7").setValues([["Creator & Professional Interest Signals (Actions)", "Metric Code", "Recorded Actions"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var profMetrics = [
    ["Section: 07 The Human", "area_human"],
    ["Creator Identity Record", "record_human_identity"],
    ["Signal: Contact via LinkedIn", "link_linkedin_contact"],
    ["Signal: LinkedIn Profile", "link_linkedin_profile"],
    ["Signal: GitHub Profile", "link_github_profile"],
    ["Signal: Reddit Profile", "link_reddit_profile"]
  ];
  var profRows = profMetrics.map(function (item, idx) {
    var r = 8 + idx;
    return [item[0], item[1], '=SUMIF(DailyCounters!$B$2:$B, F' + r + ', DailyCounters!$C$2:$C)'];
  });
  overview.getRange(8, 5, profRows.length, 3).setValues(profRows);
  overview.getRange(8, 7, profRows.length, 1).setNumberFormat("#,##0");

  // Separate Discovery-Source Observations (Columns E:G, rows 15-22)
  overview.getRange("E15:G15").setValues([["Discovery-Source Observations (Separate Total)", "Metric Code", "Observations"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var refMetrics = [
    ["Search Engines", "ref_search"],
    ["GitHub", "ref_github"],
    ["Social / Community", "ref_social"],
    ["Other External Websites", "ref_other_external"],
    ["Unknown (Direct or Referrer Withheld)", "ref_unknown"]
  ];
  var refRows = refMetrics.map(function (item, idx) {
    var r = 16 + idx;
    return [item[0], item[1], '=SUMIF(DailyCounters!$B$2:$B, F' + r + ', DailyCounters!$C$2:$C)'];
  });
  overview.getRange(16, 5, refRows.length, 3).setValues(refRows);
  overview.getRange("E21:G21").setValues([["Total Discovery Observations (Not in Interest Total)", "ref_*", '=SUMIF(DailyCounters!$B$2:$B, "ref_*", DailyCounters!$C$2:$C)']])
    .setFontWeight("bold");
  overview.getRange(16, 7, 6, 1).setNumberFormat("#,##0");
  overview.getRange("E22:G22").merge().setWrap(true).setFontStyle("italic").setValue(
    "Discovery observations are recorded at most once per page context alongside the first consented action. Browsers and apps frequently suppress referrers, so discovery counts are incomplete."
  );

  // Country Aggregates Status Note
  overview.getRange("E24:G24").setValues([["Country Aggregates", "Status", "Unavailable"]])
    .setFontWeight("bold").setBackground("#241f18").setFontColor("#e5dfd3");
  overview.getRange("E25:G25").merge().setWrap(true).setValue(
    "Country statistics are intentionally unavailable under GitHub Pages + Google Apps Script to avoid IP geolocation SDKs or third-party IP-processing proxies."
  );

  overview.autoResizeColumns(1, 7);

  var refChart = overview.newChart()
    .setChartType(Charts.ChartType.BAR)
    .addRange(overview.getRange("E16:E20"))
    .addRange(overview.getRange("G16:G20"))
    .setOption("title", "Discovery-Source Observations (Separate from Interest Actions)")
    .setOption("legend", { position: "none" })
    .setPosition(27, 1, 0, 0)
    .build();
  overview.insertChart(refChart);

  // 4. Trends Tab (Interest Actions ONLY — strictly excludes ref_*)
  var trends = resetSheet_(ss, SHEET_TRENDS);
  trends.setFrozenRows(2);
  trends.getRange("A1").setValue("REGISTRAR OBSERVATION CONSOLE · INTEREST ACTION TRENDS (EXCLUDES DISCOVERY OBSERVATIONS)").setFontSize(13).setFontWeight("bold");

  // Daily (last 30 days, interest actions only)
  trends.getRange("A2:B2").setValues([["Date (UTC)", "Interest Actions"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var dailyRows = [];
  for (var d = 29; d >= 0; d--) {
    var rowNum = 3 + (29 - d);
    dailyRows.push([
      '=TEXT(TODAY()-' + d + ',"yyyy-mm-dd")',
      '=SUMIFS(DailyCounters!$C$2:$C, DailyCounters!$B$2:$B, "<>ref_*", DailyCounters!$A$2:$A, A' + rowNum + ')'
    ]);
  }
  trends.getRange(3, 1, dailyRows.length, 2).setFormulas(dailyRows);
  trends.getRange(3, 2, dailyRows.length, 1).setNumberFormat("#,##0");

  // Weekly (last 12 Monday-start weeks, interest actions only)
  trends.getRange("D2:F2").setValues([["Week Start (Mon)", "Week End (Sun)", "Weekly Interest Actions"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var weeklyRows = [];
  for (var w = 11; w >= 0; w--) {
    var wr = 3 + (11 - w);
    weeklyRows.push([
      '=TEXT(TODAY()-WEEKDAY(TODAY(),3)-' + (w * 7) + ',"yyyy-mm-dd")',
      '=TEXT(TODAY()-WEEKDAY(TODAY(),3)-' + (w * 7) + '+6,"yyyy-mm-dd")',
      '=SUMIFS(DailyCounters!$C$2:$C, DailyCounters!$B$2:$B, "<>ref_*", DailyCounters!$A$2:$A, ">="&D' + wr + ', DailyCounters!$A$2:$A, "<="&E' + wr + ')'
    ]);
  }
  trends.getRange(3, 4, weeklyRows.length, 3).setFormulas(weeklyRows);
  trends.getRange(3, 6, weeklyRows.length, 1).setNumberFormat("#,##0");

  // Monthly (last 12 months, interest actions only)
  trends.getRange("H2:I2").setValues([["Month (YYYY-MM)", "Monthly Interest Actions"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var monthlyRows = [];
  for (var m = 11; m >= 0; m--) {
    var mr = 3 + (11 - m);
    monthlyRows.push([
      '=TEXT(EDATE(TODAY(), -' + m + '), "yyyy-mm")',
      '=SUMIFS(DailyCounters!$C$2:$C, DailyCounters!$B$2:$B, "<>ref_*", DailyCounters!$A$2:$A, ">="&H' + mr + '&"-01", DailyCounters!$A$2:$A, "<="&H' + mr + '&"-31")'
    ]);
  }
  trends.getRange(3, 8, monthlyRows.length, 2).setFormulas(monthlyRows);
  trends.getRange(3, 9, monthlyRows.length, 1).setNumberFormat("#,##0");

  trends.autoResizeColumns(1, 9);

  var trendChart = trends.newChart()
    .setChartType(Charts.ChartType.LINE)
    .addRange(trends.getRange("A2:B32"))
    .setOption("title", "Daily Recorded Interest Actions (Last 30 Days)")
    .setOption("legend", { position: "none" })
    .setPosition(17, 4, 0, 0)
    .build();
  trends.insertChart(trendChart);

  // 5. SetupAndGovernance
  var gov = resetSheet_(ss, SHEET_GOVERNANCE);
  var govRows = [
    ["Item", "Policy / Detail"],
    ["Workbook Name", "The Terminal Cathedral — Registrar Observation Console"],
    ["Access Control", "PRIVATE (Restricted to site owner only). Never share this spreadsheet publicly."],
    ["Data Model", "Pure aggregate daily counters (date | metric_code | count). No raw event logs."],
    ["Intentional Actions Only", "Counts consented user actions only. No automatic page views, JS error telemetry, dialogue progression, or time-on-site."],
    ["Separate Discovery Totals", "Discovery-source observations (ref_*) are excluded from Interest Action totals and Trends."],
    ["Not Collected", "No visitor IDs, no session IDs, no IP addresses, no device info, no time-on-site, no full URLs, no gameplay data."],
    ["Interpretation", "Counts represent recorded actions, not unique visitors, employers, customers, or people. One visitor may generate multiple actions."],
    ["Referrer Limits", "Browsers and apps often strip referrers; missing/withheld referrers are recorded as ref_unknown."],
    ["Country Aggregates", "Unavailable under GitHub Pages + Google Apps Script without third-party IP geolocation."],
    ["Retention Policy", "DailyCounters rows older than " + RETENTION_MONTHS + " calendar months (UTC: date < cutoff) are deleted by runRetentionCleanup() via monthly Apps Script trigger (installRetentionTrigger)."],
    ["If Maintenance Stops", "If the monthly trigger stops or fails, older rows remain until the owner runs previewRetentionCleanup() / runRetentionCleanup() manually or re-installs the trigger."],
    ["Abuse Tradeoff", "Global cap of " + MAX_EVENTS_PER_MINUTE + "/min and " + MAX_DAILY_METRIC_COUNT + "/metric/day. No IP/user deduplication."]
  ];
  gov.getRange(1, 1, govRows.length, 2).setValues(govRows);
  gov.getRange("A1:B1").setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  gov.autoResizeColumns(1, 2);

  var defaultSheet = ss.getSheetByName("Sheet1");
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }
}

function resetSheet_(ss, name) {
  var existing = ss.getSheetByName(name);
  if (existing) {
    existing.clear();
    var charts = existing.getCharts();
    for (var i = 0; i < charts.length; i++) {
      existing.removeChart(charts[i]);
    }
    return existing;
  }
  return ss.insertSheet(name);
}
