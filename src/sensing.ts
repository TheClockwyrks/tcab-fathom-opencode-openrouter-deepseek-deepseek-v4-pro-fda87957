import { TILE, COLS, ROWS, MAZE_X, MAZE_Y, VISION_BASE, VISION_MAX, SONAR_RANGE_BASE, SONAR_MARK_DURATION, SONAR_COOLDOWN, INK_COOLDOWN, INK_RADIUS, INK_DURATION, COLORS } from "./constants";
import type { GameData, TileType, Visibility } from "./types";
import { isPassableOrDenCheck } from "./maze";

export function getLightRadius(brightness: number): number {
  return VISION_BASE + (VISION_MAX - VISION_BASE) * brightness;
}

export function getLureDetectRange(brightness: number): number {
  return 128 + 192 * brightness;
}

function lineOfSight(grid: TileType[][], x0: number, y0: number, x1: number, y1: number): boolean {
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

export function computeLitTiles(
  grid: TileType[][],
  px: number,
  py: number,
  brightness: number
): boolean[][] {
  const radius = getLightRadius(brightness);
  const lit: boolean[][] = Array.from({ length: COLS }, () =>
    Array.from({ length: ROWS }, () => false)
  );

  const pc = Math.floor((px - MAZE_X) / TILE);
  const pr = Math.floor((py - MAZE_Y) / TILE);
  const tileRadius = Math.ceil(radius / TILE) + 1;

  for (let dc = -tileRadius; dc <= tileRadius; dc++) {
    for (let dr = -tileRadius; dr <= tileRadius; dr++) {
      const c = pc + dc;
      const r = pr + dr;
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;

      const cx = MAZE_X + c * TILE + TILE / 2;
      const cy = MAZE_Y + r * TILE + TILE / 2;
      const dist = Math.sqrt((cx - px) ** 2 + (cy - py) ** 2);

      if (dist <= radius) {
        if (lineOfSight(grid, px, py, cx, cy)) {
          lit[c][r] = true;
        }
      }
    }
  }

  return lit;
}

export function floodSonar(
  grid: TileType[][],
  startCol: number,
  startRow: number,
  range: number
): boolean[][] {
  const flooded: boolean[][] = Array.from({ length: COLS }, () =>
    Array.from({ length: ROWS }, () => false)
  );

  const dist: number[][] = Array.from({ length: COLS }, () =>
    Array.from({ length: ROWS }, () => Infinity)
  );

  const queue: [number, number, number][] = [];
  queue.push([startCol, startRow, 0]);
  dist[startCol][startRow] = 0;
  flooded[startCol][startRow] = true;

  let head = 0;
  while (head < queue.length) {
    const [c, r, d] = queue[head++];
    if (d >= range) continue;

    for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as [number, number][]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      if (dist[nc][nr] <= d + 1) continue;
      if (!isPassableOrDenCheck(grid, nc, nr)) continue;

      dist[nc][nr] = d + 1;
      flooded[nc][nr] = true;
      queue.push([nc, nr, d + 1]);
    }
  }

  return flooded;
}

export function updateVisibility(g: GameData, dt: number): void {
  if (g.sonarCooldown > 0) {
    g.sonarCooldown = Math.max(0, g.sonarCooldown - dt);
  }
  if (g.inkCooldown > 0) {
    g.inkCooldown = Math.max(0, g.inkCooldown - dt);
  }

  for (const pulse of g.sonarPulses) {
    pulse.timer -= dt;
  }
  g.sonarPulses = g.sonarPulses.filter((p) => p.timer > 0);

  for (const ink of g.inkClouds) {
    ink.timer -= dt;
  }
  g.inkClouds = g.inkClouds.filter((i) => i.timer > 0);

  for (const fb of g.flareBlooms) {
    fb.timer -= dt;
  }
  g.flareBlooms = g.flareBlooms.filter((fb) => fb.timer > 0);
}

export function emitSonar(g: GameData): void {
  if (g.sonarCooldown > 0) return;

  g.sonarCooldown = SONAR_COOLDOWN;
  const pc = Math.floor((g.px - MAZE_X) / TILE);
  const pr = Math.floor((g.py - MAZE_Y) / TILE);
  const range = Math.max(5, SONAR_RANGE_BASE - (g.depth - 1));

  const flooded = floodSonar(g.grid, pc, pr, range);

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (flooded[c][r]) {
        g.tileRevealed[c][r] = true;
      }
    }
  }

  g.sonarPulses.push({
    x: g.px,
    y: g.py,
    color: COLORS.sonar,
    timer: SONAR_MARK_DURATION,
    duration: SONAR_MARK_DURATION,
    maxRange: range * TILE,
  });
}

