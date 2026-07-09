import { COLS, ROWS } from "./constants";
import type { TileType, TilePos } from "./types";

const WALL: TileType = "wall";
const OPEN: TileType = "open";
const DEN: TileType = "den";
const GATE: TileType = "den-gate";

function isWallCheck(t: TileType): boolean {
  return t === WALL || t === DEN || t === GATE;
}

function isPassable(t: TileType): boolean {
  return t === OPEN;
}

function isPassableOrDen(t: TileType): boolean {
  return t === OPEN || t === DEN || t === GATE;
}

function neighborCount(grid: TileType[][], col: number, row: number): number {
  let count = 0;
  if (row > 0 && isPassableOrDen(grid[col][row - 1])) count++;
  if (row < ROWS - 1 && isPassableOrDen(grid[col][row + 1])) count++;
  if (col > 0 && isPassableOrDen(grid[col - 1][row])) count++;
  if (col < COLS - 1 && isPassableOrDen(grid[col + 1][row])) count++;
  return count;
}

export function generateMaze(wrapRow: number): TileType[][] {
  const grid: TileType[][] = Array.from({ length: COLS }, () =>
    Array.from({ length: ROWS }, () => WALL)
  );

  const halfCols = Math.floor(COLS / 2);

  const denColStart = 15;
  const denColEnd = 20;
  const denRowStart = 7;
  const denRowEnd = 9;
  const denGateRow = 6;

  for (let c = denColStart; c <= denColEnd; c++) {
    for (let r = denRowStart; r <= denRowEnd; r++) {
      grid[c][r] = DEN;
    }
  }
  grid[17][denGateRow] = GATE;

  const visited: boolean[][] = Array.from({ length: halfCols }, () =>
    Array.from({ length: ROWS }, () => false)
  );

  for (let c = denColStart; c <= denColEnd; c++) {
    for (let r = denRowStart; r <= denRowEnd; r++) {
      if (c < halfCols) visited[c][r] = true;
    }
  }
  if (17 < halfCols) visited[17][denGateRow] = true;
  for (let c = denColStart; c <= denColEnd; c++) {
    for (let r = denRowStart; r <= denRowEnd; r++) {
      const sc = COLS - 1 - c;
      if (sc < halfCols) visited[sc][r] = true;
    }
  }

  const startCol = 17;
  const startRow = denGateRow + 1;
  grid[startCol][startRow] = OPEN;
  grid[COLS - 1 - startCol][startRow] = OPEN;
  if (startCol < halfCols) visited[startCol][startRow] = true;

  const directions = [
    { dc: 0, dr: -1 },
    { dc: 0, dr: 1 },
    { dc: -1, dr: 0 },
    { dc: 1, dr: 0 },
  ];

  function shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor((i + 1) * Math.random());
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function carve(col: number, row: number) {
    if (col >= halfCols) return;
    const dirs = shuffle([...directions]);
    for (const { dc, dr } of dirs) {
      const nc = col + dc * 2;
      const nr = row + dr * 2;
      if (nc < 0 || nc >= halfCols || nr < 0 || nr >= ROWS) continue;
      if (visited[nc][nr]) continue;

      const mc = col + dc;
      const mr = row + dr;
      if (grid[mc][mr] === DEN || grid[mc][mr] === GATE) continue;
      const smc = COLS - 1 - mc;
      if (smc >= 0 && smc < COLS && (grid[smc][mr] === DEN || grid[smc][mr] === GATE)) continue;

      visited[nc][nr] = true;
      grid[mc][mr] = OPEN;
      grid[COLS - 1 - mc][mr] = OPEN;
      grid[nc][nr] = OPEN;
      grid[COLS - 1 - nc][nr] = OPEN;
      carve(nc, nr);
    }
  }

  carve(startCol, startRow);

  for (let r = denGateRow + 1; r < denRowStart; r++) {
    grid[17][r] = OPEN;
    grid[COLS - 1 - 17][r] = OPEN;
    if (17 < halfCols) visited[17][r] = true;
  }

  for (let c = 0; c < halfCols; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (!visited[c][r]) continue;
      for (const { dc, dr } of directions) {
        const nc = c + dc * 2;
        const nr = r + dr * 2;
        if (nc < 0 || nc >= halfCols || nr < 0 || nr >= ROWS) continue;
        if (!visited[nc][nr]) continue;
        const mc = c + dc;
        const mr = r + dr;
        if (grid[mc][mr] === DEN || grid[mc][mr] === GATE) continue;
        const smc = COLS - 1 - mc;
        if (smc >= 0 && smc < COLS && (grid[smc][mr] === DEN || grid[smc][mr] === GATE)) continue;
        if (Math.random() < 0.15) {
          grid[mc][mr] = OPEN;
          grid[COLS - 1 - mc][mr] = OPEN;
          visited[mc][mr] = true;
        }
      }
    }
  }

  if (grid[0][wrapRow] !== OPEN) {
    grid[0][wrapRow] = OPEN;
    grid[COLS - 1][wrapRow] = OPEN;
    if (0 < halfCols) visited[0][wrapRow] = true;
  }

  for (let c = 0; c < COLS; c++) {
    if (c !== 0 && c !== COLS - 1) {
      if (grid[c][0] === OPEN) grid[c][0] = WALL;
      if (grid[c][ROWS - 1] === OPEN) grid[c][ROWS - 1] = WALL;
    }
  }
  for (let r = 0; r < ROWS; r++) {
    if (r !== wrapRow) {
      grid[0][r] = WALL;
      grid[COLS - 1][r] = WALL;
    }
  }

  fillUnvisited(grid);
  removeDeadEnds(grid);
  ensureWrapConnected(grid, wrapRow);

  return grid;
}

