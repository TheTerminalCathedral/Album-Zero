/**
 * The Terminal Cathedral — Registrar Observation Protocol (Stage 3N — Architecture B1)
 * Standalone Google Apps Script Ingestion & Temporary Weekly Buffer (ZERO Google Sheets!)
 *
 * Guiding principle: "We count what interests people. We don't keep track of people."
 * Public-by-design: "One ledger. Equal access. Open methodology."
 *
 * Architecture & Hardening (Post-COULD Independent Review):
 *   - Direct UTC weekly aggregate buffering (`wbuf_<Monday-YYYY-MM-DD>`) in
 *     PropertiesService.getScriptProperties() (500 KB total / 9 KB per key).
 *     All 54 allowlisted metrics for a full week fit in ~2.3 KB (well under 8 KB), so
 *     every completed UTC week is frozen as ONE atomic, indivisible publication unit.
 *     Partial-week splits across multiple batches are structurally impossible.
 *   - Prototype-safe allowlist (`Object.create(null)` + `Object.prototype.hasOwnProperty.call`)
 *     rejecting `constructor`, `toString`, `hasOwnProperty`, `__proto__`, and all unknown keys.
 *   - Completed-week freeze boundary: ONLY freezes `wbuf_<weekStart>` strictly before
 *     `currentWeekStartUtc`.
 *   - Opaque batch IDs (`b_<32-hex>`) with zero day/timestamp leakage.
 *   - Crash-between-write-and-delete recovery (`alreadyFrozenWeeks` cleanup).
 *   - Reserved freeze headroom (`MAX_INGEST_STORE_BYTES = 420000`, `MAX_FREEZE_STORE_BYTES = 480000`).
 *   - Atomic concurrency via LockService.getScriptLock(); best-effort CacheService rate limit.
 *   - Zero Google Sheets, zero Drive scopes, zero visitor IDs, zero IP storage, zero raw event logs.
 */

var SCHEMA_VERSION = 2;
var MAX_PAYLOAD_BYTES = 128;
var MAX_ADMIN_PAYLOAD_BYTES = 512;
var MAX_EVENTS_PER_MINUTE = 600;
var MAX_WEEKLY_METRIC_COUNT = 1000000;
var LOCK_TIMEOUT_MS = 5000;

// Safety ceilings below Google's 500 KB ScriptProperties total quota and 9 KB per-property limit.
var MAX_INGEST_STORE_BYTES = 420000;
var MAX_FREEZE_STORE_BYTES = 480000;
var MAX_PROPERTY_BYTES = 8000;

var PREFIX_WBUF = "wbuf_";
var PREFIX_BATCH = "batch_";
var SECRET_PROP_KEY = "EXPORT_SECRET";
var KEY_HOURS_BUF = "tbuf_hours";
var KEY_DAYS_BUF = "tbuf_days";
var MAX_HOUR_BUCKETS = 24;
var MAX_DAY_BUCKETS = 14;

var HAS_OWN = Object.prototype.hasOwnProperty;

/**
 * Authoritative 54-metric allowlist (49 intentional interest actions + 5 discovery observations).
 * Must stay synchronized 1-to-1 with analytics.js, publish-ledger.mjs, and hub/ledger.js.
 */
var ALLOWED_METRICS_LIST = [
  // Homepage Sections (7)
  "area_electronics", "area_ai", "area_software", "area_mechanical", "area_music", "area_lab", "area_human",
  // Homepage Expandable Records (13)
  "record_electronics_archive", "record_ai_madpakken", "record_software_theme_park_world",
  "record_software_sandwich_studio", "record_mechanical_archive", "record_music_cathedral",
  "record_music_workshop", "record_lab_console", "record_lab_case_study_001",
  "record_human_identity", "record_human_linkedin", "record_human_github", "record_human_reddit",
  // Content, Media & Entry Points (16)
  "entry_registrar_console", "entry_breach_tool",
  "action_case_study_pdf_read", "action_case_study_pdf_download",
  "action_audio_albums_play", "action_audio_albums_download",
  "action_audio_case_study_play", "action_audio_case_study_download",
  "link_ai_madpakken_github", "link_theme_park_world_github",
  "link_sandwich_studio_github", "link_sandwich_studio_release", "link_sandwich_studio_issues",
  "link_album_zero", "link_album_one", "link_dans_workshop_suno",
  // Creator & Professional Interest Signals (4)
  "link_linkedin_contact", "link_linkedin_profile", "link_github_profile", "link_reddit_profile",
  // Original Registrar Console Intentional Actions (9)
  "console_entered", "console_album_zero_button", "console_album_one_button",
  "console_link_source_materials", "console_link_keeper", "console_link_album_zero",
  "console_link_album_one", "console_link_album_zero_visual", "console_link_album_one_visual",
  // Broad Discovery Sources (5)
  "ref_search", "ref_github", "ref_social", "ref_other_external", "ref_unknown"
];

