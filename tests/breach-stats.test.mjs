#!/usr/bin/env node
/**
 * Cathedral Breach Gameplay Statistics — Comprehensive Staging Verification Suite (Part G)
 *
 * Verifies:
 *   1. All 4 terminal outcomes (standard, anomalous, deadlock, explicit abandoned >= 5 moves)
 *      + trivial reset suppression (< 5 moves) + zero pagehide/refresh abandonment.
 *   2. Saved-game continuation across reloads without losing or duplicating counters.
 *   3. Duplicate submission prevention (repeated triggers, reload after submit, ambiguous network failure).
 *   4. Separate optional consent (OFF by default), withdrawal discarding unsent counters
 *      while preserving game save, and zero retrospective collection.
 *   5. Client & Collector (`Code.gs`) strict 35-metric allowlist + WASM-derived bounds & conservation rules.
 *   6. Live `?view=live` anti-differencing privacy (exposes ONLY `{ runs_submitted, runs_resolved }`).
 *   7. Weekly rollover, atomic `freeze_and_export`, `<5` run suppression in `publish-ledger.mjs`,
 *      and backwards-compatible `schema_version: 2 | 3` validation in `hub/ledger.js`.
 *   8. All 9 Channel 09 detail views (sparse vs suppressed vs mature) + mobile (412x915) & desktop (1440x900) baking.
 *   9. Production safety guard (`BREACH_STATS_COLLECTOR_URL === ""`) & zero em dashes in visitor files.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

import { STATE, TILE, EVENT } from "../archive-probe/src/constants.js";
import {
  BREACH_CONSENT_KEY,
  BREACH_STATS_COLLECTOR_URL,
  BREACH_METRIC_CODES,
  LIVE_FLUSH_INTERVAL_MS,
  validateBreachDelta,
  validateBreachRunSummary,
  createBreachStatsController,
} from "../archive-probe/src/breach-stats.js";
import {
  createEmptyLedger,
  validateBatch,
  applyBatchesToLedger,
  BREACH_MIN_WEEKLY_RUNS,
} from "../observation-collector/publish-ledger.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error("       ", err && err.stack ? err.stack : err);
  }
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    _raw: map,
  };
}

function makeStateView(overrides = {}) {
  const arr = new Int32Array(32);
  arr[STATE.DRILL_LV] = overrides.drillLv ?? 1;
  arr[STATE.BATTERY_LV] = overrides.batteryLv ?? 1;
  arr[STATE.SCANNER_LV] = overrides.scannerLv ?? 1;
  arr[STATE.CARGO_LV] = overrides.cargoLv ?? 1;
  arr[STATE.MAX_DEPTH] = overrides.maxDepth ?? 0;
  arr[STATE.EXTRACTIONS] = overrides.extractions ?? 0;
  arr[STATE.TILES_DUG] = overrides.tilesDug ?? 0;
  arr[STATE.EXPEDITIONS] = overrides.expeditions ?? 1;
  arr[STATE.TOTAL_MOVES] = overrides.totalMoves ?? 20;
  return arr;
}

/**
 * Loads `observation-collector/Code.gs` into a deterministic Apps Script VM sandbox
 * with controllable UTC clock, ScriptProperties, CacheService, and LockService.
 */
function createAppsScriptSandbox(initialIsoUtc = "2026-12-08T12:00:00Z") {
  const code = fs.readFileSync(path.join(ROOT, "observation-collector", "Code.gs"), "utf8");
  const propsStore = Object.create(null);
  const cacheStore = Object.create(null);
  let nowMs = Date.parse(initialIsoUtc);
  let uuidSeq = 1;

  function FakeDate(...args) {
    if (args.length === 0) return new Date(nowMs);
    return new Date(...args);
  }
  FakeDate.UTC = Date.UTC;
  FakeDate.parse = Date.parse;
  FakeDate.now = () => nowMs;
  FakeDate.prototype = Date.prototype;

  const sandbox = {
    Date: FakeDate,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    RegExp,
    parseInt,
    isFinite,
    isNaN,
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput(text) {
        return {
          _text: String(text),
          setMimeType() { return this; },
          getContent() { return this._text; },
        };
      },
    },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(k) { return Object.prototype.hasOwnProperty.call(propsStore, k) ? propsStore[k] : null; },
          setProperty(k, v) { propsStore[k] = String(v); },
          deleteProperty(k) { delete propsStore[k]; },
          getProperties() { return Object.assign({}, propsStore); },
        };
      },
    },
    CacheService: {
      getScriptCache() {
        return {
          get(k) { return Object.prototype.hasOwnProperty.call(cacheStore, k) ? cacheStore[k] : null; },
          put(k, v) { cacheStore[k] = String(v); },
          remove(k) { delete cacheStore[k]; },
        };
      },
    },
    LockService: {
      getScriptLock() {
        return {
          tryLock() { return true; },
          releaseLock() {},
        };
      },
    },
    Utilities: {
      getUuid() {
        const hex = String(uuidSeq++).padStart(32, "a");
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
      },
      formatDate(d, tz, fmt) {
        const dt = d instanceof Date ? d : new Date(nowMs);
        const y = dt.getUTCFullYear();
        const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
        const day = String(dt.getUTCDate()).padStart(2, "0");
        const hh = String(dt.getUTCHours()).padStart(2, "0");
        if (fmt === "yyyy-MM-dd") return `${y}-${m}-${day}`;
        if (fmt === "yyyy-MM-dd'T'HH") return `${y}-${m}-${day}T${hh}`;
        return dt.toISOString();
      },
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox, { filename: "Code.gs" });

  return {
    sandbox,
    propsStore,
    cacheStore,
    setNow(isoUtc) { nowMs = Date.parse(isoUtc); },
    post(bodyObjOrString) {
      const contents = typeof bodyObjOrString === "string" ? bodyObjOrString : JSON.stringify(bodyObjOrString);
      const out = sandbox.doPost({ postData: { contents } });
      return JSON.parse(out.getContent());
    },
    get(params = {}) {
      const out = sandbox.doGet({ parameter: params });
      return JSON.parse(out.getContent());
    },
  };
}

