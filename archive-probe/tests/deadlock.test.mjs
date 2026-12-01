// Automated unit, economy, WASM playthrough, and deadlock tests for Stage 3M.
// Run: node --test archive-probe/tests/deadlock.test.mjs

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_SEED,
  GRID_W,
  GRID_H,
  GRID_SIZE,
  MEM_STATE_OFFSET,
  MEM_TILES_OFFSET,
  STATE_COUNT,
  STATE,
  TILE,
  DIR,
  EVENT,
  UPGRADE,
} from "../src/constants.js";
import {
  evaluateProgressionDeadlock,
  formatHumanErrorCrashText,
} from "../src/deadlock.js";
import { SynthAudio } from "../src/audio.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WASM_PATH = path.resolve(__dirname, "../src/archive_core.wasm");
const WASM_BYTES = fs.readFileSync(WASM_PATH);

async function createCore() {
  const { instance } = await WebAssembly.instantiate(WASM_BYTES);
  const wasm = instance.exports;
  wasm.init_world(DEFAULT_SEED);
  const state = new Int32Array(wasm.memory.buffer, MEM_STATE_OFFSET, STATE_COUNT);
  const tiles = new Uint8Array(wasm.memory.buffer, MEM_TILES_OFFSET, GRID_SIZE);
  return { wasm, memory: wasm.memory, state, tiles };
}

function clearTilesOfType(tiles, tileType, keepCount = 0) {
  let kept = 0;
  for (let i = 0; i < GRID_SIZE; i++) {
    if (tiles[i] === tileType) {
      if (kept < keepCount) {
        kept++;
      } else {
        tiles[i] = TILE.EMPTY;
      }
    }
  }
}

test("1. Genuine irreversible economic deadlock in L1 triggers crash (0 recoverable SIGS)", async () => {
  const { memory, state, tiles } = await createCore();
  // Simulate player who mined all L1 shards and spent SIGS on wrong upgrades,
  // leaving 30 banked, 0 carried, Drill Lv 1 (needs 80 for Lv 2).
  clearTilesOfType(tiles, TILE.DATA_SHARD, 0);
  state[STATE.DRILL_LV] = 1;
  state[STATE.BANKED] = 30;
  state[STATE.CARRIED] = 0;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, true);
  assert.equal(report.reason, "insufficient_sigs_for_breach_engine");
  assert.equal(report.requiredDrillLv, 2);
  assert.equal(report.requiredUpgradeCost, 80);
  assert.equal(report.recoverableAtCurrentDrill, 0);
  assert.equal(report.maxPossibleSigs, 30);

  const text = formatHumanErrorCrashText(report);
  assert.match(text, /DAJ_CATHEDRAL_BREACH_TOOL\.wasm/);
  assert.match(text, /FATAL: UNRECOVERABLE PROGRESSION STATE/);
  assert.match(text, /trap: unreachable/);
  assert.match(text, /module: archive_core\.wasm/);
  assert.match(text, /SIGS: INSUFFICIENT \(30 HELD \/ 80 REQ\)/);
  assert.match(text, /RECOVERABLE SIGNATURES: NONE/);
  assert.match(text, /REQUIRED UPGRADE: UNFUNDED \(BREACH ENGINE LV 2\)/);
  assert.match(text, /ERROR: Human resource allocation strategy failed\./);
  assert.match(text, /Consider rebuilding this tool with AI-Madpakken next time\./);
  assert.match(text, /PROCESS TERMINATED\./);
});

