#!/usr/bin/env node
/**
 * Stage 3N — Isolated 10-Point End-to-End Staging Pipeline Test Runner
 *
 * PowerShell-friendly modes (secrets read strictly from environment variables, NEVER CLI args or chat):
 *
 *   1. Local deterministic E2E simulation (includes REAL git bare-repo push failure + recovery):
 *        node observation-collector/staging/staging-e2e-test.mjs --mode=local-sim
 *
 *   2. Live staging ingest (points 1-3; includes duplicate-ingestion guard):
 *        $env:STAGING_RELAY_URL = "https://script.google.com/macros/s/.../exec"
 *        node observation-collector/staging/staging-e2e-test.mjs --mode=live-ingest
 *        # If restarting after an interrupted run, first run wipeStagingBuffersOnly_() in Apps Script
 *        # Editor, then re-run with --reset-after-wipe:
 *        node observation-collector/staging/staging-e2e-test.mjs --mode=live-ingest --reset-after-wipe
 *
 *   3. Live check unacknowledged batch after simulated push failure (point 8):
 *        $env:STAGING_RELAY_URL = "https://script.google.com/macros/s/.../exec"
 *        $env:STAGING_EXPORT_SECRET = "<from-local-session-only>"
 *        node observation-collector/staging/staging-e2e-test.mjs --mode=live-check-unacked
 *
 *   4. Live verify zero unacknowledged batches remain after real publication (point 9):
 *        node observation-collector/staging/staging-e2e-test.mjs --mode=live-verify-ack
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  createEmptyLedger,
  applyBatchesToLedger,
  postCollectorJson
} from "../publish-ledger.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const INGEST_GUARD_FILE = path.join(os.tmpdir(), "tc-staging-ingest-guard.json");

export const SYNTHETIC_STAGING_DATASET = [
  { m: "area_ai", count: 7 },
  { m: "record_software_sandwich_studio", count: 6 },
  { m: "ref_github", count: 5 },
  { m: "area_human", count: 3 },
  { m: "action_audio_albums_play", count: 2 },
  { m: "ref_search", count: 1 }
];

export const INVALID_STAGING_PAYLOADS = [
  { label: "unknown_metric", body: JSON.stringify({ v: 2, m: "invented_metric_xyz" }), expectError: "unknown_metric" },
  { label: "proto_key", body: '{"v":2,"m":"__proto__"}', expectError: "unknown_metric" },
  { label: "constructor_key", body: JSON.stringify({ v: 2, m: "constructor" }), expectError: "unknown_metric" },
  { label: "unexpected_fields", body: JSON.stringify({ v: 2, m: "area_ai", uid: "nope" }), expectError: "unexpected_fields" },
  { label: "wrong_version", body: JSON.stringify({ v: 99, m: "area_ai" }), expectError: "unsupported_version" },
  { label: "oversized_payload", body: JSON.stringify({ v: 2, m: "area_ai", pad: "x".repeat(200) }), expectError: "payload_too_large" }
];

function runGit(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

/**
 * Runs all 10 end-to-end staging assertions locally against ACTUAL Code.gs +
 * StagingTestHarness.gs + publish-ledger.mjs + REAL local bare git repo
 * (including a genuine failed `git push` followed by recovery and remote verification).
 */
