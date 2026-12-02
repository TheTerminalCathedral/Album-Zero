// DAJ Cathedral Breach Tool - Optional, Privacy-Preserving Live Gameplay Statistics Engine (Stage 3N Part E)
//
// Strict privacy & architectural invariants:
//   - Renewed separate optional consent (`tc_breach_stats_consent_v2`), OFF by default.
//     Legacy v1 consent (`tc_breach_stats_consent_v1`) NEVER automatically enables ongoing live deltas.
//   - Never retrospectively collects gameplay from before consent.
//   - Withdrawal immediately stops periodic timers and discards unsent deltas while preserving game saves.
//   - Monotonic delta-checkpoint model (`current` vs `flushed`) makes double-counting structurally impossible:
//       1) New run initialization: immediate `gameplay_delta` (`{ runs_started: 1 }`).
//       2) Active gameplay (excavation, SIGS, recovery, upgrades, hazards, tools): batched every 20s
//          ONLY when new unflushed activity exists (zero requests during inactivity, zero per-action requests).
//       3) Terminal outcome (`standard`, `anomalous`, `deadlock`, explicit `abandoned >= 5 moves`):
//          immediate `gameplay_delta` with remaining unflushed deltas + `{ runs_submitted: 1, outcome_*: 1 }`.
//   - Closing, refreshing, or suspending a tab NEVER counts as abandonment and NEVER submits on pagehide.
//   - Zero player IDs, zero persistent run IDs, zero coordinates, zero movement logs, zero blind retries.

import { STATE, TILE, EVENT, UPGRADE, UPGRADE_INFO, UNREGISTERED_ACCESS_UPGRADE, GRID_SIZE } from "./constants.js";

export const BREACH_CONSENT_KEY = "tc_observation_v4";
export const BREACH_STATS_COLLECTOR_URL = "https://script.google.com/macros/s/AKfycbwTQY_2uICo5QALZULcZ9jIwcwi02-HXpV9VDSsIVtmbiHaJRhS4Q5_B5igbRmrNTyGLQ/exec";
export const LIVE_FLUSH_INTERVAL_MS = 20000;

function resolveDefaultCollectorUrl() {
  try {
    const loc = typeof globalThis.location !== "undefined" ? globalThis.location : null;
    if (loc && (loc.hostname === "localhost" || loc.hostname === "127.0.0.1") && loc.search) {
      const m = String(loc.search).match(/(?:^\?|&)staging-collector=([^&]+)/);
      if (m && m[1]) {
        const decoded = decodeURIComponent(m[1]).trim();
        if (/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(decoded)) {
          return decoded;
        }
      }
    }
    const cfg = typeof globalThis.TERMINAL_CATHEDRAL_BREACH_STATS_CONFIG !== "undefined"
      ? globalThis.TERMINAL_CATHEDRAL_BREACH_STATS_CONFIG
      : null;
    if (cfg && typeof cfg.collectorUrl === "string" && cfg.collectorUrl.trim()) {
      return cfg.collectorUrl.trim();
    }
  } catch (_e) {
    // ignore runtime config lookup errors
  }
  return BREACH_STATS_COLLECTOR_URL;
}

// Canonical 36-metric Breach gameplay catalog (35 existing metrics + `runs_started` for live run init)
export const BREACH_METRIC_BOUNDS = Object.freeze({
  // Live run initialization (1)
  runs_started: 1,
  // Terminal run outcomes (5)
  runs_submitted: 1,
  outcome_standard: 1,
  outcome_anomalous: 1,
  outcome_deadlock: 1,
  outcome_abandoned: 1,
  // Depth milestones (4)
  depth_l1: 1,
  depth_l2: 1,
  depth_l3: 1,
  depth_gateway: 1,
  // Archive resource recovery (3) - exact DEFAULT_SEED map ceilings
  shards_recovered: 42,
  ciphers_recovered: 56,
  cores_recovered: 50,
  // SIGS economy (3)
  sigs_earned: 4820,
  sigs_spent: 4120,
  sigs_lost: 4820,
  // Core module engineering (10)
  upg_drill_buys: 3,
  upg_battery_buys: 3,
  upg_scanner_buys: 3,
  upg_cargo_buys: 3,
  upg_drill_max: 1,
  upg_battery_max: 1,
  upg_scanner_max: 1,
  upg_cargo_max: 1,
  upg_all_core_max: 1,
  upg_total_buys: 13,
  // Hazards & survival (3)
  hazards_hit: 60,
  power_depletions: 40,
  relays_collected: 40,
  // Tool usage & performance (7)
  scan_pulses: 150,
  tether_recalls: 80,
  banked_trips: 150,
  tiles_dug: GRID_SIZE, // 1104
  expeditions: 150,
  total_moves: 15000,
  play_minutes: 240,
});

