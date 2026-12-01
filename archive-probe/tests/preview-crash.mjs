// Developer-only local preview helper for Stage 3M (The Human Error Crash).
// NOT loaded by production HTML and exposes NO production debug hooks.
//
// Usage:
//   node archive-probe/tests/preview-crash.mjs
// Then open the printed http://127.0.0.1:<port>/__dev_seed_deadlock URL in your
// browser, click CONTINUE INTRUSION, and click COMPILE LV 2 (50 SIGS) on
// EXPLOIT BUFFER (instead of Breach Engine Lv 2) to trigger the crash with audio.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_SEED,
  GRID_SIZE,
  MEM_STATE_OFFSET,
  MEM_TILES_OFFSET,
  STATE_COUNT,
  STATE,
  TILE,
} from "../src/constants.js";
import { SAVE_KEY, serializeWasmState } from "../src/storage.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const WASM_PATH = path.resolve(__dirname, "../src/archive_core.wasm");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json; charset=utf-8",
};

async function buildOneClickDeadlockSave() {
  const bytes = fs.readFileSync(WASM_PATH);
  const { instance } = await WebAssembly.instantiate(bytes);
  const wasm = instance.exports;
  wasm.init_world(DEFAULT_SEED);

  const state = new Int32Array(wasm.memory.buffer, MEM_STATE_OFFSET, STATE_COUNT);
  const tiles = new Uint8Array(wasm.memory.buffer, MEM_TILES_OFFSET, GRID_SIZE);

  // Clear all Layer 1 DATA_SHARDs, leave player at Local Node with 80 banked SIGS
  // and Drill Lv 1. Buying Breach Engine Lv 2 (80) would succeed; buying Exploit
  // Buffer Lv 2 (50) leaves 30 SIGS and 0 recoverable signatures -> instant deadlock!
  for (let i = 0; i < GRID_SIZE; i++) {
    if (tiles[i] === TILE.DATA_SHARD) tiles[i] = TILE.EMPTY;
  }
  state[STATE.DRILL_LV] = 1;
  state[STATE.BANKED] = 80;
  state[STATE.CARRIED] = 0;
  state[STATE.TILES_DUG] = 42;
  state[STATE.MAX_DEPTH] = 14;
  wasm.update_visibility();

  return serializeWasmState(wasm.memory, { playTimeSec: 120 });
}

const payload = await buildOneClickDeadlockSave();
const payloadJson = JSON.stringify(payload);

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);

  if (urlPath === "/__dev_seed_deadlock") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Stage 3M Crash Preview</title></head>
<body style="background:#06080c;color:#c2cddb;font-family:monospace;padding:24px;">
<p>Seeding one-click deadlock test save into localStorage...</p>
<script>
  localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(payloadJson)});
  window.location.replace("/archive-probe/index.html");
</script>
</body></html>`);
    return;
  }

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

const port = Number(process.env.PORT) || 4173;
server.listen(port, "127.0.0.1", () => {
  console.log("Stage 3M Human Error Crash preview server running:");
  console.log(`  Open: http://127.0.0.1:${port}/__dev_seed_deadlock`);
  console.log("  Steps: Click CONTINUE INTRUSION -> click COMPILE LV 2 (50 SIGS) on EXPLOIT BUFFER.");
  console.log("  Press Ctrl+C to stop.");
});