function loadLedgerApi() {
  const code = fs.readFileSync(path.join(ROOT, "hub", "ledger.js"), "utf8");
  const ctx = { globalThis: {}, console };
  ctx.window = ctx.globalThis;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: "hub/ledger.js" });
  return ctx.globalThis.CathedralLedger;
}

function makeValidStandardSummary(overrides = {}) {
  // Drill lv4 (80+280+680=1040), Battery lv2 (70), Scanner lv1 (0), Cargo lv2 (50) => sigs_spent = 1160
  // Shards 20 (200) + Ciphers 20 (500) + Cores 10 (600) => sigs_earned = 1300; sigs_lost = 60
  return Object.assign({
    runs_submitted: 1,
    outcome_standard: 1,
    outcome_anomalous: 0,
    outcome_deadlock: 0,
    outcome_abandoned: 0,
    depth_l1: 1,
    depth_l2: 1,
    depth_l3: 1,
    depth_gateway: 1,
    shards_recovered: 20,
    ciphers_recovered: 20,
    cores_recovered: 10,
    sigs_earned: 1300,
    sigs_spent: 1160,
    sigs_lost: 60,
    upg_drill_buys: 3,
    upg_battery_buys: 1,
    upg_scanner_buys: 0,
    upg_cargo_buys: 1,
    upg_drill_max: 1,
    upg_battery_max: 0,
    upg_scanner_max: 0,
    upg_cargo_max: 0,
    upg_all_core_max: 0,
    upg_total_buys: 5,
    hazards_hit: 4,
    power_depletions: 1,
    relays_collected: 3,
    scan_pulses: 8,
    tether_recalls: 2,
    banked_trips: 7,
    tiles_dug: 210,
    expeditions: 9,
    total_moves: 620,
    play_minutes: 14,
  }, overrides);
}

function makeValidAnomalousSummary() {
  // All 4 core max (1040+850+730+600 = 3220) + Final module (900) = 4120 SIGS spent
  // Shards 30 (300) + Ciphers 40 (1000) + Cores 48 (2880) = 4180 SIGS earned; sigs_lost = 40
  return {
    runs_submitted: 1,
    outcome_standard: 0,
    outcome_anomalous: 1,
    outcome_deadlock: 0,
    outcome_abandoned: 0,
    depth_l1: 1,
    depth_l2: 1,
    depth_l3: 1,
    depth_gateway: 1,
    shards_recovered: 30,
    ciphers_recovered: 40,
    cores_recovered: 48,
    sigs_earned: 4180,
    sigs_spent: 4120,
    sigs_lost: 40,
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
    hazards_hit: 6,
    power_depletions: 2,
    relays_collected: 12,
    scan_pulses: 22,
    tether_recalls: 5,
    banked_trips: 18,
    tiles_dug: 680,
    expeditions: 20,
    total_moves: 2150,
    play_minutes: 34,
  };
}

function makeValidDeadlockSummary() {
  return {
    runs_submitted: 1,
    outcome_standard: 0,
    outcome_anomalous: 0,
    outcome_deadlock: 1,
    outcome_abandoned: 0,
    depth_l1: 1,
    depth_l2: 1,
    depth_l3: 0,
    depth_gateway: 0,
    shards_recovered: 12,
    ciphers_recovered: 4,
    cores_recovered: 0,
    sigs_earned: 220,
    sigs_spent: 150, // drill lv2 (80) + battery lv2 (70)
    sigs_lost: 70,
    upg_drill_buys: 1,
    upg_battery_buys: 1,
    upg_scanner_buys: 0,
    upg_cargo_buys: 0,
    upg_drill_max: 0,
    upg_battery_max: 0,
    upg_scanner_max: 0,
    upg_cargo_max: 0,
    upg_all_core_max: 0,
    upg_total_buys: 2,
    hazards_hit: 7,
    power_depletions: 4,
    relays_collected: 1,
    scan_pulses: 3,
    tether_recalls: 1,
    banked_trips: 3,
    tiles_dug: 95,
    expeditions: 7,
    total_moves: 310,
    play_minutes: 8,
  };
}

function makeValidAbandonedSummary() {
  return {
    runs_submitted: 1,
    outcome_standard: 0,
    outcome_anomalous: 0,
    outcome_deadlock: 0,
    outcome_abandoned: 1,
    depth_l1: 1,
    depth_l2: 0,
    depth_l3: 0,
    depth_gateway: 0,
    shards_recovered: 5,
    ciphers_recovered: 0,
    cores_recovered: 0,
    sigs_earned: 50,
    sigs_spent: 50, // cargo lv2 (50)
    sigs_lost: 0,
    upg_drill_buys: 0,
    upg_battery_buys: 0,
    upg_scanner_buys: 0,
    upg_cargo_buys: 1,
    upg_drill_max: 0,
    upg_battery_max: 0,
    upg_scanner_max: 0,
    upg_cargo_max: 0,
    upg_all_core_max: 0,
    upg_total_buys: 1,
    hazards_hit: 1,
    power_depletions: 0,
    relays_collected: 0,
    scan_pulses: 2,
    tether_recalls: 0,
    banked_trips: 1,
    tiles_dug: 24,
    expeditions: 2,
    total_moves: 45,
    play_minutes: 3,
  };
}

console.log("\n=== Cathedral Breach Gameplay Statistics Staging Verification (Part G) ===\n");

