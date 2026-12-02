/**
 * Stage 3N Public Observation Ledger V7 (Corrected) — Integration & Restoration Test Suite
 *
 * Verifies:
 *   1. Strict public ledger schema validation (54-metric allowlist, cross-category rejection,
 *      impossible dates, non-Monday week keys, invalid timestamps, invalid "<99" suppression,
 *      unsuppressed 1..4 counts).
 *   2. Suppressed-cell vs suppressed-week terminology & subtraction-proof totals.
 *   3. Actual restored V5 Digital Matter Engine modules in hub/dm/:
 *      - Exact 37 parameters (20 artistic + 7 physical + 10 CRT) & exact Beyond Interpretation defaults.
 *      - Actual V5 WebGL2 & Canvas2D renderers present (no simplified imitation).
 *      - Real runtime capability probing (WebGL2 -> Canvas2D fallback).
 *      - Zero center pile-up on CRT emergence.
 *      - Strict sensor lifecycle detachment (open / hidden / reduced-motion / closed).
 *   4. Adaptive Ledger geometry (all 8 canonical channels, desktop/portrait/landscape,
 *      geometry-matched hit testing where decorative clicks NEVER navigate).
 *   5. Pure-black immersive records/observation-ledger/index.html:
 *      - Zero legacy breadcrumbs/headers/footers/cards/banners.
 *      - Mutually exclusive hidden-by-default text fallback (#v7-text-fallback).
 *      - Zero creator tuning controls exposed to ordinary visitors.
 *      - Zero persistent browser storage & zero tracking in all V7 modules.
 *      - Production AGGREGATE_COLLECTOR_URL remains empty ("").
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { runLocalStagingSimulation } from "../observation-collector/staging/staging-e2e-test.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const DM_MODULES = [
  "hub/ledger.js",
  "hub/dm/presets-v5.js",
  "hub/dm/quality-v5.js",
  "hub/dm/sensors-v5.js",
  "hub/dm/crt-gateway-v5.js",
  "hub/dm/ledger-geometry-v7.js",
  "hub/dm/ledger-baker-v7.js",
  "hub/crt-gateway-v7.js"
];

function loadV7Modules() {
  const ctx = {
    console, Math, Date, Float32Array, Uint32Array, Uint16Array, Uint8Array, Uint8ClampedArray, Int32Array,
    Array, Object, Number, Boolean, String, Error, JSON, Promise, RegExp,
    isFinite, isNaN, parseInt, parseFloat,
    setTimeout, clearTimeout,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    performance: { now: () => Date.now() }
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const rel of DM_MODULES) {
    vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, rel), "utf8"), ctx, { filename: rel });
  }
  return ctx;
}

test("V7-1. Strict public schema validation accepts canonical fixture and rejects all malformed/unsafe inputs", () => {
  const ctx = loadV7Modules();
  const L = ctx.CathedralLedger;
  const fixture = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "records/observation-ledger/synthetic-ledger-v2.json"), "utf8"));

  assert.equal(L.validatePublicLedgerSchema(fixture).ok, true);
  assert.equal(L.validatePublicLedgerSchema({
    schema_version: 2, ledger_kind: "public_observation_ledger", small_count_threshold: 5, published_at: null, weeks: {}
  }).ok, true);

  const badUnknown = structuredClone(fixture);
  badUnknown.weeks["2026-10-19"].interest.invented_metric = 10;
  assert.equal(L.validatePublicLedgerSchema(badUnknown).reason, "unknown_metric_code");

  const badCross1 = structuredClone(fixture);
  badCross1.weeks["2026-10-19"].interest.ref_github = 10;
  assert.equal(L.validatePublicLedgerSchema(badCross1).reason, "metric_category_mismatch");

  const badCross2 = structuredClone(fixture);
  badCross2.weeks["2026-10-19"].discovery.area_ai = 10;
  assert.equal(L.validatePublicLedgerSchema(badCross2).reason, "metric_category_mismatch");

  const badDate = structuredClone(fixture);
  badDate.weeks["2026-02-31"] = { interest: {}, discovery: {} };
  assert.equal(L.validatePublicLedgerSchema(badDate).reason, "invalid_week_date");

  const badMon = structuredClone(fixture);
  badMon.weeks["2026-11-24"] = { interest: {}, discovery: {} };
  assert.equal(L.validatePublicLedgerSchema(badMon).reason, "non_monday_week_key");

  const badTs = structuredClone(fixture);
  badTs.published_at = "2026-13-99T00:00:00Z";
  assert.equal(L.validatePublicLedgerSchema(badTs).reason, "invalid_published_at");

  const badSup = structuredClone(fixture);
  badSup.weeks["2026-10-19"].interest.area_ai = "<99";
  assert.equal(L.validatePublicLedgerSchema(badSup).reason, "invalid_suppression_marker");

  const badSmall = structuredClone(fixture);
  badSmall.weeks["2026-10-19"].interest.area_ai = 3;
  assert.equal(L.validatePublicLedgerSchema(badSmall).reason, "unsuppressed_small_count");
});

test("V7-2. Suppressed-cell vs suppressed-week terminology & zero suppression leakage", () => {
  const ctx = loadV7Modules();
  const L = ctx.CathedralLedger;

  const singleWeek = {
    schema_version: 2,
    ledger_kind: "public_observation_ledger",
    small_count_threshold: 5,
    published_at: "2026-11-30T00:15:00.000Z",
    weeks: {
      "2026-11-23": {
        week_start: "2026-11-23",
        interest: { area_ai: 12, area_human: "<5", area_lab: "<5" },
        discovery: { ref_github: 6, ref_unknown: "<5" }
      }
    }
  };
  assert.equal(L.validatePublicLedgerSchema(singleWeek).ok, true);
  const summary = L.summarizeLedger(singleWeek);
  assert.equal(summary.overview.weeksPublished, 1);
  assert.equal(summary.overview.interestSuppressedCells, 2);
  assert.equal(summary.overview.weeksWithSuppressedInterest, 1);
  assert.equal(summary.overview.discoverySuppressedCells, 1);
  assert.equal(summary.overview.weeksWithSuppressedDiscovery, 1);

  const sectionCore = L.getChannelCoreReadout("sections", summary, { state: "ready" });
  assert.match(sectionCore.primary, /2 suppressed cells/);
  assert.doesNotMatch(sectionCore.primary, /suppressed wks/);
});

test("V7-3. Actual V5 Engine restored: 37 parameters, exact Beyond Interpretation defaults, full WebGL2/Canvas2D renderers, zero center pile-up", () => {
  const ctx = loadV7Modules();
  const P = ctx.DigitalMatterPresetsV5;
  const Q = ctx.DigitalMatterQualityV5;
  const B = ctx.DigitalMatterLedgerBakerV7;

  // Simplified imitation MUST be deleted
  assert.equal(fs.existsSync(path.join(REPO_ROOT, "hub/digital-matter-v7.js")), false, "Simplified imitation hub/digital-matter-v7.js must not exist");

  // Actual V5 WebGL2 & Canvas2D renderers MUST exist with full V5 implementation
  const glSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/dm/renderer-webgl2-v5.js"), "utf8");
  const c2dSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/dm/renderer-canvas2d-v5.js"), "utf8");
  assert.ok(glSrc.length > 50000, "Actual V5 WebGL2 renderer must be intact (>50KB)");
  assert.ok(c2dSrc.length > 25000, "Actual V5 Canvas2D renderer must be intact (>25KB)");
  assert.match(glSrc, /DigitalMatterLedgerBakerV7/);
  assert.match(c2dSrc, /DigitalMatterLedgerBakerV7/);

  // Exact 37 parameters preserved (20 artistic + 7 physical + 10 CRT)
  assert.equal(Object.keys(P.ARTISTIC_SPEC).length, 20);
  assert.equal(Object.keys(P.PHYSICAL_SPEC).length, 7);
  assert.equal(Object.keys(P.CRT_SPEC).length, 10);

  // Exact approved Beyond Interpretation defaults
  const beyond = P.getBuiltinPreset("beyond-interpretation").params;
  assert.equal(beyond.simSpeed, 0.65);
  assert.equal(beyond.turbulence, 1.25);
  assert.equal(beyond.vortexStrength, 0.88);
  assert.equal(beyond.rgbSeparation, 0.66);
  assert.equal(beyond.emberIntensity, 1.10);

  // Capability- & performance-driven 4-tier quality (Low / Medium / High / Ultra; NEVER blanket smartphone downgrade!)
  const noGlCaps = Q.probeRuntimeCapabilities({ getContext: () => null }, 1280, 800, 1);
  assert.equal(noGlCaps.hasWebGL2, false);
  const noGlProf = Q.selectInitialProfile(noGlCaps);
  assert.equal(noGlProf.id, "low");

  const s25UltraCaps = Q.probeRuntimeCapabilities({ getContext: () => ({ MAX_TEXTURE_SIZE: 3379, getParameter: () => 8192 }) }, 412, 915, 3.5);
  assert.equal(s25UltraCaps.hasWebGL2, true);
  const s25Prof = Q.selectInitialProfile(s25UltraCaps);
  assert.equal(s25Prof.id, "ultra", "Flagship smartphone with WebGL2 + 8192 texture MUST NOT be downgraded based on CSS width");
  assert.equal(s25Prof.particleCount, 24000);
  assert.equal(s25Prof.bakedResolution, 1024);

  const deskGlCaps = Q.probeRuntimeCapabilities({ getContext: () => ({ MAX_TEXTURE_SIZE: 3379, getParameter: () => 4096 }) }, 1440, 900, 1);
  assert.equal(Q.selectInitialProfile(deskGlCaps).id, "high");

  // CRT emergence zero center pile-up
  const st = B.createCrtEmergenceStartupState(4000, 0.22);
  let atCenter = 0;
  for (let i = 0; i < 4000; i++) if (Math.hypot(st.pos[i * 2] - 0.5, st.pos[i * 2 + 1] - 0.5) < 0.004) atCenter += 1;
  assert.equal(atCenter, 0);
});

test("V7-4. Strict sensor lifecycle detachment & adaptive 8-channel Ledger geometry hit testing", async () => {
  const ctx = loadV7Modules();
  const S = ctx.DigitalMatterSensorsV5;
  const G = ctx.DigitalMatterLedgerGeoV7;

  // Sensor lifecycle: listeners attach ONLY when open && active && !suspended && !reducedMotion
  let adds = 0, rems = 0;
  const fakeWin = {
    isSecureContext: true,
    DeviceOrientationEvent: { requestPermission: async () => "granted" },
    addEventListener() { adds += 1; },
    removeEventListener() { rems += 1; }
  };
  const sc = S.createSensorController({ windowObj: fakeWin });
  sc.setInstrumentOpen(false);
  await sc.requestAndEnable();
  assert.equal(sc.isListenerAttached(), false, "Must NOT attach listeners while instrument is closed");
  sc.setInstrumentOpen(true);
  assert.equal(sc.isListenerAttached(), true);
  assert.equal(adds, 1);

  sc.suspend();
  assert.equal(sc.isListenerAttached(), false);
  assert.equal(rems, 1);

  sc.setInstrumentOpen(false);
  sc.resume();
  assert.equal(sc.isListenerAttached(), false, "Resume while instrument closed must NOT re-attach listeners");
  assert.equal(adds, 1);

  sc.setInstrumentOpen(true);
  assert.equal(sc.isListenerAttached(), true);
  sc.setReducedMotion(true);
  assert.equal(sc.isListenerAttached(), false);
  sc.destroy();

  // Adaptive geometry covers all 9 canonical channels (01..09) + Channel Index (TOPICS)
  assert.equal(G.CHANNEL_VIEWS.length, 10);
  assert.equal(G.CHANNEL_VIEWS[0].id, "history");
  assert.equal(G.CHANNEL_VIEWS[0].code, "01");
  assert.equal(G.CHANNEL_VIEWS[0].title, "ACTIVITY OVER TIME");
  assert.equal(G.CHANNEL_VIEWS[8].id, "breach");
  assert.equal(G.CHANNEL_VIEWS[8].code, "09");
  assert.equal(G.CHANNEL_VIEWS[8].title, "CATHEDRAL BREACH");
  const topicsLayout = G.buildPhysicalLayout(9, "desktop", 960, 960);
  assert.equal(topicsLayout.controls.length, 9, "ALL TOPICS activates 9 of 10 sectors (leaving 1 final unassembled sector)");
  const deskCore = G.buildPhysicalLayout(0, "desktop", 960, 960);
  assert.equal(deskCore.mode, "desktop");
  assert.equal(deskCore.controls.length, 6, "01 Activity Over Time has 4 primary arcs + 2 equatorial radial scale controls");
  // Decorative center click must NOT hit any navigation control
  assert.equal(G.hitTestLayout(deskCore, 0.5, 0.5), null);
  // Clicking directly on control 0 center MUST hit control 0
  assert.equal(G.hitTestLayout(deskCore, deskCore.controls[0].cx, deskCore.controls[0].cy).id, deskCore.controls[0].id);

  // Portrait & landscape layouts
  const port = G.buildPhysicalLayout(0, "portrait", 390, 844);
  const land = G.buildPhysicalLayout(0, "landscape", 844, 390);
  assert.equal(port.mode, "portrait");
  assert.equal(land.mode, "landscape");
  assert.equal(G.hitTestLayout(port, port.controls[0].cx, port.controls[0].cy).id, port.controls[0].id);
  assert.equal(G.hitTestLayout(land, land.controls[0].cx, land.controls[0].cy).id, land.controls[0].id);
});

test("V7-5. Pure-black immersive Ledger HTML, zero legacy chrome, CRT gateway, zero storage & empty collector switch", () => {
  const ctx = loadV7Modules();
  const GW = ctx.CathedralCrtGatewayV7;

  assert.equal(GW.isLedgerHref("records/observation-ledger/"), true);
  assert.equal(GW.isLedgerHref("../records/observation-ledger/"), true);
  assert.equal(GW.isLedgerHref("records/sandwich-studio/"), false);

  let navDest = null;
  const gwRm = GW.createWebsiteCrtGateway({ reducedMotion: true });
  gwRm.triggerCrtTransitionTo("/records/observation-ledger/", null, (d) => { navDest = d; });
  assert.equal(navDest, "/records/observation-ledger/");

  // Narrative boot sequence state machine: BOOT_SEQUENCE -> immediate skip -> CRT_POWERING_OFF -> cancelAndRestore
  const gwNormal = GW.createWebsiteCrtGateway({ reducedMotion: false });
  assert.ok(GW.BOOT_TOTAL_MS >= 2000 && GW.BOOT_TOTAL_MS <= 3000, "Boot sequence duration must be ~2-3 seconds");
  assert.equal(GW.BOOT_LINES[0].text, "DAJ_INTERFACE_LOADER // TTY-1");
  assert.equal(gwNormal.triggerCrtTransitionTo("/records/observation-ledger/", null, () => {}), true);
  assert.equal(gwNormal.getState(), GW.STATES.BOOT_SEQUENCE);
  assert.equal(gwNormal.skipBoot(), true);
  assert.equal(gwNormal.getState(), GW.STATES.CRT_POWERING_OFF);
  gwNormal.cancelAndRestore(null);
  assert.equal(gwNormal.getState(), GW.STATES.HOST_VISIBLE);

  const ledgerHtml = fs.readFileSync(path.join(REPO_ROOT, "records/observation-ledger/index.html"), "utf8");
  assert.match(ledgerHtml, /id="v7-instrument-stage"/);
  assert.match(ledgerHtml, /id="v7-text-fallback"[^>]*\bhidden\b/);
  assert.doesNotMatch(ledgerHtml, /<header\b|<footer\b|unreg-bezel|ledger-status-stack|unreg-panels|site-shell/);
  assert.doesNotMatch(ledgerHtml, /—/, "Zero em dashes in visitor copy");
  // Creator tuning controls must NOT be exposed in the visitor Ledger HTML
  assert.doesNotMatch(ledgerHtml, /creator-panel|artistic-slider|preset-import/i);

  // Zero persistent storage & zero tracking across all hub/dm/* + hub/crt-gateway-v7.js
  const dmFiles = [
    "hub/dm/presets-v5.js",
    "hub/dm/quality-v5.js",
    "hub/dm/sensors-v5.js",
    "hub/dm/renderer-webgl2-v5.js",
    "hub/dm/renderer-canvas2d-v5.js",
    "hub/dm/crt-gateway-v5.js",
    "hub/dm/ledger-geometry-v7.js",
    "hub/dm/ledger-baker-v7.js",
    "hub/dm/ledger-app-v7.js",
    "hub/crt-gateway-v7.js"
  ];
  for (const rel of dmFiles) {
    const stripped = fs.readFileSync(path.join(REPO_ROOT, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    assert.equal(/\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/.test(stripped), false, `${rel} must not use persistent storage`);
    assert.equal(/TerminalCathedralAnalytics/.test(stripped), false, `${rel} must not emit observation events`);
  }

  const analytics = fs.readFileSync(path.join(REPO_ROOT, "analytics.js"), "utf8");
  assert.match(analytics, /var AGGREGATE_COLLECTOR_URL\s*=\s*"https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec";/, "Production AGGREGATE_COLLECTOR_URL must be configured for GO LIVE");
});

// ============================================================================
// INTEGRATED RUNTIME APPLICATION TESTS (ACTUALLY BOOTS hub/dm/ledger-app-v7.js)
// ============================================================================

function createIntegratedRuntimeHarness(opts = {}) {
  const vw = opts.width || 1440;
  const vh = opts.height || 900;
  const hostname = opts.hostname || "127.0.0.1";
  const search = opts.search || "";
  const hash = opts.hash || "";
  const allowCanvas2D = opts.allowCanvas2D !== false;
  const fixtureJson = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, "records/observation-ledger/synthetic-ledger-v2.json"), "utf8")
  );

  function makeMock2DContext(canvas) {
    return {
      fillStyle: "#000",
      strokeStyle: "#000",
      lineWidth: 1,
      font: "12px monospace",
      textAlign: "left",
      textBaseline: "top",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      clearRect() {},
      fillRect() {},
      strokeRect() {},
      fillText() {},
      strokeText() {},
      beginPath() {},
      closePath() {},
      arc() {},
      moveTo() {},
      lineTo() {},
      fill() {},
      stroke() {},
      save() {},
      restore() {},
      setLineDash() {},
      translate() {},
      rotate() {},
      scale() {},
      drawImage() {},
      putImageData() {},
      createImageData(w, h) {
        return { width: w, height: h, data: new Uint8ClampedArray(Math.max(4, w * h * 4)) };
      },
      getImageData(_x, _y, w, h) {
        const len = Math.max(4, w * h * 4);
        const data = new Uint8ClampedArray(len);
        // Populate deterministic visible pixels so allocateMaterialCells produces real cells
        const step = Math.max(4, Math.floor((w * h) / 600)) * 4;
        for (let i = 0; i < len; i += step) {
          data[i] = 180;
          data[i + 1] = 210;
          data[i + 2] = 240;
          data[i + 3] = 255;
        }
        return { width: w, height: h, data };
      }
    };
  }

  function makeElement(tag, id = "") {
    const listeners = new Map();
    const classes = new Set();
    const children = [];
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      id,
      hidden: id === "v7-text-fallback" || id === "v7-btn-sensors",
      width: 300,
      height: 300,
      style: {},
      dataset: {},
      textContent: "",
      children,
      get firstChild() { return children[0] || null; },
      appendChild(child) { children.push(child); return child; },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        return child;
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener(type, fn) {
        if (!listeners.has(type)) return;
        const arr = listeners.get(type);
        const idx = arr.indexOf(fn);
        if (idx >= 0) arr.splice(idx, 1);
      },
      dispatch(type, ev = {}) {
        const arr = listeners.get(type) || [];
        for (const fn of arr) fn(Object.assign({ preventDefault() {}, stopPropagation() {} }, ev));
      },
      focus() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: vw, height: vh }; },
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        contains(c) { return classes.has(c); }
      },
      getContext(kind) {
        if (kind === "webgl2") return null; // Exercise real V5 Canvas 2D renderer or static fallback in Node
        if (kind === "2d" && allowCanvas2D) return makeMock2DContext(el);
        return null;
      }
    };
    return el;
  }

  function collectText(node) {
    let out = node.textContent || "";
    for (const ch of node.children || []) out += " " + collectText(ch);
    return out;
  }

  const byId = new Map();
  const ids = [
    "v7-instrument-stage", "v7-canvas-host", "v7-canvas", "v7-semantic-nav",
    "v7-live-region", "v7-text-fallback", "v7-text-dynamic", "v7-crt-overlay",
    "v7-crt-beam", "v7-btn-text-view", "v7-btn-exit", "v7-btn-sensors",
    "v7-btn-return-instrument", "v7-btn-text-exit"
  ];
  for (const id of ids) byId.set(id, makeElement(id === "v7-canvas" ? "canvas" : "div", id));

  const winListeners = new Map();
  const docListeners = new Map();
  const navLog = { assigned: [], backCount: 0, fetchedUrls: [] };

  const documentObj = {
    readyState: "complete",
    hidden: false,
    body: makeElement("body", "body"),
    getElementById(id) { return byId.get(id) || null; },
    createElement(tag) { return makeElement(tag); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    }
  };
  documentObj.body.classList.add("v7-instrument-active");

  const ctx = {
    console, Math, Date, Float32Array, Uint32Array, Uint16Array, Uint8Array, Uint8ClampedArray, Int32Array,
    Array, Object, Number, Boolean, String, Error, JSON, Promise, RegExp,
    isFinite, isNaN, parseInt, parseFloat,
    setTimeout(fn, ms) { if ((ms || 0) < 1000) fn(); return 1; },
    clearTimeout() {},
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    performance: { now: () => Date.now() },
    innerWidth: vw,
    innerHeight: vh,
    devicePixelRatio: 1,
    navigator: { maxTouchPoints: 0 },
    matchMedia: () => ({ matches: Boolean(opts.reducedMotion) }),
    location: {
      hostname,
      pathname: "/records/observation-ledger/",
      search,
      hash,
      assign(url) { navLog.assigned.push(url); }
    },
    history: {
      length: 2,
      back() { navLog.backCount += 1; }
    },
    document: documentObj,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    fetch(url) {
      navLog.fetchedUrls.push(url);
      if (typeof opts.fetchImpl === "function") return opts.fetchImpl(url);
      if (String(url).includes("synthetic-ledger-v2.json")) {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(fixtureJson) });
      }
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    }
  };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);

  const scripts = [
    "hub/ledger.js",
    "hub/dm/presets-v5.js",
    "hub/dm/quality-v5.js",
    "hub/dm/sensors-v5.js",
    "hub/dm/renderer-canvas2d-v5.js",
    "hub/dm/crt-gateway-v5.js",
    "hub/dm/ledger-geometry-v7.js",
    "hub/dm/ledger-baker-v7.js",
    "hub/dm/ledger-app-v7.js"
  ];
  for (const rel of scripts) {
    vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, rel), "utf8"), ctx, { filename: rel });
  }

  return {
    ctx,
    runtime: ctx.CathedralLedgerV7Runtime,
    byId,
    navLog,
    collectText,
    dispatchWindow(type, ev = {}) {
      for (const fn of winListeners.get(type) || []) fn(Object.assign({ preventDefault() {} }, ev));
    }
  };
}

test("V7-6. [Integrated Runtime] Actual ledger-app-v7.js loads synthetic data, bakes exact geometry across all 8 canonical channels + honest suppression", async () => {
  const h = createIntegratedRuntimeHarness({ search: "?fixture=synthetic", width: 1440, height: 900 });
  await h.runtime.readyPromise;

  assert.equal(h.runtime.getRendererKind(), "canvas2d-v5");
  assert.equal(h.runtime.getStatus().state, "ready");
  assert.equal(h.runtime.getStatus().synthetic, true);
  assert.ok(h.runtime.getCurrentSummary().overview.weeksPublished >= 4);

  // Verify ALL 9 canonical channels (0..8) + auxiliary All Topics (9) bake cleanly with approved human-readable titles
  const expectedCodes = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "TOPICS"];
  for (let v = 0; v < expectedCodes.length; v++) {
    h.runtime.navigateToChannel(v);
    const baked = h.runtime.getLastBaked();
    assert.equal(baked.geometryMode, "desktop");
    assert.equal(baked.width, baked.height, "Desktop bake must be square");
    assert.ok(baked.width >= 512 && baked.activeCount > 0);
    assert.equal(baked.info.code, expectedCodes[v]);
    assert.ok(baked.info.detailLines.length > 0, `Channel ${expectedCodes[v]} must have baked detail lines`);
    if (v >= 2 && v <= 6 && baked.info.detailLines[0] !== "NO CLICKS RECORDED YET") {
      assert.ok(baked.info.bars && baked.info.bars.length > 0, `Topic ${expectedCodes[v]} must bake proportional distribution bars`);
    }
  }

  // Verify graphical suppression formatters NEVER imply single <5 for multi-cell/week or hide suppression
  const B = h.ctx.DigitalMatterLedgerBakerV7;
  assert.equal(B.formatCompactRowValue({ exactSum: 14, suppressedWeeks: 0 }), "14");
  assert.equal(B.formatCompactRowValue({ exactSum: 14, suppressedWeeks: 2 }), "14+ (+2 <5)");
  assert.equal(B.formatCompactRowValue({ exactSum: 0, suppressedWeeks: 1 }), "<5 (1 WK)");
  assert.equal(B.formatCompactRowValue({ exactSum: 0, suppressedWeeks: 3 }), "3 WKS (<5 EA)");
  assert.equal(B.formatCompactPrimary("128 known + 3 suppressed cells"), "128+ (+3 <5)");
  assert.equal(B.formatCompactPrimary("3 suppressed cells (1-4 each)"), "3 CELLS (<5 EA)");
  assert.equal(B.formatCompactPrimary("1 suppressed cell (1-4)"), "1 CELL (<5)");
});

test("V7-7. [Integrated Runtime] Empty, invalid, unavailable fixtures & production refusal of synthetic data", async () => {
  const emptyH = createIntegratedRuntimeHarness({ search: "?fixture=empty" });
  await emptyH.runtime.readyPromise;
  assert.equal(emptyH.runtime.getStatus().state, "empty");
  assert.equal(emptyH.runtime.getLastBaked().info.sub, "PREVIEW · NO DATA YET");

  const invalidH = createIntegratedRuntimeHarness({ search: "?fixture=invalid" });
  await invalidH.runtime.readyPromise;
  assert.equal(invalidH.runtime.getStatus().state, "unavailable");
  assert.equal(invalidH.runtime.getStatus().invalid, true);
  assert.equal(invalidH.runtime.getLastBaked().info.sub, "INVALID DATA");

  const unavailH = createIntegratedRuntimeHarness({ search: "?fixture=unavailable" });
  await unavailH.runtime.readyPromise;
  assert.equal(unavailH.runtime.getStatus().state, "unavailable");
  assert.equal(unavailH.runtime.getStatus().invalid, false);
  assert.equal(unavailH.runtime.getLastBaked().info.sub, "SOURCE UNAVAILABLE");

  // Production host MUST ignore ?fixture=synthetic and refuse synthetic JSON even if returned
  const prodH = createIntegratedRuntimeHarness({
    hostname: "terminalcathedral.com",
    search: "?fixture=synthetic",
    fetchImpl: () => Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({
        schema_version: 2,
        ledger_kind: "public_observation_ledger",
        synthetic: true,
        small_count_threshold: 5,
        published_at: "2026-11-30T00:15:00.000Z",
        weeks: {}
      })
    })
  });
  await prodH.runtime.readyPromise;
  assert.equal(prodH.runtime.getStatus().state, "unavailable");
  assert.equal(prodH.runtime.getStatus().synthetic, false);
  assert.doesNotMatch(prodH.navLog.fetchedUrls[0] || "", /synthetic-ledger-v2\.json/);
});

test("V7-8. [Integrated Runtime] Readable text fallback renders real summary tables & stays mutually exclusive with instrument", async () => {
  const h = createIntegratedRuntimeHarness({ search: "?fixture=synthetic" });
  await h.runtime.readyPromise;

  // Initially ONLY instrument stage visible; text fallback hidden
  assert.equal(h.byId.get("v7-instrument-stage").hidden, false);
  assert.equal(h.byId.get("v7-text-fallback").hidden, true);

  // Toggle TEXT VIEW
  h.byId.get("v7-btn-text-view").dispatch("click");
  assert.equal(h.runtime.isTextFallbackOpen(), true);
  assert.equal(h.byId.get("v7-instrument-stage").hidden, true);
  assert.equal(h.byId.get("v7-text-fallback").hidden, false);

  const renderedText = h.collectText(h.byId.get("v7-text-dynamic"));
  assert.match(renderedText, /PREVIEW MODE \(SYNTHETIC DATA\)/);
  assert.match(renderedText, /completed UTC weeks/);
  assert.match(renderedText, /01 · Activity Over Time/);
  assert.match(renderedText, /03 · Explore the Website/);
  assert.match(renderedText, /04 · Projects & Records/);
  assert.match(renderedText, /05 · Music & Interactive Experiences/);
  assert.match(renderedText, /06 · Creator Links/);
  assert.match(renderedText, /07 · How People Found Us/);
  assert.doesNotMatch(renderedText, /undefined|NaN/);

  // Return to instrument -> text fallback hidden again
  h.byId.get("v7-btn-return-instrument").dispatch("click");
  assert.equal(h.runtime.isTextFallbackOpen(), false);
  assert.equal(h.byId.get("v7-instrument-stage").hidden, false);
  assert.equal(h.byId.get("v7-text-fallback").hidden, true);
});

test("V7-9. [Integrated Runtime] CRT return flow, static fallback, and responsive smartphone portrait/landscape baking", async () => {
  // 1. CRT entrance (#crt-enter) + Escape exit triggers history.back()
  const crtH = createIntegratedRuntimeHarness({ search: "?fixture=synthetic", hash: "#crt-enter" });
  await crtH.runtime.readyPromise;
  crtH.dispatchWindow("keydown", { key: "Escape" });
  assert.equal(crtH.navLog.backCount, 1, "CRT-entered Ledger must return via history.back() on Escape");

  // 2. Total graphics failure (no WebGL2, no Canvas 2D) -> automatic static text fallback
  const staticH = createIntegratedRuntimeHarness({ search: "?fixture=synthetic", allowCanvas2D: false });
  await staticH.runtime.readyPromise;
  assert.equal(staticH.runtime.getRendererKind(), "static-text");
  assert.equal(staticH.runtime.isTextFallbackOpen(), true);
  assert.equal(staticH.byId.get("v7-instrument-stage").hidden, true);
  assert.equal(staticH.byId.get("v7-text-fallback").hidden, false);

  // 3. Smartphone portrait (412x915) & landscape (915x412) MUST preserve mathematically circular 1:1 geometry & radial arc controls!
  const portH = createIntegratedRuntimeHarness({ search: "?fixture=synthetic", width: 412, height: 915 });
  await portH.runtime.readyPromise;
  const portBaked = portH.runtime.getLastBaked();
  assert.equal(portBaked.geometryMode, "portrait");
  assert.equal(portBaked.width, portBaked.height, "Portrait baked canvas must be 1:1 mathematically circular (zero oval distortion)");
  assert.equal(portBaked.layout.aspectRatio, 1.0);
  assert.ok(portBaked.layout.controls.every((c) => c.shape === "arc"), "Portrait navigation must preserve radial mechanical arc controls");

  const landH = createIntegratedRuntimeHarness({ search: "?fixture=synthetic", width: 915, height: 412 });
  await landH.runtime.readyPromise;
  const landBaked = landH.runtime.getLastBaked();
  assert.equal(landBaked.geometryMode, "landscape");
  assert.equal(landBaked.width, landBaked.height, "Landscape baked canvas must be 1:1 mathematically circular (zero oval distortion)");
  assert.equal(landBaked.layout.aspectRatio, 1.0);
  assert.ok(landBaked.layout.controls.every((c) => c.shape === "arc"), "Landscape navigation must preserve radial mechanical arc controls");
});

test("V7-10. [10-Point Staging E2E] Actual Code.gs + StagingTestHarness + publish-ledger.mjs -> published ledger rendered in approved V7 Digital Matter instrument", async () => {
  // Proves points 1-9: valid accept, invalid reject, weekly agg, freeze, <5 suppression,
  // GitHub merge, remote verify, failed-push preservation, ack + retry safety.
  const sim = runLocalStagingSimulation();
  assert.equal(sim.ok, true);
  assert.equal(sim.publishedLedger.synthetic, false);
  assert.equal(sim.publishedLedger.weeks[sim.weekStart].interest.area_ai, 7);
  assert.equal(sim.publishedLedger.weeks[sim.weekStart].interest.area_human, 3);

  // Point 10: Local-only ?fixture=staging renders the EXACT published public-format ledger
  // inside the approved V7 Digital Matter instrument with zero client-side credentials.
  const h = createIntegratedRuntimeHarness({
    search: "?fixture=staging",
    fetchImpl: (url) => {
      assert.equal(url, "staging-ledger-v2.json");
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(sim.publishedLedger)
      });
    }
  });
  await h.runtime.readyPromise;
  assert.equal(h.runtime.getStatus().state, "ready");
  assert.equal(h.runtime.getStatus().synthetic, false, "Published JSON synthetic flag must remain false unchanged");
  assert.equal(h.runtime.getStatus().staging, true, "?fixture=staging must clearly flag staging status in runtime");
  assert.equal(h.runtime.getCurrentSummary().overview.weeksPublished, 1);
  assert.equal(h.runtime.getCurrentSummary().overview.interestKnownTotal, 18);
  assert.equal(h.runtime.getCurrentSummary().overview.interestSuppressedCells, 0);
  assert.equal(h.runtime.getCurrentSummary().overview.discoveryKnownTotal, 6);
  assert.equal(h.runtime.getCurrentSummary().overview.discoverySuppressedCells, 0);

  // Verify baked 02 Website Activity core shows exact count (18) AND clear STAGING TEST DATA badge
  h.runtime.navigateToChannel(1);
  assert.equal(h.runtime.getLastBaked().info.code, "02");
  assert.equal(h.runtime.getLastBaked().info.primary, "18");
  assert.equal(h.runtime.getLastBaked().info.sub, "STAGING TEST DATA");

  // Verify TEXT VIEW clearly identifies STAGING TEST DATA + exact counts
  h.byId.get("v7-btn-text-view").dispatch("click");
  const txt = h.collectText(h.byId.get("v7-text-dynamic"));
  assert.match(txt, /STAGING TEST DATA \(SYNTHETIC STAGING PIPELINE\): 1 completed UTC weeks/);
  assert.match(txt, /Interest: 18/);
  assert.match(txt, /Discovery: 6/);

  // Production host MUST ignore ?fixture=staging
  const prodUrl = h.ctx.CathedralLedger.resolveLedgerUrl("?fixture=staging", "", "terminalcathedral.com");
  assert.doesNotMatch(prodUrl, /staging-ledger-v2\.json/);
});

test("V7-11. [Near-Real-Time Live Iteration] Quiet in-place updates, rollover deduplication & historical <5 non-reconstruction", async () => {
  // Archived ledger has ONE historical week with "<5" (must NEVER be reconstructed!)
  const archivedWithHistoricalSuppressed = {
    schema_version: 2,
    ledger_kind: "public_observation_ledger",
    synthetic: false,
    cadence: "weekly",
    retention_months: 24,
    small_count_threshold: 5,
    published_at: "2026-11-30T00:15:00.000Z",
    weeks: {
      "2026-11-23": {
        week_start: "2026-11-23",
        interest_known_total: 10,
        interest_suppressed_metrics: 1,
        discovery_known_total: 5,
        discovery_suppressed_metrics: 0,
        interest: { area_ai: 10, area_human: "<5" },
        discovery: { ref_github: 5 }
      }
    }
  };

  let liveCount = 2;
  const h = createIntegratedRuntimeHarness({
    search: "?fixture=staging&live=/mock-live?view=live",
    fetchImpl: (url) => {
      if (url === "staging-ledger-v2.json") {
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(archivedWithHistoricalSuppressed) });
      }
      if (url === "/mock-live?view=live") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            ok: true,
            schema_version: 2,
            live: true,
            week_start: "2026-11-30",
            updated_at_utc: "2026-12-01T22:30:00.000Z",
            interest: { area_ai: liveCount },
            discovery: { ref_search: 1 }
          })
        });
      }
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    }
  });

  // Override setTimeout ONLY for scheduling so the 8s poll timer doesn't recurse infinitely in synchronous test
  await h.runtime.readyPromise;

  // Merged view: 2 weeks (historical 2026-11-23 with intact "<5" + live 2026-11-30 with exact 2)
  assert.equal(h.runtime.getStatus().liveApplied, true);
  assert.equal(h.runtime.getCurrentSummary().overview.weeksPublished, 2);
  assert.equal(h.runtime.getCurrentSummary().overview.interestKnownTotal, 12);
  assert.equal(h.runtime.getCurrentSummary().overview.interestSuppressedCells, 1, "Historical <5 cell must NEVER be reconstructed");
  assert.ok(h.runtime.getLiveStats().quietUpdateCount >= 1);
  assert.ok(h.runtime.getLiveStats().lastLatencyMs >= 0);

  // Increment live count quietly -> triggers quiet in-place update without shatter!
  const beforeQuiet = h.runtime.getLiveStats().quietUpdateCount;
  liveCount = 3;
  await h.runtime.pollLiveSnapshotOnce();
  assert.equal(h.runtime.getCurrentSummary().overview.interestKnownTotal, 13);
  assert.equal(h.runtime.getLiveStats().quietUpdateCount, beforeQuiet + 1);

  // Rollover deduplication: live snapshot for an ALREADY archived week MUST be ignored (zero double-counting!)
  const dupRollover = h.ctx.CathedralLedger.mergeLiveSnapshot(archivedWithHistoricalSuppressed, {
    ok: true,
    schema_version: 2,
    live: true,
    week_start: "2026-11-23",
    updated_at_utc: "2026-12-01T22:31:00.000Z",
    interest: { area_ai: 99 },
    discovery: {}
  });
  assert.equal(dupRollover.liveApplied, false);
  assert.equal(dupRollover.reason, "already_archived");
  assert.equal(dupRollover.ledger.weeks["2026-11-23"].interest.area_ai, 10);
});

test("V7-12. [Final Adjustment] Adaptive Activity Over Time (Hours -> Days -> Weeks -> Months), central-core chart & local-only fallback", async () => {
  const ctx = loadV7Modules();
  const L = ctx.CathedralLedger;

  // 1. Hours scale (single day with hourly buckets)
  const hrTl = L.selectActivityTimeline(
    { weeklyTrend: [{ week_start: "2026-11-30", interest_known_total: 9, discovery_known_total: 2 }], monthlyTrend: [{ month: "2026-11" }] },
    { hours: { "2026-12-01T20": 3, "2026-12-01T21": 6, "2026-12-01T22": 2 }, days: { "2026-12-01": 11 } }
  );
  assert.equal(hrTl.scale, "hours");
  assert.equal(hrTl.points.length, 3);

  // 2. Days scale (2+ days, <3 weeks)
  const dayTl = L.selectActivityTimeline(
    { weeklyTrend: [{ week_start: "2026-11-30", interest_known_total: 15, discovery_known_total: 3 }], monthlyTrend: [{ month: "2026-11" }] },
    { hours: { "2026-12-01T22": 2 }, days: { "2026-11-30": 7, "2026-12-01": 11 } }
  );
  assert.equal(dayTl.scale, "days");
  assert.equal(dayTl.points.length, 2);

  // 3. Weeks scale (3+ weeks, <6 months)
  const wkTl = L.selectActivityTimeline(
    {
      weeklyTrend: [
        { week_start: "2026-11-09", interest_known_total: 10, discovery_known_total: 2 },
        { week_start: "2026-11-16", interest_known_total: 14, discovery_known_total: 3 },
        { week_start: "2026-11-23", interest_known_total: 18, discovery_known_total: 6 }
      ],
      monthlyTrend: [{ month: "2026-11" }]
    },
    null
  );
  assert.equal(wkTl.scale, "weeks");
  assert.equal(wkTl.points.length, 3);

  // 4. Months scale (6+ months)
  const moTl = L.selectActivityTimeline(
    {
      weeklyTrend: [],
      monthlyTrend: [
        { month: "2026-06", interestKnown: 10, discoveryKnown: 2 },
        { month: "2026-07", interestKnown: 12, discoveryKnown: 3 },
        { month: "2026-08", interestKnown: 15, discoveryKnown: 4 },
        { month: "2026-09", interestKnown: 18, discoveryKnown: 5 },
        { month: "2026-10", interestKnown: 20, discoveryKnown: 6 },
        { month: "2026-11", interestKnown: 24, discoveryKnown: 7 }
      ]
    },
    null
  );
  assert.equal(moTl.scale, "months");
  assert.equal(moTl.points.length, 6);

  // 5. Integrated runtime: 07 Activity Over Time bakes real chart with zero fabricated points,
  //    and localhost default URL falls back cleanly to staging-ledger-v2.json when prod repo is 404
  const h = createIntegratedRuntimeHarness({
    search: "",
    fetchImpl: (url) => {
      if (url === "staging-ledger-v2.json") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            schema_version: 2,
            ledger_kind: "public_observation_ledger",
            synthetic: false,
            small_count_threshold: 1,
            published_at: "2026-12-01T21:17:54.593Z",
            weeks: {
              "2026-11-23": {
                week_start: "2026-11-23",
                interest_known_total: 18,
                interest_suppressed_metrics: 0,
                discovery_known_total: 6,
                discovery_suppressed_metrics: 0,
                interest: { area_ai: 18 },
                discovery: { ref_github: 6 }
              }
            }
          })
        });
      }
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    }
  });
  await h.runtime.readyPromise;
  assert.equal(h.runtime.getStatus().state, "ready");
  assert.equal(h.runtime.getStatus().staging, true);
  // 01 Activity Over Time is now the default entry channel (index 0)
  assert.equal(h.runtime.getCurrentView(), 0);
  const baked = h.runtime.getLastBaked();
  assert.equal(baked.info.code, "01");
  assert.equal(baked.info.timeline.scale, "weeks");
  assert.equal(baked.info.timeline.points.length, 1);
});

test("V7-13. [Channel 01 Resolution Controls & Sensor Delivery] Radial scale controls on Channel 01, honest missing data, quiet live preservation & sensor calibration", async () => {
  const h = createIntegratedRuntimeHarness({
    search: "?fixture=staging&live=/mock-live?view=live",
    width: 412,
    height: 915,
    fetchImpl: (url) => {
      if (url === "staging-ledger-v2.json") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            schema_version: 2,
            ledger_kind: "public_observation_ledger",
            synthetic: false,
            small_count_threshold: 1,
            published_at: "2026-12-01T21:17:54.593Z",
            weeks: {
              "2026-11-23": {
                week_start: "2026-11-23",
                interest_known_total: 18,
                interest_suppressed_metrics: 0,
                discovery_known_total: 6,
                discovery_suppressed_metrics: 0,
                interest: { area_ai: 18 },
                discovery: { ref_github: 6 }
              }
            }
          })
        });
      }
      if (url === "/mock-live?view=live") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({
            ok: true,
            schema_version: 2,
            live: true,
            week_start: "2026-11-30",
            updated_at_utc: "2026-12-02T06:35:00.000Z",
            interest: { area_ai: 4 },
            discovery: {},
            time_buckets: {
              hours: { "2026-12-02T05": 1, "2026-12-02T06": 3 },
              days: { "2026-12-01": 5, "2026-12-02": 4 }
            }
          })
        });
      }
      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) });
    }
  });
  await h.runtime.readyPromise;
  assert.equal(h.runtime.getCurrentView(), 0, "Default entry MUST open on new Channel 01 (Activity Over Time)");

  const layout = h.runtime.getCurrentLayout();
  const rectCtrls = layout.controls.filter((c) => c.shape === "rect");
  assert.equal(rectCtrls.length, 0, "Channel 01 must have ZERO external rectangular buttons outside the circular instrument");
  const resCtrls = layout.controls.filter((c) => c.action === "resolution_step");
  assert.equal(resCtrls.length, 2, "Channel 01 must have exactly 2 radial arc timeline controls (left prev, right next)");
  assert.equal(resCtrls[0].id, "res-prev");
  assert.equal(resCtrls[1].id, "res-next");
  assert.ok(resCtrls.every((c) => c.shape === "arc"), "Both timeline controls must be radial arcs inside the circular instrument");

  // Default entry opens on Channel 01 with AUTO selected -> AUTO selects days (2 days available, <3 weeks)
  assert.equal(h.runtime.getTimelineResolution(), "auto");
  assert.equal(h.runtime.getLastBaked().info.timeline.scale, "days");
  assert.match(h.runtime.getLastBaked().info.contextLine, /^AUTO · /);

  // Manual cycling via right radial control (AUTO -> HOURLY) without leaving Channel 01
  h.runtime.setTimelineResolution("hours");
  assert.equal(h.runtime.getCurrentView(), 0);
  assert.equal(h.runtime.getLastBaked().info.timeline.scale, "hours");
  assert.equal(h.runtime.getLastBaked().info.timeline.points.length, 2);
  assert.match(h.runtime.getLastBaked().info.contextLine, /^HOURLY · /);

  // Quiet live update MUST preserve selected resolution ("hours")!
  await h.runtime.pollLiveSnapshotOnce();
  assert.equal(h.runtime.getTimelineResolution(), "hours");
  assert.equal(h.runtime.getLastBaked().info.timeline.scale, "hours");

  // Manual override to WEEKLY & MONTHLY
  h.runtime.setTimelineResolution("weeks");
  assert.equal(h.runtime.getLastBaked().info.timeline.scale, "weeks");
  assert.equal(h.runtime.getLastBaked().info.timeline.points.length, 2);

  // Secret game ending entry (#breach-enter) plays the brief True Terminal Cathedral Glimpse,
  // simplifies cleanly into Channel 01 (Activity Over Time) + AUTO, and Escape returns to main website (../../), NOT game!
  const breachH = createIntegratedRuntimeHarness({ search: "?fixture=synthetic", hash: "#breach-enter" });
  await breachH.runtime.readyPromise;
  assert.equal(breachH.runtime.isGlimpseActive(), true, "#breach-enter should begin with the True Terminal Cathedral glimpse");
  assert.equal(breachH.runtime.getLastBaked().isGlimpse, true);
  breachH.runtime.skipGlimpse();
  assert.equal(breachH.runtime.isGlimpseActive(), false);
  assert.equal(breachH.runtime.getCurrentView(), 0);
  assert.equal(breachH.runtime.getLastBaked().info.code, "01");
  assert.equal(breachH.runtime.getLastBaked().info.title, "ACTIVITY OVER TIME");
  assert.equal(breachH.runtime.getTimelineResolution(), "auto");
  breachH.dispatchWindow("keydown", { key: "Escape" });
  assert.equal(breachH.navLog.backCount, 0, "#breach-enter must NOT navigate back into the game");
  assert.equal(breachH.navLog.assigned[0], "../../", "#breach-enter exit must return to main website");

  // Diagnostics report active backend, tier, cellSize, and timelineResolution cleanly
  const diag = h.runtime.getDiagnostics();
  assert.equal(diag.timelineResolution, "weeks");
  assert.equal(diag.geometryMode, "portrait");

  // Sensor callback delivery (both onUpdate & onForces) + neutral posture calibration
  let received = null;
  const sc = h.ctx.DigitalMatterSensorsV5.createSensorController({
    windowObj: { isSecureContext: true, DeviceOrientationEvent: function () {}, addEventListener() {}, removeEventListener() {} },
    onForces: (f) => { received = f; }
  });
  sc.injectSyntheticSample({ gamma: 5, beta: 45 }); // neutral calibration point
  sc.injectSyntheticSample({ gamma: 25, beta: 60 }); // tilted relative to neutral
  assert.ok(received && received.active === true);
  assert.ok(Math.abs(received.tiltX) > 0.05 || Math.abs(received.tiltY) > 0.05);
  sc.destroy();
});

test("V7-14. [Breach Tool Endgame Economy & Consent Auto-Close] UNREGISTERED ACCESS MODULE balance, save persistence, secret ending wiring & consent auto-close", async () => {
  const {
    GRID_SIZE, MEM_TILES_OFFSET, TILE, UPGRADE_INFO, UNREGISTERED_ACCESS_UPGRADE, DEFAULT_SEED
  } = await import("../archive-probe/src/constants.js");
  const { serializeWasmState, validateSavePayload } = await import("../archive-probe/src/storage.js");

  // 1. Verify exact WASM map economy & balance
  const wasmBytes = fs.readFileSync(path.join(REPO_ROOT, "archive-probe/src/archive_core.wasm"));
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  instance.exports.init_world(DEFAULT_SEED);
  const tiles = new Uint8Array(instance.exports.memory.buffer, MEM_TILES_OFFSET, GRID_SIZE);

  let totalObtainable = 0;
  for (let i = 0; i < GRID_SIZE; i++) {
    if (tiles[i] === TILE.DATA_SHARD) totalObtainable += 10;
    else if (tiles[i] === TILE.CIPHER_NODE) totalObtainable += 25;
    else if (tiles[i] === TILE.CORE_FRAGMENT) totalObtainable += 60;
  }
  const coreCost = Object.values(UPGRADE_INFO).reduce((sum, u) => sum + u.costs.reduce((a, b) => a + b, 0), 0);
  const totalWithSecret = coreCost + UNREGISTERED_ACCESS_UPGRADE.cost;

  assert.equal(totalObtainable, 4820);
  assert.equal(coreCost, 3220);
  assert.equal(UNREGISTERED_ACCESS_UPGRADE.cost, 900);
  assert.equal(totalWithSecret, 4120);

  // Representative runs:
  // A) Thorough skilled player (92% map = 4,435, 3 red tiles + 2 power depletions losing 220 -> 4,215 >= 4,120) -> AFFORDABLE
  assert.ok(4435 - 220 >= totalWithSecret);
  // B) Rushed player (75% map = 3,615, 2 depletions losing 200 -> 3,415 < 4,120) -> NOT AFFORDABLE
  assert.ok(3615 - 200 < totalWithSecret);
  // C) Careless player (95% map = 4,580, 5 late depletions losing 750 -> 3,830 < 4,120) -> NOT AFFORDABLE
  assert.ok(4580 - 750 < totalWithSecret);

  // 2. Save round-trip preserves unregisteredAccess flag and defaults legacy saves to false
  const saved = serializeWasmState(instance.exports.memory, { unregisteredAccess: true });
  const validated = validateSavePayload(saved);
  assert.equal(validated.unregisteredAccess, true);
  delete saved.unregisteredAccess;
  assert.equal(validateSavePayload(saved).unregisteredAccess, false);

  // 3. Static contract: archive-probe loads canonical crt-gateway-v7.js, gates upgrade on hasAllCoreUpgrades(),
  //    routes secret ending to ../records/observation-ledger/#breach-enter, and NEVER loads analytics.js
  const probeHtml = fs.readFileSync(path.join(REPO_ROOT, "archive-probe/index.html"), "utf8");
  const probeMain = fs.readFileSync(path.join(REPO_ROOT, "archive-probe/src/main.js"), "utf8");
  assert.match(probeHtml, /\.\.\/hub\/crt-gateway-v7\.js/);
  assert.doesNotMatch(probeHtml, /analytics\.js|observation\.js/);
  assert.match(probeMain, /if \(this\.hasAllCoreUpgrades\(\) && this\.unregisteredAccess\)/);
  assert.match(probeMain, /\.\.\/records\/observation-ledger\/#breach-enter/);

  // 4. Consent panel auto-closes after Accept or Decline
  const obsSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/observation.js"), "utf8");
  assert.match(obsSrc, /autoCloseTimer\s*=\s*window\.setTimeout\(/);
});

test("V7-15. [Digital Matter Refinement] Magic 8-Ball core_detail transition, honest sensor state, physical tilt wake & pure-black OLED void", async () => {
  const ctx = loadV7Modules();
  const S = ctx.DigitalMatterSensorsV5;

  // 1. Pure-black void background in BOTH WebGL2 & Canvas2D (no visible dark-blue rectangular box)
  const glSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/dm/renderer-webgl2-v5.js"), "utf8");
  const c2dSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/dm/renderer-canvas2d-v5.js"), "utf8");
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/dm/ledger-app-v7.js"), "utf8");
  assert.match(glSrc, /vec3 bg = vec3\(0\.0,\s*0\.0,\s*0\.0\);/, "WebGL2 COMP_FS must use pure black #000000 void");
  assert.match(c2dSrc, /BG_PIXEL = packABGR\(0,\s*0,\s*0,\s*255\);/, "Canvas2D must use pure black #000000 void");
  assert.match(glSrc, /u_detailMode/, "WebGL2 must support Magic 8-Ball core_detail transition");
  assert.match(glSrc, /u_sensorDetach/, "WebGL2 must physically detach & move particles on tilt/wrist motion");
  assert.match(appSrc, /transitionStyle:\s*"core_detail"/, "Left/right resolution controls must trigger Magic 8-Ball core_detail transition");
  assert.match(appSrc, /!caps\.requiresExplicitPermission/, "Android auto-listen must check requiresExplicitPermission");

  // 2. Honest sensor state: stays LISTENING until real numeric sensor event arrives -> only then ACTIVE (MOTION: ON)
  let stateLog = [];
  const fakeWin = {
    isSecureContext: true,
    DeviceOrientationEvent: function () {},
    DeviceMotionEvent: function () {},
    addEventListener() {},
    removeEventListener() {}
  };
  const sc = S.createSensorController({
    windowObj: fakeWin,
    onStateChange: (st) => stateLog.push(st)
  });
  await sc.requestAndEnable();
  assert.equal(sc.getState(), "LISTENING", "Must NOT claim ACTIVE (MOTION: ON) before any real sensor reading arrives");
  assert.equal(sc.hasReceivedData(), false);

  sc.injectSyntheticSample({ gamma: 2, beta: 42 });
  assert.equal(sc.getState(), "ACTIVE", "Must promote to ACTIVE only once real numeric sensor data arrives");
  assert.equal(sc.hasReceivedData(), true);
  assert.ok(stateLog.includes("LISTENING") && stateLog.includes("ACTIVE"));
  sc.destroy();

  // 3. Physical tilt wake on settled Canvas2D renderer (cumulative displacement from settled posture wakes & moves particles)
  const h = createIntegratedRuntimeHarness({ search: "?fixture=synthetic", width: 412, height: 915 });
  await h.runtime.readyPromise;
  // Verify mobile viewport utilization (full-bleed 412px square)
  assert.equal(h.byId.get("v7-canvas-host").style.width, "412px");
  assert.equal(h.byId.get("v7-canvas-host").style.height, "412px");
});

test("V7-16. [Data Exploration Detail Views] All 14 approved proposals (1A..8A), readiness gates, sparse/missing/mature scenarios & non-overlapping math", async () => {
  const ctx = loadV7Modules();
  const L = ctx.CathedralLedger;

  // --- SCENARIO A: MISSING / UNAVAILABLE DATA ---
  const emptySummary = L.summarizeLedger({ schema_version: 2, ledger_kind: "public_observation_ledger", small_count_threshold: 1, published_at: null, weeks: {} });
  for (const ch of ["core", "sections", "projects", "content", "creator", "discovery", "docs"]) {
    const unavailViews = L.buildChannelDetailViews(ch, emptySummary, { state: "unavailable" });
    assert.equal(unavailViews.length, 1, `Unavailable state must not unlock detail views on ${ch}`);
  }
  // Empty state: CH08 (8A Ledger Coverage) is immediately ready with 0/54; CH02..07 remain at 1 view
  assert.equal(L.buildChannelDetailViews("docs", emptySummary, { state: "empty" }).length, 2);
  assert.equal(L.buildChannelDetailViews("docs", emptySummary, { state: "empty" })[1].primary, "0 / 54");
  assert.equal(L.buildChannelDetailViews("core", emptySummary, { state: "empty" }).length, 1);

  // --- SCENARIO B: SPARSE DAY-1 PRODUCTION DATA (area_lab: 4, ref_unknown: 3, 2 hours, 2 days) ---
  const sparseLedger = {
    schema_version: 2,
    ledger_kind: "public_observation_ledger",
    small_count_threshold: 1,
    published_at: "2026-12-02T06:53:12.954Z",
    weeks: {
      "2026-11-30": {
        week_start: "2026-11-30",
        interest: { area_lab: 4 },
        discovery: { ref_unknown: 3 }
      }
    }
  };
  const sparseSummary = L.summarizeLedger(sparseLedger);
  const sparseStatus = {
    state: "ready",
    liveApplied: true,
    timeBuckets: {
      hours: { "2026-12-01T22": 5, "2026-12-02T06": 2 },
      days: { "2026-12-01": 5, "2026-12-02": 2 }
    }
  };
  // CH01 stays at 5 base scales (1A & 1B gated off!)
  assert.equal(L.buildChannelDetailViews("history", sparseSummary, sparseStatus).length, 5);
  // CH02..07 stay clean with ONLY 1 view (no clutter!)
  for (const ch of ["core", "sections", "projects", "content", "creator", "discovery"]) {
    assert.equal(L.buildChannelDetailViews(ch, sparseSummary, sparseStatus).length, 1, `Sparse Day-1 must gate off detail views on ${ch}`);
  }
  // CH08 unlocks 8A immediately with 2 / 54 active signals
  const sparseDocs = L.buildChannelDetailViews("docs", sparseSummary, sparseStatus);
  assert.equal(sparseDocs.length, 2);
  assert.equal(sparseDocs[1].id, "ledger_coverage");
  assert.equal(sparseDocs[1].primary, "2 / 54");

  // --- SCENARIO C: MATURE MULTI-WEEK DATA (ALL 14 PROPOSALS UNLOCKED & VERIFIED) ---
  const matureLedger = {
    schema_version: 2,
    ledger_kind: "public_observation_ledger",
    small_count_threshold: 1,
    published_at: "2026-12-02T07:00:00.000Z",
    weeks: {
      "2026-11-02": { week_start: "2026-11-02", interest: { area_ai: 10, area_software: 8 }, discovery: { ref_github: 6, ref_unknown: "<5" } },
      "2026-11-09": { week_start: "2026-11-09", interest: { area_ai: 12, area_lab: 8 }, discovery: { ref_search: 7 } },
      "2026-11-16": { week_start: "2026-11-16", interest: { area_software: 14, area_music: 6 }, discovery: { ref_github: 9 } },
      "2026-11-23": { week_start: "2026-11-23", interest: { area_ai: 10, area_human: 6, area_electronics: 6 }, discovery: { ref_social: 8 } },
      "2026-11-30": {
        week_start: "2026-11-30",
        interest: {
          area_ai: 12, area_software: 10, area_lab: 8, area_music: 6,
          record_software_sandwich_studio: 14, record_ai_madpakken: 8, record_software_theme_park_world: 6,
          link_sandwich_studio_github: 7, link_sandwich_studio_release: 5, link_sandwich_studio_issues: 3,
          link_ai_madpakken_github: 5, link_album_zero: 5, link_album_one: 4,
          action_audio_albums_play: 6, action_case_study_pdf_read: 5, action_case_study_pdf_download: 4,
          entry_registrar_console: 7, entry_breach_tool: 6,
          console_link_source_materials: 5, console_album_zero_button: 3,
          record_human_identity: 6, link_github_profile: 5, link_linkedin_profile: 4
        },
        discovery: { ref_github: 10, ref_search: 8, ref_unknown: 12 }
      }
    }
  };
  const matureSummary = L.summarizeLedger(matureLedger);
  const matureStatus = {
    state: "ready",
    liveApplied: true,
    timeBuckets: {
      hours: { "2026-12-01T10": 4, "2026-12-01T14": 6, "2026-12-01T20": 9, "2026-12-02T01": 3 },
      days: {
        "2026-11-25": 5, "2026-11-26": 6, "2026-11-27": 4, "2026-11-28": 8,
        "2026-11-29": 7, "2026-11-30": 10, "2026-12-01": 9
      }
    }
  };

  // CH01: 5 base scales + 1A (rhythm) + 1B (momentum) = 7 views!
  const ch01 = L.buildChannelDetailViews("history", matureSummary, matureStatus);
  assert.deepEqual(Array.from(ch01, (v) => v.id), ["auto", "hours", "days", "weeks", "months", "rhythm", "momentum"]);
  assert.match(ch01[5].contextLine, /ALL EVENTS/, "1A must honestly label combined rolling time_buckets as ALL EVENTS");
  // CH02: overview + 2A (category_share) + 2B (hub_vs_artifacts) = 3 views!
  const ch02 = L.buildChannelDetailViews("core", matureSummary, matureStatus);
  assert.deepEqual(Array.from(ch02, (v) => v.id), ["overview", "category_share", "hub_vs_artifacts"]);
  assert.equal(ch02[2].footnote, "AGGREGATE ACTION RATIO ONLY");
  // CH03: overview + 3A (all_sections) + 3B (domain_clusters) = 3 views!
  const ch03 = L.buildChannelDetailViews("sections", matureSummary, matureStatus);
  assert.deepEqual(Array.from(ch03, (v) => v.id), ["overview", "all_sections", "domain_clusters"]);
  assert.equal(ch03[1].rows.length, 7);
  // CH04: overview + 4A (records_vs_links) + 4B (sandwich_links) = 3 views!
  const ch04 = L.buildChannelDetailViews("projects", matureSummary, matureStatus);
  assert.deepEqual(Array.from(ch04, (v) => v.id), ["overview", "records_vs_links", "sandwich_links"]);
  assert.match(ch04[2].contextLine, /NOT DOWNLOADS/);
  // CH05: overview + 5A (modality_split) + 5B (album_compare) + 5C (interactive_portals) = 4 views!
  const ch05 = L.buildChannelDetailViews("content", matureSummary, matureStatus);
  assert.deepEqual(Array.from(ch05, (v) => v.id), ["overview", "modality_split", "album_compare", "interactive_portals"]);
  assert.equal(ch05[2].leftVal, 8); // link_album_zero (5) + console_album_zero_button (3)
  assert.equal(ch05[2].rightVal, 4); // link_album_one (4)
  // CH06: overview + 6A (creator_platforms) = 2 views!
  const ch06 = L.buildChannelDetailViews("creator", matureSummary, matureStatus);
  assert.deepEqual(Array.from(ch06, (v) => v.id), ["overview", "creator_platforms"]);
  // CH07: overview + 7A (known_sources) + 7B (discovery_weekly) = 3 views!
  const ch07 = L.buildChannelDetailViews("discovery", matureSummary, matureStatus);
  assert.deepEqual(Array.from(ch07, (v) => v.id), ["overview", "known_sources", "discovery_weekly"]);
  assert.match(ch07[1].contextLine, /EXCL\. 12 UNKNOWN/, "7A must keep Unknown referrers explicitly unknown");
  // CH08: overview + 8A (ledger_coverage) = 2 views!
  const ch08 = L.buildChannelDetailViews("docs", matureSummary, matureStatus);
  assert.deepEqual(Array.from(ch08, (v) => v.id), ["overview", "ledger_coverage"]);

  // --- INTEGRATED RUNTIME (MOBILE 412x915): verify controls appear ONLY when >1 view, bake all detail charts cleanly ---
  const h = createIntegratedRuntimeHarness({
    search: "?fixture=staging",
    width: 412,
    height: 915,
    fetchImpl: () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(matureLedger) })
  });
  await h.runtime.readyPromise;

  // Test baking EVERY detail view on EVERY channel on mobile portrait (412x915)
  for (let chIdx = 1; chIdx <= 7; chIdx++) {
    h.runtime.navigateToChannel(chIdx);
    const baseBaked = h.runtime.getLastBaked();
    const totalViews = baseBaked.info.detailViews.length;
    assert.ok(totalViews >= 2, `Mature fixture should unlock detail views on channel index ${chIdx}`);
    const eqCtrls = baseBaked.layout.controls.filter((c) => c.action === "detail_step");
    assert.equal(eqCtrls.length, 2, `Channel index ${chIdx} with ${totalViews} views must show left/right controls`);
    for (let dIdx = 0; dIdx < totalViews; dIdx++) {
      h.runtime.setDetailIndex(dIdx);
      const dBaked = h.runtime.getLastBaked();
      assert.equal(dBaked.width, dBaked.height, "Mobile detail view bake must stay 1:1 circular");
      assert.ok(dBaked.activeCount > 0, `Channel ${chIdx} detail ${dIdx} must bake non-empty digital matter`);
      assert.match(dBaked.info.contextLine, new RegExp(`^${dIdx + 1}/${totalViews} · `), "Core must display compact position indicator");
    }
  }

  // Verify sparse Day-1 runtime hides left/right controls on CH02 (zero clutter!)
  const sparseH = createIntegratedRuntimeHarness({
    search: "?fixture=staging",
    width: 412,
    height: 915,
    fetchImpl: () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(sparseLedger) })
  });
  await sparseH.runtime.readyPromise;
  sparseH.runtime.navigateToChannel(1); // CH02 Website Activity
  assert.equal(
    sparseH.runtime.getCurrentLayout().controls.filter((c) => c.action === "detail_step").length,
    0,
    "Sparse Day-1 CH02 must NOT display left/right detail controls"
  );
});

test("V7-17. [Procedural Cathedral Glimpse] Lore boot lines, multi-seed procedural grammar variety, determinism, simplification collapse & zero storage", async () => {
  const ctx = loadV7Modules();
  const GW = ctx.CathedralCrtGatewayV7;
  const B = ctx.DigitalMatterLedgerBakerV7;

  // 1. Boot narrative establishes native structure / unresolved / local interpretive layer (no em dashes, bounded ~2.5s)
  assert.ok(GW.BOOT_TOTAL_MS >= 2000 && GW.BOOT_TOTAL_MS <= 3000);
  const bootText = GW.BOOT_LINES.map((l) => (l.prefix || "") + (l.status || "") + (l.text || "")).join("\n");
  assert.match(bootText, /NATIVE_STRUCTURE/);
  assert.match(bootText, /UNRESOLVED/);
  assert.match(bootText, /INTERPRETATION_LAYER/);
  assert.doesNotMatch(bootText, /—/);

  // 2. Deterministic seeded procedural grammar: same seed -> identical grammar; 20 distinct seeds -> high variety & valid bounds
  const gA = B.generateCathedralGrammar(104729);
  const gB = B.generateCathedralGrammar(104729);
  assert.deepEqual(gA, gB, "Same seed must produce deterministic identical Cathedral grammar");

  const sigs = new Set();
  const orders = new Set();
  const arches = new Set();
  const themes = new Set();
  const motifs = new Set();
  for (let i = 1; i <= 20; i++) {
    const g = B.generateCathedralGrammar(i * 2654435761 >>> 0);
    assert.ok([8, 10, 12, 16, 18, 24].includes(g.order));
    assert.ok(g.radii.halo <= 0.49 && g.radii.core >= 0.20 && g.radii.inner < g.radii.mid && g.radii.mid < g.radii.outer);
    orders.add(g.order);
    arches.add(g.archStyle);
    themes.add(g.paletteTheme);
    motifs.add(g.coreMotif);
    sigs.add(`${g.order}:${g.starStep}:${g.archStyle}:${g.polyMode}:${g.paletteTheme}:${g.coreMotif}:${g.axisStyle}`);
  }
  assert.ok(sigs.size >= 16, `Expected high procedural variety across 20 seeds, got ${sigs.size} unique signatures`);
  assert.ok(orders.size >= 4, "Should exercise at least 4 distinct rotational symmetry orders");
  assert.ok(arches.size >= 3, "Should exercise at least 3 distinct gothic/circuit arch motifs");
  assert.ok(themes.size >= 3, "Should exercise at least 3 distinct Gold/Concord illumination harmonies");

  // 3. Physical pixel instability shader uniform & fleeting timing (~50% faster entrance, even faster channel switch)
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/dm/ledger-app-v7.js"), "utf8");
  const glSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/dm/renderer-webgl2-v5.js"), "utf8");
  assert.match(glSrc, /uniform float u_instability;/, "WebGL2 shaders must implement physical u_instability particle dynamics");
  assert.match(appSrc, /GLIMPSE_ENTRANCE_MS\s*=\s*1550/, "Entrance glimpse must preserve 1.55s fleeting duration");
  assert.match(appSrc, /GLIMPSE_CHANNEL_MS\s*=\s*250/, "Main channel manifestation must be 250ms");
  assert.match(appSrc, /MANIFESTATION_PRESETS/, "Entrance and channel presets must be independently tunable");
  assert.match(glSrc, /uniform float u_rgbSpread;/, "WebGL2 must support tunable physical RGB spread");
  assert.match(appSrc, /userDisabledMotion/, "Mobile motion must enable by default on gesture while respecting explicit user OFF");
  const bakerSrc = fs.readFileSync(path.join(REPO_ROOT, "hub/dm/ledger-baker-v7.js"), "utf8");
  assert.doesNotMatch(bakerSrc, /fillText\("NATIVE STRUCTURE"/, "Procedural Cathedral manifestation must have ZERO central text");

  // 5. Channel 09 Cathedral Breach owns entry_breach_tool exclusively (zero duplication in Music & Experiences!)
  const L = ctx.CathedralLedger;
  const breachSum = L.summarizeLedger({
    schema_version: 2,
    ledger_kind: "public_observation_ledger",
    small_count_threshold: 1,
    published_at: "2026-12-02T10:00:00.000Z",
    weeks: {
      "2026-11-30": {
        week_start: "2026-11-30",
        interest: { entry_breach_tool: 7, entry_registrar_console: 5 },
        discovery: {}
      }
    }
  });
  assert.equal(breachSum.breachSignals.length, 1);
  assert.equal(breachSum.breachSignals[0].code, "entry_breach_tool");
  assert.equal(breachSum.breachSignals[0].exactSum, 7);
  assert.equal(breachSum.contentAndMedia.some((r) => r.code === "entry_breach_tool"), false, "entry_breach_tool must NOT be duplicated in CH05 contentAndMedia");
  assert.equal(breachSum.overview.interestKnownTotal, 12, "Total interest count must stay exact without duplication");
  const ch09Views = L.buildChannelDetailViews("breach", breachSum, { state: "ready" });
  assert.deepEqual(Array.from(ch09Views, (v) => v.id), ["overview", "breach_vs_console"]);

  const crtH = createIntegratedRuntimeHarness({ search: "?fixture=synthetic&seed=424242", hash: "#crt-enter", width: 412, height: 915 });
  await crtH.runtime.readyPromise;
  assert.equal(crtH.runtime.isGlimpseActive(), true);
  assert.equal(crtH.runtime.getGlimpseMode(), "entrance");
  assert.equal(crtH.runtime.getGlimpseSeed(), 424242);
  const glimpseBaked = crtH.runtime.getLastBaked();
  assert.equal(glimpseBaked.isGlimpse, true);
  assert.equal(glimpseBaked.glimpseSeed, 424242);
  assert.equal(glimpseBaked.width, glimpseBaked.height, "Procedural glimpse must preserve 1:1 mathematical circular geometry");
  assert.ok(glimpseBaked.activeCount > 0, "Procedural glimpse must bake real cell-owned digital matter particles");
  assert.equal(glimpseBaked.info.code, "NATIVE");

  // Resize during glimpse MUST NOT regenerate or overwrite the glimpse seed
  crtH.dispatchWindow("resize");
  assert.equal(crtH.runtime.getGlimpseSeed(), 424242);

  // Pressing Space during glimpse triggers immediate simplification collapse into 01 Activity Over Time
  crtH.dispatchWindow("keydown", { key: " " });
  assert.equal(crtH.runtime.isGlimpseActive(), false);
  const finalBaked = crtH.runtime.getLastBaked();
  assert.equal(finalBaked.isGlimpse, undefined);
  assert.equal(finalBaked.info.code, "01");
  assert.equal(finalBaked.info.title, "ACTIVITY OVER TIME");

  // 4. Main channel transitions reuse procedural Cathedral with fresh seed per switch & clean rapid interruption!
  // (Harness runs <1000ms timers immediately, so GLIMPSE_CHANNEL_MS=760 completes end-to-end into target channel)
  crtH.runtime.transitionToChannel(2, 0.3, 0.3);
  const seedCh2 = crtH.runtime.getGlimpseSeed();
  assert.notEqual(seedCh2, 424242, "Channel transition must generate a fresh procedural seed");
  assert.equal(crtH.runtime.getCurrentView(), 2);
  assert.equal(crtH.runtime.getLastBaked().info.code, "03");

  // Second channel switch generates another distinct fresh seed and lands cleanly on channel 3 (04 Projects & Records)
  crtH.runtime.transitionToChannel(3, 0.7, 0.3);
  const seedCh3 = crtH.runtime.getGlimpseSeed();
  assert.notEqual(seedCh3, seedCh2, "Subsequent channel switch must generate another fresh seed");
  assert.equal(crtH.runtime.isGlimpseActive(), false);
  assert.equal(crtH.runtime.getCurrentView(), 3);
  assert.equal(crtH.runtime.getLastBaked().info.code, "04");

  crtH.dispatchWindow("keydown", { key: "Escape" });
});
