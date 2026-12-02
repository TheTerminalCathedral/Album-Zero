import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  InMemoryPropertiesCollector,
  validateObservationBody,
  computeRetentionCutoffUtc,
  MAX_PROPERTY_BYTES
} from "../observation-collector/collector-core.mjs";
import {
  ALLOWED_METRICS_LIST,
  createEmptyLedger,
  applyBatchesToLedger,
  applySmallCountPrivacy,
  postCollectorJson
} from "../observation-collector/publish-ledger.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const ANALYTICS_SRC = fs.readFileSync(path.join(REPO_ROOT, "analytics.js"), "utf8");
const COLLECTOR_GS_SRC = fs.readFileSync(path.join(REPO_ROOT, "observation-collector", "Code.gs"), "utf8");
const INDEX_HTML_SRC = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8");
const RECORDS_INDEX_SRC = fs.readFileSync(path.join(REPO_ROOT, "records", "index.html"), "utf8");
const PRIVACY_HTML_SRC = fs.readFileSync(path.join(REPO_ROOT, "privacy", "index.html"), "utf8");
const PANEL_JS_SRC = fs.readFileSync(path.join(REPO_ROOT, "hub", "observation-panel.js"), "utf8");
const LEDGER_JS_SRC = fs.readFileSync(path.join(REPO_ROOT, "hub", "ledger.js"), "utf8");
const SYNTHETIC_LEDGER = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "records", "observation-ledger", "synthetic-ledger-v2.json"), "utf8")
);

function loadAnalyticsSandbox(options = {}) {
  const store = new Map(Object.entries(options.initialStorage || {}));
  const storageBlocked = Boolean(options.storageBlocked);
  const fetchCalls = [];
  const listeners = new Map();

  const localStorage = {
    getItem(k) {
      if (storageBlocked) throw new Error("Storage disabled");
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      if (storageBlocked) throw new Error("Storage disabled");
      store.set(k, String(v));
    },
    removeItem(k) {
      if (storageBlocked) throw new Error("Storage disabled");
      store.delete(k);
    },
    clear() {
      throw new Error("localStorage.clear() must never be called!");
    }
  };

  const urlObj = new URL(options.href || "https://terminalcathedral.com/");
  const windowObj = {
    TERMINAL_CATHEDRAL_ANALYTICS_CONFIG: options.config || undefined,
    localStorage,
    location: {
      href: urlObj.href,
      protocol: urlObj.protocol,
      host: urlObj.host,
      hostname: urlObj.hostname,
      pathname: urlObj.pathname,
      search: urlObj.search
    },
    history: {
      state: null,
      replaceState(_s, _t, nextHref) {
        const next = new URL(nextHref, urlObj.href);
        windowObj.location.href = next.href;
        windowObj.location.search = next.search;
      }
    },
    navigator: { webdriver: Boolean(options.webdriver) },
    fetch(url, init) {
      fetchCalls.push({ url, init });
      if (options.fetchReject) return Promise.reject(new Error("Network offline"));
      return Promise.resolve({ ok: false, status: 0, type: "opaque" });
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    }
  };

  const context = vm.createContext({
    window: windowObj,
    document: { referrer: options.referrer ?? "" },
    URL,
    Object,
    String,
    Boolean,
    Array
  });

  vm.runInContext(ANALYTICS_SRC, context);
  return {
    api: windowObj.TerminalCathedralAnalytics,
    store,
    fetchCalls,
    windowObj,
    dispatch(type, event) {
      for (const fn of listeners.get(type) || []) fn(event || {});
    }
  };
}

function loadLedgerSandbox() {
  const ctx = vm.createContext({
    globalThis: {},
    Date,
    Object,
    String,
    Array,
    Math,
    isNaN,
    isFinite
  });
  ctx.globalThis = ctx;
  vm.runInContext(LEDGER_JS_SRC, ctx);
  return ctx.CathedralLedger;
}

/**
 * Direct VM harness for the ACTUAL `observation-collector/Code.gs` source file.
 * Simulates Apps Script globals with injectable failure hooks.
 */
function loadActualCodeGsHarness(options = {}) {
  const propsMap = new Map(Object.entries(options.initialProps || {}));
  const cacheMap = new Map();
  let currentNowMs = Date.parse(options.nowIso || "2026-11-30T00:15:00Z");
  let uuidSeq = 0;
  const hooks = {
    lockBusy: false,
    cacheThrow: false,
    onSetProperty: null,
    onDeleteProperty: null
  };

  class MockDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(currentNowMs);
      else super(...args);
    }
    static now() {
      return currentNowMs;
    }
  }

  const scriptProps = {
    getProperty(k) {
      return propsMap.has(k) ? propsMap.get(k) : null;
    },
    getProperties() {
      return Object.fromEntries(propsMap.entries());
    },
    setProperty(k, v) {
      if (hooks.onSetProperty) hooks.onSetProperty(k, v, propsMap);
      propsMap.set(k, String(v));
    },
    deleteProperty(k) {
      if (hooks.onDeleteProperty) hooks.onDeleteProperty(k, propsMap);
      propsMap.delete(k);
    }
  };

  const scriptCache = {
    get(k) {
      if (hooks.cacheThrow) throw new Error("CacheService unavailable");
      return cacheMap.has(k) ? cacheMap.get(k) : null;
    },
    put(k, v) {
      if (hooks.cacheThrow) throw new Error("CacheService unavailable");
      cacheMap.set(k, String(v));
    }
  };

  const context = vm.createContext({
    Date: MockDate,
    JSON,
    Object,
    Array,
    String,
    Number,
    Math,
    parseInt,
    isFinite,
    PropertiesService: { getScriptProperties: () => scriptProps },
    CacheService: { getScriptCache: () => scriptCache },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => !hooks.lockBusy,
        releaseLock: () => {}
      })
    },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (txt) => ({
        _txt: txt,
        setMimeType() {
          return this;
        },
        getContent() {
          return this._txt;
        }
      })
    },
    Utilities: {
      formatDate(d, _tz, fmt) {
        const dt = d instanceof Date ? d : new MockDate();
        const pad = (n) => String(n).padStart(2, "0");
        const y = dt.getUTCFullYear();
        const m = pad(dt.getUTCMonth() + 1);
        const day = pad(dt.getUTCDate());
        if (fmt === "yyyy-MM-dd") return `${y}-${m}-${day}`;
        return dt.toISOString();
      },
      getUuid() {
        uuidSeq += 1;
        return `00000000-0000-4000-8000-${String(uuidSeq).padStart(12, "0")}`;
      }
    }
  });

  vm.runInContext(COLLECTOR_GS_SRC, context);

  return {
    propsMap,
    cacheMap,
    hooks,
    setNow(iso) {
      currentNowMs = Date.parse(iso);
    },
    doGet() {
      return JSON.parse(context.doGet().getContent());
    },
    doPost(body) {
      const contents = typeof body === "string" ? body : JSON.stringify(body);
      return JSON.parse(context.doPost({ postData: { contents } }).getContent());
    }
  };
}

