import {
  TILE, COLS, ROWS, MAZE_X, MAZE_Y,
  STAGE_W, STAGE_H,
  COLORS,
  FLARE_RADIUS, FLARE_BLOOM_DURATION, FLARE_CHARGE_DURATION,
} from "./constants";
import type { GameData, Visibility, PredatorData } from "./types";
import { getAssets } from "./assets";
import { getLitTilesForTurn, getVisibilityForTile, getLightRadius } from "./sensing";
import { worldToTile, getWallBitmask } from "./maze";
import { newGame } from "./game";

const assets = getAssets();

export function render(ctx: CanvasRenderingContext2D, g: GameData, _dt: number): void {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = COLORS.trench;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  switch (g.state) {
    case "title":
      renderTitle(ctx, g);
      break;
    case "how-to-play":
      renderHowToPlay(ctx, g);
      break;
    case "dive":
    case "playing":
    case "paused":
    case "cleared":
      renderTrench(ctx, g);
      if (g.state === "paused") renderPauseOverlay(ctx, g);
      if (g.state === "dive") renderDiveCountdown(ctx, g);
      if (g.state === "cleared") renderCleared(ctx, g);
      break;
    case "game-over":
      renderGameOver(ctx, g);
      break;
  }

  ctx.restore();
}

function renderTrench(ctx: CanvasRenderingContext2D, g: GameData) {
  const litTiles = getLitTilesForTurn(g);

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const vis = getVisibilityForTile(g, c, r, litTiles);
      const x = MAZE_X + c * TILE;
      const y = MAZE_Y + r * TILE;
      drawTile(ctx, g, c, r, x, y, vis);
    }
  }

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      const plankton = g.plankton[c][r];
      if (plankton && !plankton.eaten) {
        const vis = getVisibilityForTile(g, c, r, litTiles);
        if (vis !== "unrevealed") {
          const alpha = vis === "lit" ? 0.9 : 0.3;
          const px = MAZE_X + c * TILE + TILE / 2;
          const py = MAZE_Y + r * TILE + TILE / 2;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = COLORS.plankton;
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  for (const ink of g.inkClouds) {
    const alpha = Math.min(1, ink.timer * 2) * 0.7;
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createRadialGradient(ink.x, ink.y, 0, ink.x, ink.y, ink.radius);
    grad.addColorStop(0, COLORS.ink);
    grad.addColorStop(1, "transparent");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ink.x, ink.y, ink.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const pulse of g.sonarPulses) {
    const progress = 1 - pulse.timer / pulse.duration;
    const frameIdx = Math.min(7, Math.floor(progress * 8));
    const scale = (pulse.maxRange / 128) * (0.5 + progress * 0.5);
    const img = assets.sonarPulse[frameIdx];
    drawTintedImage(ctx, img, pulse.x, pulse.y, scale, scale, COLORS.sonar, 0.6);
  }

  for (const fb of g.flareBlooms) {
    const progress = 1 - fb.timer / FLARE_BLOOM_DURATION;
    const frameIdx = Math.min(7, 3 + Math.floor(progress * 5));
    const scale = FLARE_RADIUS / 64;
    const img = assets.flareBloom[frameIdx];
    drawAdditive(ctx, img, fb.x, fb.y, scale, scale, 0.8);
  }

  for (const p of g.predators) {
    if (!p.released) continue;
    const pTile = worldToTile(p.px, p.py);
    const vis = getVisibilityForTile(g, pTile.col, pTile.row, litTiles);

    if (p.type === "lure" && vis === "lit") {
      ctx.save();
      const grad = ctx.createRadialGradient(p.px, p.py, 0, p.px, p.py, TILE * 3);
      grad.addColorStop(0, COLORS.lure);
      grad.addColorStop(0.3, COLORS.lure + "40");
      grad.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.px, p.py, TILE * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (p.type === "listener" && p.pulseTimer < 0.5) {
      const progress = p.pulseTimer / 0.5;
      const frameIdx = Math.min(7, Math.floor(progress * 8));
      const scale = (5 * TILE) / 128;
      const img = assets.sonarPulse[frameIdx];
      drawTintedImage(ctx, img, p.px, p.py, scale, scale, COLORS.listener, 0.4);
    }

    if (p.type === "flarefish" && p.flarePhase === "charge") {
      const progress = 1 - p.flarePhaseTimer / FLARE_CHARGE_DURATION;
      const frameIdx = Math.min(2, Math.floor(progress * 3));
      const scale = FLARE_RADIUS / 64;
      const img = assets.flareBloom[frameIdx];
      drawAdditive(ctx, img, p.px, p.py, scale, scale, 0.4);
    }
  }

  if (g.drifter && g.drifter.visible) {
    const dTile = worldToTile(g.drifter.px, g.drifter.py);
    const vis = getVisibilityForTile(g, dTile.col, dTile.row, litTiles);
    if (vis === "lit" || vis === "remembered") {
      const alpha = vis === "lit" ? 0.8 : 0.3;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "#b8f5c8";
      ctx.beginPath();
      ctx.arc(g.drifter.px, g.drifter.py, 6, 0, Math.PI * 2);
      ctx.fill();
      const grad = ctx.createRadialGradient(g.drifter.px, g.drifter.py, 0, g.drifter.px, g.drifter.py, 16);
      grad.addColorStop(0, "#b8f5c8");
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(g.drifter.px, g.drifter.py, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  for (const p of g.predators) {
    if (!p.released) continue;
    const pTile = worldToTile(p.px, p.py);
    const vis = getVisibilityForTile(g, pTile.col, pTile.row, litTiles);
    if (vis === "lit") {
      drawPredator(ctx, p);
    }
  }

  const glowRadius = getLightRadius(g.brightness);
  ctx.save();
  const grad = ctx.createRadialGradient(g.px, g.py, 0, g.px, g.py, glowRadius);
  grad.addColorStop(0, COLORS.forager + "30");
  grad.addColorStop(0.5, COLORS.forager + "10");
  grad.addColorStop(1, "transparent");
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(g.px, g.py, glowRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawForager(ctx, g);

  renderHUD(ctx, g);
}

function drawTile(ctx: CanvasRenderingContext2D, g: GameData, c: number, r: number, x: number, y: number, vis: Visibility) {
  const tile = g.grid[c][r];

  if (vis === "unrevealed") {
    const img = assets.trenchWalls[17];
    if (img.complete) {
      ctx.drawImage(img, x, y, TILE, TILE);
    } else {
      ctx.fillStyle = COLORS.trench;
      ctx.fillRect(x, y, TILE, TILE);
    }
    return;
  }

  const alpha = vis === "lit" ? 1.0 : 0.35;

  ctx.save();
  ctx.globalAlpha = alpha;

  if (tile === "wall") {
    const mask = getWallBitmask(g.grid, c, r);
    const img = assets.trenchWalls[mask];
    if (img.complete) {
      ctx.drawImage(img, x, y, TILE, TILE);
    } else {
      ctx.fillStyle = COLORS.wall;
      ctx.fillRect(x, y, TILE, TILE);
    }
  } else if (tile === "den" || tile === "den-gate") {
    if (tile === "den-gate") {
      const img = assets.trenchWalls[18];
      if (img.complete) {
        ctx.drawImage(img, x, y, TILE, TILE);
      } else {
        ctx.fillStyle = COLORS.floor;
        ctx.fillRect(x, y, TILE, TILE);
      }
    } else {
      const img = assets.trenchWalls[16];
      if (img.complete) {
        ctx.drawImage(img, x, y, TILE, TILE);
      } else {
        ctx.fillStyle = COLORS.floor;
        ctx.fillRect(x, y, TILE, TILE);
      }
    }
  } else {
    const img = assets.trenchWalls[16];
    if (img.complete) {
      ctx.drawImage(img, x, y, TILE, TILE);
    } else {
      ctx.fillStyle = COLORS.floor;
      ctx.fillRect(x, y, TILE, TILE);
    }
  }

  ctx.restore();
}

function drawForager(ctx: CanvasRenderingContext2D, g: GameData) {
  const dirFrames: Record<string, number> = {
    down: 0, up: 2, left: 4, right: 6,
  };
  const base = dirFrames[g.dir] || 0;
  const frameIdx = base + g.animFrame;
  const img = assets.glimmerfin[frameIdx];
  if (img.complete) {
    ctx.drawImage(img, g.px - TILE / 2, g.py - TILE / 2, TILE, TILE);
  }
}

function drawPredator(ctx: CanvasRenderingContext2D, p: PredatorData) {
  let sheet: HTMLImageElement[];
  const dirFrames: Record<string, number> = { down: 0, up: 2, left: 4, right: 6 };

  switch (p.type) {
    case "lure":
      sheet = assets.lanternjaw;
      break;
    case "listener":
      sheet = assets.gloamfin;
      break;
    case "flarefish":
      sheet = assets.flarefish;
      break;
  }

  let frameIdx: number;
  if (p.type === "lure" && p.state === "patrol") {
    const bobIdx = 8 + Math.floor(p.bobTimer * 4) % 6;
    frameIdx = bobIdx;
  } else {
    const base = dirFrames[p.facing] || 0;
    frameIdx = base + (p.animFrame || 0);
  }

  const img = sheet[frameIdx];
  if (img && img.complete) {
    ctx.drawImage(img, p.px - TILE / 2, p.py - TILE / 2, TILE, TILE);
  }
}

function drawTintedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number, y: number,
  scaleX: number, scaleY: number,
  color: string,
  alpha: number,
) {
  if (!img.complete) return;
  const w = img.width * scaleX;
  const h = img.height * scaleY;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.restore();
}

function drawAdditive(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number, y: number,
  scaleX: number, scaleY: number,
  alpha: number,
) {
  if (!img.complete) return;
  const w = img.width * scaleX;
  const h = img.height * scaleY;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
  ctx.restore();
}

function renderHUD(ctx: CanvasRenderingContext2D, g: GameData) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = COLORS.trench;
  ctx.fillRect(0, 0, STAGE_W, 80);

  ctx.fillStyle = COLORS.primary;
  ctx.font = "48px monospace";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(String(g.score), 64, 40);

  ctx.fillStyle = COLORS.secondary;
  ctx.font = "14px monospace";
  ctx.textAlign = "right";
  ctx.fillText("TRENCH", STAGE_W - 64, 40);

  ctx.fillStyle = COLORS.trench;
  ctx.fillRect(0, 656, STAGE_W, 64);

  const livesY = 688;
  for (let i = 0; i < g.lives; i++) {
    const img = assets.glimmerfin[0];
    if (img.complete) {
      ctx.drawImage(img, 64 + i * 28, livesY - 10, 20, 20);
    }
  }

  const sonarReady = g.sonarCooldown <= 0;
  const sonarX = STAGE_W / 2 - 80;
  const sonarY = 672;
  ctx.fillStyle = COLORS.secondary;
  ctx.font = "11px monospace";
  ctx.textAlign = "center";
  ctx.fillText("SONAR", sonarX + 30, sonarY - 4);
  const sonarProgress = sonarReady ? 1 : 1 - g.sonarCooldown / 3.5;
  ctx.fillStyle = COLORS.secondary;
  ctx.fillRect(sonarX, sonarY, 60, 6);
  ctx.fillStyle = sonarReady ? COLORS.sonar : COLORS.secondary;
  ctx.fillRect(sonarX, sonarY, 60 * sonarProgress, 6);

  const inkReady = g.inkCooldown <= 0;
  const inkX = STAGE_W / 2 + 20;
  const inkY = 672;
  ctx.fillStyle = COLORS.secondary;
  ctx.font = "11px monospace";
  ctx.textAlign = "center";
  ctx.fillText("INK", inkX + 30, inkY - 4);
  const inkProgress = inkReady ? 1 : 1 - g.inkCooldown / 8;
  ctx.fillStyle = COLORS.secondary;
  ctx.fillRect(inkX, inkY, 60, 6);
  ctx.fillStyle = inkReady ? COLORS.ink : COLORS.secondary;
  ctx.fillRect(inkX, inkY, 60 * inkProgress, 6);

  ctx.fillStyle = COLORS.secondary;
  ctx.font = "14px monospace";
  ctx.textAlign = "right";
  ctx.fillText(`DEPTH ${g.depth}`, STAGE_W - 64, 688);

  ctx.restore();
}

function renderTitle(ctx: CanvasRenderingContext2D, g: GameData) {
  ctx.fillStyle = COLORS.trench;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (g.grid[c][r] === "wall") {
        const mask = getWallBitmask(g.grid, c, r);
        const img = assets.trenchWalls[mask];
        const x = MAZE_X + c * TILE;
        const y = MAZE_Y + r * TILE;
        if (img.complete) {
          ctx.save();
          ctx.globalAlpha = 0.08;
          ctx.drawImage(img, x, y, TILE, TILE);
          ctx.restore();
        }
      }
    }
  }

  ctx.fillStyle = COLORS.primary;
  ctx.font = "72px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("FATHOM", STAGE_W / 2, 180);

  ctx.fillStyle = COLORS.secondary;
  ctx.font = "18px monospace";
  ctx.fillText("HUNT IN THE DARK", STAGE_W / 2, 240);

  const menuItems = ["DIVE", "HOW TO PLAY"];
  const startY = 340;
  ctx.font = "24px monospace";

  for (let i = 0; i < menuItems.length; i++) {
    const isSelected = i === g.menuSelection;
    ctx.fillStyle = isSelected ? COLORS.primary : COLORS.secondary;
    ctx.fillText(menuItems[i], STAGE_W / 2, startY + i * 48);

    if (isSelected) {
      ctx.fillText(">", STAGE_W / 2 - 120, startY + i * 48);
    }
  }
}

function renderHowToPlay(ctx: CanvasRenderingContext2D, _g: GameData) {
  ctx.fillStyle = COLORS.trench;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.fillStyle = COLORS.primary;
  ctx.font = "36px monospace";
  ctx.textAlign = "center";
  ctx.fillText("HOW TO PLAY", STAGE_W / 2, 80);

  ctx.font = "14px monospace";
  ctx.textAlign = "left";
  const lines = [
    "",
    "CONTROLS",
    "  Arrow Keys / WASD  Move",
    "  Space              Sonar Pulse",
    "  Shift              Ink Cloud",
    "  Esc / P            Pause",
    "",
    "PREDATORS",
    "  THE LURE       - hunts your light",
    "    Eat less to dim, or drop ink to hide.",
    "  THE LISTENER   - hunts your sound",
    "    Juke it at corners - it overshoots when fast.",
    "  THE FLAREFISH  - hunts in its flare",
    "    Get behind a wall or ink before the bloom.",
    "",
    "SENSING",
    "  Your light travels straight (line of sight).",
    "  Sonar bends around corners through corridors.",
    "  Pinging alerts the Listener - use it carefully.",
    "",
    "Press ESC to return.",
  ];

  for (let i = 0; i < lines.length; i++) {
    const y = 130 + i * 22;
    if (lines[i].startsWith("CONTROLS") || lines[i].startsWith("PREDATORS") || lines[i].startsWith("SENSING")) {
      ctx.fillStyle = COLORS.primary;
    } else {
      ctx.fillStyle = COLORS.secondary;
    }
    ctx.fillText(lines[i], 180, y);
  }
}

function renderPauseOverlay(ctx: CanvasRenderingContext2D, g: GameData) {
  ctx.fillStyle = "rgba(3,6,12,0.7)";
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.fillStyle = COLORS.primary;
  ctx.font = "36px monospace";
  ctx.textAlign = "center";
  ctx.fillText("PAUSED", STAGE_W / 2, 260);

  const menuItems = ["RESUME", "RESTART", "QUIT TO MENU"];
  const startY = 340;
  ctx.font = "24px monospace";

  for (let i = 0; i < menuItems.length; i++) {
    const isSelected = i === g.menuSelection;
    ctx.fillStyle = isSelected ? COLORS.primary : COLORS.secondary;
    ctx.fillText(menuItems[i], STAGE_W / 2, startY + i * 48);
    if (isSelected) {
      ctx.fillText(">", STAGE_W / 2 - 150, startY + i * 48);
    }
  }
}

function renderDiveCountdown(ctx: CanvasRenderingContext2D, g: GameData) {
  ctx.fillStyle = COLORS.primary;
  ctx.font = "48px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const seconds = Math.ceil(g.diveTimer);
  ctx.fillText(`DIVE ${seconds}`, STAGE_W / 2, MAZE_Y + 576 / 2);
}

function renderCleared(ctx: CanvasRenderingContext2D, g: GameData) {
  ctx.fillStyle = "rgba(3,6,12,0.5)";
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.fillStyle = COLORS.primary;
  ctx.font = "36px monospace";
  ctx.textAlign = "center";
  ctx.fillText(`DEPTH ${g.depth} CLEARED`, STAGE_W / 2, STAGE_H / 2);
}

function renderGameOver(ctx: CanvasRenderingContext2D, g: GameData) {
  ctx.fillStyle = COLORS.trench;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  ctx.fillStyle = COLORS.primary;
  ctx.font = "48px monospace";
  ctx.textAlign = "center";
  ctx.fillText("GAME OVER", STAGE_W / 2, 200);

  ctx.fillStyle = COLORS.secondary;
  ctx.font = "24px monospace";
  ctx.fillText(`SCORE: ${g.score}`, STAGE_W / 2, 290);
  ctx.fillText(`DEPTH: ${g.depth}`, STAGE_W / 2, 330);

  const menuItems = ["PLAY AGAIN", "MENU"];
  const startY = 420;
  ctx.font = "24px monospace";

  for (let i = 0; i < menuItems.length; i++) {
    const isSelected = i === g.menuSelection;
    ctx.fillStyle = isSelected ? COLORS.primary : COLORS.secondary;
    ctx.fillText(menuItems[i], STAGE_W / 2, startY + i * 48);
    if (isSelected) {
      ctx.fillText(">", STAGE_W / 2 - 150, startY + i * 48);
    }
  }
}

export function handleMenuInput(g: GameData, key: string) {
  if (g.state === "how-to-play") {
    if (key === "Escape") {
      g.state = "title";
      g.menuSelection = 0;
    }
    return;
  }

  let menuItems: string[];
  if (g.state === "title") {
    menuItems = ["DIVE", "HOW TO PLAY"];
  } else if (g.state === "paused") {
    menuItems = ["RESUME", "RESTART", "QUIT TO MENU"];
  } else if (g.state === "game-over") {
    menuItems = ["PLAY AGAIN", "MENU"];
  } else {
    return;
  }

  switch (key) {
    case "ArrowUp":
    case "w":
    case "W":
      g.menuSelection = (g.menuSelection - 1 + menuItems.length) % menuItems.length;
      break;
    case "ArrowDown":
    case "s":
    case "S":
      g.menuSelection = (g.menuSelection + 1) % menuItems.length;
      break;
    case "Enter":
    case " ":
      handleMenuSelect(g);
      break;
    case "Escape":
      if (g.state === "paused") {
        g.state = "playing";
      }
      break;
  }
}

function handleMenuSelect(g: GameData) {
  switch (g.state) {
    case "title":
      if (g.menuSelection === 0) {
        newGame(g);
      } else if (g.menuSelection === 1) {
        g.state = "how-to-play";
      }
      break;
    case "paused":
      if (g.menuSelection === 0) {
        g.state = "playing";
      } else if (g.menuSelection === 1) {
        newGame(g);
      } else if (g.menuSelection === 2) {
        g.state = "title";
        g.menuSelection = 0;
      }
      break;
    case "game-over":
      if (g.menuSelection === 0) {
        newGame(g);
      } else if (g.menuSelection === 1) {
        g.state = "title";
        g.menuSelection = 0;
      }
      break;
  }
}