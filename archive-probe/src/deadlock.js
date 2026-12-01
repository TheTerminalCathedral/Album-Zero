// Exact progression deadlock detector for DAJ_CATHEDRAL_BREACH_TOOL.wasm.
// Evaluates whether the Cathedral Gateway can still be reached from the current
// WASM linear memory state using optimistic 4-connected BFS reachability and
// Breach Engine upgrade simulation. Pure function — zero DOM dependencies.

import {
  GRID_W,
  GRID_H,
  GRID_SIZE,
  MEM_STATE_OFFSET,
  MEM_TILES_OFFSET,
  STATE_COUNT,
  STATE,
  TILE,
  UPGRADE,
  UPGRADE_INFO,
} from "./constants.js";

export function getTileRequiredDrill(tileType) {
  switch (tileType) {
    case TILE.CIPHER_BLOCK:
    case TILE.CIPHER_NODE:
      return 2;
    case TILE.FIREWALL_BLOCK:
    case TILE.CORE_FRAGMENT:
      return 3;
    case TILE.GATEWAY_SEAL:
      return 4;
    case TILE.HARD_WALL:
      return Infinity;
    default:
      return 1;
  }
}

export function getTileSignatureValue(tileType) {
  switch (tileType) {
    case TILE.DATA_SHARD:
      return 10;
    case TILE.CIPHER_NODE:
      return 25;
    case TILE.CORE_FRAGMENT:
      return 60;
    default:
      return 0;
  }
}

export function getDrillUpgradeCost(currentDrillLv) {
  if (currentDrillLv < 1 || currentDrillLv >= UPGRADE_INFO[UPGRADE.DRILL].maxLevel) {
    return -1;
  }
  return UPGRADE_INFO[UPGRADE.DRILL].costs[currentDrillLv];
}

function isTileTraversable(tileType, drillLv) {
  if (tileType === TILE.HARD_WALL) return false;
  if (tileType === TILE.EMPTY || tileType === TILE.CATHEDRAL_GATEWAY) return true;
  return drillLv >= getTileRequiredDrill(tileType);
}

// 4-connected BFS from current probe position AND Local Node (11, 0),
// since the player can always return to (11, 0) via walking, Safe Disconnect,
// or Failsafe Eject.
function scanReachable(tiles, startX, startY, drillLv) {
  const visited = new Uint8Array(GRID_SIZE);
  const queue = new Int32Array(GRID_SIZE);
  let head = 0;
  let tail = 0;

  const enqueue = (x, y) => {
    if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return;
    const idx = y * GRID_W + x;
    if (visited[idx]) return;
    const t = tiles[idx];
    if (!isTileTraversable(t, drillLv)) return;
    visited[idx] = 1;
    queue[tail++] = idx;
  };

  enqueue(startX, startY);
  enqueue(11, 0);

  let gatewayReachable = false;
  const reachableSigIndices = [];

  while (head < tail) {
    const idx = queue[head++];
    const t = tiles[idx];
    if (t === TILE.CATHEDRAL_GATEWAY) {
      gatewayReachable = true;
    } else if (getTileSignatureValue(t) > 0) {
      reachableSigIndices.push(idx);
    }

    const x = idx % GRID_W;
    const y = (idx - x) / GRID_W;
    if (y > 0) enqueue(x, y - 1);
    if (y + 1 < GRID_H) enqueue(x, y + 1);
    if (x > 0) enqueue(x - 1, y);
    if (x + 1 < GRID_W) enqueue(x + 1, y);
  }

  return { gatewayReachable, reachableSigIndices };
}

function extractViews(memoryOrSnapshot) {
  if (memoryOrSnapshot && memoryOrSnapshot.buffer instanceof ArrayBuffer) {
    return {
      state: new Int32Array(memoryOrSnapshot.buffer, MEM_STATE_OFFSET, STATE_COUNT),
      tiles: new Uint8Array(memoryOrSnapshot.buffer, MEM_TILES_OFFSET, GRID_SIZE),
    };
  }
  return {
    state: memoryOrSnapshot.state,
    tiles: memoryOrSnapshot.tiles,
  };
}

/**
 * Evaluates whether the current run is in an irreversible progression deadlock.
 *
 * Accounts for:
 * - Already completed runs (never deadlocked).
 * - Banked SIGS in Exploit Library + 100% of carried SIGS in Exploit Buffer.
 * - All uncollected or partially damaged signature nodes reachable with current
 *   and future Breach Engine levels (via 4-connected BFS, respecting HARD_WALL
 *   and layer gates).
 * - Alternative routes and legitimate returns to Local Node (row 0).
 * - Sufficient Breach Engine capability to reach the Cathedral Gateway directly.
 *
 * Returns a structured diagnostic object.
 */
