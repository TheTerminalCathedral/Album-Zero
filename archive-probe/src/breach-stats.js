// DAJ Cathedral Breach Tool — Optional, Privacy-Preserving Gameplay Statistics Engine (Parts B, D, E)
//
// Strict privacy & architectural invariants:
//   - Separate optional consent (`tc_breach_stats_consent_v1`), OFF by default.
//   - Never retrospectively collects gameplay from before consent.
//   - Withdrawal immediately discards unsent statistical counters while preserving game saves.
//   - Submits AT MOST ONE aggregate summary packet per consented run at a terminal outcome:
//       1) Standard completion (`outcome_standard`)
//       2) Alternate completion (`outcome_anomalous`, spoiler-free)
//       3) Economic deadlock (`outcome_deadlock`)
//       4) Explicit reset abandonment (`outcome_abandoned`, ONLY via deliberate reset after >= 5 moves)
//   - Closing, refreshing, or suspending a tab NEVER counts as abandonment and NEVER submits on pagehide.
//   - Zero player IDs, zero persistent run IDs, zero coordinates, zero movement logs, zero blind retries.
//   - Production gameplay endpoint remains empty ("") until HUMAN & COULD authorize GO LIVE after staging.

import { STATE, TILE, EVENT, UPGRADE, UPGRADE_INFO, UNREGISTERED_ACCESS_UPGRADE, GRID_SIZE } from "./constants.js";

export const BREACH_CONSENT_KEY = "tc_breach_stats_consent_v1";
export const BREACH_STATS_COLLECTOR_URL = "https://script.google.com/macros/s/AKfycbwTQY_2uICo5QALZULcZ9jIwcwi02-HXpV9VDSsIVtmbiHaJRhS4Q5_B5igbRmrNTyGLQ/exec";

