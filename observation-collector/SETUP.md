# Public Observation Ledger — Setup & Operations Guide (Stage 3N — Architecture B1)

This guide covers setup of the **standalone Google Apps Script temporary buffer** (zero Google Sheets!) and the **dedicated public GitHub data repository** (`TheTerminalCathedral/observation-ledger`) for Stage 3N.

> **Authorization reminder:** Do NOT create the GitHub repository, deploy Apps Script, create secrets, or set `AGGREGATE_COLLECTOR_URL` until COULD / Layer 1 review and explicit SHOULD / Human authorization are given.

---

## 1. Historical Spreadsheet Safety

- Do **not** delete or overwrite the old historical analytics workbook supplied separately by the owner.
- Recommended separately: restrict its Google Drive sharing settings to **Restricted** (owner only) if still broadly editable.
- **No Google Sheet is created or required** for the new Architecture B1 system.

---

## 2. Generate the Shared Export Secret

Generate one random 32-byte (64-hex-character) secret locally on the owner's PC (never commit it to Git, never put it in URLs or browser JavaScript):

```powershell
[Convert]::ToHexString((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
```

---

## 3. Standalone Google Apps Script Setup (Zero Google Sheets)

1. Open [script.google.com](https://script.google.com) under the owner's Google account and click **New project** (standalone project — not bound to any Google Sheet).
2. Name the project `Cathedral Observation Relay`.
3. Replace `Code.gs` with the contents of `observation-collector/Code.gs` from this repository and save.
4. Open **Project Settings -> Script Properties -> Add script property**:
   - Property: `EXPORT_SECRET`
   - Value: the 64-character hex secret generated in Step 2.
5. Click **Deploy -> New deployment -> Web app**:
   - **Description:** `Stage 3N Public Ledger Relay v2`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
   - **OAuth scopes:** No Google Drive or Google Sheets scopes are requested!
6. Copy the resulting Web App URL (`https://script.google.com/macros/s/.../exec`).

---

## 4. Dedicated Public GitHub Data Repository Setup

1. Create a new **public** repository under `TheTerminalCathedral`:
   - Name: `observation-ledger` (`https://github.com/TheTerminalCathedral/observation-ledger`)
   - Initialize with a `README.md` and an initial empty `ledger-v2.json`.
2. Copy into `observation-ledger`:
   - `observation-collector/publish-ledger.mjs` -> `scripts/publish-ledger.mjs`
   - `observation-collector/collector-core.mjs` -> `scripts/collector-core.mjs`
   - `observation-collector/workflows/publish-ledger.yml` -> `.github/workflows/publish-ledger.yml`
3. Configure **Repository Secrets** (`Settings -> Secrets and variables -> Actions -> New repository secret`):
   - `OBSERVATION_RELAY_URL`: the deployed Apps Script Web App URL from Step 3.
   - `OBSERVATION_EXPORT_SECRET`: the exact 64-character hex secret from Step 2.
4. Confirm **Settings -> Actions -> General -> Workflow permissions** allows `GITHUB_TOKEN` read/write (or rely on the explicit `permissions: contents: write` in `publish-ledger.yml`). **Zero long-lived GitHub PAT is needed.**

---

## 5. Isolated Integration-Test Procedure (Zero Synthetic Commits in Production Repo)

> **Critical Git-history rule:** NEVER commit synthetic observations to the permanent production `TheTerminalCathedral/observation-ledger` repository. Resetting `ledger-v2.json` does not erase previously committed synthetic counts from public Git history.

Use a **dedicated, disposable staging environment** using only permitted GitHub and Google infrastructure:

1. **Isolated test Apps Script:** Create a separate standalone Apps Script project (`Cathedral Observation Relay TEST`) with its own separate `EXPORT_SECRET` and `/exec` URL.
2. **Isolated test GitHub repository:** Create a separate **private** repository (e.g., `TheTerminalCathedral/observation-ledger-test`) containing the same `scripts/publish-ledger.mjs`, `scripts/collector-core.mjs`, and `.github/workflows/publish-ledger.yml`, configured with the **test** `OBSERVATION_RELAY_URL` and **test** `OBSERVATION_EXPORT_SECRET`.
3. **Health & auth checks against test Apps Script:**
   - `GET` the test Web App URL -> expect `{"ok":true,"status":"collector_active","schemaVersion":2}`.
   - `POST` `{"v":2,"op":"freeze_and_export","secret":"wrong"}` -> expect `{"ok":false,"error":"unauthorized"}`.
4. **Completed-week & privacy checks in test environment:**
   - Seed a completed past-week `wbuf_<Monday-YYYY-MM-DD>` property (e.g., Monday of the previous UTC week) in the test Apps Script with `{"area_software":6,"area_ai":2,"ref_github":5,"ref_unknown":3}` plus a current-week `wbuf_<currentMondayUtc>` property.
   - Trigger **Actions -> Publish Public Observation Ledger -> Run workflow** in `observation-ledger-test`.
   - Verify:
     - Current-week `wbuf_<currentMondayUtc>` was **NOT** frozen or published (zero partial-week disclosure).
     - Completed week was published as one indivisible unit to `observation-ledger-test/ledger-v2.json` with `area_software: 6`, `area_ai: "<5"`, `interest_known_total: 6`, `interest_suppressed_metrics: 1` (subtraction-proof!).
     - `applied_batches` contains only opaque `b_<hex>` -> `<week_start>` (zero day-level `max_date` metadata).
     - Public Actions logs contain ONLY sanitized batch metadata (zero metric names, zero raw counts, zero secrets).
     - Re-running the workflow immediately produces no duplicate counts and `"No ledger changes to commit."`.
     - Acknowledged `batch_*` key is removed from test Apps Script `ScriptProperties`.
5. **Teardown:** Delete or archive `observation-ledger-test` and the test Apps Script deployment after validation. Provision the clean production `TheTerminalCathedral/observation-ledger` repository and production Apps Script with zero synthetic history.

---

## 6. GO LIVE Checklist (Requires Explicit HUMAN Authorization)

1. Confirm all HUMAN decisions on publication cadence (weekly vs. daily), small-count threshold (`<5` vs. exact), public display of `link_linkedin_*`, and privacy contact method.
2. Paste the deployed Apps Script Web App URL into `AGGREGATE_COLLECTOR_URL` in `analytics.js`.
3. Update the "Current release status" callout in `privacy/index.html`.
4. Confirm `/records/observation-ledger/` `data-ledger-src` points to `https://raw.githubusercontent.com/TheTerminalCathedral/observation-ledger/main/ledger-v2.json`.
5. Merge, verify GitHub Pages deployment, and run production smoke tests.