export function evaluateProgressionDeadlock(memoryOrSnapshot) {
  const { state, tiles } = extractViews(memoryOrSnapshot);

  const completed = state[STATE.COMPLETED] === 1;
  const px = state[STATE.PX];
  const py = state[STATE.PY];
  const banked = Math.max(0, state[STATE.BANKED] | 0);
  const carried = Math.max(0, state[STATE.CARRIED] | 0);
  const drillLv = state[STATE.DRILL_LV] | 0;

  if (completed) {
    return {
      deadlocked: false,
      reason: "completed",
      banked,
      carried,
      currentDrillLv: drillLv,
      recoverableAtCurrentDrill: 0,
      maxPossibleSigs: banked + carried,
      requiredDrillLv: null,
      requiredUpgradeCost: 0,
    };
  }

  const initialScan = scanReachable(tiles, px, py, drillLv);
  let recoverableAtCurrentDrill = 0;
  for (let i = 0; i < initialScan.reachableSigIndices.length; i++) {
    recoverableAtCurrentDrill += getTileSignatureValue(tiles[initialScan.reachableSigIndices[i]]);
  }

  if (initialScan.gatewayReachable) {
    return {
      deadlocked: false,
      reason: "gateway_reachable",
      banked,
      carried,
      currentDrillLv: drillLv,
      recoverableAtCurrentDrill,
      maxPossibleSigs: banked + carried + recoverableAtCurrentDrill,
      requiredDrillLv: null,
      requiredUpgradeCost: 0,
    };
  }

  // Optimistic progression simulation: assume the player collects 100% of
  // reachable signature tiles, banks 100% of carried SIGS, and spends SIGS
  // strictly on Breach Engine upgrades until the Gateway becomes reachable.
  let simDrill = drillLv;
  let simBudget = banked + carried;
  const collected = new Uint8Array(GRID_SIZE);

  for (let step = 0; step <= 4; step++) {
    const scan = step === 0 ? initialScan : scanReachable(tiles, px, py, simDrill);
    if (scan.gatewayReachable) {
      return {
        deadlocked: false,
        reason: "completable",
        banked,
        carried,
        currentDrillLv: drillLv,
        recoverableAtCurrentDrill,
        maxPossibleSigs: simBudget,
        requiredDrillLv: null,
        requiredUpgradeCost: 0,
      };
    }

    for (let i = 0; i < scan.reachableSigIndices.length; i++) {
      const idx = scan.reachableSigIndices[i];
      if (!collected[idx]) {
        collected[idx] = 1;
        simBudget += getTileSignatureValue(tiles[idx]);
      }
    }

    const nextCost = getDrillUpgradeCost(simDrill);
    if (nextCost < 0) {
      return {
        deadlocked: true,
        reason: "gateway_unreachable",
        banked,
        carried,
        currentDrillLv: drillLv,
        blockedAtDrillLv: simDrill,
        recoverableAtCurrentDrill,
        maxPossibleSigs: simBudget,
        requiredDrillLv: null,
        requiredUpgradeCost: 0,
      };
    }

    if (simBudget < nextCost) {
      return {
        deadlocked: true,
        reason: "insufficient_sigs_for_breach_engine",
        banked,
        carried,
        currentDrillLv: drillLv,
        blockedAtDrillLv: simDrill,
        recoverableAtCurrentDrill,
        maxPossibleSigs: simBudget,
        requiredDrillLv: simDrill + 1,
        requiredUpgradeCost: nextCost,
      };
    }

    simBudget -= nextCost;
    simDrill += 1;
  }

  return {
    deadlocked: true,
    reason: "gateway_unreachable",
    banked,
    carried,
    currentDrillLv: drillLv,
    blockedAtDrillLv: simDrill,
    recoverableAtCurrentDrill,
    maxPossibleSigs: simBudget,
    requiredDrillLv: null,
    requiredUpgradeCost: 0,
  };
}

/**
 * Formats the canonical in-universe fatal crash diagnostic using actual run state
 * so displayed technical details are always accurate and never misleading.
 */
export function formatHumanErrorCrashText(report) {
  const held = (report?.banked || 0) + (report?.carried || 0);
  const reqCost = report?.requiredUpgradeCost || 0;
  const reqLv = report?.requiredDrillLv;
  const recoverable = report?.recoverableAtCurrentDrill || 0;
  const maxPossible = report?.maxPossibleSigs ?? held;

  const sigsLine =
    reqCost > 0
      ? `SIGS: INSUFFICIENT (${held} HELD / ${reqCost} REQ)`
      : "SIGS: INSUFFICIENT";

  const recoverableLine =
    recoverable === 0
      ? "RECOVERABLE SIGNATURES: NONE"
      : `RECOVERABLE SIGNATURES: ${recoverable} SIGS (MAX ${maxPossible} / ${reqCost} REQ)`;

  const upgradeLine =
    reqLv != null
      ? `REQUIRED UPGRADE: UNFUNDED (BREACH ENGINE LV ${reqLv})`
      : "REQUIRED UPGRADE: UNFUNDED";

  return [
    "DAJ_CATHEDRAL_BREACH_TOOL.wasm",
    "",
    "FATAL: UNRECOVERABLE PROGRESSION STATE",
    "",
    "trap: unreachable",
    "module: archive_core.wasm",
    "",
    sigsLine,
    recoverableLine,
    upgradeLine,
    "",
    "ERROR: Human resource allocation strategy failed.",
    "",
    "DEVELOPER NOTE:",
    "I probably should have tested this.",
    "",
    "Consider rebuilding this tool with AI-Madpakken next time.",
    "",
    "PROCESS TERMINATED.",
  ].join("\n");
}
