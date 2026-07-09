import {
  TILE, COLS, ROWS, MAZE_X, MAZE_Y,
  PLAYER_SPEED,
  BRIGHTNESS_PER_PLANKTON, BRIGHTNESS_HALF_LIFE,
  
  LURE_PATROL_SPEED, LURE_LINGER,
  LISTENER_PATROL_SPEED, LISTENER_TOP_SPEED, LISTENER_ACCEL, LISTENER_CORNER_SPEED,
  LISTENER_HUNT_DURATION, LISTENER_CLOSE_RANGE, LISTENER_PULSE_INTERVAL,
  FLAREFISH_PATROL_SPEED, FLARE_INTERVAL, FLARE_RADIUS,
  FLARE_BLOOM_DURATION, FLARE_CHARGE_DURATION, FLARE_HUNT_DURATION,
  DRIFTER_SPAWN_INTERVAL, DRIFTER_SPEED, DRIFTER_LIFETIME,
  PLANKTON_SCORE, DRIFTER_SCORE, CLEAR_BONUS,
  INITIAL_LIVES, DEPTH_SPEED_SCALE, DEPTH_SPEED_CAP,
  DIVE_COUNTDOWN_DURATION,
} from "./constants";
import type {
  GameData, TileType, PredatorData, DirectionName, TilePos, Plankton,
} from "./types";
import { generateMazeSafe, isOpen, getNeighbors, worldToTile, isAtTileCenter, tileToWorld } from "./maze";
import {
  emitSonar, emitInk, updateVisibility, isBlinded, getLureDetectRange,
} from "./sensing";
import {
  playEatSound, playSonarSound, playInkSound,
  playPredatorPulseSound, playFlareSound, playDeathSound,
  playDescendSound, playDrifterSound,
} from "./audio";

const dirMap: Record<string, DirectionName> = {
  ArrowDown: "down", ArrowUp: "up", ArrowLeft: "left", ArrowRight: "right",
  s: "down", w: "up", a: "left", d: "down",
  S: "down", W: "up", A: "left", D: "right",
};

const dirReverse: Record<DirectionName, DirectionName> = {
  down: "up", up: "down", left: "right", right: "left",
};

const dirVec: Record<DirectionName, { dx: number; dy: number }> = {
  down: { dx: 0, dy: 1 },
  up: { dx: 0, dy: -1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export function createGame(): GameData {
  const grid = generateMazeSafe();

  let actualWrapRow = 1;
  for (let r = 0; r < ROWS; r++) {
    if (grid[0][r] === "open" && grid[COLS - 1][r] === "open") {
      actualWrapRow = r;
      break;
    }
  }

  const startTile = { col: 17, row: 13 };
  const startPos = tileToWorld(startTile.col, startTile.row);

  const plankton: Plankton[][] = Array.from({ length: COLS }, (_, c) =>
    Array.from({ length: ROWS }, (_, r) => ({
      col: c, row: r,
      eaten: grid[c][r] !== "open" || (c === 0 && r === actualWrapRow) || (c === COLS - 1 && r === actualWrapRow),
    }))
  );

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (grid[c][r] === "den" || grid[c][r] === "den-gate") {
        plankton[c][r].eaten = true;
      }
    }
  }

  const predators: PredatorData[] = [
    createPredator("lure", grid),
    createPredator("listener", grid),
    createPredator("flarefish", grid),
  ];

  return {
    state: "title",
    score: 0,
    lives: INITIAL_LIVES,
    depth: 1,
    grid,
    px: startPos.x,
    py: startPos.y,
    dir: "up",
    desiredDir: "up",
    moving: false,
    animTimer: 0,
    animFrame: 0,
    brightness: 0,
    tileRevealed: Array.from({ length: COLS }, () =>
      Array.from({ length: ROWS }, () => false)
    ),
    plankton,
    predators,
    releaseTimer: 0,
    inkCooldown: 0,
    inkClouds: [],
    sonarCooldown: 0,
    sonarPulses: [],
    flareBlooms: [],
    drifter: null,
    drifterTimer: 0,
    diveTimer: 0,
    clearedTimer: 0,
    menuSelection: 0,
    audioCtx: null,
    muted: false,
    accumulator: 0,
    wrapRow: actualWrapRow,
  };
}

