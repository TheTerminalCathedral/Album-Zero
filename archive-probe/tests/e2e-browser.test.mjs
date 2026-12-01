// Headless Chrome CDP E2E test suite for Stage 3M (The Human Error Crash)
// and website integration (header RUN trigger + desktop/mobile viewports).
// Run: node archive-probe/tests/e2e-browser.test.mjs

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
};

function findBrowser() {
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      let filePath = path.join(REPO_ROOT, urlPath === "/" ? "index.html" : urlPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      if (!filePath.startsWith(REPO_ROOT) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve);
      this.ws.addEventListener("error", reject);
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method && this.events.has(msg.method)) {
        for (const fn of this.events.get(msg.method)) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.events.has(method)) this.events.set(method, []);
    this.events.get(method).push(fn);
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result?.value;
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeoutMs = 6000, intervalMs = 50) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms`);
}

async function main() {
  const browserPath = findBrowser();
  if (!browserPath) {
    console.error("SKIP: No Chrome/Edge binary found.");
    process.exit(1);
  }

  const { server, baseUrl } = await startStaticServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "stage3m-cdp-"));
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const proc = spawn(
    browserPath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-extensions",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  let cdp = null;
  const exceptions = [];

  try {
    // Wait for CDP endpoint
    const targets = await waitFor(async () => {
      try {
        const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        if (!r.ok) return null;
        const list = await r.json();
        return list.find((t) => t.type === "page") || null;
      } catch {
        return null;
      }
    }, 10000, 100);

    cdp = new CDPClient(targets.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });

    cdp.on("Runtime.exceptionThrown", (params) => {
      exceptions.push(params.exceptionDetails?.text || "Runtime exception");
    });

    // TEST A: Production isolation (window.__ARCHIVE_PROBE__ must be undefined without test flag)
    await cdp.send("Page.navigate", { url: `${baseUrl}/archive-probe/index.html` });
    await waitFor(() => cdp.eval(`document.readyState === "complete"`));
    await sleep(250);
    const prodHook = await cdp.eval(`typeof window.__ARCHIVE_PROBE__`);
    assert.equal(prodHook, "undefined", "Production must not expose window.__ARCHIVE_PROBE__");
    console.log("PASS: Production does not expose window.__ARCHIVE_PROBE__");

    // Enable test-only hook before navigating for automated E2E verification
    const { identifier: hookId } = await cdp.send("Page.addScriptToEvaluateOnNewDocument", {
      source: "window.__ARCHIVE_PROBE_TEST__ = true;",
    });

    // Navigate with test hook + preserve unrelated localStorage + mute audio to test sound-off
    await cdp.send("Page.navigate", { url: `${baseUrl}/archive-probe/index.html` });
    await waitFor(() => cdp.eval(`Boolean(window.__ARCHIVE_PROBE__ && window.__ARCHIVE_PROBE__.wasmReady)`));

    await cdp.eval(`
      localStorage.setItem("unrelated_site_key", "keep_me");
      window.__ARCHIVE_PROBE__._updateSetting({ audio: false, skipBoot: true, reducedMotion: false });
      window.__ARCHIVE_PROBE__.skipBoot();
      document.getElementById("btn-menu-start").click();
    `);

    // TEST B (Cases 7, 11): Trigger genuine deadlock via wrong upgrade (Cargo Lv 2 for 50 SIGS)
    // with audio muted -> verify crash fires once, sound-off respected, no JS exception.
    const crashCheck = await cdp.eval(`
      (async () => {
        const app = window.__ARCHIVE_PROBE__;
        const state = new Int32Array(app.memory.buffer, 0x0000, 25);
        const tiles = new Uint8Array(app.memory.buffer, 0x0400, 24 * 46);
        // Clear all DATA_SHARD (tile 2) so 0 recoverable SIGS remain in Layer 1
        for (let i = 0; i < tiles.length; i++) {
          if (tiles[i] === 2) tiles[i] = 0;
        }
        state[7] = 1; // DRILL_LV = 1
        state[6] = 50; // BANKED = 50 (can afford Cargo Lv 2 = 50, cannot afford Drill Lv 2 = 80)
        state[5] = 0; // CARRIED = 0
        state[1] = 0; // PY = 0 (docked at Local Node)
        app._syncUI();

        let crashAudioCalls = 0;
        let crashAudioPlayed = false;
        const origPlay = app.audio.playHumanErrorCrash.bind(app.audio);
        app.audio.playHumanErrorCrash = () => {
          crashAudioCalls++;
          const res = origPlay();
          crashAudioPlayed = crashAudioPlayed || res;
          return res;
        };

        // Buy Cargo Lv 2 (50 SIGS) -> leaves 0 SIGS, 0 recoverable -> triggers crash!
        app.buyUpgrade(3);

        // Wait for 400ms glitch beat to present modal
        await new Promise((r) => setTimeout(r, 550));

        // Attempt second check -> must NOT trigger again
        const secondTrigger = app._checkProgressionDeadlock();

        const modalHidden = document.getElementById("modal-crash").hidden;
        const crashText = document.getElementById("crash-output").textContent;
        const activeId = document.activeElement?.id;
        const saveExists = localStorage.getItem("tc_archive_probe_save_v1") !== null;
        return { crashAudioCalls, crashAudioPlayed, secondTrigger, modalHidden, crashText, activeId, saveExists };
      })()
    `);

    assert.equal(crashCheck.modalHidden, false, "Crash modal must be visible");
    assert.equal(crashCheck.crashAudioCalls, 1, "Crash sound must be called exactly once");
    assert.equal(crashCheck.crashAudioPlayed, false, "Sound-off setting must prevent audio playback");
    assert.equal(crashCheck.secondTrigger, false, "Crash must not fire a second time for the same run");
    assert.equal(crashCheck.activeId, "btn-crash-return", "Return to Main Menu button must receive focus");
    assert.equal(crashCheck.saveExists, false, "Deadlocked save must be cleared immediately to prevent refresh loop");
    assert.match(crashCheck.crashText, /FATAL: UNRECOVERABLE PROGRESSION STATE/);
    assert.match(crashCheck.crashText, /RECOVERABLE SIGNATURES: NONE/);
    assert.match(crashCheck.crashText, /Consider rebuilding this tool with AI-Madpakken next time\./);
    console.log("PASS: Deadlock triggers controlled crash once, respects sound-off, focuses return button");

    // TEST C (Case 10a): Refresh while on crash modal must NOT crash-loop, and preserves settings + unrelated storage
    await cdp.send("Page.reload");
    await waitFor(() => cdp.eval(`Boolean(window.__ARCHIVE_PROBE__ && window.__ARCHIVE_PROBE__.wasmReady)`));
    await sleep(300);
    const afterRefresh = await cdp.eval(`({
      screen: window.__ARCHIVE_PROBE__.screen,
      crashHidden: document.getElementById("modal-crash").hidden,
      audioSetting: window.__ARCHIVE_PROBE__.settings.audio,
      skipBootSetting: window.__ARCHIVE_PROBE__.settings.skipBoot,
      unrelated: localStorage.getItem("unrelated_site_key"),
      exitHref: document.getElementById("btn-menu-exit").getAttribute("href"),
    })`);
    assert.equal(afterRefresh.screen, "menu", "Reload after crash must land cleanly on Main Menu");
    assert.equal(afterRefresh.crashHidden, true, "Reload must not loop into crash modal");
    assert.equal(afterRefresh.audioSetting, false, "Audio preference must be preserved");
    assert.equal(afterRefresh.skipBootSetting, true, "Skip-boot preference must be preserved");
    assert.equal(afterRefresh.unrelated, "keep_me", "Unrelated localStorage must not be deleted");
    assert.equal(afterRefresh.exitHref, "https://terminalcathedral.com/", "EXIT TO ARCHIVE URL must remain intact");
    console.log("PASS: Refresh after crash avoids crash loop and preserves settings & unrelated storage");

    // TEST D (Cases 8, 9): Trigger crash, click [ RETURN TO MAIN MENU ], then start fresh playable run
    await cdp.eval(`(() => {
      document.getElementById("btn-menu-start").click();
      const app = window.__ARCHIVE_PROBE__;
      const state = new Int32Array(app.memory.buffer, 0x0000, 25);
      const tiles = new Uint8Array(app.memory.buffer, 0x0400, 24 * 46);
      for (let i = 0; i < tiles.length; i++) if (tiles[i] === 2) tiles[i] = 0;
      state[7] = 1; state[6] = 50; state[5] = 0; state[1] = 0;
      app.buyUpgrade(3);
    })()`);
    await waitFor(() => cdp.eval(`!document.getElementById("modal-crash").hidden`));
    await cdp.eval(`document.getElementById("btn-crash-return").click()`);
    const postAck = await cdp.eval(`({
      screen: window.__ARCHIVE_PROBE__.screen,
      bannerTitle: document.getElementById("menu-terminated-title").textContent,
      startText: document.getElementById("btn-menu-start").textContent.trim(),
    })`);
    assert.equal(postAck.screen, "menu");
    assert.match(postAck.bannerTitle, /HUMAN ERROR/);
    assert.equal(postAck.startText, "START INTRUSION");

    // Start fresh game and verify it is playable and not deadlocked
    await cdp.eval(`
      document.getElementById("btn-menu-start").click();
      window.__ARCHIVE_PROBE__.doMove(2); // DIR.DOWN into (11,1)
    `);
    const freshPlay = await cdp.eval(`({
      screen: window.__ARCHIVE_PROBE__.screen,
      crashHidden: document.getElementById("modal-crash").hidden,
      moves: window.__ARCHIVE_PROBE__.wasm.get_state(22),
    })`);
    assert.equal(freshPlay.screen, "game");
    assert.equal(freshPlay.crashHidden, true);
    assert.ok(freshPlay.moves >= 1, "Fresh run after crash must be playable");
    console.log("PASS: Return to Main Menu and fresh New Game work cleanly");

    // TEST E (Case 12): Original Registrar victory ending still works
    await cdp.eval(`(() => {
      const app = window.__ARCHIVE_PROBE__;
      const state = new Int32Array(app.memory.buffer, 0x0000, 25);
      const tiles = new Uint8Array(app.memory.buffer, 0x0400, 24 * 46);
      state[0] = 11; state[1] = 44; state[7] = 4;
      tiles[44 * 24 + 11] = 0;
      app.doMove(2); // Step onto CATHEDRAL_GATEWAY at (11, 45)
    })()`);
    await waitFor(() => cdp.eval(`!document.getElementById("modal-ending").hidden`));
    await cdp.eval(`
      document.getElementById("btn-ending-skip").click();
      document.getElementById("btn-ending-eject").click();
    `);
    await waitFor(() => cdp.eval(`window.__ARCHIVE_PROBE__.screen === "menu"`));
    const regBanner = await cdp.eval(`document.getElementById("menu-terminated-title").textContent`);
    assert.equal(regBanner, "SESSION TERMINATED BY REGISTRAR");
    console.log("PASS: Registrar original successful ending still works");

    // TEST F (Case 13a): Mobile viewport (375x812) usability & no clipped crash text
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await cdp.eval(`(() => {
      window.__ARCHIVE_PROBE__._resetGame({ enterGame: true });
      const app = window.__ARCHIVE_PROBE__;
      const state = new Int32Array(app.memory.buffer, 0x0000, 25);
      const tiles = new Uint8Array(app.memory.buffer, 0x0400, 24 * 46);
      for (let i = 0; i < tiles.length; i++) if (tiles[i] === 2) tiles[i] = 0;
      state[7] = 1; state[6] = 50; state[5] = 0; state[1] = 0;
      app.buyUpgrade(3);
    })()`);
    await waitFor(() => cdp.eval(`!document.getElementById("modal-crash").hidden`));
    const mobileMetrics = await cdp.eval(`(() => {
      const card = document.getElementById("crash-card");
      const out = document.getElementById("crash-output");
      const btn = document.getElementById("btn-crash-return");
      const touch = getComputedStyle(document.getElementById("touch-controls")).display;
      const rect = card.getBoundingClientRect();
      return {
        touchDisplay: touch,
        cardFitsWidth: rect.width <= window.innerWidth,
        outNoHorizontalOverflow: out.scrollWidth <= out.clientWidth + 1,
        btnVisible: btn.getBoundingClientRect().height > 20,
      };
    })()`);
    assert.equal(mobileMetrics.touchDisplay, "flex", "Touch controls must be active on mobile viewport");
    assert.equal(mobileMetrics.cardFitsWidth, true, "Crash card must fit mobile viewport width");
    assert.equal(mobileMetrics.outNoHorizontalOverflow, true, "Crash text must not clip horizontally on mobile");
    assert.equal(mobileMetrics.btnVisible, true, "Return button must be visible on mobile");
    console.log("PASS: Mobile (375x812) viewport & crash layout verified");

    // TEST G (Case 13b): Rest of website + header RUN trigger + confirmation dialog
    await cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: hookId });
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await cdp.send("Page.navigate", { url: `${baseUrl}/index.html` });
    await waitFor(() => cdp.eval(`document.readyState === "complete"`));
    await sleep(300);
    const siteCheck = await cdp.eval(`(() => {
      const trigger = document.querySelector("[data-breach-trigger], #breach-run-btn, .breach-run-trigger, button");
      const allButtons = Array.from(document.querySelectorAll("button, a")).map(el => ({
        id: el.id,
        cls: el.className,
        text: el.textContent.trim().slice(0, 40)
      }));
      const runBtn = Array.from(document.querySelectorAll("button")).find(b => /RUN/i.test(b.textContent));
      if (runBtn) runBtn.click();
      const dialogVisible = Array.from(document.querySelectorAll("dialog, [role='dialog'], [role='alertdialog']"))
        .some(d => !d.hidden && getComputedStyle(d).display !== "none");
      return { hasRunBtn: Boolean(runBtn), dialogVisible, title: document.title };
    })()`);
    assert.equal(siteCheck.hasRunBtn, true, "Website header must still contain RUN trigger");
    assert.equal(siteCheck.dialogVisible, true, "Clicking header RUN trigger must open confirmation dialog");
    console.log("PASS: Main website homepage and header RUN confirmation dialog verified");

    assert.equal(exceptions.length, 0, `Unexpected runtime exceptions: ${exceptions.join("; ")}`);
    console.log("\nALL HEADLESS CHROME E2E CHECKS PASSED (0 runtime exceptions).");
  } finally {
    if (cdp) cdp.close();
    try {
      proc.kill();
    } catch {
      // ignore
    }
    server.close();
    await sleep(250);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore Windows temp lock on browser shutdown
    }
  }
}

main().catch((err) => {
  console.error("E2E FAILURE:", err);
  process.exit(1);
});
