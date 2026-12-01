/**
 * STAGING ONLY — DO NOT DEPLOY TO PRODUCTION!
 *
 * Add this file ONLY as a second script file inside the disposable
 * `TC-Observation-Collector-STAGING` Google Apps Script project alongside
 * verbatim `Code.gs`.
 *
 * None of these functions are exposed via HTTP `doGet` or `doPost`.
 * They are manual Apps Script Editor utilities so HUMAN can safely test
 * completed-week freeze, suppression, GitHub publication, and acknowledgement
 * without waiting for an actual UTC Monday boundary.
 */

/**
 * Step A (Manual in Apps Script Editor after sending synthetic HTTP POST events):
 * Moves the current in-progress weekly buffer (`wbuf_<thisMonday>`) back by 7 days
 * (`wbuf_<previousMonday>`) so `freeze_and_export` treats it as a completed UTC week.
 *
 * Refuses to overwrite an already-existing previous-week buffer.
 */
function promoteCurrentWeekToCompletedStagingWeek_() {
  var lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    var props = PropertiesService.getScriptProperties();
    var now = new Date();
    var currentMonday = getCurrentWeekStartUtc_(now);
    var prevDate = new Date(Date.parse(currentMonday + "T00:00:00Z") - 7 * 86400 * 1000);
    var prevMonday = getCurrentWeekStartUtc_(prevDate);

    var srcKey = PREFIX_WBUF + currentMonday;
    var dstKey = PREFIX_WBUF + prevMonday;

    var raw = props.getProperty(srcKey);
    if (!raw) {
      Logger.log("STAGING: No current-week buffer found at " + srcKey + ". Send synthetic POST events first.");
      return { ok: false, reason: "no_current_week_buffer", srcKey: srcKey };
    }
    if (props.getProperty(dstKey)) {
      Logger.log("STAGING: Destination " + dstKey + " already exists. Refusing to overwrite.");
      return { ok: false, reason: "destination_exists", dstKey: dstKey };
    }

    props.setProperty(dstKey, raw);
    props.deleteProperty(srcKey);
    Logger.log("STAGING: Promoted " + srcKey + " -> " + dstKey + " (completed UTC week ready for freeze_and_export).");
    return { ok: true, from: srcKey, to: dstKey };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Inspects staging Property key names and byte sizes only (never prints EXPORT_SECRET).
 */
function inspectStagingPropertiesSummary_() {
  var props = PropertiesService.getScriptProperties().getProperties();
  var summary = {};
  var keys = Object.keys(props).sort();
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (k === SECRET_PROP_KEY) {
      summary[k] = "[REDACTED length=" + String(props[k] || "").length + "]";
    } else {
      summary[k] = "bytes=" + String(props[k] || "").length;
    }
  }
  Logger.log("STAGING PROPERTIES SUMMARY: " + JSON.stringify(summary, null, 2));
  return summary;
}

/**
 * Cleanup helper: deletes all `wbuf_*` and `batch_*` staging buffers (keeps EXPORT_SECRET intact).
 */
function wipeStagingBuffersOnly_() {
  var props = PropertiesService.getScriptProperties();
  var all = props.getProperties();
  var keys = Object.keys(all);
  var deleted = 0;
  for (var i = 0; i < keys.length; i++) {
    if (keys[i].indexOf(PREFIX_WBUF) === 0 || keys[i].indexOf(PREFIX_BATCH) === 0) {
      props.deleteProperty(keys[i]);
      deleted += 1;
    }
  }
  Logger.log("STAGING CLEANUP: Deleted " + deleted + " staging buffer/batch keys.");
  return { ok: true, deleted: deleted };
}