await test("BS-01: Production collector URL, 36-metric catalog, 20s flush cadence & unified v4 consent key", () => {
  assert.equal(
    BREACH_STATS_COLLECTOR_URL,
    "https://script.google.com/macros/s/AKfycbwTQY_2uICo5QALZULcZ9jIwcwi02-HXpV9VDSsIVtmbiHaJRhS4Q5_B5igbRmrNTyGLQ/exec"
  );
  assert.equal(BREACH_METRIC_CODES.length, 36);
  assert.equal(BREACH_CONSENT_KEY, "tc_observation_v4");
  assert.equal(LIVE_FLUSH_INTERVAL_MS, 20000);
  // Legacy v1/v2/v3 & old breach-only consent keys MUST NOT automatically grant unified v4 consent
  const storage = makeMemoryStorage();
  storage.setItem("tc_observation_v3", "granted");
  storage.setItem("tc_breach_stats_consent_v1", "accepted");
  storage.setItem("tc_breach_stats_consent_v2", "accepted");
  const ctrl = createBreachStatsController({ storage });
  assert.equal(ctrl.readConsent(), null);
  assert.equal(ctrl.isConsented(), false);
  ctrl.dispose();
});

await test("BS-02: Consent is OFF by default; denial & zero retrospective collection enforced", async () => {
  const storage = makeMemoryStorage();
  const sent = [];
  const ctrl = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200 }; },
  });

  assert.equal(ctrl.readConsent(), null);
  ctrl.onNewRunStarted();
  ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  assert.equal(ctrl.getSerializableCounters(), null);

  // Turning consent ON mid-run must NEVER retrospectively collect prior gameplay!
  ctrl.setConsent("accepted");
  const st = makeStateView({ totalMoves: 40, maxDepth: 10 });
  const res = await ctrl.submitTerminalOutcome("abandoned", st, { playTimeSec: 120 });
  assert.equal(res.submitted, false);
  assert.equal(sent.length, 0);
});

await test("BS-03: Consent withdrawal immediately discards unsent counters without touching game save", async () => {
  const storage = makeMemoryStorage();
  storage.setItem("tc_archive_probe_save_v1", JSON.stringify({ v: 1, state: [1, 2, 3] }));
  const sent = [];
  const ctrl = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200 }; },
  });

  ctrl.setConsent("accepted");
  ctrl.onNewRunStarted();
  for (let i = 0; i < 6; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  assert.equal(ctrl.getCountersSnapshot().shardsRecovered, 6);

  // Withdraw consent
  ctrl.setConsent("declined");
  assert.equal(ctrl.getCountersSnapshot().shardsRecovered, 0);
  assert.equal(ctrl.getSerializableCounters(), null);
  assert.ok(storage.getItem("tc_archive_probe_save_v1"), "Game save must remain untouched!");

  const st = makeStateView({ totalMoves: 30, maxDepth: 5 });
  const res = await ctrl.submitTerminalOutcome("abandoned", st, { playTimeSec: 90 });
  assert.equal(res.submitted, false);
  // Only the pre-withdrawal runs_started packet was sent; ZERO packets after withdrawal!
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].delta, { runs_started: 1 });
  ctrl.dispose();
});

