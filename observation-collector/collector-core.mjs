/**
 * The Terminal Cathedral — Architecture B1 Collector Core (Node mirror for local tests)
 *
 * Mirrors standalone Google Apps Script `Code.gs` semantics:
 *   - Direct UTC weekly aggregate buffering (`wbuf_<Monday-YYYY-MM-DD>`)
 *   - Indivisible 1-week frozen batches (`complete_week: true`, opaque `b_<hex>` batch_id)
 *   - Prototype-safe allowlist validation
 *   - Crash-between-write-and-delete recovery (`alreadyFrozenWeeks`)
 *   - Reserved freeze headroom (`MAX_INGEST_STORE_BYTES = 420000`, `MAX_FREEZE_STORE_BYTES = 480000`)
 */

import crypto from "node:crypto";

export const SCHEMA_VERSION = 2;
export const MAX_PAYLOAD_BYTES = 128;
export const MAX_ADMIN_PAYLOAD_BYTES = 512;
export const MAX_EVENTS_PER_MINUTE = 600;
export const MAX_WEEKLY_METRIC_COUNT = 1000000;
export const MAX_INGEST_STORE_BYTES = 420000;
export const MAX_FREEZE_STORE_BYTES = 480000;
export const MAX_PROPERTY_BYTES = 8000;
export const RETENTION_MONTHS = 24;

export const PREFIX_WBUF = "wbuf_";
export const PREFIX_BATCH = "batch_";
export const SECRET_PROP_KEY = "EXPORT_SECRET";