var ALLOWED_METRICS = (function () {
  var map = Object.create(null);
  for (var i = 0; i < ALLOWED_METRICS_LIST.length; i++) {
    map[ALLOWED_METRICS_LIST[i]] = true;
  }
  return map;
})();

function isAllowedMetric_(code) {
  return typeof code === "string" && code !== "__proto__" && HAS_OWN.call(ALLOWED_METRICS, code);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function utcDateString_(dateObj) {
  return Utilities.formatDate(dateObj || new Date(), "UTC", "yyyy-MM-dd");
}

/**
 * Returns the Monday-start UTC date (YYYY-MM-DD) for the week containing `dateObj`.
 */
function getCurrentWeekStartUtc_(dateObj) {
  var d = dateObj || new Date();
  var day = d.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  var diffToMonday = day === 0 ? -6 : 1 - day;
  var monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + diffToMonday));
  return utcDateString_(monday);
}

function isValidMondayIsoDate_(str) {
  if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return false;
  }
  var parts = str.split("-");
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10);
  var d = parseInt(parts[2], 10);
  var dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d &&
    dt.getUTCDay() === 1
  );
}

function timingSafeEqual_(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  var maxLen = Math.max(a.length, b.length);
  var diff = a.length ^ b.length;
  for (var i = 0; i < maxLen; i++) {
    var ca = i < a.length ? a.charCodeAt(i) : 0;
    var cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= (ca ^ cb);
  }
  return diff === 0 && a.length > 0;
}

/**
 * Copies only own allowlisted numeric entries into a clean null-prototype map.
 */
function sanitizeCountMap_(rawObj) {
  var clean = Object.create(null);
  if (!rawObj || typeof rawObj !== "object" || Array.isArray(rawObj)) {
    return clean;
  }
  var keys = Object.keys(rawObj);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (isAllowedMetric_(k)) {
      var n = Number(rawObj[k]);
      if (isFinite(n) && n > 0) {
        clean[k] = Math.floor(n);
      }
    }
  }
  return clean;
}

var LIVE_CACHE_KEY = "live_snapshot_v2";
var LIVE_CACHE_TTL_SECONDS = 5;

function invalidateLiveCache_() {
  try {
    CacheService.getScriptCache().remove(LIVE_CACHE_KEY);
  } catch (err) {
    // best-effort: cache expires naturally within 5 seconds
  }
}

function utcHourString_(dateObj) {
  return Utilities.formatDate(dateObj || new Date(), "UTC", "yyyy-MM-dd'T'HH");
}

function sanitizeBucketMap_(rawObj, maxEntries) {
  var clean = Object.create(null);
  if (!rawObj || typeof rawObj !== "object" || Array.isArray(rawObj)) return clean;
  var keys = Object.keys(rawObj).sort();
  var start = Math.max(0, keys.length - maxEntries);
  for (var i = start; i < keys.length; i++) {
    var k = keys[i];
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    var n = Number(rawObj[k]);
    if (isFinite(n) && n > 0) clean[k] = Math.floor(n);
  }
  return clean;
}

function incrementRollingBucket_(props, propKey, bucketKey, maxEntries) {
  try {
    var raw = props.getProperty(propKey);
    var map = raw ? sanitizeBucketMap_(JSON.parse(raw), maxEntries) : Object.create(null);
    var cur = HAS_OWN.call(map, bucketKey) ? Number(map[bucketKey]) : 0;
    map[bucketKey] = cur + 1;
    var pruned = sanitizeBucketMap_(map, maxEntries);
    props.setProperty(propKey, JSON.stringify(pruned));
  } catch (err) {
    // best-effort rolling time bucket; never blocks weekly counter increment
  }
}