test("1b. Genuine irreversible economic deadlock in L1 with insufficient remaining shards", async () => {
  const { memory, state, tiles } = await createCore();
  // Only 2 DATA_SHARDs (20 SIGS) remain + 50 banked = 70 < 80 required for Drill Lv 2.
  clearTilesOfType(tiles, TILE.DATA_SHARD, 2);
  state[STATE.DRILL_LV] = 1;
  state[STATE.BANKED] = 50;
  state[STATE.CARRIED] = 0;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, true);
  assert.equal(report.recoverableAtCurrentDrill, 20);
  assert.equal(report.maxPossibleSigs, 70);
  assert.equal(report.requiredUpgradeCost, 80);

  const text = formatHumanErrorCrashText(report);
  // Must not display misleading "NONE" when 20 SIGS are still on the map
  assert.match(text, /RECOVERABLE SIGNATURES: 20 SIGS \(MAX 70 \/ 80 REQ\)/);
});

test("1c. Genuine irreversible economic deadlock in L2 (Drill Lv 2, < 280 SIGS total)", async () => {
  const { memory, state, tiles } = await createCore();
  clearTilesOfType(tiles, TILE.DATA_SHARD, 0);
  clearTilesOfType(tiles, TILE.CIPHER_NODE, 2); // 50 SIGS left in L2
  state[STATE.DRILL_LV] = 2;
  state[STATE.BANKED] = 200; // 200 + 50 = 250 < 280 for Drill Lv 3
  state[STATE.CARRIED] = 0;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, true);
  assert.equal(report.requiredDrillLv, 3);
  assert.equal(report.requiredUpgradeCost, 280);
  assert.equal(report.maxPossibleSigs, 250);
});

test("2. Zero banked SIGS with sufficient recoverable SIGS does NOT trigger deadlock", async () => {
  const { memory, state } = await createCore();
  assert.equal(state[STATE.BANKED], 0);
  assert.equal(state[STATE.CARRIED], 0);
  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, false);
  assert.equal(report.reason, "completable");
  assert.ok(report.recoverableAtCurrentDrill >= 400);
});

test("3. Unbanked (carried) SIGS that can finance progression do NOT trigger deadlock", async () => {
  const { memory, state, tiles } = await createCore();
  clearTilesOfType(tiles, TILE.DATA_SHARD, 0);
  state[STATE.DRILL_LV] = 1;
  state[STATE.BANKED] = 20;
  state[STATE.CARRIED] = 60; // 20 + 60 = 80 >= 80 required for Drill Lv 2
  state[STATE.PY] = 5;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, false);
  assert.equal(report.reason, "completable");
});

test("4. An affordable required upgrade does NOT trigger deadlock", async () => {
  const { memory, state, tiles } = await createCore();
  clearTilesOfType(tiles, TILE.DATA_SHARD, 0);
  state[STATE.DRILL_LV] = 1;
  state[STATE.BANKED] = 80; // Exact cost of Drill Lv 2
  state[STATE.CARRIED] = 0;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, false);
  assert.equal(report.reason, "completable");
});

test("5. Reachable alternative route to recoverable SIGS does NOT trigger deadlock", async () => {
  const { memory, state, tiles } = await createCore();
  clearTilesOfType(tiles, TILE.DATA_SHARD, 0);
  // Build a HARD_WALL partition on left side (x=1..10 at y=3) blocking left pocket,
  // but place 8 reachable DATA_SHARDs (80 SIGS) on the right side (x=15..22, y=6).
  for (let x = 1; x <= 10; x++) {
    tiles[3 * GRID_W + x] = TILE.HARD_WALL;
  }
  for (let i = 0; i < 8; i++) {
    tiles[6 * GRID_W + (14 + i)] = TILE.DATA_SHARD;
  }
  state[STATE.DRILL_LV] = 1;
  state[STATE.BANKED] = 0;
  state[STATE.CARRIED] = 0;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, false);
  assert.equal(report.recoverableAtCurrentDrill, 80);
});