function createPredator(type: "lure" | "listener" | "flarefish", grid: TileType[][]): PredatorData {
  let gateCol = -1;
  let gateRow = -1;
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (grid[c][r] === "den-gate") {
        gateCol = c;
        gateRow = r;
      }
    }
  }
  const pos = tileToWorld(gateCol, gateRow);
  return {
    type,
    px: pos.x,
    py: pos.y,
    speed: getPredatorBaseSpeed(type),
    facing: "down",
    state: "patrol",
    fixTile: null,
    huntTimer: 0,
    released: false,
    moving: false,
    currentSpeed: type === "listener" ? LISTENER_PATROL_SPEED : getPredatorBaseSpeed(type),
    pulseTimer: type === "listener" ? Math.random() * LISTENER_PULSE_INTERVAL : 0,
    flareTimer: type === "flarefish" ? FLARE_INTERVAL * 0.5 : 0,
    flarePhase: "idle",
    flarePhaseTimer: 0,
    bobTimer: 0,
    animTimer: 0,
    animFrame: 0,
  };
}

function getPredatorBaseSpeed(type: "lure" | "listener" | "flarefish"): number {
  switch (type) {
    case "lure": return LURE_PATROL_SPEED;
    case "listener": return LISTENER_PATROL_SPEED;
    case "flarefish": return FLAREFISH_PATROL_SPEED;
  }
}

function denPos(g: GameData): { x: number; y: number } {
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (g.grid[c][r] === "den-gate") {
        return tileToWorld(c, r);
      }
    }
  }
  return tileToWorld(17, 6);
}

export function resetForLife(g: GameData) {
  g.state = "dive";
  g.diveTimer = DIVE_COUNTDOWN_DURATION;
  const startTile = { col: 17, row: 13 };
  const startPos = tileToWorld(startTile.col, startTile.row);
  g.px = startPos.x;
  g.py = startPos.y;
  g.dir = "up";
  g.desiredDir = "up";
  g.moving = false;
  g.brightness = 0;
  g.inkClouds = [];
  g.sonarPulses = [];
  g.flareBlooms = [];
  g.sonarCooldown = 0;
  g.inkCooldown = 0;
  g.releaseTimer = 0;
  g.drifter = null;
  g.drifterTimer = 0;

  const den = denPos(g);
  for (const p of g.predators) {
    p.px = den.x;
    p.py = den.y;
    p.state = "patrol";
    p.fixTile = null;
    p.huntTimer = 0;
    p.released = false;
    p.currentSpeed = getPredatorBaseSpeed(p.type);
    p.facing = "down";
    p.pulseTimer = p.type === "listener" ? Math.random() * LISTENER_PULSE_INTERVAL : 0;
    p.flareTimer = p.type === "flarefish" ? FLARE_INTERVAL * 0.5 : 0;
    p.flarePhase = "idle";
    p.flarePhaseTimer = 0;
  }
}

export function resetForDepth(g: GameData) {
  g.depth++;
  g.state = "dive";
  g.diveTimer = DIVE_COUNTDOWN_DURATION;
  g.grid = generateMazeSafe();

  let actualWrapRow = 1;
  for (let r = 0; r < ROWS; r++) {
    if (g.grid[0][r] === "open" && g.grid[COLS - 1][r] === "open") {
      actualWrapRow = r;
      break;
    }
  }
  g.wrapRow = actualWrapRow;

  const startTile = { col: 17, row: 13 };
  const startPos = tileToWorld(startTile.col, startTile.row);
  g.px = startPos.x;
  g.py = startPos.y;
  g.dir = "up";
  g.desiredDir = "up";
  g.moving = false;
  g.brightness = 0;
  g.tileRevealed = Array.from({ length: COLS }, () =>
    Array.from({ length: ROWS }, () => false)
  );
  g.plankton = Array.from({ length: COLS }, (_, c) =>
    Array.from({ length: ROWS }, (_, r) => ({
      col: c, row: r,
      eaten: g.grid[c][r] !== "open" || (c === 0 && r === actualWrapRow) || (c === COLS - 1 && r === actualWrapRow),
    }))
  );
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (g.grid[c][r] === "den" || g.grid[c][r] === "den-gate") {
        g.plankton[c][r].eaten = true;
      }
    }
  }
  g.inkClouds = [];
  g.sonarPulses = [];
  g.flareBlooms = [];
  g.sonarCooldown = 0;
  g.inkCooldown = 0;
  g.releaseTimer = 0;
  g.drifter = null;
  g.drifterTimer = 0;

  const den = denPos(g);
  for (const p of g.predators) {
    p.px = den.x;
    p.py = den.y;
    p.state = "patrol";
    p.fixTile = null;
    p.huntTimer = 0;
    p.released = false;
    p.currentSpeed = getPredatorBaseSpeed(p.type);
    p.facing = "down";
    p.pulseTimer = p.type === "listener" ? Math.random() * LISTENER_PULSE_INTERVAL : 0;
    p.flareTimer = p.type === "flarefish" ? FLARE_INTERVAL * 0.5 : 0;
    p.flarePhase = "idle";
    p.flarePhaseTimer = 0;
  }
}