function fillUnvisited(grid: TileType[][]) {
  const reachable: boolean[][] = Array.from({ length: COLS }, () =>
    Array.from({ length: ROWS }, () => false)
  );

  const queue: [number, number][] = [];
  queue.push([17, 7]);
  reachable[17][7] = true;

  let head = 0;
  while (head < queue.length) {
    const [c, r] = queue[head++];
    for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as [number, number][]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      if (reachable[nc][nr]) continue;
      if (isPassableOrDen(grid[nc][nr])) {
        reachable[nc][nr] = true;
        queue.push([nc, nr]);
      }
    }
  }

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (isPassable(grid[c][r]) && !reachable[c][r]) {
        grid[c][r] = WALL;
      }
    }
  }
}

function removeDeadEnds(grid: TileType[][]) {
  let changed = true;
  while (changed) {
    changed = false;
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (grid[c][r] === OPEN && neighborCount(grid, c, r) <= 1) {
          if ((c === 0 || c === COLS - 1) && grid[c][r] === OPEN) continue;
          grid[c][r] = WALL;
          changed = true;
        }
      }
    }
  }
}

function ensureWrapConnected(grid: TileType[][], wrapRow: number) {
  grid[0][wrapRow] = OPEN;
  grid[COLS - 1][wrapRow] = OPEN;

  if (grid[1][wrapRow] === WALL) {
    grid[1][wrapRow] = OPEN;
    grid[COLS - 2][wrapRow] = OPEN;
  }
}

export function getOpenTiles(grid: TileType[][]): TilePos[] {
  const tiles: TilePos[] = [];
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (isPassable(grid[c][r])) {
        tiles.push({ col: c, row: r });
      }
    }
  }
  return tiles;
}

export function getNeighbors(grid: TileType[][], col: number, row: number): TilePos[] {
  const neighbors: TilePos[] = [];
  for (const [dc, dr] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as [number, number][]) {
    const nc = col + dc;
    const nr = row + dr;
    if (nc < 0 || nc >= COLS) continue;
    if (nr < 0 || nr >= ROWS) continue;
    if (isPassableOrDen(grid[nc][nr])) {
      neighbors.push({ col: nc, row: nr });
    }
  }
  return neighbors;
}

export function isOpen(grid: TileType[][], col: number, row: number): boolean {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
  return isPassable(grid[col][row]);
}

export function isPassableOrDenCheck(grid: TileType[][], col: number, row: number): boolean {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
  return isPassableOrDen(grid[col][row]);
}

export function tileToWorld(col: number, row: number): { x: number; y: number } {
  return {
    x: 64 + col * 32 + 16,
    y: 80 + row * 32 + 16,
  };
}

export function worldToTile(px: number, py: number): TilePos {
  return {
    col: Math.floor((px - 64) / 32),
    row: Math.floor((py - 80) / 32),
  };
}

export function isAtTileCenter(px: number, py: number): boolean {
  const { x, y } = tileToWorld(worldToTile(px, py).col, worldToTile(px, py).row);
  return Math.abs(px - x) < 0.5 && Math.abs(py - y) < 0.5;
}

export function getWallBitmask(grid: TileType[][], col: number, row: number): number {
  if (grid[col][row] !== WALL) return 0;
  let mask = 0;
  if (row > 0 && isWallCheck(grid[col][row - 1])) mask |= 1;
  if (col < COLS - 1 && isWallCheck(grid[col + 1][row])) mask |= 2;
  if (row < ROWS - 1 && isWallCheck(grid[col][row + 1])) mask |= 4;
  if (col > 0 && isWallCheck(grid[col - 1][row])) mask |= 8;
  return mask;
}

export function generateMazeSafe(): TileType[][] {
  for (let attempt = 0; attempt < 20; attempt++) {
    const wrapRow = 1 + Math.floor(Math.random() * (ROWS - 2));
    const grid = generateMaze(wrapRow);
    let valid = true;
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (grid[c][r] === OPEN) {
          if ((c === 0 || c === COLS - 1) && r === wrapRow) continue;
          if (neighborCount(grid, c, r) < 2) {
            valid = false;
            break;
          }
        }
      }
      if (!valid) break;
    }
    if (valid) return grid;
  }
  return generateMaze(1 + Math.floor(Math.random() * (ROWS - 2)));
}