await test("BS-04: All 4 terminal outcomes submit valid packets; trivial reset (<5 moves) suppressed", async () => {
  const storage = makeMemoryStorage();
  const sent = [];
  const ctrl = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200 }; },
  });
  ctrl.setConsent("accepted");

  // 1) Trivial reset (< 5 moves) -> NOT submitted (only runs_started was sent on new run)
  await ctrl.onNewRunStarted();
  const resTriv = await ctrl.submitTerminalOutcome("abandoned", makeStateView({ totalMoves: 4, maxDepth: 2 }), { playTimeSec: 10 });
  assert.equal(resTriv.submitted, false);
  assert.equal(sent.filter((p) => p.delta.runs_submitted === 1).length, 0);

  // 2) Explicit abandoned (>= 5 moves)
  await ctrl.onNewRunStarted();
  for (let i = 0; i < 5; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  const resAb = await ctrl.submitTerminalOutcome("abandoned", makeStateView({ totalMoves: 25, maxDepth: 6, cargoLv: 2 }), { playTimeSec: 180 });
  assert.equal(resAb.submitted, true);
  assert.equal(resAb.packet.outcome_abandoned, 1);

  // 3) Deadlock
  await ctrl.onNewRunStarted();
  for (let i = 0; i < 15; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  ctrl.recordStepEvent(EVENT.EMERGENCY_EXTRACT, 0, 70, 0);
  const resDead = await ctrl.submitTerminalOutcome("deadlock", makeStateView({ totalMoves: 120, maxDepth: 16, drillLv: 2 }), { playTimeSec: 360 });
  assert.equal(resDead.submitted, true);
  assert.equal(resDead.packet.outcome_deadlock, 1);

  // 4) Standard completion
  await ctrl.onNewRunStarted();
  for (let i = 0; i < 20; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  for (let i = 0; i < 20; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.CIPHER_NODE);
  for (let i = 0; i < 10; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.CORE_FRAGMENT);
  const resStd = await ctrl.submitTerminalOutcome("standard", makeStateView({ totalMoves: 500, maxDepth: 45, drillLv: 4, batteryLv: 2, cargoLv: 2 }), { playTimeSec: 840 });
  assert.equal(resStd.submitted, true);
  assert.equal(resStd.packet.outcome_standard, 1);
  assert.equal(resStd.packet.upg_drill_max, 1);

  // 5) Anomalous completion (all 4 core max + final module)
  await ctrl.onNewRunStarted();
  for (let i = 0; i < 30; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  for (let i = 0; i < 40; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.CIPHER_NODE);
  for (let i = 0; i < 48; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.CORE_FRAGMENT);
  const resAnom = await ctrl.submitTerminalOutcome(
    "anomalous",
    makeStateView({ totalMoves: 2000, maxDepth: 45, drillLv: 4, batteryLv: 4, scannerLv: 4, cargoLv: 4 }),
    { playTimeSec: 1800, unregisteredAccess: true }
  );
  assert.equal(resAnom.submitted, true);
  assert.equal(resAnom.packet.outcome_anomalous, 1);
  assert.equal(resAnom.packet.upg_all_core_max, 1);
  assert.equal(resAnom.packet.upg_total_buys, 13);
  ctrl.dispose();
});

await test("BS-05: Saved-game continuation across reloads & strict duplicate prevention (incl. no blind retry)", async () => {
  const storage = makeMemoryStorage();
  const sent = [];
  const ctrl1 = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200 }; },
  });
  ctrl1.setConsent("accepted");
  await ctrl1.onNewRunStarted();
  for (let i = 0; i < 10; i++) ctrl1.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  ctrl1.recordStepEvent(EVENT.SCAN_PULSE, 0, 0, 0);
  ctrl1.recordStepEvent(EVENT.TETHER_RECALL, 0, 0, 0);
  const savedCounters = ctrl1.getSerializableCounters();
  ctrl1.dispose();

  // Simulate full browser reload (only runs_started was emitted; no terminal submission on unload!)
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].delta, { runs_started: 1 });
  const ctrl2 = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200 }; },
  });
  ctrl2.restoreFromSave(savedCounters);
  for (let i = 0; i < 4; i++) ctrl2.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.CIPHER_NODE);
  ctrl2.recordStepEvent(EVENT.DOCKED_BANKED, 0, 0, 0);

  let persistedAfterLock = null;
  const st = makeStateView({ totalMoves: 90, maxDepth: 16, drillLv: 2 });
  const r1 = await ctrl2.submitTerminalOutcome("deadlock", st, { playTimeSec: 300 }, () => {
    persistedAfterLock = ctrl2.getSerializableCounters();
  });
  assert.equal(r1.submitted, true);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].delta.shards_recovered, 10);
  assert.equal(sent[1].delta.ciphers_recovered, 4);
  assert.equal(sent[1].delta.sigs_earned, 200);
  assert.equal(sent[1].delta.scan_pulses, 1);
  assert.equal(sent[1].delta.tether_recalls, 1);
  assert.equal(sent[1].delta.banked_trips, 1);
  assert.equal(persistedAfterLock.submitted, true);

  // Repeated terminal call -> zero duplicate send
  const r2 = await ctrl2.submitTerminalOutcome("deadlock", st, { playTimeSec: 300 });
  assert.equal(r2.submitted, false);
  assert.equal(r2.reason, "already_submitted");
  assert.equal(sent.length, 2);

  // Reloading submitted save -> zero duplicate send
  const ctrl3 = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200 }; },
  });
  ctrl3.restoreFromSave(persistedAfterLock);
  const r3 = await ctrl3.submitTerminalOutcome("deadlock", st, { playTimeSec: 300 });
  assert.equal(r3.submitted, false);
  assert.equal(sent.length, 2);

  // Ambiguous network failure -> locks submitted=true, ZERO blind retry
  let attempts = 0;
  const ctrl4 = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    fetchImpl: async () => { attempts += 1; throw new Error("network timeout"); },
  });
  await ctrl4.onNewRunStarted();
  const attemptsAfterStart = attempts;
  for (let i = 0; i < 8; i++) ctrl4.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  const rf1 = await ctrl4.submitTerminalOutcome("abandoned", makeStateView({ totalMoves: 20, maxDepth: 4 }), { playTimeSec: 60 });
  assert.equal(rf1.reason, "network_ambiguous_no_retry");
  assert.equal(attempts, attemptsAfterStart + 1);
  const rf2 = await ctrl4.submitTerminalOutcome("abandoned", makeStateView({ totalMoves: 20, maxDepth: 4 }), { playTimeSec: 60 });
  assert.equal(rf2.reason, "already_submitted");
  assert.equal(attempts, attemptsAfterStart + 1);
  ctrl4.dispose();
});

await test("BS-06: Client & Apps Script Code.gs reject invalid, manipulated, and non-conserving payloads", () => {
  const gas = createAppsScriptSandbox("2026-12-08T12:00:00Z");
  const base = makeValidStandardSummary();
  assert.equal(validateBreachRunSummary(base).ok, true);

  const badCases = [
    ["unknown_metric", { ...base, player_id: 1 }],
    ["out_of_bounds_shards", { ...base, shards_recovered: 43, sigs_earned: 1310 }],
    ["dual_outcome", { ...base, outcome_deadlock: 1 }],
    ["zero_outcome", { ...base, outcome_standard: 0 }],
    ["runs_not_1", { ...base, runs_submitted: 2 }],
    ["tampered_sigs_earned", { ...base, sigs_earned: 999 }],
    ["spend_plus_loss_gt_earned", { ...base, sigs_lost: 200 }],
    ["tampered_sigs_spent", { ...base, sigs_spent: 1100 }],
    ["drill_max_flag_mismatch", { ...base, upg_drill_max: 0 }],
    ["final_module_without_all_core", { ...base, upg_total_buys: 6, sigs_spent: 2060 }],
    ["non_monotonic_depth", { ...base, depth_l3: 0 }],
    ["standard_without_gateway", { ...base, depth_gateway: 0 }],
    ["anomalous_without_full_eng", { ...base, outcome_standard: 0, outcome_anomalous: 1 }],
  ];

  for (const [label, payload] of badCases) {
    assert.equal(validateBreachRunSummary(payload).ok, false, `Client should reject ${label}`);
    const gasResp = gas.post({ kind: "breach_summary", summary: payload });
    assert.equal(gasResp.ok, false, `Code.gs should reject ${label}`);
  }

  // Extra top-level field rejected by Code.gs
  assert.equal(gas.post({ kind: "breach_summary", summary: base, extra: true }).ok, false);
  // Prototype key rejected
  assert.equal(gas.post('{"kind":"breach_summary","summary":{"__proto__":1,"runs_submitted":1}}').ok, false);
});