export const BREACH_METRIC_CODES = Object.freeze(Object.keys(BREACH_METRIC_BOUNDS));

const DELTA_TRACKED_KEYS = Object.freeze([
  "depth_l1", "depth_l2", "depth_l3", "depth_gateway",
  "shards_recovered", "ciphers_recovered", "cores_recovered",
  "sigs_earned", "sigs_spent", "sigs_lost",
  "upg_drill_buys", "upg_battery_buys", "upg_scanner_buys", "upg_cargo_buys",
  "upg_drill_max", "upg_battery_max", "upg_scanner_max", "upg_cargo_max",
  "upg_all_core_max", "upg_total_buys",
  "hazards_hit", "power_depletions", "relays_collected",
  "scan_pulses", "tether_recalls", "banked_trips",
  "tiles_dug", "expeditions", "total_moves", "play_minutes",
]);

function cumulativeUpgradeCost(upgradeId, buys) {
  const costs = UPGRADE_INFO[upgradeId]?.costs || [0, 0, 0, 0];
  let sum = 0;
  for (let lv = 1; lv <= buys && lv < costs.length; lv++) sum += costs[lv];
  return sum;
}

/**
 * Validates an incremental or terminal `gameplay_delta` packet (`game: "breach"`).
 * Enforces strict allowlists, per-run physical bounds, exact resource-to-SIGS delta conservation,
 * and terminal outcome mutual exclusion.
 */
export function validateBreachDelta(delta) {
  if (!delta || typeof delta !== "object" || Array.isArray(delta)) {
    return { ok: false, reason: "invalid_delta_object" };
  }
  const keys = Object.keys(delta);
  if (keys.length === 0) {
    return { ok: false, reason: "empty_delta" };
  }
  let hasPositive = false;
  for (const k of keys) {
    if (!Object.prototype.hasOwnProperty.call(BREACH_METRIC_BOUNDS, k)) {
      return { ok: false, reason: "unknown_breach_metric:" + k };
    }
    const v = delta[k];
    if (typeof v !== "number" || !Number.isFinite(v) || Math.floor(v) !== v || v < 0 || v > BREACH_METRIC_BOUNDS[k]) {
      return { ok: false, reason: "metric_out_of_bounds:" + k };
    }
    if (v > 0) hasPositive = true;
  }
  if (!hasPositive) {
    return { ok: false, reason: "empty_delta" };
  }

  const g = (k) => (typeof delta[k] === "number" ? delta[k] : 0);

  // 1. Terminal outcome consistency
  const outcomeSum = g("outcome_standard") + g("outcome_anomalous") + g("outcome_deadlock") + g("outcome_abandoned");
  if (g("runs_submitted") === 1) {
    if (outcomeSum !== 1) return { ok: false, reason: "outcomes_must_be_mutually_exclusive" };
  } else {
    if (outcomeSum !== 0) return { ok: false, reason: "outcome_requires_runs_submitted" };
  }

  // 2. Impossible instant completion on same packet as runs_started
  if (g("runs_started") === 1 && (g("outcome_standard") === 1 || g("outcome_anomalous") === 1)) {
    return { ok: false, reason: "impossible_instant_completion" };
  }

  // 3. Exact resource-to-SIGS delta conservation
  const expectedEarned = g("shards_recovered") * 10 + g("ciphers_recovered") * 25 + g("cores_recovered") * 60;
  if (g("sigs_earned") !== expectedEarned) {
    return { ok: false, reason: "sigs_earned_conservation_mismatch" };
  }

  // 4. Upgrade buy count consistency within delta
  const coreBuys = g("upg_drill_buys") + g("upg_battery_buys") + g("upg_scanner_buys") + g("upg_cargo_buys");
  const totalBuys = g("upg_total_buys");
  if (totalBuys < coreBuys || totalBuys > coreBuys + 1) {
    return { ok: false, reason: "upgrade_buy_count_mismatch" };
  }
  if (totalBuys === 0 && g("sigs_spent") > 0) {
    return { ok: false, reason: "sigs_spent_without_upgrade_buy" };
  }
  if (totalBuys > 0 && g("sigs_spent") === 0) {
    return { ok: false, reason: "upgrade_buy_without_sigs_spent" };
  }

  return { ok: true };
}