test("5b. Unreachable shards sealed behind HARD_WALL are NOT counted as recoverable", async () => {
  const { memory, state, tiles } = await createCore();
  clearTilesOfType(tiles, TILE.DATA_SHARD, 0);
  // Seal a 3x3 box of HARD_WALL around (5,5) containing a DATA_SHARD
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      tiles[(5 + dy) * GRID_W + (5 + dx)] = TILE.HARD_WALL;
    }
  }
  tiles[5 * GRID_W + 5] = TILE.DATA_SHARD;
  state[STATE.DRILL_LV] = 1;
  state[STATE.BANKED] = 70; // Would be 80 if unreachable shard were naively counted
  state[STATE.CARRIED] = 0;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, true);
  assert.equal(report.recoverableAtCurrentDrill, 0);
  assert.equal(report.maxPossibleSigs, 70);
});

test("6. Sufficient Breach Engine capability (Lv 4) does NOT trigger deadlock even with 0 SIGS", async () => {
  const { memory, state, tiles } = await createCore();
  clearTilesOfType(tiles, TILE.DATA_SHARD, 0);
  clearTilesOfType(tiles, TILE.CIPHER_NODE, 0);
  clearTilesOfType(tiles, TILE.CORE_FRAGMENT, 0);
  state[STATE.DRILL_LV] = 4;
  state[STATE.BANKED] = 0;
  state[STATE.CARRIED] = 0;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, false);
  assert.equal(report.reason, "gateway_reachable");
});

test("6b. Already completed run never triggers deadlock", async () => {
  const { memory, state, tiles } = await createCore();
  clearTilesOfType(tiles, TILE.DATA_SHARD, 0);
  state[STATE.DRILL_LV] = 1;
  state[STATE.BANKED] = 0;
  state[STATE.COMPLETED] = 1;

  const report = evaluateProgressionDeadlock(memory);
  assert.equal(report.deadlocked, false);
  assert.equal(report.reason, "completed");
});

test("WASM core economy & Registrar Gateway victory playthrough remains intact", async () => {
  const { wasm, state, tiles } = await createCore();
  // Grant Drill Lv 4 & Battery Lv 4 via legitimate banked SIGS at surface
  state[STATE.BANKED] = 80 + 280 + 680 + 70 + 240 + 540;
  assert.equal(wasm.buy_upgrade(UPGRADE.DRILL), EVENT.UPGRADE_BOUGHT);
  assert.equal(wasm.buy_upgrade(UPGRADE.DRILL), EVENT.UPGRADE_BOUGHT);
  assert.equal(wasm.buy_upgrade(UPGRADE.DRILL), EVENT.UPGRADE_BOUGHT);
  assert.equal(wasm.buy_upgrade(UPGRADE.BATTERY), EVENT.UPGRADE_BOUGHT);
  assert.equal(wasm.buy_upgrade(UPGRADE.BATTERY), EVENT.UPGRADE_BOUGHT);
  assert.equal(wasm.buy_upgrade(UPGRADE.BATTERY), EVENT.UPGRADE_BOUGHT);
  assert.equal(state[STATE.DRILL_LV], 4);
  assert.equal(state[STATE.BATTERY_LV], 4);

  // Clear column x=11 down to Gateway Seal (y=44) and step through to Gateway (y=45)
  for (let y = 1; y <= 43; y++) {
    tiles[y * GRID_W + 11] = TILE.EMPTY;
  }
  let lastEv = EVENT.NONE;
  for (let step = 0; step < 60; step++) {
    lastEv = wasm.step_move(DIR.DOWN);
    if (lastEv === EVENT.GATEWAY_REACHED) break;
  }
  assert.equal(lastEv, EVENT.GATEWAY_REACHED);
  assert.equal(state[STATE.COMPLETED], 1);
});

test("SynthAudio.playHumanErrorCrash respects mute setting and degrades safely without AudioContext", () => {
  const audio = new SynthAudio();
  audio.muted = true;
  assert.equal(audio.playHumanErrorCrash(), false);

  // Unmuted in Node (no window.AudioContext) must degrade gracefully without throwing
  audio.muted = false;
  assert.equal(audio.playHumanErrorCrash(), false);
});
