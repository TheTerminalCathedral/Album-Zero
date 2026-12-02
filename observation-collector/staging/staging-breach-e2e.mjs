#!/usr/bin/env node
/**
 * Stage 3N — Real Live Staging E2E Verification for Cathedral Breach Gameplay Statistics
 *
 * Targets ONLY `TC-Observation-Collector-STAGING` via `STAGING_RELAY_URL` environment variable.
 * Never logs or prints secrets. Refuses to run against the production collector URL.
 *
 * Usage (PowerShell):
 *   $env:STAGING_RELAY_URL = "https://script.google.com/macros/s/<STAGING_ID>/exec"
 *   node observation-collector/staging/staging-breach-e2e.mjs --phase=health
 *   node observation-collector/staging/staging-breach-e2e.mjs --phase=week1-suppressed
 *   node observation-collector/staging/staging-breach-e2e.mjs --phase=week2-mature
 */

import assert from "node:assert/strict";

const PROD_URL_SUBSTRING = "AKfycbwTQY_2uICo5QALZULcZ9jIwcwi02-HXpV9VDSsIVtmbiHaJRhS4Q5_B5igbRmrNTyGLQ";
const STAGING_URL = (process.env.STAGING_RELAY_URL || "").trim();

if (!STAGING_URL) {
  console.error("ERROR: Set STAGING_RELAY_URL environment variable first.");
  process.exit(1);
}
if (STAGING_URL.includes(PROD_URL_SUBSTRING)) {
  console.error("SAFETY ABORT: STAGING_RELAY_URL matches PRODUCTION collector! Refusing to run.");
  process.exit(1);
}

const phaseArg = process.argv.find((a) => a.startsWith("--phase=")) || "--phase=health";
const phase = phaseArg.split("=")[1];

async function getJson(url) {
  const resp = await fetch(url, { method: "GET", redirect: "follow" });
  const text = await resp.text();
  return { status: resp.status, ok: resp.ok, body: JSON.parse(text) };
}

async function postJson(url, payload) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  const resp = await fetch(url, {
    method: "POST",
    redirect: "follow",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body,
  });
  const text = await resp.text();
  return { status: resp.status, ok: resp.ok, body: JSON.parse(text) };
}

function standardRun() {
  return {
    runs_submitted: 1, outcome_standard: 1, outcome_anomalous: 0, outcome_deadlock: 0, outcome_abandoned: 0,
    depth_l1: 1, depth_l2: 1, depth_l3: 1, depth_gateway: 1,
    shards_recovered: 20, ciphers_recovered: 20, cores_recovered: 10,
    sigs_earned: 1300, sigs_spent: 1160, sigs_lost: 60,
    upg_drill_buys: 3, upg_battery_buys: 1, upg_scanner_buys: 0, upg_cargo_buys: 1,
    upg_drill_max: 1, upg_battery_max: 0, upg_scanner_max: 0, upg_cargo_max: 0,
    upg_all_core_max: 0, upg_total_buys: 5,
    hazards_hit: 4, power_depletions: 1, relays_collected: 3,
    scan_pulses: 8, tether_recalls: 2, banked_trips: 7,
    tiles_dug: 210, expeditions: 9, total_moves: 620, play_minutes: 14,
  };
}

function anomalousRun() {
  return {
    runs_submitted: 1, outcome_standard: 0, outcome_anomalous: 1, outcome_deadlock: 0, outcome_abandoned: 0,
    depth_l1: 1, depth_l2: 1, depth_l3: 1, depth_gateway: 1,
    shards_recovered: 30, ciphers_recovered: 40, cores_recovered: 48,
    sigs_earned: 4180, sigs_spent: 4120, sigs_lost: 40,
    upg_drill_buys: 3, upg_battery_buys: 3, upg_scanner_buys: 3, upg_cargo_buys: 3,
    upg_drill_max: 1, upg_battery_max: 1, upg_scanner_max: 1, upg_cargo_max: 1,
    upg_all_core_max: 1, upg_total_buys: 13,
    hazards_hit: 6, power_depletions: 2, relays_collected: 12,
    scan_pulses: 22, tether_recalls: 5, banked_trips: 18,
    tiles_dug: 680, expeditions: 20, total_moves: 2150, play_minutes: 34,
  };
}