export function newGame(g: GameData) {
  Object.assign(g, createGame());
  g.state = "dive";
  g.diveTimer = DIVE_COUNTDOWN_DURATION;
}

export function updateGame(g: GameData, dt: number): void {
  if (g.state !== "playing" && g.state !== "dive") return;

  updateVisibility(g, dt);

  if (g.state === "dive") {
    g.diveTimer = Math.max(0, g.diveTimer - dt);
    if (g.diveTimer <= 0) {
      g.state = "playing";
    }
    return;
  }

  g.releaseTimer += dt;
  const speedScale = getPredatorScale(g.depth);
  for (const p of g.predators) {
    const releaseTime = p.type === "lure" ? 0 : p.type === "listener" ? 5 : 10;
    if (g.releaseTimer >= releaseTime && !p.released) {
      releasePredator(p, g, speedScale);
    }
  }

  g.brightness *= Math.pow(0.5, dt / BRIGHTNESS_HALF_LIFE);
  if (g.brightness < 0.01) g.brightness = 0;

  updatePlayer(g, dt);
  updatePredators(g, dt, speedScale);
  updateDrifter(g, dt);
  checkCollisions(g);
  checkTrenchCleared(g);
}

function getPredatorScale(depth: number): number {
  return Math.min(1 + DEPTH_SPEED_SCALE * (depth - 1), DEPTH_SPEED_CAP);
}

function releasePredator(p: PredatorData, g: GameData, speedScale: number) {
  const den = denPos(g);
  p.px = den.x;
  p.py = den.y;
  p.facing = "up";
  p.state = "patrol";
  p.released = true;
  p.speed = getPredatorBaseSpeed(p.type) * speedScale;
  p.currentSpeed = p.speed;
}