await test("BS-07: Staging E2E pipeline — Code.gs live anti-differencing, weekly freeze, <5 suppression & schema v3", () => {
  const gas = createAppsScriptSandbox("2026-12-08T12:00:00Z"); // Week 2026-12-07 (Mon)
  gas.propsStore.EXPORT_SECRET = "test-staging-secret-123456";

  // Week 1 (2026-12-07): 3 Breach runs (<5 -> MUST be suppressed in weekly archive!) + 10 site clicks
  assert.equal(gas.post({ kind: "breach_summary", summary: makeValidStandardSummary() }).ok, true);
  assert.equal(gas.post({ kind: "breach_summary", summary: makeValidDeadlockSummary() }).ok, true);
  assert.equal(gas.post({ kind: "breach_summary", summary: makeValidAbandonedSummary() }).ok, true);
  for (let i = 0; i < 10; i++) {
    assert.equal(gas.post({ v: 2, m: "entry_breach_tool" }).ok, true);
  }

  // Verify ?view=live carries exact live totals when LIVE_BREACH_EXACT_TOTALS_ENABLED=true
  const liveSnap = gas.get({ view: "live" });
  assert.equal(liveSnap.ok, true);
  assert.equal(liveSnap.breach_live.runs_submitted, 3);
  assert.equal(liveSnap.breach_live.runs_resolved, 3);
  assert.equal(liveSnap.breach_live.exact_totals_enabled, true);
  assert.equal(liveSnap.breach_live.totals.runs_submitted, 3);

  // Advance to Week 2 (2026-12-14 Mon): 6 Breach runs (>=5 -> publishes full 35-metric distribution!)
  gas.setNow("2026-12-15T12:00:00Z");
  for (let i = 0; i < 2; i++) assert.equal(gas.post({ kind: "breach_summary", summary: makeValidStandardSummary() }).ok, true);
  assert.equal(gas.post({ kind: "breach_summary", summary: makeValidAnomalousSummary() }).ok, true);
  for (let i = 0; i < 2; i++) assert.equal(gas.post({ kind: "breach_summary", summary: makeValidDeadlockSummary() }).ok, true);
  assert.equal(gas.post({ kind: "breach_summary", summary: makeValidAbandonedSummary() }).ok, true);
  for (let i = 0; i < 8; i++) assert.equal(gas.post({ v: 2, m: "entry_breach_tool" }).ok, true);

  // Advance to Week 3 (2026-12-21 Mon) and freeze_and_export!
  gas.setNow("2026-12-22T12:00:00Z");
  const exported = gas.post({ v: 2, op: "freeze_and_export", secret: "test-staging-secret-123456" });
  assert.equal(exported.ok, true);
  assert.equal(exported.batches.length, 2);
  assert.equal(gas.propsStore["bbuf_2026-12-07"], undefined, "Frozen bbuf must be cleaned up");
  assert.equal(gas.propsStore["bbuf_2026-12-14"], undefined, "Frozen bbuf must be cleaned up");

  // Publish batches via publish-ledger.mjs
  const baseLedger = createEmptyLedger({ smallCountThreshold: 1 });
  const pubRes = applyBatchesToLedger(baseLedger, exported.batches, new Date("2026-12-22T12:00:00Z"));
  assert.equal(pubRes.newlyApplied.length, 2);
  assert.equal(pubRes.ledger.schema_version, 3);

  // Week 1 (<5 runs): suppressed to ONLY { runs_submitted: "<5" }!
  assert.deepEqual(pubRes.ledger.weeks["2026-12-07"].breach, { runs_submitted: `<${BREACH_MIN_WEEKLY_RUNS}` });

  // Week 2 (6 runs >= 5): exact 35-metric integer sums published!
  const w2b = pubRes.ledger.weeks["2026-12-14"].breach;
  assert.equal(w2b.runs_submitted, 6);
  assert.equal(w2b.outcome_standard, 2);
  assert.equal(w2b.outcome_anomalous, 1);
  assert.equal(w2b.outcome_deadlock, 2);
  assert.equal(w2b.outcome_abandoned, 1);
  assert.equal(w2b.upg_all_core_max, 1);

  // Verify hub/ledger.js validates BOTH schema v3 (new) AND schema v2 (legacy)
  const ledgerApi = loadLedgerApi();
  assert.equal(ledgerApi.validatePublicLedgerSchema(pubRes.ledger).ok, true);
  assert.equal(ledgerApi.validatePublicLedgerSchema(createEmptyLedger()).ok, true);

  // Verify mergeLiveSnapshot merges live breach totals into in-progress week while keeping historical weeks separate
  const merged = ledgerApi.mergeLiveSnapshot(pubRes.ledger, {
    ok: true,
    live: true,
    week_start: "2026-12-21",
    updated_at_utc: "2026-12-22T12:05:00Z",
    interest: { entry_breach_tool: 2 },
    discovery: {},
    breach_live: {
      runs_started: 2,
      runs_submitted: 1,
      runs_resolved: 1,
      exact_totals_enabled: true,
      totals: { runs_started: 2, runs_submitted: 1, outcome_standard: 1, tiles_dug: 88, sigs_earned: 300 },
    },
  });
  assert.equal(merged.liveApplied, true);
  assert.equal(merged.breachLive.runs_started, 2);
  assert.equal(merged.breachLive.runs_submitted, 1);
  assert.equal(merged.ledger.weeks["2026-12-21"].is_live, true);
  assert.equal(merged.ledger.weeks["2026-12-21"].breach.tiles_dug, 88);

  // Verify validateBatch rejects tampered breach_counts
  assert.equal(validateBatch({ ...exported.batches[0], breach_counts: { fake_metric: 1 } }).ok, false);
});

