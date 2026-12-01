/**
 * Pure JavaScript mirror of observation-collector/Code.gs validation, locking,
 * rate-limiting, aggregate counter storage, and daily/weekly/monthly trend rollups.
 * Used by tests/observation.test.mjs to verify collector behavior offline without
 * sending synthetic test traffic to Google Sheets.
 */

export const SCHEMA_VERSION = 2;
export const MAX_PAYLOAD_BYTES = 128;
export const MAX_EVENTS_PER_MINUTE = 600;
export const MAX_DAILY_METRIC_COUNT = 100000;

export function validateRequestBody(rawBody, allowedMetricsSet) {
  if (typeof rawBody !== "string" || rawBody.length === 0) {
    return { ok: false, reason: "empty_body" };
  }
  if (Buffer.byteLength(rawBody, "utf8") > MAX_PAYLOAD_BYTES) {
    return { ok: false, reason: "payload_too_large" };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { ok: false, reason: "invalid_json" };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, reason: "not_object" };
  }
  const keys = Object.keys(parsed);
  if (keys.length !== 2 || !keys.includes("v") || !keys.includes("m")) {
    return { ok: false, reason: "unexpected_fields" };
  }
  if (parsed.v !== SCHEMA_VERSION) {
    return { ok: false, reason: "unsupported_version" };
  }
  if (typeof parsed.m !== "string" || !allowedMetricsSet.has(parsed.m)) {
    return { ok: false, reason: "unknown_metric" };
  }
  return { ok: true, metric: parsed.m };
}

/**
 * In-memory aggregate counter store mirroring DailyCounters (`date | metric_code | count`)
 * with serialized lock semantics and per-minute global circuit breaker.
 */
export class InMemoryCollector {
  constructor(allowedMetricsSet, options = {}) {
    this.allowed = allowedMetricsSet;
    this.maxPerMinute = options.maxPerMinute ?? MAX_EVENTS_PER_MINUTE;
    this.maxDailyMetric = options.maxDailyMetric ?? MAX_DAILY_METRIC_COUNT;
    this.rows = []; // Array of { date, metric_code, count }
    this.minuteBuckets = new Map();
    this._lockChain = Promise.resolve();
  }

  async handlePost(rawBody, nowDate = new Date()) {
    const validation = validateRequestBody(rawBody, this.allowed);
    if (!validation.ok) {
      return { ok: false, error: validation.reason };
    }

    // Serialize writes like LockService.getScriptLock()
    const resultPromise = this._lockChain.then(() => {
      const minuteKey = Math.floor(nowDate.getTime() / 60000);
      const currentMinuteCount = this.minuteBuckets.get(minuteKey) || 0;
      if (currentMinuteCount >= this.maxPerMinute) {
        return { ok: false, error: "rate_limited" };
      }
      this.minuteBuckets.set(minuteKey, currentMinuteCount + 1);

      const dateStr = nowDate.toISOString().slice(0, 10);
      const metric = validation.metric;
      const existing = this.rows.find((r) => r.date === dateStr && r.metric_code === metric);
      if (existing) {
        if (existing.count >= this.maxDailyMetric) {
          return { ok: false, error: "daily_cap_reached" };
        }
        existing.count += 1;
      } else {
        this.rows.push({ date: dateStr, metric_code: metric, count: 1 });
      }
      return { ok: true };
    });

    this._lockChain = resultPromise.catch(() => {});
    return resultPromise;
  }

  summarizeTrends() {
    const daily = new Map();
    const weekly = new Map();
    const monthly = new Map();

    for (const row of this.rows) {
      daily.set(row.date, (daily.get(row.date) || 0) + row.count);

      // Monday-start week key (UTC)
      const dt = new Date(row.date + "T00:00:00Z");
      const dayOfWeek = (dt.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
      const monday = new Date(dt.getTime() - dayOfWeek * 86400000);
      const weekKey = monday.toISOString().slice(0, 10);
      weekly.set(weekKey, (weekly.get(weekKey) || 0) + row.count);

      const monthKey = row.date.slice(0, 7);
      monthly.set(monthKey, (monthly.get(monthKey) || 0) + row.count);
    }

    return {
      daily: Object.fromEntries(daily),
      weekly: Object.fromEntries(weekly),
      monthly: Object.fromEntries(monthly)
    };
  }
}