function readRollingBuckets_(props) {
  var hours = {};
  var days = {};
  try {
    var rh = props.getProperty(KEY_HOURS_BUF);
    if (rh) hours = Object.assign({}, sanitizeBucketMap_(JSON.parse(rh), MAX_HOUR_BUCKETS));
    var rd = props.getProperty(KEY_DAYS_BUF);
    if (rd) days = Object.assign({}, sanitizeBucketMap_(JSON.parse(rd), MAX_DAY_BUCKETS));
  } catch (err) {
    // ignore malformed rolling bucket
  }
  return { hours: hours, days: days };
}

function buildLiveSnapshotPayload_() {
  var now = new Date();
  var weekStartUtc = getCurrentWeekStartUtc_(now);
  var props = PropertiesService.getScriptProperties();
  var raw = props.getProperty(PREFIX_WBUF + weekStartUtc);
  var counts = Object.create(null);
  if (raw) {
    try {
      counts = sanitizeCountMap_(JSON.parse(raw));
    } catch (parseErr) {
      counts = Object.create(null);
    }
  }
  var interest = {};
  var discovery = {};
  var keys = Object.keys(counts);
  for (var i = 0; i < keys.length; i++) {
    var code = keys[i];
    var val = counts[code];
    if (val > 0) {
      if (code.indexOf("ref_") === 0) discovery[code] = val;
      else interest[code] = val;
    }
  }
  return {
    ok: true,
    schema_version: SCHEMA_VERSION,
    live: true,
    week_start: weekStartUtc,
    updated_at_utc: now.toISOString(),
    interest: interest,
    discovery: discovery,
    time_buckets: readRollingBuckets_(props)
  };
}

/**
 * Health check (default) OR cached 5-second public live aggregate snapshot (`?view=live`).
 * Never exposes secrets, batch IDs, admin operations, or individual events.
 */
function doGet(e) {
  var view = e && e.parameter && typeof e.parameter.view === "string" ? e.parameter.view : "";
  if (view === "live") {
    try {
      var cache = CacheService.getScriptCache();
      var cached = cache.get(LIVE_CACHE_KEY);
      if (cached) {
        return ContentService.createTextOutput(cached).setMimeType(ContentService.MimeType.JSON);
      }
      var payloadStr = JSON.stringify(buildLiveSnapshotPayload_());
      cache.put(LIVE_CACHE_KEY, payloadStr, LIVE_CACHE_TTL_SECONDS);
      return ContentService.createTextOutput(payloadStr).setMimeType(ContentService.MimeType.JSON);
    } catch (err) {
      return jsonResponse_(buildLiveSnapshotPayload_());
    }
  }
  return jsonResponse_({
    ok: true,
    status: "collector_active",
    schemaVersion: SCHEMA_VERSION
  });
}

/**
 * Best-effort, non-critical 1-minute global rate limit using CacheService.
 * CacheService is volatile and not relied upon for durability or security boundaries.
 */
function checkBestEffortRateLimit_() {
  try {
    var cache = CacheService.getScriptCache();
    var bucket = "rl_" + Math.floor(Date.now() / 60000);
    var current = parseInt(cache.get(bucket) || "0", 10);
    if (current >= MAX_EVENTS_PER_MINUTE) {
      return false;
    }
    cache.put(bucket, String(current + 1), 90);
    return true;
  } catch (err) {
    return true; // best-effort: never fail closed on transient cache outage or eviction
  }
}

function estimateStoreBytes_(allProps) {
  var total = 0;
  var keys = Object.keys(allProps);
  for (var i = 0; i < keys.length; i++) {
    total += keys[i].length + String(allProps[keys[i]] || "").length;
  }
  return total;
}

/**
 * Handles both public observation increments and authenticated GitHub Actions control calls.
 * Public callers never learn about admin operations or credentials.
 */