function deadlockRun() {
  return {
    runs_submitted: 1, outcome_standard: 0, outcome_anomalous: 0, outcome_deadlock: 1, outcome_abandoned: 0,
    depth_l1: 1, depth_l2: 1, depth_l3: 0, depth_gateway: 0,
    shards_recovered: 12, ciphers_recovered: 4, cores_recovered: 0,
    sigs_earned: 220, sigs_spent: 150, sigs_lost: 70,
    upg_drill_buys: 1, upg_battery_buys: 1, upg_scanner_buys: 0, upg_cargo_buys: 0,
    upg_drill_max: 0, upg_battery_max: 0, upg_scanner_max: 0, upg_cargo_max: 0,
    upg_all_core_max: 0, upg_total_buys: 2,
    hazards_hit: 7, power_depletions: 4, relays_collected: 1,
    scan_pulses: 3, tether_recalls: 1, banked_trips: 3,
    tiles_dug: 95, expeditions: 7, total_moves: 310, play_minutes: 8,
  };
}

function abandonedRun() {
  return {
    runs_submitted: 1, outcome_standard: 0, outcome_anomalous: 0, outcome_deadlock: 0, outcome_abandoned: 1,
    depth_l1: 1, depth_l2: 0, depth_l3: 0, depth_gateway: 0,
    shards_recovered: 5, ciphers_recovered: 0, cores_recovered: 0,
    sigs_earned: 50, sigs_spent: 50, sigs_lost: 0,
    upg_drill_buys: 0, upg_battery_buys: 0, upg_scanner_buys: 0, upg_cargo_buys: 1,
    upg_drill_max: 0, upg_battery_max: 0, upg_scanner_max: 0, upg_cargo_max: 0,
    upg_all_core_max: 0, upg_total_buys: 1,
    hazards_hit: 1, power_depletions: 0, relays_collected: 0,
    scan_pulses: 2, tether_recalls: 0, banked_trips: 1,
    tiles_dug: 24, expeditions: 2, total_moves: 45, play_minutes: 3,
  };
}