export function runLocalStagingSimulation() {
  const propsStore = new Map();
  const STAGING_SECRET = "staging_sim_secret_" + crypto.randomBytes(16).toString("hex");
  propsStore.set("EXPORT_SECRET", STAGING_SECRET);

  const cacheStore = new Map();
  const ctx = {
    console, Math, Date, Object, Array, String, Number, Boolean, JSON, RegExp, Error,
    isFinite, isNaN, parseInt, parseFloat,
    Logger: { log() {} },
    Utilities: {
      formatDate(d) {
        const dt = d instanceof Date ? d : new Date();
        return dt.toISOString().slice(0, 10);
      },
      getUuid() { return crypto.randomUUID(); }
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput(text) {
        return { _text: text, setMimeType() { return this; }, getContent() { return this._text; } };
      }
    },
    LockService: {
      getScriptLock() { return { tryLock: () => true, waitLock() {}, releaseLock() {} }; }
    },
    CacheService: {
      getScriptCache() {
        return {
          get(k) { return cacheStore.has(k) ? cacheStore.get(k) : null; },
          put(k, v) { cacheStore.set(k, String(v)); },
          remove(k) { cacheStore.delete(k); }
        };
      }
    },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty(k) { return propsStore.has(k) ? propsStore.get(k) : null; },
          setProperty(k, v) { propsStore.set(k, String(v)); },
          deleteProperty(k) { propsStore.delete(k); },
          getProperties() { return Object.fromEntries(propsStore.entries()); }
        };
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, "observation-collector/Code.gs"), "utf8"), ctx, { filename: "Code.gs" });
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, "observation-collector/staging/StagingTestHarness.gs"), "utf8"), ctx, { filename: "StagingTestHarness.gs" });

  const post = (rawBody) => JSON.parse(ctx.doPost({ postData: { contents: rawBody } }).getContent());

  // 1. Valid observations accepted
  for (const item of SYNTHETIC_STAGING_DATASET) {
    for (let i = 0; i < item.count; i++) {
      assert.equal(post(JSON.stringify({ v: 2, m: item.m })).ok, true);
    }
  }

  // 2. Invalid observations rejected without mutating buffer
  for (const bad of INVALID_STAGING_PAYLOADS) {
    const res = post(bad.body);
    assert.equal(res.ok, false);
    assert.equal(res.error, bad.expectError);
  }
  assert.equal(post(JSON.stringify({ v: 2, op: "freeze_and_export", secret: "wrong" })).error, "unauthorized");

  // 3. In-progress week MUST NOT freeze prematurely
  const prePromote = post(JSON.stringify({ v: 2, op: "freeze_and_export", secret: STAGING_SECRET }));
  assert.equal(prePromote.ok, true);
  assert.equal(prePromote.batches.length, 0);

  // Verify live cached doGet(?view=live) returns exact current-week counts immediately (Option A)
  const liveSnap = JSON.parse(ctx.doGet({ parameter: { view: "live" } }).getContent());
  assert.equal(liveSnap.ok, true);
  assert.equal(liveSnap.live, true);
  assert.equal(liveSnap.interest.area_ai, 7);
  assert.equal(liveSnap.interest.area_human, 3);
  assert.equal(liveSnap.discovery.ref_search, 1);

  // Safe staging promotion without waiting for Monday
  assert.equal(ctx.promoteCurrentWeekToCompletedStagingWeek_().ok, true);

  // 4. Complete frozen weekly batch export
  const export1 = post(JSON.stringify({ v: 2, op: "freeze_and_export", secret: STAGING_SECRET }));
  assert.equal(export1.ok, true);
  assert.equal(export1.batches.length, 1);
  const batch = export1.batches[0];
  assert.equal(batch.complete_week, true);

  // 5, 6, 7 & 8: Real local bare Git repo test (REAL failed push -> preserved batch -> real push + remote verify!)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tc-staging-git-e2e-"));
  let publishedLedger;
  try {
    const bareDir = path.join(tmpDir, "remote.git");
    const workDir = path.join(tmpDir, "work");
    fs.mkdirSync(bareDir);
    fs.mkdirSync(workDir);

    runGit(bareDir, ["init", "--bare", "-b", "main"]);
    runGit(workDir, ["init", "-b", "main"]);
    runGit(workDir, ["config", "user.name", "staging-test"]);
    runGit(workDir, ["config", "user.email", "staging-test@example.invalid"]);
    runGit(workDir, ["remote", "add", "origin", bareDir]);

    // Seed initial empty ledger on origin/main
    const initialPath = path.join(workDir, "ledger-v2.json");
    fs.writeFileSync(initialPath, JSON.stringify(createEmptyLedger(), null, 2) + "\n", "utf8");
    runGit(workDir, ["add", "ledger-v2.json"]);
    runGit(workDir, ["commit", "-m", "Initial empty ledger"]);
    runGit(workDir, ["push", "-u", "origin", "main"]);

    // Merge exported batch with Option A exact aggregate counts across all 54 metrics
    const merged = applyBatchesToLedger(JSON.parse(fs.readFileSync(initialPath, "utf8")), export1.batches, new Date());
    publishedLedger = merged.ledger;
    const wk = publishedLedger.weeks[batch.week_start];
    assert.equal(wk.interest.area_ai, 7);
    assert.equal(wk.interest.record_software_sandwich_studio, 6);
    assert.equal(wk.interest.area_human, 3);
    assert.equal(wk.interest.action_audio_albums_play, 2);
    assert.equal(wk.discovery.ref_github, 5);
    assert.equal(wk.discovery.ref_search, 1);
    assert.equal(wk.interest_known_total, 18);
    assert.equal(wk.interest_suppressed_metrics, 0);
    assert.equal(wk.discovery_known_total, 6);
    assert.equal(wk.discovery_suppressed_metrics, 0);

    fs.writeFileSync(initialPath, JSON.stringify(publishedLedger, null, 2) + "\n", "utf8");
    runGit(workDir, ["add", "ledger-v2.json"]);
    runGit(workDir, ["commit", "-m", "Publish staging week"]);

    // Point 8: REAL failed push (point origin to nonexistent path to simulate transport/auth failure)
    runGit(workDir, ["remote", "set-url", "origin", path.join(tmpDir, "missing-remote.git")]);
    let pushFailed = false;
    try {
      runGit(workDir, ["push", "origin", "HEAD:main"]);
    } catch {
      pushFailed = true;
    }
    assert.equal(pushFailed, true, "Simulated broken remote MUST fail git push");

    // Because push failed, ack_batch was NOT called -> re-export MUST return exact same batch intact!
    const exportAfterFail = post(JSON.stringify({ v: 2, op: "freeze_and_export", secret: STAGING_SECRET }));
    assert.equal(exportAfterFail.batches.length, 1);
    assert.equal(exportAfterFail.batches[0].batch_id, batch.batch_id);
    assert.deepEqual(exportAfterFail.batches[0].counts, batch.counts);

    // Restore valid remote -> REAL git push + REAL remote verification (`git fetch` + `git show origin/main:ledger-v2.json`)
    runGit(workDir, ["remote", "set-url", "origin", bareDir]);
    runGit(workDir, ["push", "origin", "HEAD:main"]);
    runGit(workDir, ["fetch", "origin", "main"]);
    const remoteLedgerRaw = runGit(workDir, ["show", "origin/main:ledger-v2.json"]);
    const localLedgerRaw = fs.readFileSync(initialPath, "utf8");
    assert.equal(remoteLedgerRaw, localLedgerRaw, "Remote origin/main:ledger-v2.json must match byte-for-byte before ack");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 9. Successful acknowledgement and retry safety
  const ack1 = post(JSON.stringify({ v: 2, op: "ack_batch", secret: STAGING_SECRET, batch_id: batch.batch_id }));
  assert.equal(ack1.ok, true);
  assert.equal(ack1.cleared, true);

  const ackRetry = post(JSON.stringify({ v: 2, op: "ack_batch", secret: STAGING_SECRET, batch_id: batch.batch_id }));
  assert.equal(ackRetry.ok, true);
  assert.equal(ackRetry.cleared, false);

  assert.equal(post(JSON.stringify({ v: 2, op: "freeze_and_export", secret: STAGING_SECRET })).batches.length, 0);
  const dupMerge = applyBatchesToLedger(publishedLedger, [batch], new Date());
  assert.deepEqual(dupMerge.skippedDuplicates, [batch.batch_id]);

  return { ok: true, weekStart: batch.week_start, batchId: batch.batch_id, publishedLedger };
}