function doPost(e) {
  var rawBody = e && e.postData && typeof e.postData.contents === "string"
    ? e.postData.contents
    : "";

  if (!rawBody.length || rawBody.length > MAX_ADMIN_PAYLOAD_BYTES) {
    return jsonResponse_({ ok: false, error: "invalid_request" });
  }

  var parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch (err) {
    return jsonResponse_({ ok: false, error: "invalid_json" });
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return jsonResponse_({ ok: false, error: "invalid_request" });
  }

  // Authenticated control operations (GitHub Actions Pull / Freeze / Ack)
  if (HAS_OWN.call(parsed, "op") && typeof parsed.op === "string") {
    return handleControlRequest_(parsed);
  }

  // Public observation increment: strict <= 128 bytes, exact keys ["v", "m"]
  if (rawBody.length > MAX_PAYLOAD_BYTES) {
    return jsonResponse_({ ok: false, error: "payload_too_large" });
  }
  var keys = Object.keys(parsed);
  if (keys.length !== 2 || keys.indexOf("v") === -1 || keys.indexOf("m") === -1) {
    return jsonResponse_({ ok: false, error: "unexpected_fields" });
  }
  if (parsed.v !== SCHEMA_VERSION) {
    return jsonResponse_({ ok: false, error: "unsupported_version" });
  }
  if (!isAllowedMetric_(parsed.m)) {
    return jsonResponse_({ ok: false, error: "unknown_metric" });
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return jsonResponse_({ ok: false, error: "busy" });
  }

  try {
    if (!checkBestEffortRateLimit_()) {
      return jsonResponse_({ ok: false, error: "rate_limited" });
    }

    var props = PropertiesService.getScriptProperties();
    var weekStartUtc = getCurrentWeekStartUtc_(new Date());
    var bufKey = PREFIX_WBUF + weekStartUtc;
    var existingRaw = props.getProperty(bufKey);
    var weekCounts = Object.create(null);

    if (existingRaw) {
      try {
        weekCounts = sanitizeCountMap_(JSON.parse(existingRaw));
      } catch (parseErr) {
        weekCounts = Object.create(null);
      }
    } else {
      // New weekly buffer key: enforce ingest ceiling with reserved headroom for freeze writes
      var allProps = props.getProperties();
      if (estimateStoreBytes_(allProps) >= MAX_INGEST_STORE_BYTES) {
        return jsonResponse_({ ok: false, error: "storage_full" });
      }
    }

    var currentCount = HAS_OWN.call(weekCounts, parsed.m) ? Number(weekCounts[parsed.m]) : 0;
    if (currentCount >= MAX_WEEKLY_METRIC_COUNT) {
      return jsonResponse_({ ok: false, error: "weekly_cap_reached" });
    }
    weekCounts[parsed.m] = currentCount + 1;

    var serialized = JSON.stringify(weekCounts);
    if (serialized.length > MAX_PROPERTY_BYTES) {
      return jsonResponse_({ ok: false, error: "property_limit" });
    }
    props.setProperty(bufKey, serialized);
    var nowBucket = new Date();
    incrementRollingBucket_(props, KEY_HOURS_BUF, utcHourString_(nowBucket), MAX_HOUR_BUCKETS);
    incrementRollingBucket_(props, KEY_DAYS_BUF, utcDateString_(nowBucket), MAX_DAY_BUCKETS);
    invalidateLiveCache_();
    return jsonResponse_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Authenticated GitHub Actions control endpoint:
 *   - op: "freeze_and_export" -> recovers any interrupted freeze cleanup, returns existing
 *     unacknowledged batches, and freezes ONLY completed UTC weeks (`weekStart < currentWeekStartUtc`)
 *     as indivisible 1-week batches (`batch_<opaque_id>`).
 *   - op: "ack_batch" -> deletes ONLY the acknowledged `batch_<batch_id>` property.
 */
function handleControlRequest_(parsed) {
  var props = PropertiesService.getScriptProperties();
  var expectedSecret = props.getProperty(SECRET_PROP_KEY) || "";
  if (!expectedSecret || !timingSafeEqual_(parsed.secret, expectedSecret)) {
    return jsonResponse_({ ok: false, error: "unauthorized" });
  }

  if (parsed.v !== SCHEMA_VERSION) {
    return jsonResponse_({ ok: false, error: "unsupported_version" });
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_TIMEOUT_MS)) {
    return jsonResponse_({ ok: false, error: "busy" });
  }

  try {
    if (parsed.op === "freeze_and_export") {
      return freezeAndExportLocked_(props, new Date());
    }
    if (parsed.op === "ack_batch") {
      if (typeof parsed.batch_id !== "string" || !/^[a-zA-Z0-9_-]{8,64}$/.test(parsed.batch_id)) {
        return jsonResponse_({ ok: false, error: "invalid_batch_id" });
      }
      var batchKey = PREFIX_BATCH + parsed.batch_id;
      var existed = props.getProperty(batchKey) !== null;
      if (existed) {
        props.deleteProperty(batchKey);
      }
      return jsonResponse_({ ok: true, batch_id: parsed.batch_id, cleared: existed });
    }
    return jsonResponse_({ ok: false, error: "unknown_op" });
  } finally {
    lock.releaseLock();
  }
}

function freezeAndExportLocked_(props, nowDate) {
  var currentWeekStartUtc = getCurrentWeekStartUtc_(nowDate);
  var allProps = props.getProperties();
  var keys = Object.keys(allProps).sort();
  var batches = [];
  var alreadyFrozenWeeks = Object.create(null);

  // 1. Collect any previously frozen, unacknowledged 1-week batches
  for (var i = 0; i < keys.length; i++) {
    if (keys[i].indexOf(PREFIX_BATCH) === 0) {
      try {
        var existingBatch = JSON.parse(allProps[keys[i]]);
        if (
          existingBatch &&
          typeof existingBatch === "object" &&
          existingBatch.complete_week === true &&
          isValidMondayIsoDate_(existingBatch.week_start)
        ) {
          batches.push(existingBatch);
          alreadyFrozenWeeks[existingBatch.week_start] = true;
        }
      } catch (err) {
        // Skip corrupt batch key without crashing
      }
    }
  }

  // 2. Crash-between-write-and-delete recovery:
  // If a previous freeze wrote batch_<id> for a completed week and crashed before deleting
  // wbuf_<weekStart>, clean up the leftover wbuf_<weekStart> so it can never be frozen twice.
  var completedWeekKeys = [];
  for (var j = 0; j < keys.length; j++) {
    if (keys[j].indexOf(PREFIX_WBUF) === 0) {
      var wkStr = keys[j].slice(PREFIX_WBUF.length);
      if (isValidMondayIsoDate_(wkStr) && wkStr < currentWeekStartUtc) {
        if (HAS_OWN.call(alreadyFrozenWeeks, wkStr)) {
          props.deleteProperty(keys[j]);
          delete allProps[keys[j]];
        } else {
          completedWeekKeys.push(keys[j]);
        }
      }
    }
  }

  // 3. Freeze each remaining completed UTC week as ONE atomic, indivisible 1-week batch
  var storageWarning = null;
  var currentStoreBytes = estimateStoreBytes_(allProps);

  for (var k = 0; k < completedWeekKeys.length; k++) {
    var wkKey = completedWeekKeys[k];
    var weekStart = wkKey.slice(PREFIX_WBUF.length);
    var parsedCounts;
    try {
      parsedCounts = sanitizeCountMap_(JSON.parse(allProps[wkKey]));
    } catch (e2) {
      parsedCounts = Object.create(null);
    }

    var committed = tryCommitWeeklyBatch_(props, weekStart, parsedCounts, wkKey, currentStoreBytes, allProps);
    if (!committed.ok) {
      storageWarning = committed.error;
      break;
    }
    batches.push(committed.batch);
    currentStoreBytes = committed.nextStoreBytes;
  }

  if (storageWarning && batches.length === 0) {
    return jsonResponse_({ ok: false, error: storageWarning });
  }

  var response = {
    ok: true,
    schemaVersion: SCHEMA_VERSION,
    freeze_boundary_utc: currentWeekStartUtc,
    batches: batches
  };
  if (storageWarning) {
    response.partial = true;
    response.warning = storageWarning;
  }
  return jsonResponse_(response);
}

function tryCommitWeeklyBatch_(props, weekStart, countsMap, wkKey, currentStoreBytes, allProps) {
  // Opaque batch ID (no day/second freeze timestamp embedded)
  var batchId = "b_" + Utilities.getUuid().replace(/-/g, "");
  var batchObj = {
    schemaVersion: SCHEMA_VERSION,
    batch_id: batchId,
    week_start: weekStart,
    complete_week: true,
    counts: countsMap
  };
  var batchKey = PREFIX_BATCH + batchId;
  var serialized = JSON.stringify(batchObj);

  if (serialized.length > MAX_PROPERTY_BYTES) {
    return { ok: false, error: "property_limit_during_freeze" };
  }

  var addedBytes = batchKey.length + serialized.length;
  if (currentStoreBytes + addedBytes > MAX_FREEZE_STORE_BYTES) {
    return { ok: false, error: "storage_full_during_freeze" };
  }

  try {
    props.setProperty(batchKey, serialized);
  } catch (err) {
    return { ok: false, error: "storage_write_failed" };
  }

  var freedBytes = wkKey.length + String(allProps[wkKey] || "").length;
  props.deleteProperty(wkKey);
  delete allProps[wkKey];

  return {
    ok: true,
    batch: batchObj,
    nextStoreBytes: Math.max(0, currentStoreBytes + addedBytes - freedBytes)
  };
}