/**
 * Legacy full-run summary validator (preserved for backwards compatibility).
 */
export function validateBreachRunSummary(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { ok: false, reason: "invalid_payload_object" };
  }
  const keys = Object.keys(payload);
  for (const k of keys) {
    if (!Object.prototype.hasOwnProperty.call(BREACH_METRIC_BOUNDS, k)) {
      return { ok: false, reason: "unknown_breach_metric:" + k };
    }
    const v = payload[k];
    if (typeof v !== "number" || !Number.isFinite(v) || Math.floor(v) !== v || v < 0 || v > BREACH_METRIC_BOUNDS[k]) {
      return { ok: false, reason: "metric_out_of_bounds:" + k };
    }
  }

  const g = (k) => (typeof payload[k] === "number" ? payload[k] : 0);

  if (g("runs_submitted") !== 1) return { ok: false, reason: "runs_submitted_must_be_1" };
  const outcomeSum = g("outcome_standard") + g("outcome_anomalous") + g("outcome_deadlock") + g("outcome_abandoned");
  if (outcomeSum !== 1) return { ok: false, reason: "outcomes_must_be_mutually_exclusive" };

  const expectedEarned = g("shards_recovered") * 10 + g("ciphers_recovered") * 25 + g("cores_recovered") * 60;
  if (g("sigs_earned") !== expectedEarned) return { ok: false, reason: "sigs_earned_conservation_mismatch" };

  if (g("sigs_spent") + g("sigs_lost") > g("sigs_earned")) {
    return { ok: false, reason: "sigs_spend_loss_exceeds_earned" };
  }

  const dBuys = g("upg_drill_buys");
  const bBuys = g("upg_battery_buys");
  const sBuys = g("upg_scanner_buys");
  const cBuys = g("upg_cargo_buys");
  const coreBuys = dBuys + bBuys + sBuys + cBuys;
  const totalBuys = g("upg_total_buys");
  if (totalBuys < coreBuys || totalBuys > coreBuys + 1) {
    return { ok: false, reason: "upgrade_buy_count_mismatch" };
  }
  const hasFinalModule = totalBuys === coreBuys + 1;
  if (hasFinalModule && coreBuys !== 12) {
    return { ok: false, reason: "final_module_requires_all_core_max" };
  }
  const expectedSpent =
    cumulativeUpgradeCost(UPGRADE.DRILL, dBuys) +
    cumulativeUpgradeCost(UPGRADE.BATTERY, bBuys) +
    cumulativeUpgradeCost(UPGRADE.SCANNER, sBuys) +
    cumulativeUpgradeCost(UPGRADE.CARGO, cBuys) +
    (hasFinalModule ? UNREGISTERED_ACCESS_UPGRADE.cost : 0);
  if (g("sigs_spent") !== expectedSpent) {
    return { ok: false, reason: "sigs_spent_upgrade_cost_mismatch" };
  }
  if (g("upg_drill_max") !== (dBuys === 3 ? 1 : 0)) return { ok: false, reason: "drill_max_flag_mismatch" };
  if (g("upg_battery_max") !== (bBuys === 3 ? 1 : 0)) return { ok: false, reason: "battery_max_flag_mismatch" };
  if (g("upg_scanner_max") !== (sBuys === 3 ? 1 : 0)) return { ok: false, reason: "scanner_max_flag_mismatch" };
  if (g("upg_cargo_max") !== (cBuys === 3 ? 1 : 0)) return { ok: false, reason: "cargo_max_flag_mismatch" };
  if (g("upg_all_core_max") !== (coreBuys === 12 ? 1 : 0)) return { ok: false, reason: "all_core_max_flag_mismatch" };

  if (g("depth_gateway") > g("depth_l3") || g("depth_l3") > g("depth_l2") || g("depth_l2") > g("depth_l1")) {
    return { ok: false, reason: "depth_milestone_non_monotonic" };
  }
  if (g("outcome_standard") === 1 || g("outcome_anomalous") === 1) {
    if (g("depth_gateway") !== 1 || g("upg_drill_max") !== 1) {
      return { ok: false, reason: "completion_requires_gateway_and_drill_max" };
    }
  }
  if (g("outcome_anomalous") === 1) {
    if (g("upg_all_core_max") !== 1 || !hasFinalModule) {
      return { ok: false, reason: "anomalous_outcome_requires_full_engineering" };
    }
  }

  return { ok: true };
}