function updatePlayer(g: GameData, dt: number) {
  const vec = dirVec[g.dir];
  let moved = false;

  let nx = g.px + vec.dx * PLAYER_SPEED * dt;
  let ny = g.py + vec.dy * PLAYER_SPEED * dt;

  const wrapResult = applyWrap(nx, ny, g);
  nx = wrapResult.x;
  ny = wrapResult.y;

  const nextTile = worldToTile(nx, ny);
  if (isOpen(g.grid, nextTile.col, nextTile.row)) {
    g.px = nx;
    g.py = ny;
    moved = true;
  } else {
    const curTile = worldToTile(g.px, g.py);
    const cx = MAZE_X + curTile.col * TILE + TILE / 2;
    const cy = MAZE_Y + curTile.row * TILE + TILE / 2;
    if (vec.dx !== 0) g.px = cx;
    if (vec.dy !== 0) g.py = cy;
    moved = false;
  }

  if (isAtTileCenter(g.px, g.py)) {
    const curTile = worldToTile(g.px, g.py);
    const desVec = dirVec[g.desiredDir];

    if (g.desiredDir === dirReverse[g.dir]) {
      g.dir = g.desiredDir;
      g.moving = true;
    } else {
      const targetTile = {
        col: curTile.col + desVec.dx,
        row: curTile.row + desVec.dy,
      };
      if (isOpen(g.grid, targetTile.col, targetTile.row)) {
        g.dir = g.desiredDir;
        g.moving = true;
      } else {
        const aheadTile = {
          col: curTile.col + vec.dx,
          row: curTile.row + vec.dy,
        };
        if (!isOpen(g.grid, aheadTile.col, aheadTile.row)) {
          g.moving = false;
        } else {
          g.moving = true;
        }
      }
    }
  }

  if (g.desiredDir === dirReverse[g.dir] && !isAtTileCenter(g.px, g.py)) {
    g.dir = g.desiredDir;
    g.moving = true;
  }

  if (moved || g.moving) {
    g.animTimer += dt;
    if (g.animTimer >= 0.1) {
      g.animTimer -= 0.1;
      g.animFrame = g.animFrame === 0 ? 1 : 0;
    }
  } else {
    g.animFrame = 0;
    g.animTimer = 0;
  }

  const tile = worldToTile(g.px, g.py);
  if (tile.col >= 0 && tile.col < COLS && tile.row >= 0 && tile.row < ROWS) {
    if (g.plankton[tile.col][tile.row] && !g.plankton[tile.col][tile.row].eaten) {
      g.plankton[tile.col][tile.row].eaten = true;
      g.score += PLANKTON_SCORE;
      g.brightness = Math.min(1, g.brightness + BRIGHTNESS_PER_PLANKTON);
      playEatSound();
    }
  }

  if (g.drifter && g.drifter.visible) {
    const dx = g.px - g.drifter.px;
    const dy = g.py - g.drifter.py;
    if (Math.sqrt(dx * dx + dy * dy) < TILE) {
      g.score += DRIFTER_SCORE;
      g.drifter = null;
      playDrifterSound();
    }
  }
}

function applyWrap(x: number, y: number, g: GameData): { x: number; y: number } {
  const tileX = (x - MAZE_X) / TILE;
  const tileY = (y - MAZE_Y) / TILE;
  const r = Math.round(tileY);
  if (tileX < -0.5 && r === g.wrapRow && g.grid[0][g.wrapRow] === "open") {
    return { x: x + COLS * TILE, y };
  }
  if (tileX > COLS - 0.5 && r === g.wrapRow && g.grid[COLS - 1][g.wrapRow] === "open") {
    return { x: x - COLS * TILE, y };
  }
  return { x, y };
}

function updatePredators(g: GameData, dt: number, speedScale: number) {
  for (const p of g.predators) {
    if (!p.released) continue;
    updatePredatorSense(p, g, dt);
    updatePredatorMovement(p, g, dt, speedScale);
    updatePredatorTimers(p, g, dt);
  }
}

function updatePredatorSense(p: PredatorData, g: GameData, dt: number) {
  const playerTile = worldToTile(g.px, g.py);

  switch (p.type) {
    case "lure": {
      const range = getLureDetectRange(g.brightness);
      const dx = g.px - p.px;
      const dy = g.py - p.py;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= range && !isBlinded(g, p.px, p.py, g.px, g.py)) {
        if (lineOfSightCheck(g.grid, p.px, p.py, g.px, g.py)) {
          p.fixTile = playerTile;
          p.huntTimer = LURE_LINGER;
          p.state = "hunt";
        }
      } else if (p.state === "hunt") {
        p.huntTimer -= dt;
        if (p.huntTimer <= 0) {
          p.state = "patrol";
          p.fixTile = null;
        }
      }
      break;
    }
    case "listener": {
      const dx = g.px - p.px;
      const dy = g.py - p.py;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= LISTENER_CLOSE_RANGE) {
        p.fixTile = playerTile;
        p.huntTimer = LISTENER_HUNT_DURATION;
        p.state = "hunt";
      } else if (p.state === "hunt") {
        p.huntTimer -= dt;
        if (p.huntTimer <= 0) {
          p.state = "patrol";
          p.fixTile = null;
        }
      }
      break;
    }
    case "flarefish": {
      if (p.state === "hunt") {
        p.huntTimer -= dt;
        if (p.huntTimer <= 0) {
          p.state = "patrol";
          p.fixTile = null;
        }
      }
      break;
    }
  }
}

