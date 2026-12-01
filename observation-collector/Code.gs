/**
 * The Terminal Cathedral — Registrar Observation Protocol (Stage 3N)
 * Private Google Apps Script Aggregate Collector & Observation Console Setup
 *
 * Guiding principle: "We count what interests people. We don't keep track of people."
 *
 * Storage model:
 *   DailyCounters sheet: date (UTC YYYY-MM-DD) | metric_code | count
 *   No raw event log, no visitor IDs, no session IDs, no IP addresses, no URLs, no timestamps.
 *
 * Deployment:
 *   Bind this script to a fresh, PRIVATE (Restricted) Google Sheet owned by the site owner.
 *   Run setupObservationConsole() once from the Apps Script editor to build the 5-tab dashboard.
 *   Deploy as Web App: Execute as "Me", Who has access "Anyone".
 *   Keep the Google Sheet itself strictly private (Restricted to owner only).
 */

var SCHEMA_VERSION = 2;
var MAX_PAYLOAD_BYTES = 128;
var MAX_EVENTS_PER_MINUTE = 600;
var MAX_DAILY_METRIC_COUNT = 100000;
var LOCK_TIMEOUT_MS = 5000;

var SHEET_COUNTERS = "DailyCounters";
var SHEET_CATALOG = "MetricCatalog";
var SHEET_OVERVIEW = "Overview";
var SHEET_TRENDS = "Trends";
var SHEET_GOVERNANCE = "SetupAndGovernance";

/**
 * Complete allowlist of approved Stage 3N metrics.
 * Must stay synchronized with analytics.js ALLOWED_METRICS_LIST.
 * Columns: [metric_code, category, group, label, description]
 */
