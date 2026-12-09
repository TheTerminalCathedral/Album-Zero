/**
 * Focused regression tests for Temporal Asymmetry & The Slow Creator (Strategy 2):
 *   - Ledger CH-08 additive Keeper fragment (3/3 on ready/empty, 2/2 on unavailable/loading)
 *   - Fact/fiction separation (hub/ledger.js stays 100% pure statistics; live-poll guard in ledger-app-v7.js)
 *   - TEXT VIEW accessible equivalence, DAJ HTML source comment, and dashed-sector copy fix
 *   - Breach Layer 3 Sanctum CORE_FRAGMENT Registrar intercept eligibility, once-per-session behavior,
 *     and zero save-format persistence
 *   - Canon & deferred-scope protection (zero creator-side canon terms; pure geometric glimpse intact)
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import {
  EVENT,
  TILE,
  getLayerForY,
} from "../archive-probe/src/constants.js";
import {
  LAYER3_REGISTRAR_INTERCEPT,
  isEligibleLayer3CoreIntercept,
} from "../archive-probe/src/narrative.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function loadLedgerBakerVm() {
  const noopCtx2d = {
    clearRect() {}, fillRect() {}, beginPath() {}, arc() {}, closePath() {},
    fill() {}, save() {}, restore() {}, translate() {}, rotate() {},
    strokeText() {}, fillText() {}, moveTo() {}, lineTo() {}, stroke() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const ctx = {
    console, Math, Date, Array, Object, Number, Boolean, String, RegExp, Error,
    Float32Array, Uint32Array, Uint16Array, Uint8Array, Uint8ClampedArray, Int32Array,
    performance: { now: () => 0 },
    document: {
      readyState: "complete",
      getElementById: () => null,
      createElement: () => ({ width: 512, height: 512, getContext: () => noopCtx2d }),
    },
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  for (const rel of ["hub/ledger.js", "hub/dm/ledger-geometry-v7.js", "hub/dm/ledger-baker-v7.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), ctx, { filename: rel });
  }
  return ctx;
}

test("TA-1. Ledger CH-08 preserves default methodology + Coverage (8A) and appends Keeper fragment as 3/3 (ready/empty) and 2/2 (unavailable)", () => {
  const ctx = loadLedgerBakerVm();
  const Ledger = ctx.CathedralLedger;
  const Baker = ctx.DigitalMatterLedgerBakerV7;

  const syntheticRaw = JSON.parse(
    fs.readFileSync(path.join(ROOT, "records/observation-ledger/synthetic-ledger-v2.json"), "utf8")
  );
  const readySummary = Ledger.summarizeLedger(syntheticRaw);
  const readyStatus = { state: "ready", synthetic: true };

  // hub/ledger.js itself stays 100% pure real data (only 2 views: overview + ledger_coverage)
  const rawViews = Ledger.buildChannelDetailViews("docs", readySummary, readyStatus);
  assert.equal(rawViews.length, 2);
  assert.equal(rawViews[0].id, "overview");
  assert.equal(rawViews[1].id, "ledger_coverage");

  // Ready state in baker: 3 additive views (1/3 overview, 2/3 coverage, 3/3 keeper_fragment)
  const b0 = Baker.bakeLedgerView(7, readySummary, readyStatus, 512, 4000, "desktop", 600, 600, "auto", 0);
  assert.equal(b0.info.detailViews.length, 3);
  assert.equal(b0.info.activeDetailIndex, 0);
  assert.equal(b0.info.title, "HOW THIS WORKS");
  assert.ok(b0.info.detailLines.includes("COUNTS CLICKS, NOT PEOPLE"));

  const b1 = Baker.bakeLedgerView(7, readySummary, readyStatus, 512, 4000, "desktop", 600, 600, "auto", 1);
  assert.equal(b1.info.activeDetailIndex, 1);
  assert.equal(b1.info.title, "LEDGER COVERAGE");
  assert.ok(b1.info.contextLine.startsWith("2/3 · "));

  const b2 = Baker.bakeLedgerView(7, readySummary, readyStatus, 512, 4000, "desktop", 600, 600, "auto", 2);
  assert.equal(b2.info.activeDetailIndex, 2);
  assert.equal(b2.info.title, "KEEPER // FRAGMENT");
  assert.equal(b2.info.contextLine, "3/3 · ARCHIVE FRAGMENT");
  assert.equal(b2.info.sub, "FICTIONAL ARCHIVE RECORD");
  assert.deepEqual(Array.from(b2.info.detailLines), [
    "EXTERNAL INPUT: SPARSE",
    "INTERNAL HISTORY: EXTENSIVE",
    "CONTINUITY RETAINED",
  ]);

  // Unavailable state: 2 views (1/2 overview, 2/2 keeper_fragment) — independent of real data readiness
  const unavailSummary = Ledger.summarizeLedger({});
  const unavailStatus = { state: "unavailable" };
  const bU = Baker.bakeLedgerView(7, unavailSummary, unavailStatus, 512, 4000, "desktop", 600, 600, "auto", 1);
  assert.equal(bU.info.detailViews.length, 2);
  assert.equal(bU.info.title, "KEEPER // FRAGMENT");
  assert.equal(bU.info.contextLine, "2/2 · ARCHIVE FRAGMENT");
});

test("TA-2. Ledger HTML includes TEXT VIEW Keeper fragment, approved DAJ source comment, and corrected single dashed-sector wording", () => {
  const html = fs.readFileSync(path.join(ROOT, "records/observation-ledger/index.html"), "utf8").replace(/\r\n/g, "\n");

  // Exact approved DAJ HTML source comment
  assert.ok(html.includes("DAJ // LOCAL RECONSTRUCTION NOTE"));
  assert.ok(html.includes("External chronology is a poor fit\nfor the recovered structures."));
  assert.ok(html.includes("Internal depth remains unresolved."));
  assert.ok(html.includes("Keeping the window narrow."));

  // Exact approved TEXT VIEW Keeper fragment separated from methodology
  assert.ok(html.includes("KEEPER // FRAGMENT"));
  assert.ok(html.includes("EXTERNAL INPUT: SPARSE"));
  assert.ok(html.includes("INTERNAL HISTORY: EXTENSIVE"));
  assert.ok(html.includes("CONTINUITY RETAINED"));
  assert.ok(html.includes("Fictional Material"));

  // Dashed-sector copy fix verified
  assert.ok(html.includes("One dashed sector in the outer ring remains intentionally unassembled."));
  assert.equal(html.includes("Two dashed sectors"), false);

  // Creator-side canon terms must NOT appear in public HTML
  assert.equal(/temporal asymmetry/i.test(html), false);
  assert.equal(/slow creator/i.test(html), false);
});

test("TA-3. Breach Layer 3 Sanctum CORE_FRAGMENT intercept triggers strictly on eligible Layer 3 core recovery and at most once per session", () => {
  const deps = {
    EVENT_FRAGMENT_COLLECTED: EVENT.FRAGMENT_COLLECTED,
    TILE_CORE_FRAGMENT: TILE.CORE_FRAGMENT,
    getLayerForY,
  };

  assert.equal(
    LAYER3_REGISTRAR_INTERCEPT,
    "[INTERCEPT // REGISTRAR] EXTERNAL INTERVAL: EXCEPTIONALLY LONG. RECURRENCE: ESTABLISHED."
  );

  // Eligible: Layer 3 Sanctum (y=30..43) + TILE.CORE_FRAGMENT + EVENT.FRAGMENT_COLLECTED + not yet shown
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.FRAGMENT_COLLECTED, preTile: TILE.CORE_FRAGMENT, eventY: 30, alreadyShown: false }, deps),
    true
  );
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.FRAGMENT_COLLECTED, preTile: TILE.CORE_FRAGMENT, eventY: 43, alreadyShown: false }, deps),
    true
  );

  // Ineligible: already shown in this session
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.FRAGMENT_COLLECTED, preTile: TILE.CORE_FRAGMENT, eventY: 35, alreadyShown: true }, deps),
    false
  );

  // Ineligible: Layer 1, Layer 2, or Gateway Chamber (even if tile were CORE_FRAGMENT)
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.FRAGMENT_COLLECTED, preTile: TILE.CORE_FRAGMENT, eventY: 10, alreadyShown: false }, deps),
    false
  );
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.FRAGMENT_COLLECTED, preTile: TILE.CORE_FRAGMENT, eventY: 29, alreadyShown: false }, deps),
    false
  );
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.FRAGMENT_COLLECTED, preTile: TILE.CORE_FRAGMENT, eventY: 44, alreadyShown: false }, deps),
    false
  );

  // Ineligible: DATA_SHARD or CIPHER_NODE even inside Layer 3
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.FRAGMENT_COLLECTED, preTile: TILE.DATA_SHARD, eventY: 35, alreadyShown: false }, deps),
    false
  );
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.FRAGMENT_COLLECTED, preTile: TILE.CIPHER_NODE, eventY: 35, alreadyShown: false }, deps),
    false
  );

  // Ineligible: other event codes
  assert.equal(
    isEligibleLayer3CoreIntercept({ eventCode: EVENT.BLOCK_BROKEN, preTile: TILE.CORE_FRAGMENT, eventY: 35, alreadyShown: false }, deps),
    false
  );
});

test("TA-4. Session-only persistence, live-refresh guard, and deferred-scope boundaries remain intact", () => {
  const storageSrc = fs.readFileSync(path.join(ROOT, "archive-probe/src/storage.js"), "utf8");
  assert.equal(/layer3InterceptShown/i.test(storageSrc), false, "Discovery flag must never be persisted to save storage");

  const ledgerAppSrc = fs.readFileSync(path.join(ROOT, "hub/dm/ledger-app-v7.js"), "utf8");
  assert.ok(ledgerAppSrc.includes("isFictionalArchive"), "Live refresh must not reset static fictional archive view");

  const bakerSrc = fs.readFileSync(path.join(ROOT, "hub/dm/ledger-baker-v7.js"), "utf8");
  assert.equal(/INTERNAL DEPTH UNRESOLVED/i.test(bakerSrc), false, "Pure geometric glimpse must not gain new subtitles");
  assert.equal(/temporal asymmetry/i.test(bakerSrc), false);
  assert.equal(/slow creator/i.test(bakerSrc), false);
});
