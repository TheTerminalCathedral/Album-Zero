/**
 * STAGING ONLY — DO NOT DEPLOY TO PRODUCTION!
 *
 * Add this file ONLY as a second script file inside the disposable
 * `TC-Observation-Collector-STAGING` Google Apps Script project alongside
 * verbatim `Code.gs`.
 *
 * None of these functions are exposed via HTTP `doGet` or `doPost`.
 * Public wrappers (without trailing `_`) appear directly in the Apps Script Editor
 * Run dropdown so HUMAN can safely promote staging weekly buffers (`wbuf_` + `bbuf_`)
 * to completed UTC weeks without waiting for an actual UTC Monday boundary.
 */

function promoteCurrentWeekToTargetStagingWeek_(targetMonday) {
  var lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    var props = PropertiesService.getScriptProperties();
    var currentMonday = getCurrentWeekStartUtc_(new Date());

    if (!isValidMondayIsoDate_(targetMonday) || !(targetMonday < currentMonday)) {
      Logger.log("STAGING: Invalid target completed Monday: " + targetMonday);
      return { ok: false, reason: "invalid_target_monday", targetMonday: targetMonday };
    }

    var srcW = PREFIX_WBUF + currentMonday;
    var dstW = PREFIX_WBUF + targetMonday;
    var srcB = PREFIX_BBUF + currentMonday;
    var dstB = PREFIX_BBUF + targetMonday;

    var rawW = props.getProperty(srcW);
    var rawB = props.getProperty(srcB);
    if (!rawW && !rawB) {
      Logger.log("STAGING: No current-week buffers found for " + currentMonday + ". Send synthetic POST events first.");
      return { ok: false, reason: "no_current_week_buffers", currentMonday: currentMonday };
    }
    if ((rawW && props.getProperty(dstW)) || (rawB && props.getProperty(dstB))) {
      Logger.log("STAGING: Destination week " + targetMonday + " already exists. Refusing to overwrite.");
      return { ok: false, reason: "destination_exists", targetMonday: targetMonday };
    }

    if (rawW) {
      props.setProperty(dstW, rawW);
      props.deleteProperty(srcW);
    }
    if (rawB) {
      props.setProperty(dstB, rawB);
      props.deleteProperty(srcB);
    }
    invalidateLiveCache_();
    Logger.log("STAGING: Promoted " + currentMonday + " -> " + targetMonday + " (wbuf=" + Boolean(rawW) + ", bbuf=" + Boolean(rawB) + ").");
    return { ok: true, from: currentMonday, to: targetMonday, wbuf: Boolean(rawW), bbuf: Boolean(rawB) };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Legacy helper: moves current week back by 7 days.
 */
function promoteCurrentWeekToCompletedStagingWeek_() {
  var currentMonday = getCurrentWeekStartUtc_(new Date());
  var prevDate = new Date(Date.parse(currentMonday + "T00:00:00Z") - 7 * 86400 * 1000);
  return promoteCurrentWeekToTargetStagingWeek_(getCurrentWeekStartUtc_(prevDate));
}

/**
 * Public Apps Script Editor runnable:
 * Promotes current-week buffers (`wbuf_` + `bbuf_`) to completed week `2026-11-09`
 * (used for staging Breach `<5` run suppression test).
 */
function runStagingPromoteBreachWeek1() {
  return promoteCurrentWeekToTargetStagingWeek_("2026-11-09");
}

/**
 * Public Apps Script Editor runnable:
 * Promotes current-week buffers (`wbuf_` + `bbuf_`) to completed week `2026-11-16`
 * (used for staging Breach `>=5` run full 35-metric publication test).
 */
function runStagingPromoteBreachWeek2() {
  return promoteCurrentWeekToTargetStagingWeek_("2026-11-16");
}

/**
 * Public Apps Script Editor runnable:
 * Inspects staging Property key names and byte sizes only (never prints EXPORT_SECRET).
 */
function runStagingInspectSummary() {
  return inspectStagingPropertiesSummary_();
}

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
 * Public Apps Script Editor runnable:
 * Cleanup helper: deletes all `wbuf_*`, `bbuf_*`, `batch_*`, and `tbuf_*` keys (keeps EXPORT_SECRET intact).
 */
function runStagingWipeBuffersOnly() {
  return wipeStagingBuffersOnly_();
}

function wipeStagingBuffersOnly_() {
  var props = PropertiesService.getScriptProperties();
  var all = props.getProperties();
  var keys = Object.keys(all);
  var deleted = 0;
  for (var i = 0; i < keys.length; i++) {
    if (
      keys[i].indexOf(PREFIX_WBUF) === 0 ||
      keys[i].indexOf(PREFIX_BBUF) === 0 ||
      keys[i].indexOf(PREFIX_BATCH) === 0 ||
      keys[i].indexOf("tbuf_") === 0
    ) {
      props.deleteProperty(keys[i]);
      deleted += 1;
    }
  }
  invalidateLiveCache_();
  Logger.log("STAGING CLEANUP: Deleted " + deleted + " staging buffer/batch keys.");
  return { ok: true, deleted: deleted };
}
