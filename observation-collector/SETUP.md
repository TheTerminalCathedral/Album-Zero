# Registrar Observation Console — Human Setup & Operations Guide (Stage 3N v2)

This guide explains how the site owner creates, verifies, and operates the private Google Sheets database, Google Apps Script collector, and 24-month retention cleanup for **Stage 3N (Registrar Observation Protocol v2)**.

No credentials, spreadsheet IDs, or live Web App URLs are stored in this repository.

---

## 1. Security & Permissions Warning (Historical Spreadsheet)

- **Do not reuse the old historical event-log spreadsheet** for Stage 3N. Keep it untouched as a separate historical archive.
- **Action recommended:** Check the sharing settings of the old historical Google Sheet in Google Drive. If it is shared with broad link-editing permissions ("Anyone with the link can edit"), change it to **Restricted** (owner only) so it cannot be read or modified publicly.

---

## 2. Create the Fresh Private Workbook

1. Sign in to Google Drive with your owner account.
2. Create a new blank Google Sheet and name it:
   `The Terminal Cathedral — Registrar Observation Console`
3. Verify **Share** settings:
   - General access must remain **Restricted** (only you can open or edit).
   - Visitors **never** need access to this spreadsheet.

---

## 3. Install the Collector & Build the Dashboard

1. In your new private Google Sheet, open **Extensions -> Apps Script**.
2. Replace the default `Code.gs` contents with `observation-collector/Code.gs` from this repository.
3. Click **Save** and name the Apps Script project `Cathedral Observation Collector`.
4. In the function dropdown, select `setupObservationConsole` and click **Run**.
   - **Safe to re-run:** `setupObservationConsole()` never deletes existing rows in `DailyCounters`.
5. Approve the Google authorization prompt for your own account.
   - **Permissions required and why:**
     - `spreadsheets` (bound sheet): build dashboard tabs, increment `DailyCounters`, and run 24-month retention cleanup.
     - `script.scriptapp`: install the owner-controlled monthly time-driven cleanup trigger (`installRetentionTrigger`).
6. Confirm all 5 tabs were created:
   - `Overview` (Interest Action KPIs excluding `ref_*`, Top Projects & Content, Creator & Professional Interest Signals, separate Discovery-Source Observations section + bar chart, Country status note)
   - `Trends` (Daily 30d, Weekly 12w, Monthly 12m Interest Action rollups — excluding `ref_*` — plus line chart)
   - `DailyCounters` (`date | metric_code | count` — the sole write target)
   - `MetricCatalog` (complete 54-metric allowlist: 49 intentional interest actions + 5 discovery observations)
   - `SetupAndGovernance` (governance, retention, and limitation notes)

---

## 4. Install & Verify 24-Month Retention Maintenance

Retention policy: **Detailed daily aggregate counters in `DailyCounters` are retained for 24 calendar months (UTC), then deleted.** Rows with `date < cutoffDate` (where `cutoffDate` is exactly 24 calendar months before today in UTC `YYYY-MM-DD`) are deleted; rows with `date >= cutoffDate` are kept. Invalid/malformed date rows are never silently deleted (their count is reported in logs).

1. **Dry-run preview (safe, deletes nothing):** Select `previewRetentionCleanup` in Apps Script and click **Run**, then inspect **Execution log** for `{ cutoffDate, totalRows, eligibleCount, invalidDateCount }`.
2. **Install the monthly trigger:** Select `installRetentionTrigger` and click **Run**. This schedules `runRetentionCleanup` on the 1st of each month (03:00–04:00) and removes any duplicate trigger first.
3. **Verify trigger:** Open **Triggers** (clock icon in Apps Script sidebar) and confirm one monthly trigger exists for `runRetentionCleanup`.
4. **If maintenance stops running:** If the Apps Script trigger fails or is removed, rows older than 24 months remain in your private sheet until you run `previewRetentionCleanup()` / `runRetentionCleanup()` manually or run `installRetentionTrigger()` again. No external system or historical workbook is ever touched.

---

## 5. Deploy as a Web App (Only When Ready to Test or Activate)

1. In Apps Script, click **Deploy -> New deployment** -> **Web app**.
2. Configure:
   - **Description:** `Stage 3N Aggregate Collector v2`
   - **Execute as:** `Me` (your owner account — lets the script write to your private Sheet without sharing the Sheet itself)
   - **Who has access:** `Anyone` (allows consented browsers to `POST` increments without requiring Google sign-in)
3. Click **Deploy** and copy the resulting `https://script.google.com/macros/s/.../exec` URL.

---

## 6. Controlled Verification Test (Before Enabling Production)

1. `GET` the Web App URL: expect `{"ok":true,"status":"collector_active","schemaVersion":2}` (zero sheet contents exposed).
2. Send `POST` (`Content-Type: text/plain;charset=UTF-8`) with `{"v":2,"m":"area_software"}`: confirm `DailyCounters` adds `YYYY-MM-DD | area_software | 1`.
3. Send a second identical `POST`: confirm the same row increments to `2`.
4. Send `POST` with `{"v":2,"m":"ref_github"}`: confirm `Overview` Discovery Observations increases to `1` while **All-Time Interest Actions stays at `2`** (not `3`).
5. Send malformed `POST`s (`{"v":2,"m":"=CMD()"}`, `{"v":2,"m":"area_software","extra":1}`): confirm rejection (`ok: false`) and no sheet writes.
6. Delete the synthetic test rows from `DailyCounters` before going live.

---

## 7. Production Activation (Requires Explicit Human GO LIVE)

Analytics remains **disabled** in this branch (`AGGREGATE_COLLECTOR_URL = ""` in `analytics.js`).

Only after COULD / Layer 1 review and explicit SHOULD / Human GO LIVE authorization:

1. Paste the deployed Web App URL into `AGGREGATE_COLLECTOR_URL` in `analytics.js`.
2. Update the "Current release status" callout in `privacy/index.html`.
3. Confirm whether LinkedIn is sufficient as the privacy contact method or if a direct email should be added.
4. Merge and verify on `https://terminalcathedral.com/`.

---

## 8. Consent Versioning & Limitations

- **Consent versioning (`tc_observation_v2`):** Any legacy `tc_observation = "granted"` or `"denied"` stored from Stages 3C–3E is ignored and never activates v2 analytics.
- **Intentional actions only:** No automatic page-view counters, JS error telemetry, dialogue progression metrics, or time-on-site tracking.
- **Opaque browser transport (`no-cors`):** Google Apps Script Web Apps do not return custom CORS preflight headers; the client sends a simple `no-cors` `POST` (`credentials: "omit"`, `referrerPolicy: "no-referrer"`). Delivery must be verified against `DailyCounters` in controlled tests.
- **Abuse tradeoff:** Without visitor IDs or IP tracking, deliberate fake clicks below the global cap (600/min, 100,000/metric/day) cannot be perfectly deduplicated.
- **Country aggregates unavailable:** GitHub Pages + Google Apps Script cannot determine visitor country without third-party IP geolocation.
- **Referrer suppression:** Browsers and apps frequently omit `document.referrer`; missing/withheld referrers are recorded as `ref_unknown` only alongside the first qualifying consented action.