function lineOfSightCheck(grid: TileType[][], x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  let px = x0;
  let py = y0;

  while (true) {
    const nc = Math.floor((px - MAZE_X) / TILE);
    const nr = Math.floor((py - MAZE_Y) / TILE);

    if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS && grid[nc][nr] === "wall") {
      const sc = Math.floor((x0 - MAZE_X) / TILE);
      const sr = Math.floor((y0 - MAZE_Y) / TILE);
      if (nc !== sc || nr !== sr) return false;
    }

    if (Math.abs(px - x1) < 1 && Math.abs(py - y1) < 1) break;

    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; px += sx; }
    if (e2 < dx) { err += dx; py += sy; }
  }

  return true;
}

function updatePredatorMovement(p: PredatorData, g: GameData, dt: number, speedScale: number) {
  if (p.type === "listener") {
    updateListenerMovement(p, g, dt);
  } else {
    updateNormalPredatorMovement(p, g, dt, speedScale);
  }
}

function updateNormalPredatorMovement(p: PredatorData, g: GameData, dt: number, speedScale: number) {
  const speed = p.speed * speedScale;
  if (!isAtTileCenter(p.px, p.py)) {
    const vec = dirVec[p.facing];
    p.px += vec.dx * speed * dt;
    p.py += vec.dy * speed * dt;
    p.animTimer += dt;
    if (p.animTimer >= 0.15) {
      p.animTimer -= 0.15;
      p.animFrame = p.animFrame === 0 ? 1 : 0;
    }
    return;
  }

  const curTile = worldToTile(p.px, p.py);
  const neighbors = getNeighbors(g.grid, curTile.col, curTile.row);
  const reverse = dirReverse[p.facing];
  const forwardNeighbors = neighbors.filter((n) => {
    const dx = n.col - curTile.col;
    const dy = n.row - curTile.row;
    const d: DirectionName = dy > 0 ? "down" : dy < 0 ? "up" : dx > 0 ? "right" : "left";
    return d !== reverse || neighbors.length === 1;
  });

  if (forwardNeighbors.length === 0) {
    p.facing = reverse;
    p.moving = true;
    return;
  }

  let chosen: TilePos;
  if (p.state === "hunt" && p.fixTile) {
    chosen = forwardNeighbors.reduce((best, n) => {
      const bestDist = Math.abs(best.col - p.fixTile!.col) + Math.abs(best.row - p.fixTile!.row);
      const nDist = Math.abs(n.col - p.fixTile!.col) + Math.abs(n.row - p.fixTile!.row);
      return nDist < bestDist ? n : best;
    });
  } else {
    chosen = forwardNeighbors[Math.floor(Math.random() * forwardNeighbors.length)];
  }

  const dx = chosen.col - curTile.col;
  const dy = chosen.row - curTile.row;
  if (dy > 0) p.facing = "down";
  else if (dy < 0) p.facing = "up";
  else if (dx > 0) p.facing = "right";
  else p.facing = "left";

  const vec = dirVec[p.facing];
  p.px += vec.dx * speed * dt;
  p.py += vec.dy * speed * dt;

  const wrapResult = applyWrap(p.px, p.py, g);
  p.px = wrapResult.x;
  p.py = wrapResult.y;

  p.animTimer += dt;
  if (p.animTimer >= 0.15) {
    p.animTimer -= 0.15;
    p.animFrame = p.animFrame === 0 ? 1 : 0;
  }
}