async function runLiveIngest(resetAfterWipe) {
  const relayUrl = process.env.STAGING_RELAY_URL;
  if (!relayUrl) {
    console.error("Missing $env:STAGING_RELAY_URL.");
    process.exit(1);
  }
  // Duplicate-ingestion guard: refuse accidental re-run unless operator wiped staging buffers first
  if (fs.existsSync(INGEST_GUARD_FILE) && !resetAfterWipe) {
    const prev = JSON.parse(fs.readFileSync(INGEST_GUARD_FILE, "utf8"));
    console.error(
      `DUPLICATE-INGESTION GUARD: A staging ingest run (${prev.status} at ${prev.startedAt}) is already recorded.\n` +
      `To prevent double-counting, run wipeStagingBuffersOnly_() in Apps Script Editor first, then re-run with --reset-after-wipe.`
    );
    process.exit(2);
  }
  fs.writeFileSync(INGEST_GUARD_FILE, JSON.stringify({ status: "in_progress", startedAt: new Date().toISOString() }), "utf8");

  let accepted = 0;
  for (const item of SYNTHETIC_STAGING_DATASET) {
    for (let i = 0; i < item.count; i++) {
      const res = await postCollectorJson(fetch, relayUrl, { v: 2, m: item.m });
      assert.equal(res.ok, true);
      accepted += 1;
    }
  }
  let rejected = 0;
  for (const bad of INVALID_STAGING_PAYLOADS) {
    const resp = await fetch(relayUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: bad.body
    });
    const data = await resp.json();
    assert.equal(data.ok, false, `Expected rejection for ${bad.label}`);
    assert.equal(data.error, bad.expectError);
    rejected += 1;
  }
  fs.writeFileSync(INGEST_GUARD_FILE, JSON.stringify({ status: "completed", completedAt: new Date().toISOString(), accepted, rejected }), "utf8");
  console.log(JSON.stringify({ ok: true, mode: "live-ingest", accepted, rejected }));
}