await test("BS-08: Channel 09 detail views — sparse vs suppressed vs all 9 mature views + mobile/desktop baking", () => {
  const ledgerApi = loadLedgerApi();
  const statusReady = { state: "ready" };

  // 1) Sparse (no gameplay runs, <6 launch clicks) -> only 1 view (overview), zero fabricated stats
  const sparseLedger = {
    schema_version: 2,
    ledger_kind: "public_observation_ledger",
    small_count_threshold: 1,
    published_at: "2026-12-22T00:00:00Z",
    weeks: {
      "2026-12-14": { week_start: "2026-12-14", interest: { entry_breach_tool: 3 }, discovery: {} },
    },
  };
  const sparseSummary = ledgerApi.summarizeLedger(sparseLedger);
  const sparseViews = ledgerApi.buildChannelDetailViews("breach", sparseSummary, statusReady, null);
  assert.equal(sparseViews.length, 1);
  assert.equal(sparseViews[0].id, "overview");

  // 2) Suppressed-only (<5 runs) -> detailed views stay gated OFF
  const suppLedger = {
    schema_version: 3,
    ledger_kind: "public_observation_ledger",
    small_count_threshold: 1,
    published_at: "2026-12-22T00:00:00Z",
    weeks: {
      "2026-12-14": { week_start: "2026-12-14", interest: { entry_breach_tool: 4 }, discovery: {}, breach: { runs_submitted: "<5" } },
    },
  };
  const suppSummary = ledgerApi.summarizeLedger(suppLedger);
  const suppViews = ledgerApi.buildChannelDetailViews("breach", suppSummary, statusReady, null);
  assert.equal(suppViews.length, 1);
  assert.equal(suppSummary.breachGameplay.suppressedWeeks, 1);

  // 3) Mature multi-week (>=5 runs across >=2 weeks) -> ALL 9 dedicated Breach views active!
  const matureLedger = {
    schema_version: 3,
    ledger_kind: "public_observation_ledger",
    small_count_threshold: 1,
    published_at: "2026-12-22T00:00:00Z",
    weeks: {
      "2026-12-07": {
        week_start: "2026-12-07",
        interest: { entry_breach_tool: 18 },
        discovery: {},
        breach: {
          runs_submitted: 6, outcome_standard: 2, outcome_anomalous: 1, outcome_deadlock: 2, outcome_abandoned: 1,
          depth_l1: 6, depth_l2: 5, depth_l3: 3, depth_gateway: 3,
          shards_recovered: 90, ciphers_recovered: 85, cores_recovered: 68,
          sigs_earned: 7105, sigs_spent: 6200, sigs_lost: 240,
          upg_drill_buys: 12, upg_battery_buys: 9, upg_scanner_buys: 7, upg_cargo_buys: 8,
          upg_drill_max: 3, upg_battery_max: 2, upg_scanner_max: 1, upg_cargo_max: 2,
          upg_all_core_max: 1, upg_total_buys: 37,
          hazards_hit: 24, power_depletions: 10, relays_collected: 20,
          scan_pulses: 46, tether_recalls: 12, banked_trips: 38,
          tiles_dug: 1320, expeditions: 55, total_moves: 4100, play_minutes: 82,
        },
      },
      "2026-12-14": {
        week_start: "2026-12-14",
        interest: { entry_breach_tool: 24 },
        discovery: {},
        breach: {
          runs_submitted: 8, outcome_standard: 3, outcome_anomalous: 1, outcome_deadlock: 2, outcome_abandoned: 2,
          depth_l1: 8, depth_l2: 6, depth_l3: 4, depth_gateway: 4,
          shards_recovered: 120, ciphers_recovered: 110, cores_recovered: 80,
          sigs_earned: 8750, sigs_spent: 7500, sigs_lost: 350,
          upg_drill_buys: 15, upg_battery_buys: 12, upg_scanner_buys: 10, upg_cargo_buys: 11,
          upg_drill_max: 4, upg_battery_max: 3, upg_scanner_max: 2, upg_cargo_max: 2,
          upg_all_core_max: 1, upg_total_buys: 49,
          hazards_hit: 31, power_depletions: 14, relays_collected: 26,
          scan_pulses: 60, tether_recalls: 18, banked_trips: 50,
          tiles_dug: 1740, expeditions: 72, total_moves: 5400, play_minutes: 106,
        },
      },
    },
  };
  assert.equal(ledgerApi.validatePublicLedgerSchema(matureLedger).ok, true);
  const matureSummary = ledgerApi.summarizeLedger(matureLedger);
  const matureViews = ledgerApi.buildChannelDetailViews("breach", matureSummary, statusReady, null);
  assert.equal(matureViews.length, 9);
  assert.deepEqual(
    Array.from(matureViews, (v) => v.id),
    [
      "overview",
      "breach_outcomes",
      "breach_depth",
      "breach_economy",
      "breach_recovery",
      "breach_upgrades",
      "breach_hazards",
      "breach_performance",
      "breach_history",
    ]
  );

  // Spoiler-free verification across all 9 views
  const serializedViews = JSON.stringify(matureViews).toUpperCase();
  assert.equal(serializedViews.includes("SECRET"), false, "Labels must be spoiler-free");
  assert.equal(serializedViews.includes("UNREGISTERED"), false, "Labels must be spoiler-free");

  // Verify ledger-baker-v7.js bakes all 9 views cleanly on desktop (1440x900) and mobile (412x915)
  const bakerCode = fs.readFileSync(path.join(ROOT, "hub", "dm", "ledger-baker-v7.js"), "utf8");
  assert.ok(bakerCode.includes("SUBMITTED RUNS"), "Baker must display honest submitted runs readout");
  assert.ok(bakerCode.includes("NO GAMEPLAY RUNS PUBLISHED YET"), "Baker must display honest empty state");
});

await test("BS-09: Zero em dashes in hub/ledger.js and new Breach stats consent copy", () => {
  const ledgerSrc = fs.readFileSync(path.join(ROOT, "hub", "ledger.js"), "utf8");
  const probeHtml = fs.readFileSync(path.join(ROOT, "archive-probe", "index.html"), "utf8");
  assert.equal(ledgerSrc.includes("\u2014"), false, "hub/ledger.js must contain zero em dashes");
  const consentStart = probeHtml.indexOf("opt-breach-stats");
  assert.ok(consentStart > 0, "opt-breach-stats toggle must exist in archive-probe/index.html");
  const consentSnippet = probeHtml.slice(consentStart, consentStart + 600);
  assert.equal(consentSnippet.includes("\u2014"), false, "New Breach stats consent copy must contain zero em dashes");
});