function updateListenerMovement(p: PredatorData, g: GameData, dt: number) {
  if (p.state === "hunt") {
    p.currentSpeed = Math.min(LISTENER_TOP_SPEED, p.currentSpeed + LISTENER_ACCEL * dt);
  } else {
    p.currentSpeed = Math.max(LISTENER_PATROL_SPEED, p.currentSpeed - LISTENER_ACCEL * dt);
  }
  const speed = p.currentSpeed * getPredatorScale(g.depth);

  if (!isAtTileCenter(p.px, p.py)) {
    const vec = dirVec[p.facing];
    p.px += vec.dx * speed * dt;
    p.py += vec.dy * speed * dt;
    p.animTimer += dt;
    if (p.animTimer >= 0.15) {
      p.animTimer -= 0.15;
      p.animFrame = p.animFrame === 0 ? 1 : 0;
    }
    return;
  }

  const curTile = worldToTile(p.px, p.py);
  const neighbors = getNeighbors(g.grid, curTile.col, curTile.row);
  const reverse = dirReverse[p.facing];

  const forwardNeighbors = neighbors.filter((n) => {
    const dx = n.col - curTile.col;
    const dy = n.row - curTile.row;
    const d: DirectionName = dy > 0 ? "down" : dy < 0 ? "up" : dx > 0 ? "right" : "left";
    return d !== reverse || neighbors.length === 1;
  });

  if (forwardNeighbors.length === 0) {
    p.facing = reverse;
    return;
  }

  let chosen: TilePos;
  if (p.state === "hunt" && p.fixTile) {
    chosen = forwardNeighbors.reduce((best, n) => {
      const bestDist = Math.abs(best.col - p.fixTile!.col) + Math.abs(best.row - p.fixTile!.row);
      const nDist = Math.abs(n.col - p.fixTile!.col) + Math.abs(n.row - p.fixTile!.row);
      return nDist < bestDist ? n : best;
    });
  } else {
    chosen = forwardNeighbors[Math.floor(Math.random() * forwardNeighbors.length)];
  }

  const dx = chosen.col - curTile.col;
  const dy = chosen.row - curTile.row;
  let newFacing: DirectionName;
  if (dy > 0) newFacing = "down";
  else if (dy < 0) newFacing = "up";
  else if (dx > 0) newFacing = "right";
  else newFacing = "left";

  if (newFacing !== p.facing && p.currentSpeed > LISTENER_CORNER_SPEED) {
    const straightNeighbor = forwardNeighbors.find((n) => {
      const ndx = n.col - curTile.col;
      const ndy = n.row - curTile.row;
      const nd: DirectionName = ndy > 0 ? "down" : ndy < 0 ? "up" : ndx > 0 ? "right" : "left";
      return nd === p.facing;
    });
    if (straightNeighbor) {
      chosen = straightNeighbor;
    } else {
      p.facing = newFacing;
    }
  } else {
    p.facing = newFacing;
  }

  const vec = dirVec[p.facing];
  p.px += vec.dx * speed * dt;
  p.py += vec.dy * speed * dt;

  const wrapResult = applyWrap(p.px, p.py, g);
  p.px = wrapResult.x;
  p.py = wrapResult.y;

  p.animTimer += dt;
  if (p.animTimer >= 0.15) {
    p.animTimer -= 0.15;
    p.animFrame = p.animFrame === 0 ? 1 : 0;
  }
}

function updatePredatorTimers(p: PredatorData, g: GameData, dt: number) {
  if (p.type === "listener") {
    p.pulseTimer += dt;
    if (p.pulseTimer >= LISTENER_PULSE_INTERVAL) {
      p.pulseTimer = 0;
      playPredatorPulseSound();
    }
  }

  if (p.type === "flarefish") {
    p.flareTimer += dt;
    if (p.flarePhase === "idle" && p.flareTimer >= FLARE_INTERVAL) {
      p.flarePhase = "charge";
      p.flarePhaseTimer = FLARE_CHARGE_DURATION;
      p.flareTimer = 0;
    } else if (p.flarePhase === "charge") {
      p.flarePhaseTimer -= dt;
      if (p.flarePhaseTimer <= 0) {
        p.flarePhase = "bloom";
        p.flarePhaseTimer = FLARE_BLOOM_DURATION;
        g.flareBlooms.push({
          x: p.px,
          y: p.py,
          timer: FLARE_BLOOM_DURATION,
          phase: "bloom",
        });
        playFlareSound();
        const dx = g.px - p.px;
        const dy = g.py - p.py;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= FLARE_RADIUS && !isBlinded(g, p.px, p.py, g.px, g.py)) {
          p.fixTile = worldToTile(g.px, g.py);
          p.huntTimer = FLARE_HUNT_DURATION;
          p.state = "hunt";
        }
      }
    } else if (p.flarePhase === "bloom") {
      p.flarePhaseTimer -= dt;
      if (p.flarePhaseTimer <= 0) {
        p.flarePhase = "idle";
        p.flarePhaseTimer = 0;
      }
    }
  }

  if (p.type === "lure" && p.state === "patrol") {
    p.bobTimer += dt;
  }
}