// Canonical 35-metric Breach gameplay catalog (spoiler-free public codes + WASM-derived per-run upper bounds)
export const BREACH_METRIC_BOUNDS = Object.freeze({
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
  // Archive resource recovery (3) — exact DEFAULT_SEED map ceilings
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

function cumulativeUpgradeCost(upgradeId, buys) {
  const costs = UPGRADE_INFO[upgradeId]?.costs || [0, 0, 0, 0];
  let sum = 0;
  for (let lv = 1; lv <= buys && lv < costs.length; lv++) sum += costs[lv];
  return sum;
}

/**
 * Validates a single-run Breach summary packet against strict allowlists,
 * WASM-derived integer bounds, and mathematical resource/economy conservation laws.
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

  // 1. Exactly 1 submitted run & mutually exclusive terminal outcome
  if (g("runs_submitted") !== 1) return { ok: false, reason: "runs_submitted_must_be_1" };
  const outcomeSum = g("outcome_standard") + g("outcome_anomalous") + g("outcome_deadlock") + g("outcome_abandoned");
  if (outcomeSum !== 1) return { ok: false, reason: "outcomes_must_be_mutually_exclusive" };

  // 2. Exact resource-to-SIGS conservation
  const expectedEarned = g("shards_recovered") * 10 + g("ciphers_recovered") * 25 + g("cores_recovered") * 60;
  if (g("sigs_earned") !== expectedEarned) return { ok: false, reason: "sigs_earned_conservation_mismatch" };

  // 3. SIGS spend + loss cannot exceed earned
  if (g("sigs_spent") + g("sigs_lost") > g("sigs_earned")) {
    return { ok: false, reason: "sigs_spend_loss_exceeds_earned" };
  }

  // 4. Upgrade cost & max-level consistency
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

  // 5. Depth monotonicity & outcome prerequisites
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

export function createEmptyRunCounters() {
  return {
    trackingConsentedAtStart: false,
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
  };
}

export function sanitizeSavedCounters(raw) {
  const base = createEmptyRunCounters();
  if (!raw || typeof raw !== "object") return base;
  base.trackingConsentedAtStart = Boolean(raw.trackingConsentedAtStart);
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
  return base;
}

export function createBreachStatsController(options = {}) {
  const storage = options.storage !== undefined ? options.storage : (typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null);
  const fetchImpl = options.fetchImpl || (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : null);
  const collectorUrl = typeof options.collectorUrl === "string" ? options.collectorUrl : BREACH_STATS_COLLECTOR_URL;

  let counters = createEmptyRunCounters();
  let inFlight = false;

  function readConsent() {
    if (!storage) return "unset";
    try {
      const v = storage.getItem(BREACH_CONSENT_KEY);
      if (v === "accepted" || v === "declined") return v;
      return "unset";
    } catch {
      return "unset";
    }
  }

  function setConsent(decision) {
    const clean = decision === "accepted" ? "accepted" : "declined";
    if (storage) {
      try {
        storage.setItem(BREACH_CONSENT_KEY, clean);
      } catch {
        // ignore storage quota / privacy mode failures
      }
    }
    if (clean === "declined") {
      // Withdrawal immediately discards unsent statistical counters without touching game save!
      counters = createEmptyRunCounters();
    }
    return clean;
  }

  function isConsented() {
    return readConsent() === "accepted";
  }

  function onNewRunStarted() {
    counters = createEmptyRunCounters();
    // Never retrospectively collect gameplay from before consent: flag is true ONLY if consented at run start!
    counters.trackingConsentedAtStart = isConsented();
    inFlight = false;
  }

  function restoreFromSave(savedCounters) {
    if (!isConsented()) {
      counters = createEmptyRunCounters();
      return;
    }
    counters = sanitizeSavedCounters(savedCounters);
  }

  function getSerializableCounters() {
    if (!isConsented() || !counters.trackingConsentedAtStart) return null;
    return Object.assign({}, counters);
  }

  function recordStepEvent(evCode, eventArg, lastLost, collectedTileType) {
    if (!isConsented() || !counters.trackingConsentedAtStart || counters.submitted) return;
    if (evCode === EVENT.FRAGMENT_COLLECTED) {
      if (collectedTileType === TILE.DATA_SHARD) counters.shardsRecovered = Math.min(42, counters.shardsRecovered + 1);
      else if (collectedTileType === TILE.CIPHER_NODE) counters.ciphersRecovered = Math.min(56, counters.ciphersRecovered + 1);
      else if (collectedTileType === TILE.CORE_FRAGMENT) counters.coresRecovered = Math.min(50, counters.coresRecovered + 1);
    } else if (evCode === EVENT.HAZARD_TRIGGERED) {
      counters.hazardsHit = Math.min(60, counters.hazardsHit + 1);
    } else if (evCode === EVENT.RELAY_COLLECTED) {
      counters.relaysCollected = Math.min(40, counters.relaysCollected + 1);
    } else if (evCode === EVENT.SCAN_PULSE) {
      counters.scanPulses = Math.min(150, counters.scanPulses + 1);
    } else if (evCode === EVENT.TETHER_RECALL) {
      counters.tetherRecalls = Math.min(80, counters.tetherRecalls + 1);
    } else if (evCode === EVENT.DOCKED_BANKED) {
      counters.bankedTrips = Math.min(150, counters.bankedTrips + 1);
    } else if (evCode === EVENT.EMERGENCY_EXTRACT && lastLost > 0) {
      counters.sigsLost = Math.min(4820, counters.sigsLost + Math.floor(lastLost));
    }
  }

  function buildSummaryPacket(outcomeKind, stateView, meta = {}) {
    if (!isConsented() || !counters.trackingConsentedAtStart || counters.submitted) return null;
    const moves = Math.max(0, Math.min(15000, Number(stateView[STATE.TOTAL_MOVES]) || 0));
    if (outcomeKind === "abandoned" && moves < 5) return null; // Ignore trivial zero-play resets

    const maxDepth = Math.max(0, Number(stateView[STATE.MAX_DEPTH]) || 0);
    const drillBuys = Math.max(0, Math.min(3, (Number(stateView[STATE.DRILL_LV]) || 1) - 1));
    const battBuys = Math.max(0, Math.min(3, (Number(stateView[STATE.BATTERY_LV]) || 1) - 1));
    const scanBuys = Math.max(0, Math.min(3, (Number(stateView[STATE.SCANNER_LV]) || 1) - 1));
    const cargoBuys = Math.max(0, Math.min(3, (Number(stateView[STATE.CARGO_LV]) || 1) - 1));
    const allCoreMax = (drillBuys === 3 && battBuys === 3 && scanBuys === 3 && cargoBuys === 3) ? 1 : 0;
    const hasFinal = Boolean(allCoreMax && meta.unregisteredAccess);

    const sigsEarned = counters.shardsRecovered * 10 + counters.ciphersRecovered * 25 + counters.coresRecovered * 60;
    const sigsSpent =
      cumulativeUpgradeCost(UPGRADE.DRILL, drillBuys) +
      cumulativeUpgradeCost(UPGRADE.BATTERY, battBuys) +
      cumulativeUpgradeCost(UPGRADE.SCANNER, scanBuys) +
      cumulativeUpgradeCost(UPGRADE.CARGO, cargoBuys) +
      (hasFinal ? UNREGISTERED_ACCESS_UPGRADE.cost : 0);
    const boundedLost = Math.min(counters.sigsLost, Math.max(0, sigsEarned - sigsSpent));

    const packet = {
      runs_submitted: 1,
      outcome_standard: outcomeKind === "standard" ? 1 : 0,
      outcome_anomalous: outcomeKind === "anomalous" ? 1 : 0,
      outcome_deadlock: outcomeKind === "deadlock" ? 1 : 0,
      outcome_abandoned: outcomeKind === "abandoned" ? 1 : 0,
      depth_l1: maxDepth >= 1 ? 1 : 0,
      depth_l2: maxDepth >= 15 ? 1 : 0,
      depth_l3: maxDepth >= 30 ? 1 : 0,
      depth_gateway: maxDepth >= 44 ? 1 : 0,
      shards_recovered: counters.shardsRecovered,
      ciphers_recovered: counters.ciphersRecovered,
      cores_recovered: counters.coresRecovered,
      sigs_earned: sigsEarned,
      sigs_spent: sigsSpent,
      sigs_lost: boundedLost,
      upg_drill_buys: drillBuys,
      upg_battery_buys: battBuys,
      upg_scanner_buys: scanBuys,
      upg_cargo_buys: cargoBuys,
      upg_drill_max: drillBuys === 3 ? 1 : 0,
      upg_battery_max: battBuys === 3 ? 1 : 0,
      upg_scanner_max: scanBuys === 3 ? 1 : 0,
      upg_cargo_max: cargoBuys === 3 ? 1 : 0,
      upg_all_core_max: allCoreMax,
      upg_total_buys: drillBuys + battBuys + scanBuys + cargoBuys + (hasFinal ? 1 : 0),
      hazards_hit: counters.hazardsHit,
      power_depletions: Math.max(0, Math.min(40, Number(stateView[STATE.EXTRACTIONS]) || 0)),
      relays_collected: counters.relaysCollected,
      scan_pulses: counters.scanPulses,
      tether_recalls: counters.tetherRecalls,
      banked_trips: counters.bankedTrips,
      tiles_dug: Math.max(0, Math.min(GRID_SIZE, Number(stateView[STATE.TILES_DUG]) || 0)),
      expeditions: Math.max(0, Math.min(150, Number(stateView[STATE.EXPEDITIONS]) || 0)),
      total_moves: moves,
      play_minutes: Math.max(0, Math.min(240, Math.round((Number(meta.playTimeSec) || 0) / 60))),
    };

    const check = validateBreachRunSummary(packet);
    return check.ok ? packet : null;
  }

  /**
   * Single-shot terminal submission. Marks `counters.submitted = true` BEFORE network send
   * so reloads, repeated terminal events, or ambiguous network errors NEVER blindly retry or double-submit!
   */
  function submitTerminalOutcome(outcomeKind, stateView, meta = {}, onPersistState) {
    if (inFlight || counters.submitted || !isConsented() || !counters.trackingConsentedAtStart) {
      return Promise.resolve({ submitted: false, reason: counters.submitted ? "already_submitted" : "not_consented" });
    }
    const packet = buildSummaryPacket(outcomeKind, stateView, meta);
    if (!packet) {
      return Promise.resolve({ submitted: false, reason: "invalid_or_trivial_run" });
    }

    // Lock immediately before network I/O (zero blind retry on ambiguous outcome!)
    inFlight = true;
    counters.submitted = true;
    if (typeof onPersistState === "function") onPersistState();

    if (!collectorUrl || !fetchImpl) {
      inFlight = false;
      return Promise.resolve({ submitted: false, reason: "collector_disabled", packet });
    }

    return fetchImpl(collectorUrl, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ kind: "breach_summary", summary: packet }),
    })
      .then((resp) => {
        inFlight = false;
        return { submitted: Boolean(resp && resp.ok), status: resp ? resp.status : 0, packet };
      })
      .catch(() => {
        // Deliberately do NOT retry ambiguous network failures in an anonymous no-ID architecture
        inFlight = false;
        return { submitted: false, reason: "network_ambiguous_no_retry", packet };
      });
  }

  return {
    readConsent,
    setConsent,
    isConsented,
    onNewRunStarted,
    restoreFromSave,
    getSerializableCounters,
    recordStepEvent,
    buildSummaryPacket,
    submitTerminalOutcome,
    getCountersSnapshot: () => Object.assign({}, counters),
  };
}
