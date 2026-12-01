/**
 * Pure JavaScript mirror of observation-collector/Code.gs validation, locking,
 * rate-limiting, aggregate counter storage, separated interest/discovery rollups,
 * and 24-month UTC retention cleanup.
 * Used by tests/observation.test.mjs to verify collector behavior offline.
 */

export const SCHEMA_VERSION = 2;
export const MAX_PAYLOAD_BYTES = 128;
export const MAX_EVENTS_PER_MINUTE = 600;
export const MAX_DAILY_METRIC_COUNT = 100000;
export const RETENTION_MONTHS = 24;

export function isValidIsoDate(str) {
  if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return false;
  }
  const [y, m, d] = str.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

export function computeRetentionCutoffUtc(nowDate = new Date(), months = RETENTION_MONTHS) {
  const ref = nowDate instanceof Date ? nowDate : new Date(nowDate);
  const totalMonths = ref.getUTCFullYear() * 12 + ref.getUTCMonth() - months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(ref.getUTCDate(), maxDay);
  const yyyy = String(targetYear).padStart(4, "0");
  const mm = String(targetMonth + 1).padStart(2, "0");
  const dd = String(targetDay).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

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

  /**
   * Mathematically honest dashboard summary:
   * - Interest Action totals & trends strictly EXCLUDE `ref_*` discovery observations.
   * - Discovery-Source Observations are totaled separately.
   */
  summarizeDashboard() {
    let interestTotal = 0;
    let discoveryTotal = 0;
    const daily = new Map();
    const weekly = new Map();
    const monthly = new Map();
    const discoveryByCode = new Map();

    for (const row of this.rows) {
      if (row.metric_code.startsWith("ref_")) {
        discoveryTotal += row.count;
        discoveryByCode.set(row.metric_code, (discoveryByCode.get(row.metric_code) || 0) + row.count);
        continue;
      }
      interestTotal += row.count;
      daily.set(row.date, (daily.get(row.date) || 0) + row.count);

      const dt = new Date(row.date + "T00:00:00Z");
      const dayOfWeek = (dt.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
      const monday = new Date(dt.getTime() - dayOfWeek * 86400000);
      const weekKey = monday.toISOString().slice(0, 10);
      weekly.set(weekKey, (weekly.get(weekKey) || 0) + row.count);

      const monthKey = row.date.slice(0, 7);
      monthly.set(monthKey, (monthly.get(monthKey) || 0) + row.count);
    }

    return {
      interestTotal,
      discoveryTotal,
      discoveryByCode: Object.fromEntries(discoveryByCode),
      interestTrends: {
        daily: Object.fromEntries(daily),
        weekly: Object.fromEntries(weekly),
        monthly: Object.fromEntries(monthly)
      }
    };
  }

  previewRetentionCleanup(nowDate = new Date(), months = RETENTION_MONTHS) {
    const cutoffDate = computeRetentionCutoffUtc(nowDate, months);
    let eligibleCount = 0;
    let invalidDateCount = 0;
    for (const row of this.rows) {
      if (!isValidIsoDate(row.date)) {
        invalidDateCount += 1;
      } else if (row.date < cutoffDate) {
        eligibleCount += 1;
      }
    }
    return {
      cutoffDate,
      totalRows: this.rows.length,
      eligibleCount,
      invalidDateCount
    };
  }

  runRetentionCleanup(nowDate = new Date(), months = RETENTION_MONTHS) {
    const cutoffDate = computeRetentionCutoffUtc(nowDate, months);
    let deletedRows = 0;
    let retainedRows = 0;
    let invalidDateRows = 0;

    const kept = [];
    for (const row of this.rows) {
      if (!isValidIsoDate(row.date)) {
        invalidDateRows += 1;
        kept.push(row); // never silently delete malformed date rows
      } else if (row.date < cutoffDate) {
        deletedRows += 1;
      } else {
        retainedRows += 1;
        kept.push(row);
      }
    }
    this.rows = kept;
    return { cutoffDate, deletedRows, retainedRows, invalidDateRows };
  }
}
