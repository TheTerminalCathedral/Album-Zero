#!/usr/bin/env node
/**
 * The Terminal Cathedral — Public Observation Ledger Publisher (Stage 3N — Architecture B1)
 *
 * Crash-safe, idempotent, atomic, subtraction-proof GitHub Actions publication tool:
 *   1. Calls Apps Script `freeze_and_export` with shared secret (never logged).
 *   2. Validates HTTP status, JSON structure, application-level `ok === true`, and atomic
 *      1-week batch schema (`complete_week === true`, valid Monday `week_start`, allowlisted
 *      54 metrics in `counts`).
 *   3. Atomically validates every batch's eligibility BEFORE mutating any ledger state:
 *      - Already-applied `batch_id` -> `skippedDuplicates` (idempotent, safe to ack).
 *      - In-progress / future week (`week_start >= currentWeekStartUtc`) -> `rejectedIneligibleBatches`
 *        (zero ledger mutation, NEVER acknowledged).
 *      - Unexpected unapplied batch targeting an already-published immutable week ->
 *        `rejectedImmutableBatches` (zero ledger mutation, NEVER silently acknowledged!).
 *      - Expired week (`week_start < cutoffWeek`) -> `expiredBatches` (safe to ack, not published).
 *   4. Stores opaque `applied_batches[batch_id] = week_start` (Monday UTC week key only —
 *      zero day-level `max_date` leakage), retained for the full 24-month UTC window.
 *   5. Applies small-count suppression (`1..4` -> `"<5"`) BEFORE computing weekly totals
 *      (`interest_known_total` / `discovery_known_total` + `*_suppressed_metrics`).
 *   6. Prunes `weeks` and `applied_batches` older than 24 calendar months UTC.
 *   7. Writes `ledger-v2.json` only when changed (or weekly heartbeat >= 6 days); never logs raw counts.
 *   8. Runs `ack_batch` ONLY after `git push` succeeds, and ONLY for applied/duplicate/expired batches.
 */

import fs from "node:fs";
import path from "node:path";
import {
  SCHEMA_VERSION,
  RETENTION_MONTHS,
  isValidMondayIsoDate,
  computeRetentionCutoffUtc,
  getMondayWeekStartUtc,
  getCurrentWeekStartUtc
} from "./collector-core.mjs";

export const DEFAULT_SMALL_COUNT_THRESHOLD = 1;
export const BREACH_MIN_WEEKLY_RUNS = 5;
export const HEARTBEAT_REFRESH_DAYS = 6;

export const BREACH_METRIC_CODES = [
  "runs_started",
  "runs_submitted", "outcome_standard", "outcome_anomalous", "outcome_deadlock", "outcome_abandoned",
  "depth_l1", "depth_l2", "depth_l3", "depth_gateway",
  "shards_recovered", "ciphers_recovered", "cores_recovered",
  "sigs_earned", "sigs_spent", "sigs_lost",
  "upg_drill_buys", "upg_battery_buys", "upg_scanner_buys", "upg_cargo_buys",
  "upg_drill_max", "upg_battery_max", "upg_scanner_max", "upg_cargo_max",
  "upg_all_core_max", "upg_total_buys",
  "hazards_hit", "power_depletions", "relays_collected",
  "scan_pulses", "tether_recalls", "banked_trips",
  "tiles_dug", "expeditions", "total_moves", "play_minutes"
];

export const BREACH_METRIC_SET = new Set(BREACH_METRIC_CODES);

export const ALLOWED_METRICS_LIST = [
  "area_electronics", "area_ai", "area_software", "area_mechanical", "area_music", "area_lab", "area_human",
  "record_electronics_archive", "record_ai_madpakken", "record_software_theme_park_world",
  "record_software_sandwich_studio", "record_mechanical_archive", "record_music_cathedral",
  "record_music_workshop", "record_lab_console", "record_lab_case_study_001",
  "record_human_identity", "record_human_linkedin", "record_human_github", "record_human_reddit",
  "entry_registrar_console", "entry_breach_tool",
  "action_case_study_pdf_read", "action_case_study_pdf_download",
  "action_audio_albums_play", "action_audio_albums_download",
  "action_audio_case_study_play", "action_audio_case_study_download",
  "link_ai_madpakken_github", "link_theme_park_world_github",
  "link_sandwich_studio_github", "link_sandwich_studio_release", "link_sandwich_studio_issues",
  "link_album_zero", "link_album_one", "link_dans_workshop_suno",
  "link_linkedin_contact", "link_linkedin_profile", "link_github_profile", "link_reddit_profile",
  "console_entered", "console_album_zero_button", "console_album_one_button",
  "console_link_source_materials", "console_link_keeper", "console_link_album_zero",
  "console_link_album_one", "console_link_album_zero_visual", "console_link_album_one_visual",
  "ref_search", "ref_github", "ref_social", "ref_other_external", "ref_unknown"
];