// ============================================================================
// PART A: ACTUAL analytics.js TESTS
// ============================================================================

test("1. [Actual analytics.js] Production collector URL is configured and sends zero requests before explicit consent", () => {
  assert.match(ANALYTICS_SRC, /var AGGREGATE_COLLECTOR_URL = "https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec";/);
  const { api, fetchCalls, store } = loadAnalyticsSandbox();
  assert.equal(api.isAvailable(), true);
  assert.equal(api.isCollectorConfigured(), true);
  assert.equal(api.getConsent(), null);
  assert.equal(api.trackMetric("area_software"), false);
  assert.equal(fetchCalls.length, 0);
  assert.equal(store.size, 0);
});

test("2. [Static + Actual] 54-metric allowlist matches 1-to-1 across analytics.js, Code.gs, publish-ledger.mjs, and hub/ledger.js", () => {
  const { api } = loadAnalyticsSandbox();
  const ledgerApi = loadLedgerSandbox();

  const clientMetrics = new Set(api.allowedMetrics);
  const pubMetrics = new Set(ALLOWED_METRICS_LIST);
  const uiMetrics = new Set(ledgerApi.METRIC_CATALOG.map((m) => m.code));
  const gsBlockMatch = COLLECTOR_GS_SRC.match(/var ALLOWED_METRICS_LIST = \[([\s\S]*?)\];/);
  assert.ok(gsBlockMatch);
  const gsMetrics = new Set([...gsBlockMatch[1].matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]));

  assert.equal(api.interestMetrics.length, 49);
  assert.equal(api.referralMetrics.length, 5);
  assert.equal(clientMetrics.size, 54);
  assert.equal(gsMetrics.size, 54);
  assert.equal(pubMetrics.size, 54);
  assert.equal(uiMetrics.size, 54);

  for (const m of clientMetrics) {
    assert.ok(gsMetrics.has(m), `Missing in Code.gs: ${m}`);
    assert.ok(pubMetrics.has(m), `Missing in publish-ledger.mjs: ${m}`);
    assert.ok(uiMetrics.has(m), `Missing in hub/ledger.js: ${m}`);
  }
});

test("3. [Actual analytics.js] Consent uses unified tc_observation_v4; legacy v1/v2/v3 keys cannot enable v4", () => {
  for (const legacyKey of ["tc_observation", "tc_observation_v2", "tc_observation_v3"]) {
    const legacyGranted = loadAnalyticsSandbox({
      initialStorage: { [legacyKey]: "granted" },
      config: { collectorUrl: "https://collector.example.test/collect" }
    });
    assert.equal(legacyGranted.api.consentKey, "tc_observation_v4");
    assert.equal(legacyGranted.api.getConsent(), null);
    assert.equal(legacyGranted.api.trackMetric("area_software"), false);
    assert.equal(legacyGranted.fetchCalls.length, 0);
  }
});