function createZeroMetricMap() {
  const m = {};
  for (const k of DELTA_TRACKED_KEYS) m[k] = 0;
  return m;
}

export function createEmptyRunCounters() {
  return {
    v: 2,
    trackingConsentedAtStart: false,
    runStartedSent: false,
    submitted: false,
    shardsRecovered: 0,
    ciphersRecovered: 0,
    coresRecovered: 0,
    sigsLost: 0,
    hazardsHit: 0,
    relaysCollected: 0,
    scanPulses: 0,
    tetherRecalls: 0,
    bankedTrips: 0,
    flushed: createZeroMetricMap(),
  };
}

export function sanitizeSavedCounters(raw) {
  const base = createEmptyRunCounters();
  if (!raw || typeof raw !== "object") return base;
  base.trackingConsentedAtStart = Boolean(raw.trackingConsentedAtStart);
  base.runStartedSent = Boolean(raw.runStartedSent);
  base.submitted = Boolean(raw.submitted);
  const intFields = [
    ["shardsRecovered", 42],
    ["ciphersRecovered", 56],
    ["coresRecovered", 50],
    ["sigsLost", 4820],
    ["hazardsHit", 60],
    ["relaysCollected", 40],
    ["scanPulses", 150],
    ["tetherRecalls", 80],
    ["bankedTrips", 150],
  ];
  for (const [key, max] of intFields) {
    const v = Number(raw[key]);
    base[key] = Number.isFinite(v) && v > 0 ? Math.min(max, Math.floor(v)) : 0;
  }
  if (raw.flushed && typeof raw.flushed === "object") {
    for (const k of DELTA_TRACKED_KEYS) {
      const fv = Number(raw.flushed[k]);
      const cap = BREACH_METRIC_BOUNDS[k];
      base.flushed[k] = Number.isFinite(fv) && fv > 0 ? Math.min(cap, Math.floor(fv)) : 0;
    }
  }
  return base;
}