function updateDrifter(g: GameData, dt: number) {
  if (g.drifter) {
    g.drifter.timer -= dt;
    if (g.drifter.timer <= 0) {
      g.drifter = null;
    } else {
      const vec = dirVec[g.drifter.dir];
      g.drifter.px += vec.dx * DRIFTER_SPEED * dt;
      g.drifter.py += vec.dy * DRIFTER_SPEED * dt;

      const tile = worldToTile(g.drifter.px, g.drifter.py);
      if (tile.col !== g.drifter.col || tile.row !== g.drifter.row) {
        g.drifter.col = tile.col;
        g.drifter.row = tile.row;
        const neighbors = getNeighbors(g.grid, tile.col, tile.row);
        const reverse = dirReverse[g.drifter.dir];
        const forward = neighbors.filter((n) => {
          const dx = n.col - tile.col;
          const dy = n.row - tile.row;
          const d: DirectionName = dy > 0 ? "down" : dy < 0 ? "up" : dx > 0 ? "right" : "left";
          return d !== reverse || neighbors.length === 1;
        });
        if (forward.length > 0) {
          const chosen = forward[Math.floor(Math.random() * forward.length)];
          const dx = chosen.col - tile.col;
          const dy = chosen.row - tile.row;
          if (dy > 0) g.drifter.dir = "down";
          else if (dy < 0) g.drifter.dir = "up";
          else if (dx > 0) g.drifter.dir = "right";
          else g.drifter.dir = "left";
        }
      }
    }
  } else {
    g.drifterTimer += dt;
    if (g.drifterTimer >= DRIFTER_SPAWN_INTERVAL) {
      g.drifterTimer = 0;
      spawnDrifter(g);
    }
  }
}

function spawnDrifter(g: GameData) {
  const den = denPos(g);
  const startTile = worldToTile(den.x, den.y);
  g.drifter = {
    px: den.x,
    py: den.y,
    col: startTile.col,
    row: startTile.row,
    dir: "up",
    timer: DRIFTER_LIFETIME,
    visible: true,
  };
}

function checkCollisions(g: GameData) {
  for (const p of g.predators) {
    if (!p.released) continue;
    const dx = g.px - p.px;
    const dy = g.py - p.py;
    if (Math.sqrt(dx * dx + dy * dy) < TILE * 0.7) {
      g.lives--;
      playDeathSound();
      if (g.lives <= 0) {
        g.state = "game-over";
      } else {
        resetForLife(g);
      }
      return;
    }
  }
}

function checkTrenchCleared(g: GameData) {
  let allEaten = true;
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (g.plankton[c][r] && !g.plankton[c][r].eaten) {
        allEaten = false;
        break;
      }
    }
    if (!allEaten) break;
  }
  if (allEaten && g.state === "playing") {
    g.score += CLEAR_BONUS;
    playDescendSound();
    g.state = "cleared";
    g.clearedTimer = 2;
  }
}

export function handleSonar(g: GameData) {
  if (g.state !== "playing") return;
  emitSonar(g);
  playSonarSound();

  for (const p of g.predators) {
    if (p.type === "listener" && p.released) {
      const playerTile = worldToTile(g.px, g.py);
      p.fixTile = playerTile;
      p.huntTimer = LISTENER_HUNT_DURATION;
      p.state = "hunt";
    }
  }
}

export function handleInk(g: GameData) {
  if (g.state !== "playing") return;
  emitInk(g);
  playInkSound();
}

export function handleInput(g: GameData, key: string) {
  const dir = dirMap[key];
  if (dir) {
    g.desiredDir = dir;
    return;
  }

  switch (key) {
    case " ":
      if (g.state === "playing") handleSonar(g);
      break;
    case "Shift":
      if (g.state === "playing") handleInk(g);
      break;
    case "Escape":
    case "p":
    case "P":
      if (g.state === "playing") {
        g.state = "paused";
        g.menuSelection = 0;
      } else if (g.state === "paused") {
        g.state = "playing";
      }
      break;
    case "m":
    case "M":
      g.muted = !g.muted;
      break;
  }
}