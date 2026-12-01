# Registrar Observation Console — Human Setup & Operations Guide

This guide explains how the site owner creates and operates the private Google Sheets database and Google Apps Script collector for **Stage 3N (Registrar Observation Protocol)**.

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
2. Replace the default `Code.gs` contents with the contents of `observation-collector/Code.gs` from this repository.
3. Click **Save** and name the Apps Script project `Cathedral Observation Collector`.
4. In the function dropdown at the top, select `setupObservationConsole` and click **Run**.
5. Approve the Google authorization prompt for your own account.
   - **Permissions required and why:** Access to the bound Google Sheet (`spreadsheets`) so the script can build the dashboard tabs and increment `DailyCounters`. No Drive-wide sharing or Gmail/Calendar access is requested.
6. Return to your Google Sheet and confirm all 5 tabs were created:
   - `Overview` (KPIs, top projects/content, creator & professional interest signals, broad discovery sources, country status note, chart)
   - `Trends` (Daily 30-day, Weekly 12-week, Monthly 12-month rollups and trend chart)
   - `DailyCounters` (`date | metric_code | count` — the sole write target)
   - `MetricCatalog` (complete 74-metric allowlist)
   - `SetupAndGovernance` (governance & retention notes)

---

## 4. Deploy as a Web App (Only When Ready to Test or Activate)

1. In Apps Script, click **Deploy -> New deployment**.
2. Select type: **Web app**.
3. Configure:
   - **Description:** `Stage 3N Aggregate Collector v2`
   - **Execute as:** `Me` (your owner account — this allows the script to write to your private Sheet without sharing the Sheet itself)
   - **Who has access:** `Anyone` (required so consented browsers can `POST` increments without requiring visitors to sign in to Google)
4. Click **Deploy** and copy the resulting `https://script.google.com/macros/s/.../exec` URL.

---

## 5. Controlled Verification Test (Before Enabling Production)

Before ever enabling production collection on `terminalcathedral.com`:

1. Test `GET` on the Web App URL in a browser or `curl`:
   - Expected response: `{"ok":true,"status":"collector_active","schemaVersion":2}`
   - Confirm **zero** sheet data is returned.
2. Send one controlled test `POST` with `Content-Type: text/plain;charset=UTF-8` and body `{"v":2,"m":"area_software"}`.
   - Confirm `DailyCounters` gets a single row for today's UTC date: `YYYY-MM-DD | area_software | 1`.
3. Send a second identical `POST`.
   - Confirm the same row increments to `2` (no second row created).
4. Send a malformed `POST` such as `{"v":2,"m":"=CMD()"}` or `{"v":2,"m":"area_software","extra":"bad"}`.
   - Confirm it is rejected (`ok: false`) and nothing is written to the sheet.
5. Delete the synthetic test row from `DailyCounters` before going live.

---

## 6. Production Activation (Requires Explicit Human GO LIVE)

Analytics remains **disabled** in this branch (`AGGREGATE_COLLECTOR_URL = ""` in `analytics.js`).

Only after COULD / Layer 1 review and explicit SHOULD / Human GO LIVE authorization:

1. Paste the deployed Web App URL into `AGGREGATE_COLLECTOR_URL` in `analytics.js`.
2. Update the "Current release status" callout box in `privacy/index.html` to reflect that optional statistics are now available (opt-in).
3. Review whether a direct non-LinkedIn privacy contact email should be added to `privacy/index.html`.
4. Merge and verify on `https://terminalcathedral.com/`.

---

## 7. Known Technical & Privacy Limitations

- **Opaque browser transport (`no-cors`):** Google Apps Script Web Apps redirect `POST` responses and do not return custom CORS preflight headers. The client sends a CORS-safelisted simple `POST` (`mode: "no-cors"`, `credentials: "omit"`, `referrerPolicy: "no-referrer"`). The browser cannot read the HTTP response body; delivery must be verified against `DailyCounters` in controlled tests.
- **No visitor/IP deduplication:** Because we store zero visitor IDs and zero IP addresses, deliberate fake clicks below the global rate limit (600/min) cannot be perfectly filtered. This is an intentional privacy tradeoff.
- **Country aggregates unavailable:** GitHub Pages (static) + Google Apps Script (`doPost` does not expose caller IP or geo headers) cannot determine visitor country without adding an IP-processing proxy (such as Cloudflare Workers) or a third-party geolocation SDK. Country statistics are therefore honestly reported as unavailable.
- **Referrer stripping:** Modern browsers, privacy tools, and mobile apps frequently omit `document.referrer`. Missing referrers are recorded as `ref_direct_or_unknown` rather than falsely labeled "Direct".