export const ALLOWED_METRICS_SET = new Set(ALLOWED_METRICS_LIST);

export function createEmptyLedger(options = {}) {
  const threshold = options.smallCountThreshold ?? DEFAULT_SMALL_COUNT_THRESHOLD;
  return {
    schema_version: SCHEMA_VERSION,
    ledger_kind: "public_observation_ledger",
    synthetic: false,
    cadence: "weekly",
    retention_months: RETENTION_MONTHS,
    small_count_threshold: threshold,
    published_at: null,
    window_cutoff_utc: null,
    applied_batches: {},
    weeks: {}
  };
}

/**
 * Validates an indivisible completed-week batch atomically.
 * Rejects incomplete weeks, non-Monday week_start, unexpected legacy `days` structures,
 * prototype keys, unknown metrics, or out-of-range counts.
 */
export function validateBatch(batch) {
  if (!batch || typeof batch !== "object" || Array.isArray(batch)) {
    return { ok: false, reason: "invalid_batch" };
  }
  if (batch.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, reason: "unsupported_version" };
  }
  if (typeof batch.batch_id !== "string" || !/^[a-zA-Z0-9_-]{8,64}$/.test(batch.batch_id)) {
    return { ok: false, reason: "invalid_batch_id" };
  }
  if (batch.complete_week !== true) {
    return { ok: false, reason: "incomplete_week_batch" };
  }
  if (!isValidMondayIsoDate(batch.week_start)) {
    return { ok: false, reason: "invalid_week_start" };
  }
  if (Object.prototype.hasOwnProperty.call(batch, "days")) {
    return { ok: false, reason: "legacy_daily_batch_unsupported" };
  }
  if (!batch.counts || typeof batch.counts !== "object" || Array.isArray(batch.counts)) {
    return { ok: false, reason: "invalid_counts" };
  }
  for (const [code, val] of Object.entries(batch.counts)) {
    if (code === "__proto__" || !ALLOWED_METRICS_SET.has(code)) {
      return { ok: false, reason: "unknown_metric" };
    }
    if (typeof val !== "number" || !Number.isInteger(val) || val < 0 || val > 1000000) {
      return { ok: false, reason: "invalid_count" };
    }
  }
  if (batch.breach_counts !== undefined && batch.breach_counts !== null) {
    if (typeof batch.breach_counts !== "object" || Array.isArray(batch.breach_counts)) {
      return { ok: false, reason: "invalid_breach_counts" };
    }
    for (const [bCode, bVal] of Object.entries(batch.breach_counts)) {
      if (bCode === "__proto__" || !BREACH_METRIC_SET.has(bCode)) {
        return { ok: false, reason: "unknown_breach_metric" };
      }
      if (typeof bVal !== "number" || !Number.isInteger(bVal) || bVal < 0 || bVal > 100000000) {
        return { ok: false, reason: "invalid_breach_count" };
      }
    }
  }
  return { ok: true };
}

/**
 * Publishes a completed week's Breach gameplay aggregate with >=5-run privacy suppression.
 * Weeks with 1..4 runs publish ONLY `{ runs_submitted: "<5" }` (zero detailed distribution exposure).
 */
export function publishBreachWeek(breachCounts) {
  if (!breachCounts || typeof breachCounts !== "object") return null;
  const runsSubmitted = Number(breachCounts.runs_submitted) || 0;
  const runsStarted = Number(breachCounts.runs_started) || 0;
  const sampleRuns = Math.max(runsSubmitted, runsStarted);
  if (sampleRuns <= 0) return null;
  if (sampleRuns < BREACH_MIN_WEEKLY_RUNS) {
    return { runs_submitted: `<${BREACH_MIN_WEEKLY_RUNS}` };
  }
  const out = {};
  for (const code of BREACH_METRIC_CODES) {
    const v = Number(breachCounts[code]);
    if (Number.isInteger(v) && v > 0) {
      out[code] = v;
    }
  }
  return out;
}

export function applySmallCountPrivacy(count, threshold) {
  if (!Number.isInteger(count) || count <= 0) return 0;
  if (threshold > 1 && count < threshold) return `<${threshold}`;
  return count;
}

export function computePostSuppressionSummary(cellMap) {
  let knownTotal = 0;
  let suppressedMetrics = 0;
  for (const val of Object.values(cellMap || {})) {
    if (typeof val === "number" && Number.isInteger(val) && val > 0) {
      knownTotal += val;
    } else if (typeof val === "string" && /^<\d+$/.test(val)) {
      suppressedMetrics += 1;
    }
  }
  return { knownTotal, suppressedMetrics };
}