export function createBreachStatsController(options = {}) {
  const storage = options.storage !== undefined ? options.storage : (typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null);
  const fetchImpl = options.fetchImpl || (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null);
  const collectorUrl = typeof options.collectorUrl === "string" ? options.collectorUrl : resolveDefaultCollectorUrl();
  const flushIntervalMs = typeof options.flushIntervalMs === "number" && options.flushIntervalMs >= 50 ? options.flushIntervalMs : LIVE_FLUSH_INTERVAL_MS;
  const setTimer = options.setTimeoutImpl || globalThis.setTimeout.bind(globalThis);
  const clearTimer = options.clearTimeoutImpl || globalThis.clearTimeout.bind(globalThis);
  const onConsentChange = typeof options.onConsentChange === "function" ? options.onConsentChange : null;

  let counters = createEmptyRunCounters();
  let lastStateSnapshot = null;
  let lastMetaSnapshot = {};
  let persistCallback = typeof options.onPersistState === "function" ? options.onPersistState : null;
  let flushTimerId = null;
  let inFlight = false;

  function stopFlushTimer() {
    if (flushTimerId !== null) {
      clearTimer(flushTimerId);
      flushTimerId = null;
    }
  }

  function readConsent() {
    if (!storage) return null;
    try {
      const v = storage.getItem(BREACH_CONSENT_KEY);
      if (v === "granted" || v === "denied") return v;
      return null;
    } catch {
      return null;
    }
  }

  function applyExternalConsentState(status) {
    if (status === "denied" || status === null) {
      // Withdrawal immediately cancels timers & discards unsent deltas without touching game save!
      stopFlushTimer();
      counters = createEmptyRunCounters();
      lastStateSnapshot = null;
      lastMetaSnapshot = {};
    }
    if (onConsentChange) onConsentChange(status);
  }

  function setConsent(decision) {
    const isYes = decision === true || decision === "granted" || decision === "accepted";
    const clean = isYes ? "granted" : "denied";
    if (storage) {
      try {
        storage.setItem(BREACH_CONSENT_KEY, clean);
      } catch {
        // ignore storage quota / privacy mode failures
      }
    }
    applyExternalConsentState(clean);
    return clean;
  }

  function isConsented() {
    return readConsent() === "granted";
  }

  // Cross-tab & bfcache unified consent synchronization
  let storageListener = null;
  let pageshowListener = null;
  if (typeof globalThis.addEventListener === "function") {
    storageListener = (ev) => {
      if (!ev || ev.key === BREACH_CONSENT_KEY || ev.key === null) {
        applyExternalConsentState(readConsent());
      }
    };
    pageshowListener = (ev) => {
      if (ev && ev.persisted) {
        applyExternalConsentState(readConsent());
      }
    };
    globalThis.addEventListener("storage", storageListener);
    globalThis.addEventListener("pageshow", pageshowListener);
  }

  function computeCumulativeSnapshot(stateView, meta = {}) {
    const st = stateView || lastStateSnapshot;
    const mt = meta && Object.keys(meta).length ? meta : lastMetaSnapshot;
    const maxDepth = st ? Math.max(0, Number(st[STATE.MAX_DEPTH]) || 0) : 0;
    const drillBuys = st ? Math.max(0, Math.min(3, (Number(st[STATE.DRILL_LV]) || 1) - 1)) : 0;
    const battBuys = st ? Math.max(0, Math.min(3, (Number(st[STATE.BATTERY_LV]) || 1) - 1)) : 0;
    const scanBuys = st ? Math.max(0, Math.min(3, (Number(st[STATE.SCANNER_LV]) || 1) - 1)) : 0;
    const cargoBuys = st ? Math.max(0, Math.min(3, (Number(st[STATE.CARGO_LV]) || 1) - 1)) : 0;
    const allCoreMax = (drillBuys === 3 && battBuys === 3 && scanBuys === 3 && cargoBuys === 3) ? 1 : 0;
    const hasFinal = Boolean(allCoreMax && mt && mt.unregisteredAccess);

    const sigsEarned = counters.shardsRecovered * 10 + counters.ciphersRecovered * 25 + counters.coresRecovered * 60;
    const sigsSpent =
      cumulativeUpgradeCost(UPGRADE.DRILL, drillBuys) +
      cumulativeUpgradeCost(UPGRADE.BATTERY, battBuys) +
      cumulativeUpgradeCost(UPGRADE.SCANNER, scanBuys) +
      cumulativeUpgradeCost(UPGRADE.CARGO, cargoBuys) +
      (hasFinal ? UNREGISTERED_ACCESS_UPGRADE.cost : 0);
    const boundedLost = Math.min(counters.sigsLost, Math.max(0, sigsEarned - sigsSpent));

    return {
      depth_l1: Math.max(counters.flushed.depth_l1, maxDepth >= 1 ? 1 : 0),
      depth_l2: Math.max(counters.flushed.depth_l2, maxDepth >= 15 ? 1 : 0),
      depth_l3: Math.max(counters.flushed.depth_l3, maxDepth >= 30 ? 1 : 0),
      depth_gateway: Math.max(counters.flushed.depth_gateway, maxDepth >= 44 ? 1 : 0),
      shards_recovered: Math.max(counters.flushed.shards_recovered, counters.shardsRecovered),
      ciphers_recovered: Math.max(counters.flushed.ciphers_recovered, counters.ciphersRecovered),
      cores_recovered: Math.max(counters.flushed.cores_recovered, counters.coresRecovered),
      sigs_earned: Math.max(counters.flushed.sigs_earned, sigsEarned),
      sigs_spent: Math.max(counters.flushed.sigs_spent, sigsSpent),
      sigs_lost: Math.max(counters.flushed.sigs_lost, boundedLost),
      upg_drill_buys: Math.max(counters.flushed.upg_drill_buys, drillBuys),
      upg_battery_buys: Math.max(counters.flushed.upg_battery_buys, battBuys),
      upg_scanner_buys: Math.max(counters.flushed.upg_scanner_buys, scanBuys),
      upg_cargo_buys: Math.max(counters.flushed.upg_cargo_buys, cargoBuys),
      upg_drill_max: Math.max(counters.flushed.upg_drill_max, drillBuys === 3 ? 1 : 0),
      upg_battery_max: Math.max(counters.flushed.upg_battery_max, battBuys === 3 ? 1 : 0),
      upg_scanner_max: Math.max(counters.flushed.upg_scanner_max, scanBuys === 3 ? 1 : 0),
      upg_cargo_max: Math.max(counters.flushed.upg_cargo_max, cargoBuys === 3 ? 1 : 0),
      upg_all_core_max: Math.max(counters.flushed.upg_all_core_max, allCoreMax),
      upg_total_buys: Math.max(counters.flushed.upg_total_buys, drillBuys + battBuys + scanBuys + cargoBuys + (hasFinal ? 1 : 0)),
      hazards_hit: Math.max(counters.flushed.hazards_hit, counters.hazardsHit),
      power_depletions: Math.max(counters.flushed.power_depletions, st ? Math.max(0, Math.min(40, Number(st[STATE.EXTRACTIONS]) || 0)) : 0),
      relays_collected: Math.max(counters.flushed.relays_collected, counters.relaysCollected),
      scan_pulses: Math.max(counters.flushed.scan_pulses, counters.scanPulses),
      tether_recalls: Math.max(counters.flushed.tether_recalls, counters.tetherRecalls),
      banked_trips: Math.max(counters.flushed.banked_trips, counters.bankedTrips),
      tiles_dug: Math.max(counters.flushed.tiles_dug, st ? Math.max(0, Math.min(GRID_SIZE, Number(st[STATE.TILES_DUG]) || 0)) : 0),
      expeditions: Math.max(counters.flushed.expeditions, st ? Math.max(0, Math.min(150, Number(st[STATE.EXPEDITIONS]) || 0)) : 0),
      total_moves: Math.max(counters.flushed.total_moves, st ? Math.max(0, Math.min(15000, Number(st[STATE.TOTAL_MOVES]) || 0)) : 0),
      play_minutes: Math.max(counters.flushed.play_minutes, Math.max(0, Math.min(240, Math.round((Number(mt && mt.playTimeSec) || 0) / 60)))),
    };
  }

  function computePendingDelta(stateView, meta = {}) {
    const cur = computeCumulativeSnapshot(stateView, meta);
    const delta = {};
    let nonEmpty = false;
    for (const k of DELTA_TRACKED_KEYS) {
      const diff = cur[k] - (counters.flushed[k] || 0);
      if (diff > 0) {
        delta[k] = diff;
        nonEmpty = true;
      }
    }
    return { delta, cur, nonEmpty };
  }

  function sendDeltaPacket(delta) {
    const check = validateBreachDelta(delta);
    if (!check.ok) {
      return Promise.resolve({ submitted: false, reason: check.reason, delta });
    }
    if (!collectorUrl || !fetchImpl) {
      return Promise.resolve({ submitted: false, reason: "collector_disabled", delta });
    }
    inFlight = true;
    return fetchImpl(collectorUrl, {
      method: "POST",
      mode: "no-cors",
      keepalive: true,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ kind: "gameplay_delta", game: "breach", delta }),
    })
      .then((resp) => {
        inFlight = false;
        const delivered = Boolean(resp && (resp.ok || resp.type === "opaque"));
        return { submitted: delivered, status: resp ? resp.status : 0, delta };
      })
      .catch(() => {
        // Deliberately do NOT retry ambiguous network failures in an anonymous no-ID architecture
        inFlight = false;
        return { submitted: false, reason: "network_ambiguous_no_retry", delta };
      });
  }

  function schedulePeriodicFlush() {
    if (flushTimerId !== null || counters.submitted || !isConsented() || !counters.trackingConsentedAtStart) return;
    flushTimerId = setTimer(() => {
      flushTimerId = null;
      flushDeltaNow(lastStateSnapshot, lastMetaSnapshot, persistCallback);
    }, flushIntervalMs);
  }

  function onNewRunStarted(onPersistState) {
    stopFlushTimer();
    if (typeof onPersistState === "function") persistCallback = onPersistState;
    counters = createEmptyRunCounters();
    lastStateSnapshot = null;
    lastMetaSnapshot = {};
    // Never retrospectively collect gameplay from before consent: flag is true ONLY if consented at run start!
    counters.trackingConsentedAtStart = isConsented();
    inFlight = false;

    if (!counters.trackingConsentedAtStart) {
      return Promise.resolve({ submitted: false, reason: "not_consented" });
    }

    // Immediate run-start submission (locked BEFORE network send to prevent duplicate run starts!)
    counters.runStartedSent = true;
    if (typeof persistCallback === "function") persistCallback();
    return sendDeltaPacket({ runs_started: 1 });
  }

  function restoreFromSave(savedCounters, stateView, meta = {}) {
    stopFlushTimer();
    if (!isConsented()) {
      counters = createEmptyRunCounters();
      return;
    }
    if (savedCounters && typeof savedCounters === "object" && savedCounters.trackingConsentedAtStart) {
      counters = sanitizeSavedCounters(savedCounters);
      return;
    }
    // Pre-consent save resumed AFTER unified consent was granted: baseline existing WASM state
    // into `flushed` so ZERO pre-consent progress is submitted retrospectively, while new post-consent play streams live!
    counters = createEmptyRunCounters();
    if (stateView) {
      lastStateSnapshot = stateView;
      lastMetaSnapshot = meta || {};
      const cur = computeCumulativeSnapshot(stateView, meta || {});
      counters.flushed = Object.assign({}, cur);
      counters.trackingConsentedAtStart = true;
      counters.runStartedSent = true; // do not emit a fake run_started for an already-in-progress save
    }
  }

  function getSerializableCounters() {
    if (!isConsented() || !counters.trackingConsentedAtStart) return null;
    return Object.assign({}, counters, { flushed: Object.assign({}, counters.flushed) });
  }

  function syncState(stateView, meta = {}, onPersistState) {
    if (typeof onPersistState === "function") persistCallback = onPersistState;
    if (!isConsented() || !counters.trackingConsentedAtStart || counters.submitted) return;
    if (stateView) lastStateSnapshot = stateView;
    if (meta) lastMetaSnapshot = meta;
    const { nonEmpty } = computePendingDelta(lastStateSnapshot, lastMetaSnapshot);
    if (nonEmpty) {
      schedulePeriodicFlush();
    }
  }

  function recordStepEvent(evCode, eventArg, lastLost, collectedTileType) {
    if (!isConsented() || !counters.trackingConsentedAtStart || counters.submitted) return;
    let changed = false;
    if (evCode === EVENT.FRAGMENT_COLLECTED) {
      if (collectedTileType === TILE.DATA_SHARD) { counters.shardsRecovered = Math.min(42, counters.shardsRecovered + 1); changed = true; }
      else if (collectedTileType === TILE.CIPHER_NODE) { counters.ciphersRecovered = Math.min(56, counters.ciphersRecovered + 1); changed = true; }
      else if (collectedTileType === TILE.CORE_FRAGMENT) { counters.coresRecovered = Math.min(50, counters.coresRecovered + 1); changed = true; }
    } else if (evCode === EVENT.HAZARD_TRIGGERED) {
      counters.hazardsHit = Math.min(60, counters.hazardsHit + 1); changed = true;
    } else if (evCode === EVENT.RELAY_COLLECTED) {
      counters.relaysCollected = Math.min(40, counters.relaysCollected + 1); changed = true;
    } else if (evCode === EVENT.SCAN_PULSE) {
      counters.scanPulses = Math.min(150, counters.scanPulses + 1); changed = true;
    } else if (evCode === EVENT.TETHER_RECALL) {
      counters.tetherRecalls = Math.min(80, counters.tetherRecalls + 1); changed = true;
    } else if (evCode === EVENT.DOCKED_BANKED) {
      counters.bankedTrips = Math.min(150, counters.bankedTrips + 1); changed = true;
    } else if (evCode === EVENT.EMERGENCY_EXTRACT && lastLost > 0) {
      counters.sigsLost = Math.min(4820, counters.sigsLost + Math.floor(lastLost)); changed = true;
    }
    if (changed) {
      schedulePeriodicFlush();
    }
  }

  function flushDeltaNow(stateView, meta = {}, onPersistState) {
    if (typeof onPersistState === "function") persistCallback = onPersistState;
    if (inFlight || counters.submitted || !isConsented() || !counters.trackingConsentedAtStart) {
      return Promise.resolve({ submitted: false, reason: "not_eligible" });
    }
    if (stateView) lastStateSnapshot = stateView;
    if (meta && Object.keys(meta).length) lastMetaSnapshot = meta;

    const { delta, cur, nonEmpty } = computePendingDelta(lastStateSnapshot, lastMetaSnapshot);
    if (!nonEmpty) {
      return Promise.resolve({ submitted: false, reason: "no_new_activity" });
    }

    // Advance monotonic checkpoint & persist BEFORE network I/O (structurally prevents double-counting!)
    counters.flushed = Object.assign({}, cur);
    if (typeof persistCallback === "function") persistCallback();
    return sendDeltaPacket(delta);
  }

  function buildSummaryPacket(outcomeKind, stateView, meta = {}) {
    if (!isConsented() || !counters.trackingConsentedAtStart || counters.submitted) return null;
    const moves = Math.max(0, Math.min(15000, Number(stateView[STATE.TOTAL_MOVES]) || 0));
    if (outcomeKind === "abandoned" && moves < 5) return null;
    const cur = computeCumulativeSnapshot(stateView, meta);
    const packet = Object.assign({
      runs_submitted: 1,
      outcome_standard: outcomeKind === "standard" ? 1 : 0,
      outcome_anomalous: outcomeKind === "anomalous" ? 1 : 0,
      outcome_deadlock: outcomeKind === "deadlock" ? 1 : 0,
      outcome_abandoned: outcomeKind === "abandoned" ? 1 : 0,
    }, cur);
    const check = validateBreachRunSummary(packet);
    return check.ok ? packet : null;
  }

  /**
   * Immediate terminal outcome flush. Emits ONLY the remaining unflushed deltas PLUS
   * `{ runs_submitted: 1, outcome_<kind>: 1 }` so incremental + terminal sums are exact with ZERO double-counting.
   */
  function submitTerminalOutcome(outcomeKind, stateView, meta = {}, onPersistState) {
    stopFlushTimer();
    if (typeof onPersistState === "function") persistCallback = onPersistState;
    if (counters.submitted || !isConsented() || !counters.trackingConsentedAtStart) {
      return Promise.resolve({ submitted: false, reason: counters.submitted ? "already_submitted" : "not_consented" });
    }
    const moves = Math.max(0, Math.min(15000, Number(stateView[STATE.TOTAL_MOVES]) || 0));
    if (outcomeKind === "abandoned" && moves < 5) {
      return Promise.resolve({ submitted: false, reason: "invalid_or_trivial_run" });
    }

    const { delta, cur } = computePendingDelta(stateView, meta);
    delta.runs_submitted = 1;
    if (outcomeKind === "standard") delta.outcome_standard = 1;
    else if (outcomeKind === "anomalous") delta.outcome_anomalous = 1;
    else if (outcomeKind === "deadlock") delta.outcome_deadlock = 1;
    else if (outcomeKind === "abandoned") delta.outcome_abandoned = 1;
    else return Promise.resolve({ submitted: false, reason: "invalid_outcome_kind" });

    // Lock checkpoint & submitted flag BEFORE network I/O (zero blind retry, zero double-counting!)
    counters.flushed = Object.assign({}, cur);
    counters.submitted = true;
    if (typeof persistCallback === "function") persistCallback();

    return sendDeltaPacket(delta).then((res) => Object.assign({}, res, { packet: delta }));
  }

  return {
    readConsent,
    setConsent,
    isConsented,
    onNewRunStarted,
    restoreFromSave,
    getSerializableCounters,
    syncState,
    recordStepEvent,
    flushDeltaNow,
    buildSummaryPacket,
    submitTerminalOutcome,
    dispose: () => {
      stopFlushTimer();
      if (typeof globalThis.removeEventListener === "function") {
        if (storageListener) globalThis.removeEventListener("storage", storageListener);
        if (pageshowListener) globalThis.removeEventListener("pageshow", pageshowListener);
      }
    },
    getCountersSnapshot: () => Object.assign({}, counters, { flushed: Object.assign({}, counters.flushed) }),
  };
}