async function run() {
  if (phase === "health") {
    const h = await getJson(STAGING_URL);
    const live = await getJson(STAGING_URL + "?view=live");
    assert.equal(h.body.ok, true);
    assert.equal(live.body.ok, true);
    assert.ok(live.body.breach_live && typeof live.body.breach_live === "object", "Missing breach_live in ?view=live");
    assert.equal(live.body.breach, undefined, "Detailed breach map MUST NOT appear in ?view=live");
    assert.deepEqual(Object.keys(live.body.breach_live).sort(), ["runs_resolved", "runs_submitted"]);
    console.log(JSON.stringify({ phase, health: h.body, breach_live: live.body.breach_live, anti_differencing_ok: true }));
    return;
  }

  if (phase === "week1-suppressed") {
    // Send 3 valid Breach runs (<5 -> must suppress to { runs_submitted: "<5" } on publish) + 5 launch clicks
    const runs = [standardRun(), deadlockRun(), abandonedRun()];
    let accepted = 0;
    for (const s of runs) {
      const r = await postJson(STAGING_URL, { kind: "breach_summary", summary: s });
      assert.equal(r.body.ok, true, "Expected valid Breach summary accepted: " + JSON.stringify(r.body));
      accepted += 1;
    }
    for (let i = 0; i < 5; i++) {
      const r = await postJson(STAGING_URL, { v: 2, m: "entry_breach_tool" });
      assert.equal(r.body.ok, true);
    }
    const live = await getJson(STAGING_URL + "?view=live");
    assert.equal(live.body.breach, undefined, "Detailed breach map MUST NOT appear in ?view=live");
    console.log(JSON.stringify({ phase, breach_runs_accepted: accepted, launch_clicks: 5, breach_live: live.body.breach_live }));
    return;
  }

  if (phase === "week2-mature") {
    // 1. Send 6 valid Breach runs (>=5 -> publishes full 35-metric distribution) + 6 launch clicks
    const runs = [standardRun(), standardRun(), anomalousRun(), deadlockRun(), deadlockRun(), abandonedRun()];
    let accepted = 0;
    for (const s of runs) {
      const r = await postJson(STAGING_URL, { kind: "breach_summary", summary: s });
      assert.equal(r.body.ok, true, "Expected valid Breach summary accepted: " + JSON.stringify(r.body));
      accepted += 1;
    }
    for (let i = 0; i < 6; i++) {
      const r = await postJson(STAGING_URL, { v: 2, m: "entry_breach_tool" });
      assert.equal(r.body.ok, true);
    }

    // 2. Send 7 invalid/manipulated payloads -> ALL must be rejected by real Apps Script Code.gs!
    const badPayloads = [
      { kind: "breach_summary", summary: { ...standardRun(), sigs_earned: 999 } },
      { kind: "breach_summary", summary: { ...standardRun(), shards_recovered: 43, sigs_earned: 1310 } },
      { kind: "breach_summary", summary: { ...standardRun(), outcome_deadlock: 1 } },
      { kind: "breach_summary", summary: { ...standardRun(), depth_l3: 0 } },
      { kind: "breach_summary", summary: { ...standardRun(), player_id: 123 } },
      { kind: "breach_summary", summary: standardRun(), extra_field: true },
      '{"kind":"breach_summary","summary":{"__proto__":1,"runs_submitted":1}}',
    ];
    let rejected = 0;
    const errors = [];
    for (const bp of badPayloads) {
      const r = await postJson(STAGING_URL, bp);
      assert.equal(r.body.ok, false, "Expected manipulated payload rejected: " + JSON.stringify(r.body));
      rejected += 1;
      errors.push(r.body.error);
    }

    const live = await getJson(STAGING_URL + "?view=live");
    assert.equal(live.body.breach, undefined, "Detailed breach map MUST NOT appear in ?view=live");
    assert.deepEqual(Object.keys(live.body.breach_live).sort(), ["runs_resolved", "runs_submitted"]);
    console.log(JSON.stringify({ phase, breach_runs_accepted: accepted, invalid_rejected: rejected, rejection_codes: errors, breach_live: live.body.breach_live }));
    return;
  }

  if (phase === "live-deltas") {
    // Stage 3N Part E: Live incremental gameplay deltas + end-to-end latency measurement + invalid delta rejection
    const tStart0 = performance.now();
    const rStart = await postJson(STAGING_URL, { kind: "gameplay_delta", game: "breach", delta: { runs_started: 1 } });
    assert.equal(rStart.body.ok, true, "Expected runs_started accepted: " + JSON.stringify(rStart.body));
    const liveAfterStart = await getJson(STAGING_URL + "?view=live");
    const latencyStartMs = Math.round(performance.now() - tStart0);
    assert.equal(liveAfterStart.body.ok, true);
    assert.ok(liveAfterStart.body.breach_live.runs_started >= 1, "Expected runs_started reflected in ?view=live");
    assert.equal(liveAfterStart.body.breach_live.exact_totals_enabled, true);

    const tInc0 = performance.now();
    const rInc1 = await postJson(STAGING_URL, {
      kind: "gameplay_delta",
      game: "breach",
      delta: { depth_l1: 1, shards_recovered: 10, sigs_earned: 100, upg_drill_buys: 1, upg_total_buys: 1, sigs_spent: 80, tiles_dug: 45, total_moves: 60 },
    });
    assert.equal(rInc1.body.ok, true, "Expected incremental delta #1 accepted: " + JSON.stringify(rInc1.body));
    const liveAfterInc1 = await getJson(STAGING_URL + "?view=live");
    const latencyIncMs = Math.round(performance.now() - tInc0);
    assert.ok(liveAfterInc1.body.breach_live.totals.tiles_dug >= 45);
    assert.ok(liveAfterInc1.body.breach_live.totals.sigs_earned >= 100);

    const tTerm0 = performance.now();
    const rTerm = await postJson(STAGING_URL, {
      kind: "gameplay_delta",
      game: "breach",
      delta: { runs_submitted: 1, outcome_deadlock: 1, tiles_dug: 15, total_moves: 25 },
    });
    assert.equal(rTerm.body.ok, true, "Expected terminal delta accepted: " + JSON.stringify(rTerm.body));
    const liveAfterTerm = await getJson(STAGING_URL + "?view=live");
    const latencyTermMs = Math.round(performance.now() - tTerm0);
    assert.ok(liveAfterTerm.body.breach_live.runs_submitted >= 1);

    // Manipulated delta rejections on real staging Apps Script
    const badDeltas = [
      { kind: "gameplay_delta", game: "emergence", delta: { runs_started: 1 } },
      { kind: "gameplay_delta", game: "breach", delta: {} },
      { kind: "gameplay_delta", game: "breach", delta: { shards_recovered: 5, sigs_earned: 999 } },
      { kind: "gameplay_delta", game: "breach", delta: { outcome_standard: 1 } },
      { kind: "gameplay_delta", game: "breach", delta: { runs_started: 1, runs_submitted: 1, outcome_standard: 1 } },
    ];
    let badRejected = 0;
    const codes = [];
    for (const bd of badDeltas) {
      const rr = await postJson(STAGING_URL, bd);
      assert.equal(rr.body.ok, false, "Expected bad delta rejected: " + JSON.stringify(rr.body));
      badRejected += 1;
      codes.push(rr.body.error);
    }

    console.log(JSON.stringify({
      phase,
      latency_ms: { run_start: latencyStartMs, incremental_delta: latencyIncMs, terminal_delta: latencyTermMs },
      breach_live: liveAfterTerm.body.breach_live,
      invalid_deltas_rejected: badRejected,
      rejection_codes: codes,
    }));
    return;
  }

  console.error("Unknown phase:", phase);
  process.exit(1);
}

run().catch((err) => {
  console.error("Staging E2E error:", err && err.stack ? err.stack : err);
  process.exit(1);
});