export function emitInk(g: GameData): void {
  if (g.inkCooldown > 0) return;

  g.inkCooldown = INK_COOLDOWN;
  g.inkClouds.push({
    x: g.px,
    y: g.py,
    radius: INK_RADIUS,
    timer: INK_DURATION,
  });
}

function isInInkCloud(g: GameData, px: number, py: number): boolean {
  for (const ink of g.inkClouds) {
    const dx = px - ink.x;
    const dy = py - ink.y;
    if (Math.sqrt(dx * dx + dy * dy) < ink.radius) return true;
  }
  return false;
}

function inkBlocksLineOfSight(g: GameData, x0: number, y0: number, x1: number, y1: number): boolean {
  for (const ink of g.inkClouds) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const fx = x0 - ink.x;
    const fy = y0 - ink.y;

    const a = dx * dx + dy * dy;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - ink.radius * ink.radius;

    if (a === 0) continue;

    const discriminant = b * b - 4 * a * c;
    if (discriminant < 0) continue;

    const t1 = (-b - Math.sqrt(discriminant)) / (2 * a);
    const t2 = (-b + Math.sqrt(discriminant)) / (2 * a);

    if ((t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1)) {
      return true;
    }
  }
  return false;
}

export function isBlinded(g: GameData, px: number, py: number, toX: number, toY: number): boolean {
  if (isInInkCloud(g, px, py)) return true;
  return inkBlocksLineOfSight(g, px, py, toX, toY);
}

export function getVisibilityForTile(g: GameData, col: number, row: number, litTiles: boolean[][]): Visibility {
  if (litTiles[col] && litTiles[col][row]) return "lit";
  if (g.tileRevealed[col] && g.tileRevealed[col][row]) return "remembered";
  return "unrevealed";
}

export function getLitTilesForTurn(g: GameData): boolean[][] {
  const lit: boolean[][] = Array.from({ length: COLS }, () =>
    Array.from({ length: ROWS }, () => false)
  );

  const passiveLit = computeLitTiles(g.grid, g.px, g.py, g.brightness);
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (passiveLit[c][r]) lit[c][r] = true;
    }
  }

  for (const pulse of g.sonarPulses) {
    const pc = Math.floor((pulse.x - MAZE_X) / TILE);
    const pr = Math.floor((pulse.y - MAZE_Y) / TILE);
    const range = Math.max(5, SONAR_RANGE_BASE - (g.depth - 1));
    const flooded = floodSonar(g.grid, pc, pr, range);
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (flooded[c][r]) lit[c][r] = true;
      }
    }
  }

  for (const fb of g.flareBlooms) {
    if (fb.phase === "bloom") {
      const radius = 192;
      const bc = Math.floor((fb.x - MAZE_X) / TILE);
      const br = Math.floor((fb.y - MAZE_Y) / TILE);
      const tileRadius = Math.ceil(radius / TILE) + 1;
      for (let dc = -tileRadius; dc <= tileRadius; dc++) {
        for (let dr = -tileRadius; dr <= tileRadius; dr++) {
          const c = bc + dc;
          const r = br + dr;
          if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
          const cx = MAZE_X + c * TILE + TILE / 2;
          const cy = MAZE_Y + r * TILE + TILE / 2;
          const dist = Math.sqrt((cx - fb.x) ** 2 + (cy - fb.y) ** 2);
          if (dist <= radius) {
            lit[c][r] = true;
          }
        }
      }
    }
  }

  for (const p of g.predators) {
    if (p.type === "listener" && p.pulseTimer < 0.5) {
      const pc = Math.floor((p.px - MAZE_X) / TILE);
      const pr = Math.floor((p.py - MAZE_Y) / TILE);
      const range = 5;
      const flooded = floodSonar(g.grid, pc, pr, range);
      for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS; r++) {
          if (flooded[c][r]) lit[c][r] = true;
        }
      }
    }
  }

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (lit[c][r]) {
        g.tileRevealed[c][r] = true;
      }
    }
  }

  return lit;
}