/**
 * Pure, atomic, idempotent, subtraction-proof ledger merger.
 *
 * Phase 1 validates EVERY batch completely before mutating any ledger state.
 * Phase 2 applies only fully eligible completed-week batches.
 * Unpublished batches rejected for ineligibility or immutable-week collision are NEVER
 * added to `ackableBatches` so they can never be silently deleted from Apps Script.
 */
export function applyBatchesToLedger(currentLedger, batches, nowDate = new Date(), options = {}) {
  if (currentLedger && currentLedger.synthetic === true) {
    throw new Error("Refusing to publish from a synthetic input ledger (synthetic: true)");
  }
  const threshold = options.smallCountThreshold ?? currentLedger?.small_count_threshold ?? DEFAULT_SMALL_COUNT_THRESHOLD;
  const cutoffDate = computeRetentionCutoffUtc(nowDate, RETENTION_MONTHS);
  const cutoffWeek = getMondayWeekStartUtc(cutoffDate);
  const currentWeekStartUtc = getCurrentWeekStartUtc(nowDate);

  const next = JSON.parse(JSON.stringify(currentLedger || createEmptyLedger({ smallCountThreshold: threshold })));
  next.schema_version = SCHEMA_VERSION;
  next.synthetic = false;
  next.small_count_threshold = threshold;
  next.retention_months = RETENTION_MONTHS;
  next.applied_batches = next.applied_batches || {};
  next.weeks = next.weeks || {};

  const newlyApplied = [];
  const skippedDuplicates = [];
  const expiredBatches = [];
  const rejectedIneligibleBatches = [];
  const rejectedImmutableBatches = [];
  const eligibleToPublish = [];
  const plannedWeeks = new Set();

  // ---- PHASE 1: Atomic validation & eligibility classification (ZERO state mutation) ----
  for (const batch of batches) {
    const check = validateBatch(batch);
    if (!check.ok) {
      throw new Error(`Batch validation failed: ${check.reason}`);
    }

    if (Object.prototype.hasOwnProperty.call(next.applied_batches, batch.batch_id)) {
      skippedDuplicates.push(batch.batch_id);
      continue;
    }

    const wk = batch.week_start;
    if (wk >= currentWeekStartUtc) {
      rejectedIneligibleBatches.push(batch.batch_id);
      continue;
    }

    if (wk < cutoffWeek) {
      expiredBatches.push(batch.batch_id);
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(next.weeks, wk) || plannedWeeks.has(wk)) {
      // Unexpected unapplied batch targeting an already-published immutable week:
      // NEVER mutate the week and NEVER silently acknowledge unpublished observations!
      rejectedImmutableBatches.push(batch.batch_id);
      continue;
    }

    plannedWeeks.add(wk);
    eligibleToPublish.push(batch);
  }

  // ---- PHASE 2: Apply fully validated completed-week batches ----
  let weeksAdded = 0;
  for (const batch of eligibleToPublish) {
    const wk = batch.week_start;
    const interestPublished = {};
    const discoveryPublished = {};

    for (const [code, count] of Object.entries(batch.counts)) {
      if (count <= 0) continue;
      if (code.startsWith("ref_")) {
        discoveryPublished[code] = applySmallCountPrivacy(count, threshold);
      } else {
        interestPublished[code] = applySmallCountPrivacy(count, threshold);
      }
    }

    const interestSummary = computePostSuppressionSummary(interestPublished);
    const discoverySummary = computePostSuppressionSummary(discoveryPublished);

    const weekEntry = {
      week_start: wk,
      interest_known_total: interestSummary.knownTotal,
      interest_suppressed_metrics: interestSummary.suppressedMetrics,
      discovery_known_total: discoverySummary.knownTotal,
      discovery_suppressed_metrics: discoverySummary.suppressedMetrics,
      interest: interestPublished,
      discovery: discoveryPublished
    };
    const publishedBreach = publishBreachWeek(batch.breach_counts);
    if (publishedBreach) {
      weekEntry.breach = publishedBreach;
    }
    next.weeks[wk] = weekEntry;

    // Store ONLY the completed Monday week_start (zero day-level max_date metadata)
    next.applied_batches[batch.batch_id] = wk;
    newlyApplied.push(batch.batch_id);
    weeksAdded += 1;
  }

  // ---- PHASE 3: 24-month UTC rolling retention pruning ----
  let weeksPruned = 0;
  for (const wk of Object.keys(next.weeks)) {
    if (wk < cutoffWeek) {
      delete next.weeks[wk];
      weeksPruned += 1;
    }
  }
  for (const [bid, wkStart] of Object.entries(next.applied_batches)) {
    if (isValidMondayIsoDate(wkStart) && wkStart < cutoffWeek) {
      delete next.applied_batches[bid];
    }
  }

  const sortedWeeks = {};
  let hasAnyBreachWeek = false;
  for (const wk of Object.keys(next.weeks).sort()) {
    sortedWeeks[wk] = next.weeks[wk];
    if (next.weeks[wk] && next.weeks[wk].breach) hasAnyBreachWeek = true;
  }
  next.weeks = sortedWeeks;
  next.schema_version = hasAnyBreachWeek ? 3 : SCHEMA_VERSION;

  const prevPublishedMs = next.published_at ? Date.parse(next.published_at) : NaN;
  const heartbeatDue =
    isNaN(prevPublishedMs) ||
    nowDate.getTime() - prevPublishedMs >= HEARTBEAT_REFRESH_DAYS * 86400 * 1000;

  const changed = newlyApplied.length > 0 || weeksAdded > 0 || weeksPruned > 0 || heartbeatDue;
  if (changed) {
    next.window_cutoff_utc = cutoffDate;
    next.published_at = nowDate.toISOString();
  }

  // Only applied, duplicate, or expired batches are safe to acknowledge and delete!
  const ackableBatches = [...newlyApplied, ...skippedDuplicates, ...expiredBatches];

  return {
    ledger: next,
    changed,
    newlyApplied,
    skippedDuplicates,
    expiredBatches,
    rejectedIneligibleBatches,
    rejectedImmutableBatches,
    ackableBatches,
    weeksAdded,
    weeksPruned
  };
}