async function runLiveVerifyAck(expectPendingCount) {
  const relayUrl = process.env.STAGING_RELAY_URL;
  const secret = process.env.STAGING_EXPORT_SECRET;
  if (!relayUrl || !secret) {
    console.error("Missing $env:STAGING_RELAY_URL or $env:STAGING_EXPORT_SECRET.");
    process.exit(1);
  }
  const data = await postCollectorJson(fetch, relayUrl, {
    v: 2,
    op: "freeze_and_export",
    secret
  });
  assert.ok(Array.isArray(data.batches), "Response missing batches array");
  const count = data.batches.length;
  if (expectPendingCount === 0) {
    assert.equal(count, 0, `Expected 0 unacknowledged batches after publication, found ${count}`);
    if (fs.existsSync(INGEST_GUARD_FILE)) fs.unlinkSync(INGEST_GUARD_FILE);
    console.log(JSON.stringify({ ok: true, mode: "live-verify-ack", pendingBatches: 0 }));
  } else {
    assert.equal(count, 1, `Expected 1 preserved unacknowledged batch after failed publication, found ${count}`);
    // Print ONLY sanitized metadata (never raw counts or secret)
    console.log(JSON.stringify({
      ok: true,
      mode: "live-check-unacked",
      pendingBatches: count,
      batchId: data.batches[0].batch_id,
      weekStart: data.batches[0].week_start
    }));
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const modeArg = process.argv.find((a) => a.startsWith("--mode=")) || "--mode=local-sim";
  const mode = modeArg.split("=")[1];
  const resetAfterWipe = process.argv.includes("--reset-after-wipe");

  if (mode === "local-sim") {
    const res = runLocalStagingSimulation();
    console.log(JSON.stringify({ ok: true, mode: "local-sim", weekStart: res.weekStart, batchId: res.batchId }));
  } else if (mode === "live-ingest") {
    runLiveIngest(resetAfterWipe).catch((err) => { console.error(err.message); process.exit(1); });
  } else if (mode === "live-check-unacked") {
    runLiveVerifyAck(1).catch((err) => { console.error(err.message); process.exit(1); });
  } else if (mode === "live-verify-ack") {
    runLiveVerifyAck(0).catch((err) => { console.error(err.message); process.exit(1); });
  } else {
    console.error("Unknown --mode. Use --mode=local-sim, --mode=live-ingest, --mode=live-check-unacked, or --mode=live-verify-ack.");
    process.exit(1);
  }
}
