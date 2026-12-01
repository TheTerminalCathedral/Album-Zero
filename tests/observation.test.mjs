import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import {
  InMemoryCollector,
  validateRequestBody,
  computeRetentionCutoffUtc
} from "../observation-collector/collector-core.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const ANALYTICS_SRC = fs.readFileSync(path.join(REPO_ROOT, "analytics.js"), "utf8");
const COLLECTOR_GS_SRC = fs.readFileSync(path.join(REPO_ROOT, "observation-collector", "Code.gs"), "utf8");
const INDEX_HTML_SRC = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8");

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
    navigator: {
      webdriver: Boolean(options.webdriver)
    },
    fetch(url, init) {
      fetchCalls.push({ url, init });
      if (options.fetchReject) {
        return Promise.reject(new Error("Network offline"));
      }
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

test("1. Production release switch is disabled by default in analytics.js", () => {
  assert.match(ANALYTICS_SRC, /var AGGREGATE_COLLECTOR_URL = "";/);
  assert.doesNotMatch(ANALYTICS_SRC, /script\.google\.com\/macros\/s\//);
  const { api, fetchCalls, store } = loadAnalyticsSandbox();
  assert.equal(api.isAvailable(), false);
  assert.equal(api.isCollectorConfigured(), false);
  assert.equal(fetchCalls.length, 0);
  assert.equal(store.size, 0);
});

test("2. Metric allowlist matches 1-to-1 between analytics.js and Code.gs (54 metrics: 49 interest + 5 discovery)", () => {
  const { api } = loadAnalyticsSandbox();
  const clientMetrics = new Set(api.allowedMetrics);
  assert.equal(api.interestMetrics.length, 49);
  assert.equal(api.referralMetrics.length, 5);
  assert.equal(clientMetrics.size, 54);

  const gsMatches = [...COLLECTOR_GS_SRC.matchAll(/^\s*\["([a-z0-9_]+)",\s*"(interest|discovery)"/gm)].map((m) => m[1]);
  const serverMetrics = new Set(gsMatches);

  assert.equal(clientMetrics.size, serverMetrics.size, "Client and server metric counts must match");
  for (const m of clientMetrics) {
    assert.ok(serverMetrics.has(m), `Missing in Code.gs: ${m}`);
  }
  for (const m of serverMetrics) {
    assert.ok(clientMetrics.has(m), `Missing in analytics.js: ${m}`);
  }
});

test("3. No statistics before consent, and legacy tc_observation=granted/denied cannot enable v2", () => {
  const legacyGranted = loadAnalyticsSandbox({
    initialStorage: { tc_observation: "granted" },
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.equal(legacyGranted.api.consentKey, "tc_observation_v2");
  assert.equal(legacyGranted.api.getConsent(), null);
  assert.equal(legacyGranted.api.trackMetric("area_software"), false);
  assert.equal(legacyGranted.fetchCalls.length, 0);

  const legacyDenied = loadAnalyticsSandbox({
    initialStorage: { tc_observation: "denied" },
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.equal(legacyDenied.api.getConsent(), null);
  assert.equal(legacyDenied.api.trackMetric("area_software"), false);
  assert.equal(legacyDenied.fetchCalls.length, 0);
});

test("4. No automatic pageview, arrival, JS error, dialogue-progress, routing-error, or time-on-site metrics", () => {
  const { api, fetchCalls, dispatch } = loadAnalyticsSandbox({
    initialStorage: { tc_observation_v2: "granted" },
    referrer: "https://github.com/TheTerminalCathedral/sandwich-studio",
    config: { collectorUrl: "https://collector.example.test/collect" }
  });

  // Simply loading with consent sends ZERO requests
  assert.equal(fetchCalls.length, 0);

  // Automatic/system events are ignored
  assert.equal(typeof api.getVisibleTimeMs, "undefined");
  assert.equal(api.trackEvent("landing_page_view"), false);
  assert.equal(api.trackEvent("engaged_10_seconds"), false);
  assert.equal(api.trackEvent("session_end", { total_time_ms: 45000 }), false);
  assert.equal(api.trackEvent("js_error"), false);
  assert.equal(api.trackEvent("terminal_node_view", { node_id: "start" }), false);
  assert.equal(api.trackEvent("terminal_route_select", { target_node_id: "missing_node" }), false);
  assert.equal(api.trackEvent("passage_depth_reached", { depth_marker: "sequence_one" }), false);
  assert.equal(api.trackMetric("page_home"), false);
  assert.equal(api.trackMetric("script_error"), false);
  dispatch("error", new Error("Simulated script error"));
  assert.equal(fetchCalls.length, 0);
});

test("5. Accept, reject, withdrawal, persistence across reloads/tabs, bfcache, and game-save protection", () => {
  const { api, fetchCalls, store, dispatch } = loadAnalyticsSandbox({
    initialStorage: {
      tc_archive_probe_save_v1: '{"version":1}',
      tc_daj_breach_settings_v1: '{"audio":true}',
      tc_archive_probe_muted_v1: "0"
    },
    referrer: "https://github.com/TheTerminalCathedral/sandwich-studio",
    config: { collectorUrl: "https://collector.example.test/collect" }
  });

  // Accepting consent stores tc_observation_v2=granted and sends ZERO automatic requests
  assert.equal(api.setConsent(true), true);
  assert.equal(store.get("tc_observation_v2"), "granted");
  assert.equal(fetchCalls.length, 0);

  // Game saves untouched
  assert.equal(store.get("tc_archive_probe_save_v1"), '{"version":1}');
  assert.equal(store.get("tc_daj_breach_settings_v1"), '{"audio":true}');
  assert.equal(store.get("tc_archive_probe_muted_v1"), "0");

  // First intentional consented action emits the action + ONE referral observation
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

  // Second intentional action emits ONLY the action (no duplicate referral!)
  assert.equal(api.trackMetric("link_sandwich_studio_github"), true);
  assert.equal(fetchCalls.length, 3);
  assert.deepEqual(JSON.parse(fetchCalls[2].init.body), { v: 2, m: "link_sandwich_studio_github" });

  // Direct manual referral call is rejected by trackMetric (only interest actions qualify)
  assert.equal(api.trackMetric("ref_search"), false);
  assert.equal(fetchCalls.length, 3);

  // Cross-tab withdrawal stops further requests immediately
  store.set("tc_observation_v2", "denied");
  dispatch("storage", { key: "tc_observation_v2" });
  assert.equal(api.getConsent(), "denied");
  assert.equal(api.trackMetric("area_ai"), false);
  assert.equal(fetchCalls.length, 3);

  // bfcache pageshow restores current consent
  store.set("tc_observation_v2", "granted");
  dispatch("pageshow", { persisted: true });
  assert.equal(api.getConsent(), "granted");
});

test("6. Storage unavailable degrades gracefully without silently enabling analytics", () => {
  const { api, fetchCalls } = loadAnalyticsSandbox({
    storageBlocked: true,
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.equal(api.getConsent(), null);
  assert.equal(api.trackMetric("area_software"), false);
  assert.equal(fetchCalls.length, 0);

  assert.equal(api.setConsent(true), false);
  assert.equal(api.getConsent(), "granted");
  assert.equal(api.trackMetric("area_software"), true);
  assert.equal(fetchCalls.length, 2); // area_software + ref_unknown
});

test("7. No client-side production event-history buffer exists", () => {
  const { api } = loadAnalyticsSandbox();
  assert.equal(typeof api.getEventLog, "undefined");
  assert.doesNotMatch(ANALYTICS_SRC, /\bsentLog\b/);
  assert.doesNotMatch(ANALYTICS_SRC, /\bgetEventLog\b/);
});

test("8. No duplicate event counting in index.html (no overlapping data-outbound + data-track-metric)", () => {
  const tagsWithBoth = INDEX_HTML_SRC.match(/<[^>]*data-outbound=[^>]*data-track-metric=[^>]*>|<[^>]*data-track-metric=[^>]*data-outbound=[^>]*>/g);
  assert.equal(tagsWithBoth, null, "No element may carry both data-outbound and data-track-metric");

  // Breach tool counts only on EXECUTE, not RUN
  assert.doesNotMatch(INDEX_HTML_SRC, /id="breach-run"[^>]*data-track-metric/);
  assert.match(INDEX_HTML_SRC, /class="breach-btn breach-execute"[^>]*data-track-metric="entry_breach_tool"/);
});

test("9. Excluded paths (/archive-probe/ and /privacy/) never emit metrics", () => {
  for (const href of ["https://terminalcathedral.com/archive-probe/", "https://terminalcathedral.com/privacy/"]) {
    const { api, fetchCalls } = loadAnalyticsSandbox({
      href,
      initialStorage: { tc_observation_v2: "granted" },
      config: { collectorUrl: "https://collector.example.test/collect" }
    });
    assert.equal(api.trackMetric("entry_breach_tool"), false);
    assert.equal(fetchCalls.length, 0);
  }
});

test("10. Broad referrer classification treats missing/invalid referrers as ref_unknown", () => {
  const { api } = loadAnalyticsSandbox();
  assert.equal(api.classifyReferrer(""), "ref_unknown");
  assert.equal(api.classifyReferrer("   "), "ref_unknown");
  assert.equal(api.classifyReferrer("not-a-valid-url"), "ref_unknown");
  assert.equal(api.classifyReferrer("https://terminalcathedral.com/records/"), "");
  assert.equal(api.classifyReferrer("https://www.google.dk/search?q=sensitive"), "ref_search");
  assert.equal(api.classifyReferrer("https://github.com/TheTerminalCathedral/sandwich-studio"), "ref_github");
  assert.equal(api.classifyReferrer("https://www.linkedin.com/in/example"), "ref_social");
  assert.equal(api.classifyReferrer("android-app://com.reddit.frontpage/"), "ref_social");
  assert.equal(api.classifyReferrer("https://example.org/post"), "ref_other_external");
});

test("11. Fail-closed origin guard and failed fetch resilience", () => {
  const local = loadAnalyticsSandbox({
    href: "http://127.0.0.1:8765/",
    config: { collectorUrl: "https://script.google.com/macros/s/FAKE_TEST_ID/exec" }
  });
  assert.equal(local.api.isAvailable(), false);

  const offline = loadAnalyticsSandbox({
    fetchReject: true,
    initialStorage: { tc_observation_v2: "granted" },
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.doesNotThrow(() => offline.api.trackMetric("area_software"));
});

test("12. Collector rejects malformed, oversized, unexpected-field, and formula-injection payloads", () => {
  const { api } = loadAnalyticsSandbox();
  const allowed = new Set(api.allowedMetrics);

  assert.equal(validateRequestBody("", allowed).ok, false);
  assert.equal(validateRequestBody("not-json", allowed).reason, "invalid_json");
  assert.equal(validateRequestBody("[]", allowed).reason, "not_object");
  assert.equal(validateRequestBody('{"v":1,"m":"area_software"}', allowed).reason, "unsupported_version");
  assert.equal(validateRequestBody('{"v":2,"m":"area_software","ip":"1.2.3.4"}', allowed).reason, "unexpected_fields");
  assert.equal(validateRequestBody('{"v":2,"m":"=CMD()"}', allowed).reason, "unknown_metric");
  assert.equal(validateRequestBody('{"v":2,"m":"+1+1"}', allowed).reason, "unknown_metric");
  assert.equal(validateRequestBody('{"v":2,"m":"@SUM(A1:A2)"}', allowed).reason, "unknown_metric");
  assert.equal(validateRequestBody('{"v":2,"m":"' + "a".repeat(200) + '"}', allowed).reason, "payload_too_large");
  assert.deepEqual(validateRequestBody('{"v":2,"m":"area_software"}', allowed), { ok: true, metric: "area_software" });
});

test("13. Collector concurrency, rate limit, and mathematically honest separation of interest vs discovery totals", async () => {
  const { api } = loadAnalyticsSandbox();
  const allowed = new Set(api.allowedMetrics);
  const collector = new InMemoryCollector(allowed, { maxPerMinute: 40 });

  const d1 = new Date("2026-11-30T10:00:00Z"); // Monday
  const d2 = new Date("2026-12-01T10:00:00Z"); // Tuesday

  // 25 concurrent interest writes + 5 discovery writes on d1
  const interestWrites = Array.from({ length: 25 }, () =>
    collector.handlePost('{"v":2,"m":"record_software_sandwich_studio"}', d1)
  );
  const discoveryWrites = Array.from({ length: 5 }, () =>
    collector.handlePost('{"v":2,"m":"ref_github"}', d1)
  );
  const results = await Promise.all([...interestWrites, ...discoveryWrites]);
  assert.ok(results.every((r) => r.ok));

  // 3 interest writes + 2 discovery writes on d2
  for (let i = 0; i < 3; i++) await collector.handlePost('{"v":2,"m":"link_linkedin_contact"}', d2);
  for (let i = 0; i < 2; i++) await collector.handlePost('{"v":2,"m":"ref_unknown"}', d2);

  const summary = collector.summarizeDashboard();
  // Discovery (5 + 2 = 7) MUST NOT inflate Interest Actions (25 + 3 = 28)!
  assert.equal(summary.interestTotal, 28);
  assert.equal(summary.discoveryTotal, 7);
  assert.deepEqual(summary.discoveryByCode, { ref_github: 5, ref_unknown: 2 });
  assert.deepEqual(summary.interestTrends.daily, { "2026-11-30": 25, "2026-12-01": 3 });
  assert.deepEqual(summary.interestTrends.weekly, { "2026-11-30": 28 });
  assert.deepEqual(summary.interestTrends.monthly, { "2026-11": 25, "2026-12": 3 });
});

test("14. Code.gs dashboard formulas strictly exclude ref_* from Overview KPIs and Trends", () => {
  // Overview KPIs must use SUMIFS with "<>ref_*"
  assert.match(COLLECTOR_GS_SRC, /=SUMIFS\(DailyCounters!C2:C, DailyCounters!B2:B, "<>ref_\*"\)/);
  assert.match(COLLECTOR_GS_SRC, /=SUMIFS\(DailyCounters!C2:C, DailyCounters!B2:B, "<>ref_\*", DailyCounters!A2:A, TEXT\(TODAY\(\),"yyyy-mm-dd"\)\)/);
  // Trends daily, weekly, monthly must exclude "<>ref_*"
  assert.match(COLLECTOR_GS_SRC, /=SUMIFS\(DailyCounters!\$C\$2:\$C, DailyCounters!\$B\$2:\$B, "<>ref_\*", DailyCounters!\$A\$2:\$A, A/);
  assert.match(COLLECTOR_GS_SRC, /=SUMIFS\(DailyCounters!\$C\$2:\$C, DailyCounters!\$B\$2:\$B, "<>ref_\*", DailyCounters!\$A\$2:\$A, ">="&D/);
  assert.match(COLLECTOR_GS_SRC, /=SUMIFS\(DailyCounters!\$C\$2:\$C, DailyCounters!\$B\$2:\$B, "<>ref_\*", DailyCounters!\$A\$2:\$A, ">="&H/);
  // Discovery section has its own separate total
  assert.match(COLLECTOR_GS_SRC, /=SUMIF\(DailyCounters!\$B\$2:\$B, "ref_\*", DailyCounters!\$C\$2:\$C\)/);
  // setupObservationConsole must NEVER clear DailyCounters
  assert.doesNotMatch(COLLECTOR_GS_SRC, /resetSheet_\(ss,\s*SHEET_COUNTERS\)/);
});

test("15. 24-month UTC retention cleanup handles boundaries, leap days, invalid dates, and empty datasets", () => {
  assert.equal(computeRetentionCutoffUtc(new Date("2026-12-01T03:00:00Z"), 24), "2024-12-01");
  assert.equal(computeRetentionCutoffUtc(new Date("2028-02-29T03:00:00Z"), 24), "2026-02-28");

  const { api } = loadAnalyticsSandbox();
  const collector = new InMemoryCollector(new Set(api.allowedMetrics));

  // Empty dataset
  assert.deepEqual(collector.previewRetentionCleanup(new Date("2026-12-01T00:00:00Z")), {
    cutoffDate: "2024-12-01",
    totalRows: 0,
    eligibleCount: 0,
    invalidDateCount: 0
  });
  assert.deepEqual(collector.runRetentionCleanup(new Date("2026-12-01T00:00:00Z")), {
    cutoffDate: "2024-12-01",
    deletedRows: 0,
    retainedRows: 0,
    invalidDateRows: 0
  });

  // Populate boundary rows: older, exact cutoff, newer, and invalid date
  collector.rows = [
    { date: "2024-11-30", metric_code: "area_software", count: 4 }, // older -> DELETE
    { date: "2024-12-01", metric_code: "area_software", count: 7 }, // exact cutoff -> KEEP
    { date: "2026-12-01", metric_code: "area_ai", count: 2 },       // recent -> KEEP
    { date: "not-a-date", metric_code: "area_lab", count: 1 }       // invalid -> KEEP & report
  ];

  // Preview deletes nothing
  const preview = collector.previewRetentionCleanup(new Date("2026-12-01T03:00:00Z"));
  assert.deepEqual(preview, {
    cutoffDate: "2024-12-01",
    totalRows: 4,
    eligibleCount: 1,
    invalidDateCount: 1
  });
  assert.equal(collector.rows.length, 4);

  // Run cleanup deletes only 2024-11-30
  const result = collector.runRetentionCleanup(new Date("2026-12-01T03:00:00Z"));
  assert.deepEqual(result, {
    cutoffDate: "2024-12-01",
    deletedRows: 1,
    retainedRows: 2,
    invalidDateRows: 1
  });
  assert.deepEqual(collector.rows.map((r) => r.date), ["2024-12-01", "2026-12-01", "not-a-date"]);
});

test("16. Visitor-facing privacy and consent files contain no em dashes, PENDING placeholders, or local paths", () => {
  const files = [
    path.join(REPO_ROOT, "hub", "observation-panel.js"),
    path.join(REPO_ROOT, "privacy", "index.html")
  ];
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    assert.equal(text.includes("\u2014"), false, `Em dash found in ${path.basename(f)}`);
    assert.equal(/PENDING/i.test(text), false, `PENDING placeholder found in ${path.basename(f)}`);
    assert.equal(/C:\\Users\\|\/Users\/|\/home\//i.test(text), false, `Local path found in ${path.basename(f)}`);
  }
});