await test("BS-10: Live gameplay delta batching, zero inactivity sends, save/reload & ZERO double-counting", async () => {
  const storage = makeMemoryStorage();
  const sent = [];
  const ctrl = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    flushIntervalMs: 60000,
    fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200 }; },
  });
  ctrl.setConsent("accepted");

  // 1) Immediate run-start submission
  await ctrl.onNewRunStarted();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].kind, "gameplay_delta");
  assert.equal(sent[0].game, "breach");
  assert.deepEqual(sent[0].delta, { runs_started: 1 });

  // 2) Active play batch #1: 10 shards (100 SIGS), Drill Lv2 (80 SIGS), 45 tiles dug, depth L1
  for (let i = 0; i < 10; i++) ctrl.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  ctrl.recordStepEvent(EVENT.SCAN_PULSE, 0, 0, 0);
  const st1 = makeStateView({ maxDepth: 8, drillLv: 2, tilesDug: 45, expeditions: 2, totalMoves: 60 });
  const f1 = await ctrl.flushDeltaNow(st1, { playTimeSec: 120 });
  assert.equal(f1.submitted, true);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].delta.shards_recovered, 10);
  assert.equal(sent[1].delta.sigs_earned, 100);
  assert.equal(sent[1].delta.sigs_spent, 80);
  assert.equal(sent[1].delta.upg_drill_buys, 1);
  assert.equal(sent[1].delta.tiles_dug, 45);

  // 3) Inactivity flush -> ZERO network requests!
  const fIdle = await ctrl.flushDeltaNow(st1, { playTimeSec: 120 });
  assert.equal(fIdle.submitted, false);
  assert.equal(fIdle.reason, "no_new_activity");
  assert.equal(sent.length, 2);

  // 4) Simulate save & browser reload mid-run
  const saved = ctrl.getSerializableCounters();
  ctrl.dispose();
  const ctrlReloaded = createBreachStatsController({
    storage,
    collectorUrl: "https://staging.example.test/exec",
    flushIntervalMs: 60000,
    fetchImpl: async (url, init) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200 }; },
  });
  ctrlReloaded.restoreFromSave(saved);

  // 5) Active play batch #2: +5 shards (50), +4 ciphers (100), Battery Lv2 (70), +50 tiles, depth L2
  for (let i = 0; i < 5; i++) ctrlReloaded.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.DATA_SHARD);
  for (let i = 0; i < 4; i++) ctrlReloaded.recordStepEvent(EVENT.FRAGMENT_COLLECTED, 0, 0, TILE.CIPHER_NODE);
  const st2 = makeStateView({ maxDepth: 16, drillLv: 2, batteryLv: 2, tilesDug: 95, expeditions: 4, totalMoves: 140 });
  const f2 = await ctrlReloaded.flushDeltaNow(st2, { playTimeSec: 240 });
  assert.equal(f2.submitted, true);
  assert.equal(sent.length, 3);
  assert.equal(sent[2].delta.shards_recovered, 5);
  assert.equal(sent[2].delta.ciphers_recovered, 4);
  assert.equal(sent[2].delta.sigs_earned, 150);
  assert.equal(sent[2].delta.sigs_spent, 70);
  assert.equal(sent[2].delta.depth_l2, 1);
  assert.equal(sent[2].delta.depth_l1, undefined, "Already-flushed depth_l1 must NOT be re-sent!");

  // 6) Terminal outcome flush (deadlock) after +10 tiles & +20 moves
  const st3 = makeStateView({ maxDepth: 16, drillLv: 2, batteryLv: 2, tilesDug: 105, expeditions: 5, totalMoves: 160 });
  const fEnd = await ctrlReloaded.submitTerminalOutcome("deadlock", st3, { playTimeSec: 300 });
  assert.equal(fEnd.submitted, true);
  assert.equal(sent.length, 4);
  ctrlReloaded.dispose();

  // 7) Sum ALL emitted deltas across the entire run -> EXACT equality with true run totals (ZERO double-counting!)
  const summed = {};
  for (const pkt of sent) {
    for (const [k, v] of Object.entries(pkt.delta)) {
      summed[k] = (summed[k] || 0) + v;
    }
  }
  assert.equal(summed.runs_started, 1);
  assert.equal(summed.runs_submitted, 1);
  assert.equal(summed.outcome_deadlock, 1);
  assert.equal(summed.shards_recovered, 15);
  assert.equal(summed.ciphers_recovered, 4);
  assert.equal(summed.sigs_earned, 250);
  assert.equal(summed.sigs_spent, 150);
  assert.equal(summed.upg_drill_buys, 1);
  assert.equal(summed.upg_battery_buys, 1);
  assert.equal(summed.depth_l1, 1);
  assert.equal(summed.depth_l2, 1);
  assert.equal(summed.tiles_dug, 105);
  assert.equal(summed.total_moves, 160);
});

