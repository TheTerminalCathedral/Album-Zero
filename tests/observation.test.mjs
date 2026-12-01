import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { InMemoryCollector, validateRequestBody } from "../observation-collector/collector-core.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const ANALYTICS_SRC = fs.readFileSync(path.join(REPO_ROOT, "analytics.js"), "utf8");
const COLLECTOR_GS_SRC = fs.readFileSync(path.join(REPO_ROOT, "observation-collector", "Code.gs"), "utf8");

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

test("Production release switch is disabled by default in analytics.js", () => {
  assert.match(ANALYTICS_SRC, /var AGGREGATE_COLLECTOR_URL = "";/);
  assert.doesNotMatch(ANALYTICS_SRC, /script\.google\.com\/macros\/s\//);
  const { api, fetchCalls, store } = loadAnalyticsSandbox();
  assert.equal(api.isAvailable(), false);
  assert.equal(api.isCollectorConfigured(), false);
  assert.equal(fetchCalls.length, 0);
  assert.equal(store.size, 0);
});

test("Metric allowlist matches 1-to-1 between analytics.js and observation-collector/Code.gs", () => {
  const { api } = loadAnalyticsSandbox();
  const clientMetrics = new Set(api.allowedMetrics);

  // Extract metric codes from METRIC_CATALOG in Code.gs
  const gsMatches = [...COLLECTOR_GS_SRC.matchAll(/^\s*\["([a-z0-9_]+)",\s*"/gm)].map((m) => m[1]);
  const serverMetrics = new Set(gsMatches);

  assert.equal(clientMetrics.size, serverMetrics.size, "Client and server metric counts must match");
  for (const m of clientMetrics) {
    assert.ok(serverMetrics.has(m), `Missing in Code.gs: ${m}`);
  }
  for (const m of serverMetrics) {
    assert.ok(clientMetrics.has(m), `Missing in analytics.js: ${m}`);
  }
  assert.ok(clientMetrics.size >= 70, "Expected full Stage 3N catalog");
});

test("Fresh visitor before consent sends zero requests and writes nothing to localStorage", () => {
  const { api, fetchCalls, store } = loadAnalyticsSandbox({
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.equal(api.isAvailable(), true);
  assert.equal(api.getConsent(), null);
  assert.equal(api.trackMetric("area_software"), undefined);
  assert.equal(fetchCalls.length, 0);
  assert.equal(store.size, 0);
});

test("Accepting consent stores only tc_observation=granted, sends strict v2 payloads, and protects game saves", () => {
  const { api, fetchCalls, store } = loadAnalyticsSandbox({
    href: "https://terminalcathedral.com/",
    referrer: "https://github.com/TheTerminalCathedral/sandwich-studio",
    initialStorage: {
      tc_archive_probe_save_v1: '{"version":1}',
      tc_daj_breach_settings_v1: '{"audio":true}',
      tc_archive_probe_muted_v1: "0"
    },
    config: { collectorUrl: "https://collector.example.test/collect" }
  });

  const saved = api.setConsent(true);
  assert.equal(saved, true);
  assert.equal(store.get("tc_observation"), "granted");

  // Game saves untouched
  assert.equal(store.get("tc_archive_probe_save_v1"), '{"version":1}');
  assert.equal(store.get("tc_daj_breach_settings_v1"), '{"audio":true}');
  assert.equal(store.get("tc_archive_probe_muted_v1"), "0");

  // Should have sent page_home and ref_github
  assert.equal(fetchCalls.length, 2);
  const payloads = fetchCalls.map((c) => JSON.parse(c.init.body));
  assert.deepEqual(payloads, [
    { v: 2, m: "page_home" },
    { v: 2, m: "ref_github" }
  ]);
  for (const call of fetchCalls) {
    assert.equal(call.init.mode, "no-cors");
    assert.equal(call.init.credentials, "omit");
    assert.equal(call.init.referrerPolicy, "no-referrer");
    assert.equal(call.init.headers["Content-Type"], "text/plain;charset=UTF-8");
  }

  // Click tracking works for allowlisted metrics and rejects unknown metrics
  api.trackMetric("link_sandwich_studio_github");
  api.trackMetric("unauthorized_evil_metric");
  assert.equal(fetchCalls.length, 3);
  assert.deepEqual(JSON.parse(fetchCalls[2].init.body), { v: 2, m: "link_sandwich_studio_github" });
});

test("Rejecting and withdrawing consent immediately stops all further requests", () => {
  const { api, fetchCalls, store } = loadAnalyticsSandbox({
    config: { collectorUrl: "https://collector.example.test/collect" }
  });

  api.setConsent(false);
  assert.equal(store.get("tc_observation"), "denied");
  assert.equal(api.trackMetric("area_software"), undefined);
  assert.equal(fetchCalls.length, 0);

  // Opt in then withdraw
  api.setConsent(true);
  const countAfterGrant = fetchCalls.length;
  assert.ok(countAfterGrant >= 1);

  api.setConsent(false);
  assert.equal(store.get("tc_observation"), "denied");
  assert.equal(api.trackMetric("area_ai"), undefined);
  assert.equal(fetchCalls.length, countAfterGrant);
});

test("Storage unavailable degrades gracefully without silently enabling analytics", () => {
  const { api, fetchCalls } = loadAnalyticsSandbox({
    storageBlocked: true,
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.equal(api.getConsent(), null);
  assert.equal(fetchCalls.length, 0);
  const remembered = api.setConsent(true);
  assert.equal(remembered, false);
  assert.equal(api.getConsent(), "granted");
  assert.ok(fetchCalls.length >= 1);
});

test("Time-on-site tracking is completely removed", () => {
  const { api, fetchCalls } = loadAnalyticsSandbox({
    initialStorage: { tc_observation: "granted" },
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.equal(typeof api.getVisibleTimeMs, "undefined");
  const before = fetchCalls.length;
  assert.equal(api.trackEvent("engaged_10_seconds"), undefined);
  assert.equal(api.trackEvent("session_end", { total_time_ms: 45000 }), undefined);
  assert.equal(fetchCalls.length, before);
});

test("Direct entry into record pages resolves page metrics and skips game/privacy pages", () => {
  const cases = [
    ["https://terminalcathedral.com/records/sandwich-studio/", "page_record_sandwich_studio"],
    ["https://terminalcathedral.com/records/building-sandwich-studio/", "page_record_building_sandwich_studio"],
    ["https://terminalcathedral.com/records/dan-almer-jensen/", "page_record_dan_almer_jensen"],
    ["https://terminalcathedral.com/records/", "page_records_index"],
    ["https://terminalcathedral.com/terminal-cathedral/", "page_console"],
    ["https://terminalcathedral.com/archive-probe/", ""],
    ["https://terminalcathedral.com/privacy/", ""]
  ];

  for (const [href, expected] of cases) {
    const { api, fetchCalls } = loadAnalyticsSandbox({
      href,
      referrer: "https://www.google.com/search?q=sensitive+query",
      initialStorage: { tc_observation: "granted" },
      config: { collectorUrl: "https://collector.example.test/collect" }
    });
    if (expected) {
      const sent = fetchCalls.map((c) => JSON.parse(c.init.body).m);
      assert.deepEqual(sent, [expected, "ref_search"]);
    } else {
      assert.equal(fetchCalls.length, 0);
    }
  }
});

test("Broad referrer classification handles search, github, social, other, direct/unknown, and same-origin", () => {
  const { api } = loadAnalyticsSandbox();
  assert.equal(api.classifyReferrer(""), "ref_direct_or_unknown");
  assert.equal(api.classifyReferrer("not a url"), "ref_direct_or_unknown");
  assert.equal(api.classifyReferrer("https://terminalcathedral.com/records/"), "");
  assert.equal(api.classifyReferrer("https://www.google.dk/search?q=test"), "ref_search");
  assert.equal(api.classifyReferrer("https://bing.com/"), "ref_search");
  assert.equal(api.classifyReferrer("https://github.com/TheTerminalCathedral/sandwich-studio"), "ref_github");
  assert.equal(api.classifyReferrer("https://www.reddit.com/r/synthwave"), "ref_social");
  assert.equal(api.classifyReferrer("android-app://com.reddit.frontpage/"), "ref_social");
  assert.equal(api.classifyReferrer("https://www.linkedin.com/feed/"), "ref_social");
  assert.equal(api.classifyReferrer("https://example.org/blog"), "ref_other_external");
});

test("Fail-closed origin guard blocks script.google.com on localhost/file origins", () => {
  const local = loadAnalyticsSandbox({
    href: "http://127.0.0.1:8765/",
    config: { collectorUrl: "https://script.google.com/macros/s/FAKE_TEST_ID/exec" }
  });
  assert.equal(local.api.isAvailable(), false);

  const prod = loadAnalyticsSandbox({
    href: "https://terminalcathedral.com/",
    config: { collectorUrl: "https://script.google.com/macros/s/FAKE_TEST_ID/exec" }
  });
  assert.equal(prod.api.isAvailable(), true);
});

test("Failed collector fetch never throws or blocks navigation", () => {
  const { api } = loadAnalyticsSandbox({
    fetchReject: true,
    initialStorage: { tc_observation: "granted" },
    config: { collectorUrl: "https://collector.example.test/collect" }
  });
  assert.doesNotThrow(() => api.trackMetric("area_software"));
});

test("Collector rejects malformed, oversized, unexpected-field, and formula-injection payloads", () => {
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

test("Collector handles concurrent increments, rate limiting, pure aggregate storage, and daily/weekly/monthly trends", async () => {
  const { api } = loadAnalyticsSandbox();
  const allowed = new Set(api.allowedMetrics);
  const collector = new InMemoryCollector(allowed, { maxPerMinute: 30 });

  const d1 = new Date("2026-11-30T10:00:00Z"); // Monday
  const d2 = new Date("2026-12-01T10:00:00Z"); // Tuesday (same ISO week, new month!)

  // 25 concurrent increments on d1
  const results = await Promise.all(
    Array.from({ length: 25 }, () => collector.handlePost('{"v":2,"m":"record_software_sandwich_studio"}', d1))
  );
  assert.ok(results.every((r) => r.ok));
  assert.equal(collector.rows.length, 1, "Must store aggregate counter, not 25 raw event rows");
  assert.deepEqual(Object.keys(collector.rows[0]).sort(), ["count", "date", "metric_code"]);
  assert.equal(collector.rows[0].count, 25);

  // Add 3 increments on d2
  for (let i = 0; i < 3; i++) {
    const r = await collector.handlePost('{"v":2,"m":"link_linkedin_contact"}', d2);
    assert.equal(r.ok, true);
  }

  const trends = collector.summarizeTrends();
  assert.deepEqual(trends.daily, { "2026-11-30": 25, "2026-12-01": 3 });
  assert.deepEqual(trends.weekly, { "2026-11-30": 28 }); // Both Mon & Tue fall in Mon 2026-11-30 week
  assert.deepEqual(trends.monthly, { "2026-11": 25, "2026-12": 3 });

  // Rate limit circuit breaker triggers after 30 in the same minute
  const d3 = new Date("2026-12-02T12:00:00Z");
  let accepted = 0;
  let limited = 0;
  for (let i = 0; i < 35; i++) {
    const r = await collector.handlePost('{"v":2,"m":"area_ai"}', d3);
    if (r.ok) accepted += 1;
    else if (r.error === "rate_limited") limited += 1;
  }
  assert.equal(accepted, 30);
  assert.equal(limited, 5);
});

test("Visitor-facing privacy and consent files contain no em dashes, PENDING placeholders, or local paths", () => {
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