test("4. [Actual analytics.js] No automatic pageview, arrival, JS error, dialogue-progress, routing-error, Lab Ledger, or time-on-site metrics", () => {
  const { api, fetchCalls, dispatch } = loadAnalyticsSandbox({
    initialStorage: { tc_observation_v4: "granted" },
    referrer: "https://github.com/TheTerminalCathedral/sandwich-studio",
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.equal(fetchCalls.length, 0);
  assert.equal(typeof api.getVisibleTimeMs, "undefined");
  assert.equal(api.trackEvent("landing_page_view"), false);
  assert.equal(api.trackEvent("engaged_10_seconds"), false);
  assert.equal(api.trackEvent("session_end", { total_time_ms: 45000 }), false);
  assert.equal(api.trackEvent("js_error"), false);
  assert.equal(api.trackEvent("terminal_node_view", { node_id: "start" }), false);
  assert.equal(api.trackMetric("page_home"), false);
  assert.equal(api.trackEvent("hub_destination_select", { option_kind: "record_expand", destination: "lab/observation-ledger" }), false);
  dispatch("error", new Error("Simulated script error"));
  assert.equal(fetchCalls.length, 0);
});

test("5. [Actual analytics.js] Accept, reject, withdrawal, cross-tab sync, bfcache, and game-save protection", () => {
  const { api, fetchCalls, store, dispatch } = loadAnalyticsSandbox({
    initialStorage: {
      tc_archive_probe_save_v1: '{"version":1}',
      tc_daj_breach_settings_v1: '{"audio":true}',
      tc_archive_probe_muted_v1: "0"
    },
    referrer: "https://github.com/TheTerminalCathedral/sandwich-studio",
    config: { collectorUrl: "https://collector.example.test/collect" }
  });

  assert.equal(api.setConsent(true), true);
  assert.equal(store.get("tc_observation_v4"), "granted");
  assert.equal(fetchCalls.length, 0);
  assert.equal(store.get("tc_archive_probe_save_v1"), '{"version":1}');

  assert.equal(api.trackMetric("record_software_sandwich_studio"), true);
  assert.equal(fetchCalls.length, 2);
  assert.deepEqual(fetchCalls.map((c) => JSON.parse(c.init.body)), [
    { v: 2, m: "record_software_sandwich_studio" },
    { v: 2, m: "ref_github" }
  ]);
  for (const call of fetchCalls) {
    assert.equal(call.init.mode, "no-cors");
    assert.equal(call.init.credentials, "omit");
    assert.equal(call.init.referrerPolicy, "no-referrer");
  }

  store.set("tc_observation_v4", "denied");
  dispatch("storage", { key: "tc_observation_v4" });
  assert.equal(api.getConsent(), "denied");
  assert.equal(api.trackMetric("area_ai"), false);

  store.set("tc_observation_v4", "granted");
  dispatch("pageshow", { persisted: true });
  assert.equal(api.getConsent(), "granted");
});

test("6. [Actual analytics.js] Storage unavailable, excluded paths, referrer classification, origin guard, and no event log", () => {
  const blocked = loadAnalyticsSandbox({
    storageBlocked: true,
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.equal(blocked.api.getConsent(), null);
  assert.equal(blocked.api.trackMetric("area_software"), false);
  assert.equal(blocked.api.setConsent(true), false);
  assert.equal(blocked.api.trackMetric("area_software"), true);
  assert.equal(typeof blocked.api.getEventLog, "undefined");
  assert.doesNotMatch(ANALYTICS_SRC, /\bsentLog\b/);

  for (const href of ["https://terminalcathedral.com/archive-probe/", "https://terminalcathedral.com/privacy/"]) {
    const ex = loadAnalyticsSandbox({
      href,
      initialStorage: { tc_observation_v4: "granted" },
      config: { collectorUrl: "https://collector.example.test/collect" }
    });
    assert.equal(ex.api.trackMetric("entry_breach_tool"), false);
    assert.equal(ex.fetchCalls.length, 0);
  }

  assert.equal(blocked.api.classifyReferrer(""), "ref_unknown");
  assert.equal(blocked.api.classifyReferrer("not-a-valid-url"), "ref_unknown");
  assert.equal(blocked.api.classifyReferrer("https://www.google.dk/search?q=sensitive"), "ref_search");
  assert.equal(blocked.api.classifyReferrer("https://github.com/TheTerminalCathedral/sandwich-studio"), "ref_github");

  const local = loadAnalyticsSandbox({
    href: "http://127.0.0.1:8765/",
    config: { collectorUrl: "https://script.google.com/macros/s/FAKE_TEST_ID/exec" }
  });
  assert.equal(local.api.isAvailable(), false);
});

// ============================================================================
// PART B: ACTUAL Code.gs REGRESSION TESTS (Simulated Apps Script platform APIs)
// ============================================================================

test("7. [Actual Code.gs + Simulated Platform] BLOCKER 2 REGRESSION: prototype keys rejected cleanly without modifying buffer", () => {
  const secret = "gs_proto_secret";
  const gs = loadActualCodeGsHarness({
    initialProps: { EXPORT_SECRET: secret },
    nowIso: "2026-11-24T10:00:00Z"
  });

  const maliciousKeys = ["constructor", "toString", "hasOwnProperty", "__proto__", "valueOf", "isPrototypeOf"];
  for (const bad of maliciousKeys) {
    const res = gs.doPost({ v: 2, m: bad });
    assert.deepEqual(res, { ok: false, error: "unknown_metric" }, `Expected unknown_metric for ${bad}`);
  }
  // PropertiesService must contain ONLY EXPORT_SECRET (zero buffer created or poisoned!)
  assert.deepEqual([...gs.propsMap.keys()], ["EXPORT_SECRET"]);

  // Valid metric still works and exports cleanly afterward
  assert.deepEqual(gs.doPost({ v: 2, m: "area_software" }), { ok: true });
  gs.setNow("2026-11-30T00:15:00Z");
  const exp = gs.doPost({ v: 2, op: "freeze_and_export", secret });
  assert.equal(exp.ok, true);
  assert.equal(exp.batches.length, 1);
  assert.deepEqual(exp.batches[0].counts, { area_software: 1 });
});

test("8. [Actual Code.gs + applyBatchesToLedger] BLOCKER 1 REGRESSION: 7-day x 54-metric x 6/day partial-freeze yields exact 42 with zero loss", () => {
  const secret = "gs_partial_freeze_secret";
  const gs = loadActualCodeGsHarness({
    initialProps: {
      EXPORT_SECRET: secret,
      // Also include an earlier completed week so we can trigger a storage failure on the 2nd frozen batch!
      "wbuf_2026-11-16": JSON.stringify({ area_software: 10 })
    },
    nowIso: "2026-11-23T10:00:00Z"
  });

  // Reproduce COULD's exact scenario: 7 completed UTC days Nov 23-29, 2026, all 54 metrics x 6/day = 42/metric
  const days = [
    "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26",
    "2026-11-27", "2026-11-28", "2026-11-29"
  ];
  for (let d = 0; d < days.length; d++) {
    // Advance hour per day so CacheService 600/min rate limit is not hit during seeding
    gs.setNow(`${days[d]}T10:00:00Z`);
    for (const metric of ALLOWED_METRICS_LIST) {
      for (let i = 0; i < 6; i++) {
        const res = gs.doPost({ v: 2, m: metric });
        assert.equal(res.ok, true, `Failed seeding ${metric} on ${days[d]}: ${res.error}`);
      }
    }
  }

  // Verify all 7 days aggregated into ONE indivisible wbuf_2026-11-23 well under 8 KB
  assert.equal(gs.propsMap.has("wbuf_2026-11-23"), true);
  assert.ok(Buffer.byteLength(gs.propsMap.get("wbuf_2026-11-23"), "utf8") < MAX_PROPERTY_BYTES);

  // Simulate storage write failure on the 2nd frozen batch (2026-11-23) while 1st (2026-11-16) succeeds
  gs.setNow("2026-11-30T00:15:00Z");
  let batchWrites = 0;
  gs.hooks.onSetProperty = (k) => {
    if (k.startsWith("batch_")) {
      batchWrites += 1;
      if (batchWrites === 2) throw new Error("Simulated storage quota failure on 2nd frozen batch");
    }
  };

  const exp1 = gs.doPost({ v: 2, op: "freeze_and_export", secret });
  assert.equal(exp1.ok, true);
  assert.equal(exp1.partial, true);
  assert.equal(exp1.batches.length, 1);
  assert.equal(exp1.batches[0].week_start, "2026-11-16"); // 100% complete week 1 ONLY
  assert.equal(gs.propsMap.has("wbuf_2026-11-23"), true); // Week 2 intact, zero partial snapshot!

  // Publish & acknowledge week 1
  let ledger = createEmptyLedger();
  const pub1 = applyBatchesToLedger(ledger, exp1.batches, new Date("2026-11-30T00:15:00Z"));
  ledger = pub1.ledger;
  assert.equal(ledger.weeks["2026-11-16"].interest.area_software, 10);
  assert.equal(ledger.weeks["2026-11-23"], undefined); // NO partial-week public snapshot!
  for (const bid of pub1.ackableBatches) {
    assert.equal(gs.doPost({ v: 2, op: "ack_batch", secret, batch_id: bid }).ok, true);
  }

  // Clear simulated storage failure and retry export later
  gs.hooks.onSetProperty = null;
  gs.setNow("2026-11-30T01:00:00Z");
  const exp2 = gs.doPost({ v: 2, op: "freeze_and_export", secret });
  assert.equal(exp2.ok, true);
  assert.equal(exp2.batches.length, 1);
  assert.equal(exp2.batches[0].week_start, "2026-11-23");
  assert.equal(exp2.batches[0].complete_week, true);

  const pub2 = applyBatchesToLedger(ledger, exp2.batches, new Date("2026-11-30T01:00:00Z"));
  ledger = pub2.ledger;

  // MECHANICAL PROOF: Expected count = 42, Actual final published count = 42 for ALL 54 metrics!
  assert.equal(ledger.weeks["2026-11-23"].interest.area_software, 42);
  for (const metric of ALLOWED_METRICS_LIST) {
    const bucket = metric.startsWith("ref_")
      ? ledger.weeks["2026-11-23"].discovery
      : ledger.weeks["2026-11-23"].interest;
    assert.equal(bucket[metric], 42, `Metric ${metric} expected 42, got ${bucket[metric]}`);
  }
  // Acknowledge week 2 and verify clean retry yields zero duplicates
  for (const bid of pub2.ackableBatches) {
    assert.equal(gs.doPost({ v: 2, op: "ack_batch", secret, batch_id: bid }).cleared, true);
  }
  const exp3 = gs.doPost({ v: 2, op: "freeze_and_export", secret });
  assert.equal(exp3.batches.length, 0);
});

test("9. [Actual Code.gs + Simulated Platform] Completed-week boundary, crash-between-write-and-delete recovery, lock/cache faults", () => {
  const secret = "gs_boundary_secret";
  const gs = loadActualCodeGsHarness({
    initialProps: { EXPORT_SECRET: secret },
    nowIso: "2026-11-24T10:00:00Z"
  });

  assert.deepEqual(gs.doGet(), { ok: true, status: "collector_active", schemaVersion: 2 });

  // Seed week 2026-11-23 (completed) and week 2026-11-30 (in-progress)
  assert.equal(gs.doPost({ v: 2, m: "area_software" }).ok, true);
  gs.setNow("2026-12-01T10:00:00Z"); // Tue of week 2026-11-30
  assert.equal(gs.doPost({ v: 2, m: "area_ai" }).ok, true);

  // Lock contention & cache outage degrade safely
  gs.hooks.lockBusy = true;
  assert.deepEqual(gs.doPost({ v: 2, m: "area_ai" }), { ok: false, error: "busy" });
  gs.hooks.lockBusy = false;
  gs.hooks.cacheThrow = true;
  assert.deepEqual(gs.doPost({ v: 2, m: "area_ai" }), { ok: true });
  gs.hooks.cacheThrow = false;

  // Crash right after batch_* write and BEFORE wbuf_2026-11-23 deletion on mid-week Wednesday run
  gs.setNow("2026-12-02T12:00:00Z");
  gs.hooks.onDeleteProperty = () => {
    throw new Error("Simulated timeout before wbuf delete");
  };
  assert.throws(() => gs.doPost({ v: 2, op: "freeze_and_export", secret }), /timeout before wbuf delete/);
  assert.equal(gs.propsMap.has("wbuf_2026-11-23"), true); // leftover!
  assert.equal(gs.propsMap.has("wbuf_2026-11-30"), true); // current week untouched!

  // Recovery run deletes leftover wbuf_2026-11-23 without creating a duplicate batch, and keeps wbuf_2026-11-30
  gs.hooks.onDeleteProperty = null;
  const retry = gs.doPost({ v: 2, op: "freeze_and_export", secret });
  assert.equal(retry.ok, true);
  assert.equal(retry.batches.length, 1);
  assert.equal(retry.batches[0].week_start, "2026-11-23");
  assert.match(retry.batches[0].batch_id, /^b_[a-f0-9]{32}$/); // opaque batch_id!
  assert.equal(gs.propsMap.has("wbuf_2026-11-23"), false);
  assert.equal(gs.propsMap.has("wbuf_2026-11-30"), true);
});

// ============================================================================
// PART C: ACTUAL publish-ledger.mjs ATOMICITY, PRIVACY & METADATA TESTS
// ============================================================================

test("10. [Actual publish-ledger.mjs] Subtraction-proof totals & opaque applied_batches metadata (week_start only, zero max_date)", () => {
  const batch = {
    schemaVersion: 2,
    batch_id: "b_00000000000000000000000000000001",
    week_start: "2026-11-23",
    complete_week: true,
    counts: { area_software: 12, link_linkedin_profile: 3, link_github_profile: 1, ref_github: 6, ref_unknown: 2 }
  };
  // Option A default (smallCountThreshold: 1): exact aggregate counts across all 54 metrics
  const exactRes = applyBatchesToLedger(createEmptyLedger(), [batch], new Date("2026-11-30T00:15:00Z"));
  const exactWk = exactRes.ledger.weeks["2026-11-23"];
  assert.equal(exactWk.interest.area_software, 12);
  assert.equal(exactWk.interest.link_linkedin_profile, 3);
  assert.equal(exactWk.interest.link_github_profile, 1);
  assert.equal(exactWk.interest_known_total, 16);
  assert.equal(exactWk.interest_suppressed_metrics, 0);
  assert.equal(exactWk.discovery_known_total, 8);
  assert.equal(exactWk.discovery_suppressed_metrics, 0);

  // Historical threshold=5 suppression mode remains subtraction-proof and never reconstructs old "<5" rows
  const res = applyBatchesToLedger(createEmptyLedger({ smallCountThreshold: 5 }), [batch], new Date("2026-11-30T00:15:00Z"), { smallCountThreshold: 5 });
  const wk = res.ledger.weeks["2026-11-23"];

  assert.equal(wk.interest.area_software, 12);
  assert.equal(wk.interest.link_linkedin_profile, "<5");
  assert.equal(wk.interest.link_github_profile, "<5");
  assert.equal(wk.interest_known_total, 12);
  assert.equal(wk.interest_suppressed_metrics, 2);
  assert.equal(wk.discovery_known_total, 6);
  assert.equal(wk.discovery_suppressed_metrics, 1);
  assert.equal(wk.interest_total, undefined);
  assert.equal(wk.discovery_total, undefined);

  // applied_batches stores ONLY Monday week_start (zero day-level max_date metadata)
  assert.equal(res.ledger.applied_batches[batch.batch_id], "2026-11-23");
});

test("11. [Actual publish-ledger.mjs] Atomic batch validation: rejects legacy/mixed/incomplete batches and NEVER silently acks immutable collisions", () => {
  const nowMon = new Date("2026-11-30T00:15:00Z");

  // 1. Legacy mixed daily batch (completed day + current-week day) rejected atomically before any mutation
  const mixedLegacyBatch = {
    schemaVersion: 2,
    batch_id: "b_00000000000000000000000000000002",
    week_start: "2026-11-23",
    complete_week: true,
    days: { "2026-11-23": { area_software: 10 }, "2026-11-30": { area_software: 5 } },
    counts: { area_software: 15 }
  };
  assert.throws(() => applyBatchesToLedger(createEmptyLedger(), [mixedLegacyBatch], nowMon), /legacy_daily_batch_unsupported/);

  // 2. Incomplete week batch (complete_week !== true) rejected atomically
  const incompleteBatch = {
    schemaVersion: 2,
    batch_id: "b_00000000000000000000000000000003",
    week_start: "2026-11-23",
    complete_week: false,
    counts: { area_software: 10 }
  };
  assert.throws(() => applyBatchesToLedger(createEmptyLedger(), [incompleteBatch], nowMon), /incomplete_week_batch/);

  // 3. In-progress current-week batch rejected (NOT applied, NOT in ackableBatches!)
  const currentWkBatch = {
    schemaVersion: 2,
    batch_id: "b_00000000000000000000000000000004",
    week_start: "2026-11-30",
    complete_week: true,
    counts: { area_software: 10 }
  };
  const ineligRes = applyBatchesToLedger(createEmptyLedger(), [currentWkBatch], nowMon);
  assert.deepEqual(ineligRes.rejectedIneligibleBatches, [currentWkBatch.batch_id]);
  assert.deepEqual(ineligRes.ackableBatches, []);
  assert.equal(Object.keys(ineligRes.ledger.weeks).length, 0);

  // 4. Publish valid completed week 2026-11-23
  const w48 = {
    schemaVersion: 2,
    batch_id: "b_00000000000000000000000000000005",
    week_start: "2026-11-23",
    complete_week: true,
    counts: { area_software: 8, area_ai: 2 }
  };
  const pub1 = applyBatchesToLedger(createEmptyLedger(), [w48], nowMon);
  assert.deepEqual(pub1.ackableBatches, [w48.batch_id]);

  // 5. Unexpected unapplied late batch targeting immutable week 2026-11-23:
  // MUST NOT mutate week AND MUST NOT be included in ackableBatches!
  const unexpectedLate = {
    schemaVersion: 2,
    batch_id: "b_00000000000000000000000000000006",
    week_start: "2026-11-23",
    complete_week: true,
    counts: { area_software: 12 }
  };
  const pub2 = applyBatchesToLedger(pub1.ledger, [unexpectedLate], new Date("2026-12-01T00:15:00Z"));
  assert.deepEqual(pub2.rejectedImmutableBatches, [unexpectedLate.batch_id]);
  assert.deepEqual(pub2.ackableBatches, []); // NEVER silently acknowledge unpublished observations!
  assert.equal(pub2.ledger.weeks["2026-11-23"].interest.area_software, 8);

  // 6. Repeated no-data run within 6 days -> changed: false; after 6 days -> heartbeat changed: true
  assert.equal(applyBatchesToLedger(pub2.ledger, [], new Date("2026-12-02T00:15:00Z")).changed, false);
  const heartbeat = applyBatchesToLedger(pub2.ledger, [], new Date("2026-12-07T00:15:00Z"));
  assert.equal(heartbeat.changed, true);

  // 7. Expired batch (>24 months old) is ackable without polluting weeks or applied_batches
  const expiredBatch = {
    schemaVersion: 2,
    batch_id: "b_00000000000000000000000000000007",
    week_start: "2024-11-18",
    complete_week: true,
    counts: { area_software: 10 }
  };
  const expRes = applyBatchesToLedger(heartbeat.ledger, [expiredBatch], new Date("2026-12-07T00:15:00Z"));
  assert.deepEqual(expRes.expiredBatches, [expiredBatch.batch_id]);
  assert.deepEqual(expRes.ackableBatches, [expiredBatch.batch_id]);
  assert.equal(expRes.ledger.weeks["2024-11-18"], undefined);
});

test("12. [Actual publish-ledger.mjs] postCollectorJson rejects HTTP errors, HTML 200 pages, and app-level ok:false without leaking secrets", async () => {
  const secret = "TOP_SECRET_VALUE_999";
  const url = "https://script.google.com/macros/s/SECRET_DEPLOY/exec";

  await assert.rejects(
    () => postCollectorJson(async () => ({ ok: false, status: 500, text: async () => "err" }), url, { secret }),
    (err) => err.message.includes("status 500") && !err.message.includes(secret) && !err.message.includes(url)
  );
  await assert.rejects(
    () => postCollectorJson(async () => ({ ok: true, status: 200, text: async () => "<html>Sign in</html>" }), url, { secret }),
    (err) => err.message.includes("non-JSON") && !err.message.includes(secret)
  );
  await assert.rejects(
    () => postCollectorJson(async () => ({ ok: true, status: 200, text: async () => '{"ok":false,"error":"unauthorized"}' }), url, { secret }),
    (err) => err.message.includes("unauthorized") && !err.message.includes(secret)
  );
});

// ============================================================================
// PART D: NODE MIRROR TESTS (collector-core.mjs)
// ============================================================================

test("13. [Node mirror] Prototype safety, storage_full ceiling, and multi-week indivisible export", async () => {
  const secret = "mirror_secret_0123456789";
  const allowed = new Set(ALLOWED_METRICS_LIST);
  assert.equal(validateObservationBody('{"v":2,"m":"constructor"}', allowed).reason, "unknown_metric");
  assert.equal(validateObservationBody('{"v":2,"m":"__proto__"}', allowed).reason, "unknown_metric");
  assert.equal(computeRetentionCutoffUtc(new Date("2028-02-29T03:00:00Z"), 24), "2026-02-28");
  assert.equal(applySmallCountPrivacy(4, 5), "<5");
  assert.equal(applySmallCountPrivacy(5, 5), 5);

  const tiny = new InMemoryPropertiesCollector(allowed, { exportSecret: secret, maxIngestStoreBytes: 60 });
  assert.equal((await tiny.handlePost('{"v":2,"m":"area_software"}', new Date("2026-11-16T12:00:00Z"))).ok, true);
  assert.equal((await tiny.handlePost('{"v":2,"m":"area_ai"}', new Date("2026-11-23T12:00:00Z"))).error, "storage_full");
});

// ============================================================================
// PART E: ACTUAL hub/ledger.js FIXTURE ISOLATION & NAVIGATION CHECKS
// ============================================================================

test("14. [Actual hub/ledger.js] Fixture modes restricted to local hosts; production refuses synthetic data", () => {
  const ledgerApi = loadLedgerSandbox();
  const prodUrl = "https://raw.githubusercontent.com/TheTerminalCathedral/observation-ledger/main/ledger-v2.json";

  // Production host MUST ignore ?fixture=synthetic and ?fixture=empty
  assert.equal(ledgerApi.resolveLedgerUrl("?fixture=synthetic", prodUrl, "terminalcathedral.com"), prodUrl);
  assert.equal(ledgerApi.resolveLedgerUrl("?fixture=empty", prodUrl, "terminalcathedral.com"), prodUrl);
  assert.equal(ledgerApi.isLocalPreviewHost("terminalcathedral.com"), false);

  // Local preview hosts allow explicit fixtures
  assert.equal(ledgerApi.isLocalPreviewHost("127.0.0.1"), true);
  assert.equal(ledgerApi.isLocalPreviewHost("localhost"), true);
  assert.equal(ledgerApi.resolveLedgerUrl("?fixture=synthetic", prodUrl, "127.0.0.1"), "./synthetic-ledger-v2.json");
  assert.equal(ledgerApi.resolveLedgerUrl("?fixture=empty", prodUrl, "localhost"), "__empty_fixture__");

  // Production refuses to display synthetic JSON even if fetched
  const prodSynthetic = ledgerApi.evaluateLedgerStatus(
    SYNTHETIC_LEDGER,
    new Date("2026-12-01T12:00:00Z"),
    null,
    { allowSynthetic: false }
  );
  assert.equal(prodSynthetic.state, "unavailable");

  // Local preview allows synthetic JSON and marks synthetic: true
  const localSynthetic = ledgerApi.evaluateLedgerStatus(
    SYNTHETIC_LEDGER,
    new Date("2026-12-01T12:00:00Z"),
    null,
    { allowSynthetic: true }
  );
  assert.equal(localSynthetic.state, "ready");
  assert.equal(localSynthetic.synthetic, true);

  const summary = ledgerApi.summarizeLedger(SYNTHETIC_LEDGER);
  assert.equal(summary.overview.weeksPublished, 6);
  assert.equal(summary.overview.interestKnownTotal, 374);
  assert.equal(summary.overview.interestSuppressedCells, 9);
  assert.equal(summary.overview.discoveryKnownTotal, 104);
  assert.equal(summary.overview.discoverySuppressedCells, 9);
});

test("15. [Static] All 5 HUMAN-approved navigation entry points exist, carry zero tracking metrics, and never implicitly grant consent", () => {
  assert.match(PANEL_JS_SRC, /records\/observation-ledger\//);
  assert.match(PANEL_JS_SRC, /<a class="observation-privacy" href="' \+ ledgerHref \+ '">PUBLIC LEDGER<\/a>/);
  assert.doesNotMatch(PANEL_JS_SRC, /PUBLIC LEDGER.*data-observation|data-observation.*PUBLIC LEDGER/);
  assert.match(INDEX_HTML_SRC, /<footer class="hub-footer">[\s\S]*href="records\/observation-ledger\/">Public Observation Ledger<\/a>/);
  assert.match(INDEX_HTML_SRC, /id="record-lab"[\s\S]*data-item="observation-ledger"[\s\S]*href="records\/observation-ledger\/"[\s\S]*ACCESS OBSERVATION LEDGER/);
  const ledgerLinks = INDEX_HTML_SRC.match(/<a[^>]*href="records\/observation-ledger\/"[^>]*>/g) || [];
  assert.equal(ledgerLinks.length, 2);
  for (const tag of ledgerLinks) {
    assert.doesNotMatch(tag, /data-track-metric|data-outbound|data-destination-link/);
  }
  assert.match(RECORDS_INDEX_SRC, /href="observation-ledger\/">Public Observation Ledger<\/a>/);
  assert.match(PRIVACY_HTML_SRC, /href="\.\.\/records\/observation-ledger\/"/);
});

test("16. [Static] Zero Google Sheets, zero em dashes in visitor copy, zero duplicate tracking, zero secrets/local paths", () => {
  assert.doesNotMatch(COLLECTOR_GS_SRC, /SpreadsheetApp/);
  assert.equal(
    INDEX_HTML_SRC.match(/<[^>]*data-outbound=[^>]*data-track-metric=[^>]*>|<[^>]*data-track-metric=[^>]*data-outbound=[^>]*>/g),
    null
  );
  const visitorFiles = [
    path.join(REPO_ROOT, "hub", "observation-panel.js"),
    path.join(REPO_ROOT, "hub", "ledger.js"),
    path.join(REPO_ROOT, "privacy", "index.html"),
    path.join(REPO_ROOT, "records", "observation-ledger", "index.html")
  ];
  for (const f of visitorFiles) {
    const text = fs.readFileSync(f, "utf8");
    assert.equal(text.includes("\u2014"), false, `Em dash found in ${path.basename(f)}`);
    assert.equal(/PENDING/i.test(text), false, `PENDING found in ${path.basename(f)}`);
    assert.equal(/C:\\Users\\|\/Users\/|\/home\//i.test(text), false, `Local path found in ${path.basename(f)}`);
    assert.equal(/script\.google\.com\/macros\/s\//i.test(text), false, `Real Script URL found in ${path.basename(f)}`);
  }
});

test("17. [Actual publish-ledger.mjs] Rejects synthetic:true input ledgers (blocks heartbeat or batch laundering)", () => {
  assert.throws(
    () => applyBatchesToLedger(SYNTHETIC_LEDGER, [], new Date("2026-12-08T00:15:00Z")),
    /synthetic input ledger/
  );
  assert.throws(
    () =>
      applyBatchesToLedger(
        SYNTHETIC_LEDGER,
        [
          {
            schemaVersion: 2,
            batch_id: "b_00000000000000000000000000000099",
            week_start: "2026-11-30",
            complete_week: true,
            counts: { area_software: 10 }
          }
        ],
        new Date("2026-12-07T00:15:00Z")
      ),
    /synthetic input ledger/
  );
});

test("18. [Static + Local Git] publish-ledger.yml stages untracked ledger-v2.json before diffing and verifying persistence", () => {
  const wf = fs.readFileSync(
    path.join(REPO_ROOT, "observation-collector", "workflows", "publish-ledger.yml"),
    "utf8"
  );
  assert.match(wf, /git add -- ledger-v2\.json/);
  assert.match(wf, /git diff --cached --quiet -- ledger-v2\.json/);
  assert.match(wf, /git push origin HEAD:main/);
  assert.match(wf, /git show origin\/main:ledger-v2\.json/);

  // Mechanical verification in a temporary empty local Git repo: untracked ledger-v2.json IS detected
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "tc-ledger-git-"));
  try {
    execFileSync("git", ["init"], { cwd: tmpDir, stdio: "ignore" });
    fs.writeFileSync(path.join(tmpDir, "ledger-v2.json"), '{"schema_version":2}\n', "utf8");
    execFileSync("git", ["add", "--", "ledger-v2.json"], { cwd: tmpDir, stdio: "ignore" });
    let diffExit = 0;
    try {
      execFileSync("git", ["diff", "--cached", "--quiet", "--", "ledger-v2.json"], { cwd: tmpDir, stdio: "ignore" });
    } catch (err) {
      diffExit = err.status || 1;
    }
    assert.equal(diffExit, 1, "Staged newly created ledger-v2.json must produce non-zero diff exit code");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("19. [Actual analytics.js] Local-only ?preview-consent=1 works on localhost with zero network requests and is ignored on production", () => {
  // Production ignores ?preview-consent=1 completely
  const prod = loadAnalyticsSandbox({
    href: "https://terminalcathedral.com/?preview-consent=1"
  });
  assert.equal(prod.api.isLocalConsentPreview(), false);
  assert.equal(prod.api.isAvailable(), true);
  assert.equal(prod.api.isCollectorConfigured(), true);

  // Localhost enables consent UI preview ONLY, with zero collector, zero network requests,
  // and NEVER persists preview clicks to the real tc_observation_v4 localStorage key.
  const local = loadAnalyticsSandbox({
    href: "http://127.0.0.1:8765/?preview-consent=1"
  });
  assert.equal(local.api.isLocalConsentPreview(), true);
  assert.equal(local.api.isAvailable(), true);
  assert.equal(local.api.isCollectorConfigured(), false);
  assert.equal(local.api.getConsent(), null);
  assert.equal(local.api.setConsent(true), false);
  assert.equal(local.store.has("tc_observation_v4"), false);
  assert.equal(local.api.trackMetric("area_software"), false);
  assert.equal(local.fetchCalls.length, 0);
});

test("20. [Static] Privacy and Ledger pages accurately describe weekly buffering and completed-week publication", () => {
  const ledgerHtml = fs.readFileSync(
    path.join(REPO_ROOT, "records", "observation-ledger", "index.html"),
    "utf8"
  );
  assert.doesNotMatch(PRIVACY_HTML_SRC, /daily aggregate counter|completed UTC days/i);
  assert.doesNotMatch(ledgerHtml, /temporary daily counter|completed UTC days/i);
  assert.match(PRIVACY_HTML_SRC, /weekly aggregate counter/i);
  assert.match(PRIVACY_HTML_SRC, /completed UTC weeks/i);
  assert.match(ledgerHtml, /weekly aggregate counter/i);
  assert.match(ledgerHtml, /completed UTC weeks/i);
});

test("21. [Actual hub/ledger.js] 8 radial channels and strict unavailable vs empty vs ready distinction", () => {
  const ledgerApi = loadLedgerSandbox();
  assert.equal(ledgerApi.CHANNELS.length, 8);

  const unavailStatus = ledgerApi.evaluateLedgerStatus(null, new Date("2026-12-01T12:00:00Z"), new Error("404"));
  const emptyStatus = ledgerApi.evaluateLedgerStatus(createEmptyLedger(), new Date("2026-12-01T12:00:00Z"), null);
  const readyStatus = ledgerApi.evaluateLedgerStatus(SYNTHETIC_LEDGER, new Date("2026-12-01T12:00:00Z"), null, { allowSynthetic: true });
  const summary = ledgerApi.summarizeLedger(SYNTHETIC_LEDGER);

  // Unavailable MUST NEVER claim "No recorded activity"
  const unavailMsg = ledgerApi.getNoDataMessage(unavailStatus);
  assert.doesNotMatch(unavailMsg, /No recorded activity/i);
  assert.match(unavailMsg, /unavailable/i);

  const coreUnavail = ledgerApi.getChannelCoreReadout("core", summarizeLedgerFallback(ledgerApi), unavailStatus);
  assert.equal(coreUnavail.primary, "UNAVAILABLE");
  const coreEmpty = ledgerApi.getChannelCoreReadout("core", summarizeLedgerFallback(ledgerApi), emptyStatus);
  assert.equal(coreEmpty.primary, "0 WEEKS");
  const coreReady = ledgerApi.getChannelCoreReadout("core", summary, readyStatus);
  assert.equal(coreReady.primary, "374");
  const origReady = ledgerApi.getChannelCoreReadout("discovery", summary, readyStatus);
  assert.equal(origReady.primary, "104");
});

function summarizeLedgerFallback(ledgerApi) {
  return ledgerApi.summarizeLedger({});
}

test("22. [Actual hub/ledger-engine.js] Bounded particles, reduced-motion static mode, lifecycle cleanup, zero localStorage", () => {
  const engineSrc = fs.readFileSync(path.join(REPO_ROOT, "hub", "ledger-engine.js"), "utf8");
  assert.doesNotMatch(engineSrc, /\blocalStorage\b/);
  assert.equal(engineSrc.includes("\u2014"), false, "No em dashes in ledger-engine.js");

  const ctx = vm.createContext({
    globalThis: {},
    Math,
    Date,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Float32Array,
    Uint8Array
  });
  ctx.globalThis = ctx;
  vm.runInContext(engineSrc, ctx);
  const api = ctx.DAJPixelEngine;
  assert.ok(api.MAX_PARTICLES >= 1600 && api.MAX_PARTICLES <= 2400);
  assert.equal(api.FUNCTIONAL_COUNT, 8);
  assert.equal(api.SECTOR_COUNT, 10);
  assert.equal(api.CHANNEL_PROFILES.length, 8);

  const noop = () => {};
  const mockCanvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      fillStyle: "",
      font: "",
      textAlign: "",
      textBaseline: "",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      fillRect: noop,
      fillText: noop,
      beginPath: noop,
      arc: noop,
      closePath: noop,
      fill: noop,
      save: noop,
      restore: noop
    })
  };

  // 1. Reduced-motion mode starts immediately settled with zero animation loops
  const rmEngine = api.createEngine(mockCanvas, { reducedMotion: true, initialIndex: 0 });
  rmEngine.startStartup();
  assert.equal(rmEngine.isReducedMotion(), true);
  assert.equal(rmEngine.isFxEnabled(), false);
  assert.equal(rmEngine.getState().regime, "settled");
  rmEngine.selectChannel(6);
  assert.equal(rmEngine.getState().profile, "history");
  rmEngine.destroy();

  // 2. Stateful organic physics integration & natural variation between repeated selections
  const sim = api.createEngine(mockCanvas, { reducedMotion: false, cssWidth: 540, dpr: 2 });
  sim.selectChannel(2);
  for (let i = 0; i < 6; i++) sim.stepPhysics(0.016);
  const snap1 = sim.getParticleSnapshot(8);

  // Rapid interrupted selection followed by selecting channel 2 again:
  // Continuous simTime + momentum MUST produce a non-identical emergent particle state!
  sim.selectChannel(5);
  sim.stepPhysics(0.016);
  sim.selectChannel(2);
  for (let i = 0; i < 6; i++) sim.stepPhysics(0.016);
  const snap2 = sim.getParticleSnapshot(8);

  const movedDiff = snap1.some((p, i) => Math.abs(p.x - snap2[i].x) > 0.5 || Math.abs(p.y - snap2[i].y) > 0.5);
  assert.equal(movedDiff, true, "Repeated channel selection must produce organic variation rather than identical playback");

  // Lifecycle pause & cleanup
  sim.setPaused(true);
  assert.equal(sim.getState().pausedHidden, true);
  sim.destroy();
  assert.equal(sim.getState().destroyed, true);
});

test("23. [Static] Pure-black V7 Digital Matter instrument, hidden-by-default text fallback, grounded Breach Tool & Album One links, consent & privacy", () => {
  const ledgerHtml = fs.readFileSync(
    path.join(REPO_ROOT, "records", "observation-ledger", "index.html"),
    "utf8"
  );
  // Zero legacy V6 chrome / rectangular dial buttons / headers / footers
  assert.equal((ledgerHtml.match(/class="unreg-slice-btn/g) || []).length, 0);
  assert.equal((ledgerHtml.match(/class="unreg-ring-node/g) || []).length, 0);
  assert.equal((ledgerHtml.match(/<header\b/g) || []).length, 0);
  assert.equal((ledgerHtml.match(/<footer\b/g) || []).length, 0);
  // Pure-black V7 instrument stage + invisible semantic nav + hidden-by-default explicit readable text fallback
  assert.match(ledgerHtml, /id="v7-instrument-stage"/);
  assert.match(ledgerHtml, /id="v7-canvas"/);
  assert.match(ledgerHtml, /id="v7-semantic-nav"/);
  assert.match(ledgerHtml, /id="v7-text-fallback"[^>]*\bhidden\b/);
  assert.doesNotMatch(ledgerHtml, /ACCESS DENIED|ACCESS GRANTED|OFFICIAL PUBLIC TERMINAL/i);

  // Subtle Breach Tool & Album One references with zero tracking attributes
  const breachLinkMatch = ledgerHtml.match(/<a[^>]*href="\.\.\/\.\.\/archive-probe\/"[^>]*>/);
  assert.ok(breachLinkMatch, "Subtle archive-probe reference link must exist");
  assert.doesNotMatch(breachLinkMatch[0], /data-track-metric|data-outbound|data-destination-link/);

  const albumLinkMatch = ledgerHtml.match(/<a[^>]*href="\.\.\/\.\.\/records\/the-terminal-cathedral\/"[^>]*>/);
  assert.ok(albumLinkMatch, "Subtle Album One reference link must exist");
  assert.doesNotMatch(albumLinkMatch[0], /data-track-metric|data-outbound|data-destination-link/);

  // Consent panel & Privacy page checks
  assert.match(PANEL_JS_SRC, /The system requests authorization to record aggregate interactions\./);
  assert.doesNotMatch(PANEL_JS_SRC, /record aggregate interactions for the Public Observation Ledger/);
  assert.match(PANEL_JS_SRC, /class="observation-public-notice"[\s\S]*published publicly in the Public Observation Ledger/);
  assert.match(PRIVACY_HTML_SRC, /<h2>About the Ledger interface<\/h2>/);
  assert.match(PRIVACY_HTML_SRC, /No security systems have been bypassed/);
});

test("24. [Actual hub/ledger-engine.js + hub/ledger.js] Resolution-adaptive layout, graceful resize without startup replay, and content-aware core density", () => {
  const engineSrc = fs.readFileSync(path.join(REPO_ROOT, "hub", "ledger-engine.js"), "utf8");
  const ctx = vm.createContext({
    globalThis: {},
    Math,
    Date,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Float32Array,
    Uint8Array
  });
  ctx.globalThis = ctx;
  vm.runInContext(engineSrc, ctx);
  const api = ctx.DAJPixelEngine;
  const ledgerApi = loadLedgerSandbox();

  const compact = api.computeAdaptiveLayout(300, 1);
  const wide = api.computeAdaptiveLayout(640, 2);
  assert.equal(compact.tier, "compact");
  assert.equal(wide.tier, "wide");
  assert.ok(wide.internalSize > compact.internalSize);
  assert.ok(wide.particleCount > compact.particleCount);
  assert.ok(wide.particleCount <= api.MAX_PARTICLES);

  const noop = () => {};
  const mockCanvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      fillStyle: "",
      font: "",
      textAlign: "",
      textBaseline: "",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      fillRect: noop,
      fillText: noop,
      beginPath: noop,
      arc: noop,
      closePath: noop,
      fill: noop,
      save: noop,
      restore: noop
    })
  };
  const engine = api.createEngine(mockCanvas, { reducedMotion: true, cssWidth: 300, dpr: 1 });
  engine.startStartup();
  assert.equal(engine.getState().regime, "settled");
  engine.resize(640, 2);
  assert.equal(engine.getState().regime, "settled", "Resize must NOT replay startup animation");
  assert.equal(engine.getState().tier, "wide");
  engine.destroy();

  assert.equal(ledgerApi.classifyCoreValueDensity("374"), "is-density-short");
  assert.equal(ledgerApi.classifyCoreValueDensity("128 known + 3 suppressed cells"), "is-density-long");
});

test("25. [COULD 17A/17B/17C] Publication branch safety, malformed ledger rejection, and unambiguous suppressed-count wording", () => {
  // 17A: publish-ledger.yml enforces main branch and verifies remote origin/main persistence before ack
  const wf = fs.readFileSync(
    path.join(REPO_ROOT, "observation-collector", "workflows", "publish-ledger.yml"),
    "utf8"
  );
  assert.match(wf, /github\.ref != 'refs\/heads\/main'/);
  assert.match(wf, /ref:\s*main/);
  assert.match(wf, /git fetch origin main/);
  assert.match(wf, /git show origin\/main:ledger-v2\.json/);
  assert.match(wf, /cmp -s ledger-v2\.json/);

  // 17B: Malformed ledgers MUST return unavailable (invalid: true), NEVER empty
  const ledgerApi = loadLedgerSandbox();
  const now = new Date("2026-12-01T12:00:00Z");
  const malformedInputs = [
    {}, // missing weeks & schema_version
    { schema_version: 2, ledger_kind: "public_observation_ledger" }, // missing weeks
    { schema_version: 99, ledger_kind: "public_observation_ledger", weeks: {} }, // unsupported schema
    { schema_version: 2, ledger_kind: "public_observation_ledger", weeks: { "2026-11-23": { interest: { area_software: "bad" }, discovery: {} } } }
  ];
  for (const bad of malformedInputs) {
    const res = ledgerApi.evaluateLedgerStatus(bad, now, null, { allowSynthetic: true });
    assert.equal(res.state, "unavailable", `Malformed ledger must be unavailable, got ${res.state}`);
    assert.equal(res.invalid, true);
  }

  // 17C: Unambiguous suppressed-count wording (never "<5 (3 cells)")
  assert.equal(ledgerApi.formatAggregatedValue(0, 3, 5, "cell", "cells"), "3 suppressed cells (1-4 each)");
  assert.equal(ledgerApi.formatAggregatedValue(0, 1, 5, "wk", "wks"), "1 suppressed wk (1-4)");
  assert.equal(ledgerApi.formatAggregatedValue(128, 3, 5, "cell", "cells"), "128 known + 3 suppressed cells");
  assert.doesNotMatch(ledgerApi.formatAggregatedValue(0, 3, 5, "cell", "cells"), /^<5/);
});