export async function postCollectorJson(fetchFn, relayUrl, payload) {
  const resp = await fetchFn(relayUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify(payload)
  });
  if (!resp || !resp.ok) {
    throw new Error(`Collector HTTP error: status ${resp ? resp.status : "unknown"}`);
  }
  const rawText = await resp.text();
  let data;
  try {
    data = JSON.parse(rawText);
  } catch {
    throw new Error("Collector returned non-JSON response (check Apps Script deployment access)");
  }
  if (!data || typeof data !== "object" || data.ok !== true) {
    const code = data && typeof data.error === "string" ? data.error : "application_error";
    throw new Error(`Collector rejected request: ${code}`);
  }
  return data;
}

async function runCli() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  if (cmd !== "export" && cmd !== "ack") return;

  const relayUrl = process.env.OBSERVATION_RELAY_URL;
  const secret = process.env.OBSERVATION_EXPORT_SECRET;
  if (!relayUrl || !secret) {
    console.error("Missing OBSERVATION_RELAY_URL or OBSERVATION_EXPORT_SECRET.");
    process.exit(1);
  }

  const getArg = (flag, fallback) => {
    const idx = args.indexOf(flag);
    return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
  };
  const ledgerPath = path.resolve(getArg("--ledger", "ledger-v2.json"));
  const ackFile = path.resolve(getArg("--ack-file", ".pending-acks.json"));

  if (cmd === "export") {
    const data = await postCollectorJson(fetch, relayUrl, {
      v: SCHEMA_VERSION,
      op: "freeze_and_export",
      secret
    });
    if (!Array.isArray(data.batches)) {
      throw new Error("Collector export response missing batches array");
    }

    const current = fs.existsSync(ledgerPath)
      ? JSON.parse(fs.readFileSync(ledgerPath, "utf8"))
      : createEmptyLedger();

    const result = applyBatchesToLedger(current, data.batches, new Date());
    if (result.changed || !fs.existsSync(ledgerPath)) {
      fs.writeFileSync(ledgerPath, JSON.stringify(result.ledger, null, 2) + "\n", "utf8");
    }

    // Write ONLY ackable batch IDs (never rejected ineligible or immutable-collision batches)
    fs.writeFileSync(ackFile, JSON.stringify(result.ackableBatches), "utf8");

    console.log(JSON.stringify({
      ok: true,
      batches_received: data.batches.length,
      newly_applied: result.newlyApplied.length,
      skipped_duplicates: result.skippedDuplicates.length,
      expired_batches: result.expiredBatches.length,
      rejected_ineligible: result.rejectedIneligibleBatches.length,
      rejected_immutable: result.rejectedImmutableBatches.length,
      weeks_added: result.weeksAdded,
      weeks_pruned: result.weeksPruned,
      ledger_changed: result.changed
    }));
  } else if (cmd === "ack") {
    if (!fs.existsSync(ackFile)) return;
    const batchIds = JSON.parse(fs.readFileSync(ackFile, "utf8"));
    for (const batchId of batchIds) {
      await postCollectorJson(fetch, relayUrl, {
        v: SCHEMA_VERSION,
        op: "ack_batch",
        secret,
        batch_id: batchId
      });
    }
    fs.unlinkSync(ackFile);
    console.log(JSON.stringify({ ok: true, acknowledged: batchIds.length }));
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  runCli().catch((err) => {
    console.error("Publisher error:", err.message);
    process.exit(1);
  });
}