var METRIC_CATALOG = [
  // Pages (10)
  ["page_home", "Pages", "Core", "Homepage views", "Consented arrivals on the Terminal Cathedral homepage"],
  ["page_console", "Pages", "Core", "Original Registrar Console views", "Consented arrivals on /terminal-cathedral/"],
  ["page_records_index", "Pages", "Records", "Public Record Index views", "Consented arrivals on /records/"],
  ["page_record_dan_almer_jensen", "Pages", "Creator", "Record: Dan Almer Jensen", "Consented views of /records/dan-almer-jensen/"],
  ["page_record_ai_madpakken", "Pages", "Content", "Record: AI Madpakken", "Consented views of /records/ai-madpakken/"],
  ["page_record_theme_park_world", "Pages", "Content", "Record: Theme Park World", "Consented views of /records/theme-park-world/"],
  ["page_record_sandwich_studio", "Pages", "Content", "Record: Sandwich Studio", "Consented views of /records/sandwich-studio/"],
  ["page_record_the_terminal_cathedral", "Pages", "Content", "Record: The Terminal Cathedral", "Consented views of /records/the-terminal-cathedral/"],
  ["page_record_field_note_theme_park_world", "Pages", "Content", "Record: Field Note 001", "Consented views of /records/field-note-theme-park-world/"],
  ["page_record_building_sandwich_studio", "Pages", "Content", "Record: Building Sandwich Studio", "Consented views of /records/building-sandwich-studio/"],

  // Homepage Sections (7)
  ["area_electronics", "Sections", "Navigation", "Section: 01 Electronics", "Homepage sidebar selection of Electronics"],
  ["area_ai", "Sections", "Navigation", "Section: 02 AI", "Homepage sidebar selection of AI"],
  ["area_software", "Sections", "Navigation", "Section: 03 Software", "Homepage sidebar selection of Software"],
  ["area_mechanical", "Sections", "Navigation", "Section: 04 Mechanical", "Homepage sidebar selection of Mechanical"],
  ["area_music", "Sections", "Navigation", "Section: 05 Music", "Homepage sidebar selection of Music"],
  ["area_lab", "Sections", "Navigation", "Section: 06 The Lab", "Homepage sidebar selection of The Lab"],
  ["area_human", "Sections", "Creator", "Section: 07 The Human", "Homepage sidebar selection of The Human"],

  // Homepage Expandable Records (13)
  ["record_electronics_archive", "Records", "Hardware", "Expand: Electronics Archive", "Expanded Electronics damaged archive record"],
  ["record_ai_madpakken", "Records", "AI", "Expand: AI Madpakken", "Expanded AI Madpakken project record"],
  ["record_software_theme_park_world", "Records", "Software", "Expand: Theme Park World", "Expanded Theme Park World software record"],
  ["record_software_sandwich_studio", "Records", "Software", "Expand: Sandwich Studio", "Expanded Sandwich Studio software record"],
  ["record_mechanical_archive", "Records", "Hardware", "Expand: Mechanical Archive", "Expanded Mechanical damaged archive record"],
  ["record_music_cathedral", "Records", "Music", "Expand: The Terminal Cathedral", "Expanded synthwave albums project record"],
  ["record_music_workshop", "Records", "Music", "Expand: Dan's Workshop", "Expanded playlist CV project record"],
  ["record_lab_console", "Records", "Lab", "Expand: Original Registrar Console", "Expanded preserved Registrar Console record"],
  ["record_lab_case_study_001", "Records", "Lab", "Expand: Case Study 001", "Expanded Building Sandwich Studio case study record"],
  ["record_human_identity", "Records", "Creator", "Expand: Dan Almer Jensen", "Expanded creator identity and background record"],
  ["record_human_linkedin", "Records", "Professional", "Expand: LinkedIn", "Expanded LinkedIn profile record"],
  ["record_human_github", "Records", "Professional", "Expand: GitHub", "Expanded GitHub profile record"],
  ["record_human_reddit", "Records", "Professional", "Expand: Reddit", "Expanded Reddit profile record"],

  // Content, Media & Entry Points (16)
  ["entry_registrar_console", "Entries", "Lab", "Enter: Original Registrar Console", "Followed Lab link to /terminal-cathedral/"],
  ["entry_breach_tool", "Entries", "Game", "Enter: DAJ_CATHEDRAL_BREACH_TOOL", "Clicked EXECUTE to enter /archive-probe/ (no gameplay tracked)"],
  ["action_case_study_pdf_read", "Media", "Articles", "PDF Read: Building Sandwich Studio", "Opened Case Study 001 PDF in browser"],
  ["action_case_study_pdf_download", "Media", "Articles", "PDF Download: Building Sandwich Studio", "Downloaded Case Study 001 PDF"],
  ["action_audio_albums_play", "Media", "Audio", "Audio Play: Behind the Albums", "Started audio playback of Behind the Albums"],
  ["action_audio_albums_download", "Media", "Audio", "Audio Download: Behind the Albums", "Downloaded Behind the Albums M4A"],
  ["action_audio_case_study_play", "Media", "Audio", "Audio Play: Governing AI", "Started audio playback of Audio Briefing 001"],
  ["action_audio_case_study_download", "Media", "Audio", "Audio Download: Governing AI", "Downloaded Audio Briefing 001 M4A"],
  ["link_ai_madpakken_github", "Outbound", "Projects", "GitHub: AI-Madpakken", "Followed link to TheTerminalCathedral/AI-Madpakken"],
  ["link_theme_park_world_github", "Outbound", "Projects", "GitHub: Theme Park World", "Followed link to TheTerminalCathedral/theme-park-world-win11"],
  ["link_sandwich_studio_github", "Outbound", "Projects", "GitHub: Sandwich Studio", "Followed link to TheTerminalCathedral/sandwich-studio"],
  ["link_sandwich_studio_release", "Outbound", "Projects", "Release: Sandwich Studio beta", "Followed link to Sandwich Studio public beta release"],
  ["link_sandwich_studio_issues", "Outbound", "Projects", "Issues: Sandwich Studio", "Followed link to Sandwich Studio GitHub Issues"],
  ["link_album_zero", "Outbound", "Music", "Listen: Album Zero", "Followed DistroKid link for Album Zero"],
  ["link_album_one", "Outbound", "Music", "Listen: Album One", "Followed DistroKid link for Album One"],
  ["link_dans_workshop_suno", "Outbound", "Music", "Listen: Dan's Workshop", "Followed Suno playlist link"],

  // Creator & Professional Interest Signals (4)
  ["link_linkedin_contact", "Professional", "Contact", "Signal: Contact via LinkedIn", "Clicked Contact via LinkedIn (interest signal, not confirmed employer)"],
  ["link_linkedin_profile", "Professional", "Profile", "Signal: LinkedIn Profile", "Clicked LinkedIn profile link (interest signal, not unique person)"],
  ["link_github_profile", "Professional", "Profile", "Signal: GitHub Profile", "Clicked GitHub organization profile link"],
  ["link_reddit_profile", "Professional", "Profile", "Signal: Reddit Profile", "Clicked DanDoesElectronics Reddit profile link"],

  // Original Registrar Console (18)
  ["console_entered", "Console", "Interaction", "Console: Entered Terminal", "Clicked Enter the Terminal on /terminal-cathedral/"],
  ["console_album_zero_button", "Console", "Music", "Console: Album Zero Button", "Clicked Begin with Album Zero on /terminal-cathedral/"],
  ["console_album_one_button", "Console", "Music", "Console: Album One Button", "Clicked Continue with Album One on /terminal-cathedral/"],
  ["console_link_source_materials", "Console", "Outbound", "Console: Source Materials", "Followed source materials link in console"],
  ["console_link_keeper", "Console", "Outbound", "Console: Keeper of the Records", "Followed Keeper of the Records link in console"],
  ["console_link_album_zero", "Console", "Outbound", "Console: Album Zero Link", "Followed Album Zero link inside console"],
  ["console_link_album_one", "Console", "Outbound", "Console: Album One Link", "Followed Album One link inside console"],
  ["console_link_album_zero_visual", "Console", "Outbound", "Console: Album Zero Visual", "Followed Album Zero visual companion link"],
  ["console_link_album_one_visual", "Console", "Outbound", "Console: Album One Visual", "Followed Album One visual companion link"],
  ["console_passage_passage_intro", "Console", "Passage", "Console: Passage Intro", "Reached passage intro in console"],
  ["console_passage_sequence_one", "Console", "Passage", "Console: Sequence One", "Reached Sequence One in console"],
  ["console_passage_sequence_two", "Console", "Passage", "Console: Sequence Two", "Reached Sequence Two in console"],
  ["console_passage_sequence_three", "Console", "Passage", "Console: Sequence Three", "Reached Sequence Three in console"],
  ["console_passage_sequence_four", "Console", "Passage", "Console: Sequence Four", "Reached Sequence Four in console"],
  ["console_passage_sequence_five", "Console", "Passage", "Console: Sequence Five", "Reached Sequence Five in console"],
  ["console_passage_track_15_signal", "Console", "Passage", "Console: Track 15 Signal", "Reached Track 15 in console"],
  ["console_passage_loopback_notice", "Console", "Passage", "Console: Loopback Notice", "Reached Loopback Notice in console"],
  ["console_routing_error", "Console", "Health", "Console: Routing Error", "Encountered missing node in console"],

  // Broad Discovery Sources (5)
  ["ref_search", "Discovery", "Referrer", "Discovery: Search Engine", "Arrived from a search engine hostname"],
  ["ref_github", "Discovery", "Referrer", "Discovery: GitHub", "Arrived from github.com or github.io"],
  ["ref_social", "Discovery", "Referrer", "Discovery: Social / Community", "Arrived from Reddit, LinkedIn, or social hostname"],
  ["ref_other_external", "Discovery", "Referrer", "Discovery: Other External", "Arrived from another external website"],
  ["ref_direct_or_unknown", "Discovery", "Referrer", "Discovery: Direct or Unknown", "No referrer sent (direct visit or stripped by browser/app)"],

  // System Health (1)
  ["script_error", "Health", "System", "Client Script Error", "At most one coarse error count per page load (no details)"]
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
 * Rejects oversized payloads, unexpected fields, invalid types, and non-allowlisted metrics.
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
        var rowDate = values[i][0] instanceof Date
          ? Utilities.formatDate(values[i][0], "UTC", "yyyy-MM-dd")
          : String(values[i][0]);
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

    // Store date as plain text ("'" prefix prevents locale reformatting) and metric from strict allowlist.
    sheet.appendRow(["'" + todayUtc, metric, 1]);
    return jsonResponse({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

/**
 * One-click initializer for the private Google Sheet:
 *   "The Terminal Cathedral — Registrar Observation Console"
 *
 * Safe to re-run: preserves existing data in DailyCounters while rebuilding
 * MetricCatalog, Overview, Trends, and SetupAndGovernance cleanly.
 */
function setupObservationConsole() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  // 1. DailyCounters (preserve existing counts if already present)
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
  catalog.appendRow(["metric_code", "category", "group", "label", "description", "active"]);
  var catalogRows = METRIC_CATALOG.map(function (row) {
    return [row[0], row[1], row[2], row[3], row[4], "YES"];
  });
  catalog.getRange(2, 1, catalogRows.length, 6).setValues(catalogRows);
  catalog.setFrozenRows(1);
  catalog.getRange("A1:F1").setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  catalog.autoResizeColumns(1, 6);

  // 3. Overview Dashboard
  var overview = resetSheet_(ss, SHEET_OVERVIEW);
  overview.setHiddenGridlines(true);
  overview.getRange("A1").setValue("REGISTRAR OBSERVATION CONSOLE · THE TERMINAL CATHEDRAL").setFontSize(14).setFontWeight("bold");
  overview.getRange("A2").setValue("We count what interests people. We don't keep track of people. All numbers are recorded interactions (not unique visitors).").setFontStyle("italic");

  // KPI strip
  overview.getRange("A4:D4").setValues([["All-Time Interactions", "Today (UTC)", "Last 7 Days", "Last 30 Days"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  overview.getRange("A5:D5").setFormulas([[
    "=SUM(DailyCounters!C2:C)",
    '=SUMIFS(DailyCounters!C2:C, DailyCounters!A2:A, TEXT(TODAY(),"yyyy-mm-dd"))',
    '=SUMIFS(DailyCounters!C2:C, DailyCounters!A2:A, ">="&TEXT(TODAY()-6,"yyyy-mm-dd"))',
    '=SUMIFS(DailyCounters!C2:C, DailyCounters!A2:A, ">="&TEXT(TODAY()-29,"yyyy-mm-dd"))'
  ]]).setFontSize(13).setFontWeight("bold").setNumberFormat("#,##0");

  // Top Projects & Content
  overview.getRange("A7:C7").setValues([["Top Content & Projects", "Metric Code", "Total Interactions"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var contentMetrics = [
    ["Sandwich Studio (Homepage Record)", "record_software_sandwich_studio"],
    ["Sandwich Studio (Record Page)", "page_record_sandwich_studio"],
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
    ["The Terminal Cathedral (Music)", "record_music_cathedral"],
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
  overview.getRange("E7:G7").setValues([["Creator & Professional Interest Signals", "Metric Code", "Total"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var profMetrics = [
    ["Section: 07 The Human", "area_human"],
    ["Creator Identity Record", "record_human_identity"],
    ["Creator Record Page", "page_record_dan_almer_jensen"],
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

  // Broad Discovery Sources (Columns E:G, rows 16-21)
  overview.getRange("E16:G16").setValues([["Broad Discovery Sources", "Metric Code", "Total"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var refMetrics = [
    ["Search Engines", "ref_search"],
    ["GitHub", "ref_github"],
    ["Social / Community", "ref_social"],
    ["Other External Websites", "ref_other_external"],
    ["Direct or Unknown (Referrer Stripped)", "ref_direct_or_unknown"]
  ];
  var refRows = refMetrics.map(function (item, idx) {
    var r = 17 + idx;
    return [item[0], item[1], '=SUMIF(DailyCounters!$B$2:$B, F' + r + ', DailyCounters!$C$2:$C)'];
  });
  overview.getRange(17, 5, refRows.length, 3).setValues(refRows);
  overview.getRange(17, 7, refRows.length, 1).setNumberFormat("#,##0");

  // Country Aggregates Status Note
  overview.getRange("E23:G23").setValues([["Country Aggregates", "Status", "Unavailable"]])
    .setFontWeight("bold").setBackground("#241f18").setFontColor("#e5dfd3");
  overview.getRange("E24:G24").merge().setWrap(true).setValue(
    "Country statistics are intentionally unavailable under GitHub Pages + Google Apps Script to avoid IP geolocation SDKs or third-party IP-processing proxies."
  );

  overview.autoResizeColumns(1, 7);

  // Add native bar chart for Broad Discovery Sources
  var refChart = overview.newChart()
    .setChartType(Charts.ChartType.BAR)
    .addRange(overview.getRange("E17:E21"))
    .addRange(overview.getRange("G17:G21"))
    .setOption("title", "Broad Discovery Sources (Recorded Arrivals)")
    .setOption("legend", { position: "none" })
    .setPosition(26, 1, 0, 0)
    .build();
  overview.insertChart(refChart);

  // 4. Trends Tab (Daily 30d, Weekly 12w, Monthly 12m)
  var trends = resetSheet_(ss, SHEET_TRENDS);
  trends.setFrozenRows(2);
  trends.getRange("A1").setValue("REGISTRAR OBSERVATION CONSOLE · DAILY, WEEKLY & MONTHLY TRENDS").setFontSize(13).setFontWeight("bold");

  // Daily (last 30 days)
  trends.getRange("A2:B2").setValues([["Date (UTC)", "Total Interactions"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var dailyRows = [];
  for (var d = 29; d >= 0; d--) {
    var rowNum = 3 + (29 - d);
    dailyRows.push([
      '=TEXT(TODAY()-' + d + ',"yyyy-mm-dd")',
      '=SUMIF(DailyCounters!$A$2:$A, A' + rowNum + ', DailyCounters!$C$2:$C)'
    ]);
  }
  trends.getRange(3, 1, dailyRows.length, 2).setFormulas(dailyRows);
  trends.getRange(3, 2, dailyRows.length, 1).setNumberFormat("#,##0");

  // Weekly (last 12 Monday-start weeks)
  trends.getRange("D2:F2").setValues([["Week Start (Mon)", "Week End (Sun)", "Weekly Total"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var weeklyRows = [];
  for (var w = 11; w >= 0; w--) {
    var wr = 3 + (11 - w);
    weeklyRows.push([
      '=TEXT(TODAY()-WEEKDAY(TODAY(),3)-' + (w * 7) + ',"yyyy-mm-dd")',
      '=TEXT(TODAY()-WEEKDAY(TODAY(),3)-' + (w * 7) + '+6,"yyyy-mm-dd")',
      '=SUMIFS(DailyCounters!$C$2:$C, DailyCounters!$A$2:$A, ">="&D' + wr + ', DailyCounters!$A$2:$A, "<="&E' + wr + ')'
    ]);
  }
  trends.getRange(3, 4, weeklyRows.length, 3).setFormulas(weeklyRows);
  trends.getRange(3, 6, weeklyRows.length, 1).setNumberFormat("#,##0");

  // Monthly (last 12 months)
  trends.getRange("H2:I2").setValues([["Month (YYYY-MM)", "Monthly Total"]])
    .setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  var monthlyRows = [];
  for (var m = 11; m >= 0; m--) {
    var mr = 3 + (11 - m);
    monthlyRows.push([
      '=TEXT(EDATE(TODAY(), -' + m + '), "yyyy-mm")',
      '=SUMIFS(DailyCounters!$C$2:$C, DailyCounters!$A$2:$A, ">="&H' + mr + '&"-01", DailyCounters!$A$2:$A, "<="&H' + mr + '&"-31")'
    ]);
  }
  trends.getRange(3, 8, monthlyRows.length, 2).setFormulas(monthlyRows);
  trends.getRange(3, 9, monthlyRows.length, 1).setNumberFormat("#,##0");

  trends.autoResizeColumns(1, 9);

  var trendChart = trends.newChart()
    .setChartType(Charts.ChartType.LINE)
    .addRange(trends.getRange("A2:B32"))
    .setOption("title", "Daily Recorded Interactions (Last 30 Days)")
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
    ["Not Collected", "No visitor IDs, no session IDs, no IP addresses, no device info, no time-on-site, no full URLs, no gameplay data."],
    ["Interpretation", "All counts represent recorded consented interactions, not unique people or confirmed employers."],
    ["Referrer Limits", "Browsers and apps often strip referrers; empty referrers are grouped as ref_direct_or_unknown."],
    ["Country Aggregates", "Unavailable under GitHub Pages + Google Apps Script without third-party IP geolocation."],
    ["Abuse Tradeoff", "Global cap of " + MAX_EVENTS_PER_MINUTE + "/min and " + MAX_DAILY_METRIC_COUNT + "/metric/day. No IP/user deduplication."],
    ["Retention", "Daily aggregate totals kept until manually cleared or archived by the site owner."]
  ];
  gov.getRange(1, 1, govRows.length, 2).setValues(govRows);
  gov.getRange("A1:B1").setFontWeight("bold").setBackground("#11161d").setFontColor("#e5dfd3");
  gov.autoResizeColumns(1, 2);

  // Clean up default Sheet1 if empty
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