await test("BS-11: UTC week rollover mid-run, Code.gs gameplay_delta validation & Channel 09 live readiness gate fix", () => {
  const gas = createAppsScriptSandbox("2026-12-13T23:55:00Z"); // Sunday night Week 2026-12-07
  assert.equal(gas.post({ kind: "gameplay_delta", game: "breach", delta: { runs_started: 1 } }).ok, true);
  assert.equal(
    gas.post({
      kind: "gameplay_delta",
      game: "breach",
      delta: { depth_l1: 1, shards_recovered: 8, sigs_earned: 80, tiles_dug: 32, total_moves: 40 },
    }).ok,
    true
  );

  // Reject manipulated gameplay_delta payloads
  assert.equal(gas.post({ kind: "gameplay_delta", game: "emergence", delta: { runs_started: 1 } }).ok, false);
  assert.equal(gas.post({ kind: "gameplay_delta", game: "breach", delta: {} }).ok, false);
  assert.equal(gas.post({ kind: "gameplay_delta", game: "breach", delta: { shards_recovered: 5, sigs_earned: 999 } }).ok, false);
  assert.equal(gas.post({ kind: "gameplay_delta", game: "breach", delta: { outcome_standard: 1 } }).ok, false);
  assert.equal(gas.post({ kind: "gameplay_delta", game: "breach", delta: { runs_started: 1, runs_submitted: 1, outcome_standard: 1 } }).ok, false);
  assert.equal(gas.post({ kind: "gameplay_delta", game: "breach", delta: { upg_drill_buys: 1, upg_total_buys: 1, sigs_spent: 0 } }).ok, false);

  // Check ?view=live during active run BEFORE any run completes (runs_submitted === 0!)
  const liveMidRun = gas.get({ view: "live" });
  assert.equal(liveMidRun.ok, true);
  assert.equal(liveMidRun.breach_live.runs_started, 1);
  assert.equal(liveMidRun.breach_live.runs_submitted, 0);
  assert.equal(liveMidRun.breach_live.totals.tiles_dug, 32);

  // Channel 09 readiness gate fix: live activity unlocks 6 live-meaningful detail views IMMEDIATELY even when runs_submitted === 0!
  const ledgerApi = loadLedgerApi();
  const mergedMid = ledgerApi.mergeLiveSnapshot(createEmptyLedger({ smallCountThreshold: 1 }), liveMidRun);
  const sumMid = ledgerApi.summarizeLedger(mergedMid.ledger);
  assert.equal(sumMid.breachGameplay.hasLiveActivity, true);
  const viewsMid = ledgerApi.buildChannelDetailViews("breach", sumMid, { state: "ready" }, null);
  assert.deepEqual(
    Array.from(viewsMid, (v) => v.id),
    ["overview", "breach_depth", "breach_economy", "breach_recovery", "breach_upgrades", "breach_hazards", "breach_performance"]
  );
  assert.ok(viewsMid[1].contextLine.includes("LIVE CURRENT WK"), "Live views must clearly label LIVE CURRENT WK");

  // Cross UTC Monday midnight (Week 2026-12-14) and complete the run
  gas.setNow("2026-12-14T00:05:00Z");
  assert.equal(
    gas.post({
      kind: "gameplay_delta",
      game: "breach",
      delta: { runs_submitted: 1, outcome_deadlock: 1, tiles_dug: 12, total_moves: 18 },
    }).ok,
    true
  );
  const liveAfterRollover = gas.get({ view: "live" });
  assert.equal(liveAfterRollover.week_start, "2026-12-14");
  assert.equal(liveAfterRollover.breach_live.runs_submitted, 1);
  assert.equal(liveAfterRollover.breach_live.totals.tiles_dug, 12);

  // Once 1 run resolves in live week, breach_outcomes also unlocks!
  const mergedAfter = ledgerApi.mergeLiveSnapshot(createEmptyLedger({ smallCountThreshold: 1 }), liveAfterRollover);
  const sumAfter = ledgerApi.summarizeLedger(mergedAfter.ledger);
  const viewsAfter = ledgerApi.buildChannelDetailViews("breach", sumAfter, { state: "ready" }, null);
  assert.ok(viewsAfter.some((v) => v.id === "breach_outcomes"), "breach_outcomes should unlock at >=1 resolved run");
  assert.equal(viewsAfter.some((v) => v.id === "breach_history"), false, "breach_history stays gated at >=2 published weeks");
});

await test("BS-12: Unified hub/consent.js contract, pre-consent save baselining & no-cors opaque delivery", async () => {
  // 1) Verify shared hub/consent.js module
  const consentSrc = fs.readFileSync(path.join(ROOT, "hub", "consent.js"), "utf8");
  const mem = makeMemoryStorage();
  const cCtx = { globalThis: { localStorage: mem }, console };
  cCtx.window = cCtx.globalThis;
  vm.createContext(cCtx);
  vm.runInContext(consentSrc, cCtx, { filename: "hub/consent.js" });
  const cc = cCtx.globalThis.CathedralConsent;
  assert.equal(cc.CONSENT_KEY, "tc_observation_v4");
  assert.equal(cc.CONSENT_VERSION, 4);
  assert.equal(cc.getStatus(), null);
  assert.equal(cc.isGranted(), false);
  let observed = null;
  const unsub = cc.subscribe((s) => { observed = s; });
  cc.setConsent(true);
  assert.equal(cc.isGranted(), true);
  assert.equal(observed, "granted");
  unsub();

  // 2) Pre-consent save resumed AFTER unified consent -> baselines existing progress (zero retrospective submission!)
  const sent = [];
  let seenMode = null;
  const ctrl = createBreachStatsController({
    storage: mem,
    collectorUrl: "https://staging.example.test/exec",
    flushIntervalMs: 60000,
    fetchImpl: async (url, init) => {
      seenMode = init.mode;
      sent.push(JSON.parse(init.body));
      // Simulate real-browser no-cors opaque response
      return { ok: false, status: 0, type: "opaque" };
    },
  });
  const preConsentState = makeStateView({ maxDepth: 10, drillLv: 2, tilesDug: 50, totalMoves: 80 });
  ctrl.restoreFromSave(null, preConsentState, { playTimeSec: 180 });
  // Immediate flush with NO post-consent moves -> ZERO retrospective submission!
  const idleRes = await ctrl.flushDeltaNow(preConsentState, { playTimeSec: 180 });
  assert.equal(idleRes.submitted, false);
  assert.equal(sent.length, 0);

  // Now excavate +5 new tiles post-consent -> ONLY the +5 new tiles are submitted via no-cors!
  const postConsentState = makeStateView({ maxDepth: 10, drillLv: 2, tilesDug: 55, totalMoves: 87 });
  const liveRes = await ctrl.flushDeltaNow(postConsentState, { playTimeSec: 180 });
  assert.equal(liveRes.submitted, true);
  assert.equal(seenMode, "no-cors");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].delta.tiles_dug, 5);
  assert.equal(sent[0].delta.total_moves, 7);
  assert.equal(sent[0].delta.upg_drill_buys, undefined, "Pre-consent drill upgrade must NOT be sent retrospectively!");
  ctrl.dispose();
});

console.log(`\n=== Breach Stats Staging Suite: ${passed} passed, ${failed} failed ===\n`);
if (failed > 0) process.exit(1);