export function isValidIsoDate(str) {
  if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidMondayIsoDate(str) {
  if (!isValidIsoDate(str)) return false;
  const [y, m, d] = str.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 1;
}

export function computeRetentionCutoffUtc(nowDate = new Date(), months = RETENTION_MONTHS) {
  const year = nowDate.getUTCFullYear();
  const month = nowDate.getUTCMonth();
  const day = nowDate.getUTCDate();
  const target = new Date(Date.UTC(year, month - months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

export function getMondayWeekStartUtc(isoDateStr) {
  const [y, m, d] = isoDateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

export function getCurrentWeekStartUtc(nowDate = new Date()) {
  return getMondayWeekStartUtc(nowDate.toISOString().slice(0, 10));
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length === 0) return false;
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function validateObservationBody(rawBody, allowedMetricsSet) {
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
  if (typeof parsed.m !== "string" || parsed.m === "__proto__" || !allowedMetricsSet.has(parsed.m)) {
    return { ok: false, reason: "unknown_metric" };
  }
  return { ok: true, metric: parsed.m };
}

export class InMemoryPropertiesCollector {
  constructor(allowedMetricsSet, options = {}) {
    this.allowed = allowedMetricsSet;
    this.maxPerMinute = options.maxPerMinute ?? MAX_EVENTS_PER_MINUTE;
    this.maxWeeklyMetric = options.maxWeeklyMetric ?? MAX_WEEKLY_METRIC_COUNT;
    this.maxIngestStoreBytes = options.maxIngestStoreBytes ?? options.maxStoreBytes ?? MAX_INGEST_STORE_BYTES;
    this.maxFreezeStoreBytes = options.maxFreezeStoreBytes ?? MAX_FREEZE_STORE_BYTES;
    this.maxPropertyBytes = options.maxPropertyBytes ?? MAX_PROPERTY_BYTES;
    this.props = new Map();
    if (options.exportSecret) {
      this.props.set(SECRET_PROP_KEY, options.exportSecret);
    }
    this.minuteBuckets = new Map();
    this._lockChain = Promise.resolve();
  }

  _estimateStoreBytes() {
    let total = 0;
    for (const [k, v] of this.props.entries()) {
      total += Buffer.byteLength(k, "utf8") + Buffer.byteLength(v, "utf8");
    }
    return total;
  }

  _withLock(fn) {
    const p = this._lockChain.then(fn);
    this._lockChain = p.catch(() => {});
    return p;
  }

  handleGet() {
    return { ok: true, status: "collector_active", schemaVersion: SCHEMA_VERSION };
  }

  async handlePost(rawBody, nowDate = new Date()) {
    if (typeof rawBody !== "string" || rawBody.length === 0 || Buffer.byteLength(rawBody, "utf8") > MAX_ADMIN_PAYLOAD_BYTES) {
      return { ok: false, error: "invalid_request" };
    }
    let parsed;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return { ok: false, error: "invalid_json" };
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "invalid_request" };
    }

    if (Object.prototype.hasOwnProperty.call(parsed, "op") && typeof parsed.op === "string") {
      return this._handleControl(parsed, nowDate);
    }

    const validation = validateObservationBody(rawBody, this.allowed);
    if (!validation.ok) {
      return { ok: false, error: validation.reason };
    }

    return this._withLock(() => {
      const minuteKey = Math.floor(nowDate.getTime() / 60000);
      const currentMin = this.minuteBuckets.get(minuteKey) || 0;
      if (currentMin >= this.maxPerMinute) {
        return { ok: false, error: "rate_limited" };
      }
      this.minuteBuckets.set(minuteKey, currentMin + 1);

      const weekStartUtc = getCurrentWeekStartUtc(nowDate);
      const bufKey = PREFIX_WBUF + weekStartUtc;
      const existingRaw = this.props.get(bufKey);
      const weekCounts = Object.create(null);

      if (existingRaw) {
        const parsedExisting = JSON.parse(existingRaw);
        for (const [k, v] of Object.entries(parsedExisting)) {
          if (this.allowed.has(k) && typeof v === "number" && v > 0) {
            weekCounts[k] = v;
          }
        }
      } else if (this._estimateStoreBytes() >= this.maxIngestStoreBytes) {
        return { ok: false, error: "storage_full" };
      }

      const cur = Number(weekCounts[validation.metric]) || 0;
      if (cur >= this.maxWeeklyMetric) {
        return { ok: false, error: "weekly_cap_reached" };
      }
      weekCounts[validation.metric] = cur + 1;

      const serialized = JSON.stringify(weekCounts);
      if (Buffer.byteLength(serialized, "utf8") > this.maxPropertyBytes) {
        return { ok: false, error: "property_limit" };
      }
      this.props.set(bufKey, serialized);
      return { ok: true };
    });
  }

  _handleControl(parsed, nowDate) {
    const expectedSecret = this.props.get(SECRET_PROP_KEY) || "";
    if (!expectedSecret || !timingSafeEqualStr(parsed.secret, expectedSecret)) {
      return Promise.resolve({ ok: false, error: "unauthorized" });
    }
    if (parsed.v !== SCHEMA_VERSION) {
      return Promise.resolve({ ok: false, error: "unsupported_version" });
    }

    return this._withLock(() => {
      if (parsed.op === "freeze_and_export") {
        return this._freezeAndExportLocked(nowDate);
      }
      if (parsed.op === "ack_batch") {
        if (typeof parsed.batch_id !== "string" || !/^[a-zA-Z0-9_-]{8,64}$/.test(parsed.batch_id)) {
          return { ok: false, error: "invalid_batch_id" };
        }
        const batchKey = PREFIX_BATCH + parsed.batch_id;
        const existed = this.props.has(batchKey);
        if (existed) this.props.delete(batchKey);
        return { ok: true, batch_id: parsed.batch_id, cleared: existed };
      }
      return { ok: false, error: "unknown_op" };
    });
  }

  _freezeAndExportLocked(nowDate) {
    const currentWeekStartUtc = getCurrentWeekStartUtc(nowDate);
    const keys = [...this.props.keys()].sort();
    const batches = [];
    const alreadyFrozenWeeks = new Set();

    for (const k of keys) {
      if (k.startsWith(PREFIX_BATCH)) {
        const b = JSON.parse(this.props.get(k));
        if (b && b.complete_week === true && isValidMondayIsoDate(b.week_start)) {
          batches.push(b);
          alreadyFrozenWeeks.add(b.week_start);
        }
      }
    }

    const completedWeekKeys = [];
    for (const k of keys) {
      if (k.startsWith(PREFIX_WBUF)) {
        const wkStr = k.slice(PREFIX_WBUF.length);
        if (isValidMondayIsoDate(wkStr) && wkStr < currentWeekStartUtc) {
          if (alreadyFrozenWeeks.has(wkStr)) {
            this.props.delete(k);
          } else {
            completedWeekKeys.push(k);
          }
        }
      }
    }

    let storageWarning = null;
    for (const wkKey of completedWeekKeys) {
      const weekStart = wkKey.slice(PREFIX_WBUF.length);
      const counts = JSON.parse(this.props.get(wkKey));
      const committed = this._tryCommitWeeklyBatch(weekStart, counts, wkKey);
      if (!committed.ok) {
        storageWarning = committed.error;
        break;
      }
      batches.push(committed.batch);
    }

    if (storageWarning && batches.length === 0) {
      return { ok: false, error: storageWarning };
    }

    const res = {
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      freeze_boundary_utc: currentWeekStartUtc,
      batches
    };
    if (storageWarning) {
      res.partial = true;
      res.warning = storageWarning;
    }
    return res;
  }

  _tryCommitWeeklyBatch(weekStart, counts, wkKey) {
    const batchId = `b_${crypto.randomBytes(16).toString("hex")}`;
    const batchObj = {
      schemaVersion: SCHEMA_VERSION,
      batch_id: batchId,
      week_start: weekStart,
      complete_week: true,
      counts
    };
    const batchKey = PREFIX_BATCH + batchId;
    const serialized = JSON.stringify(batchObj);
    const addedBytes = Buffer.byteLength(batchKey, "utf8") + Buffer.byteLength(serialized, "utf8");

    if (Buffer.byteLength(serialized, "utf8") > this.maxPropertyBytes) {
      return { ok: false, error: "property_limit_during_freeze" };
    }
    if (this._estimateStoreBytes() + addedBytes > this.maxFreezeStoreBytes) {
      return { ok: false, error: "storage_full_during_freeze" };
    }

    this.props.set(batchKey, serialized);
    this.props.delete(wkKey);
    return { ok: true, batch: batchObj };
  }
}
