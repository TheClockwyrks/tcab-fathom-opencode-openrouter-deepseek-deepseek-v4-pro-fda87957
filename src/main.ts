import { STAGE_W, STAGE_H, FIXED_DT } from "./constants";
import { createGame, updateGame, handleInput, resetForDepth } from "./game";
import { render, handleMenuInput } from "./renderer";
import { loadAssets } from "./assets";
import { initAudio } from "./audio";

const canvas = document.createElement("canvas");
canvas.width = STAGE_W;
canvas.height = STAGE_H;
document.body.appendChild(canvas);

const ctx = canvas.getContext("2d")!;

loadAssets();
const game = createGame();

let lastTime = 0;
let accumulator = 0;

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const scale = Math.min(w / STAGE_W, h / STAGE_H);
  canvas.style.width = `${STAGE_W * scale}px`;
  canvas.style.height = `${STAGE_H * scale}px`;
  canvas.style.position = "absolute";
  canvas.style.left = `${(w - STAGE_W * scale) / 2}px`;
  canvas.style.top = `${(h - STAGE_H * scale) / 2}px`;
}

window.addEventListener("resize", resize);
resize();

const keysDown = new Set<string>();

window.addEventListener("keydown", (e) => {
  keysDown.add(e.key);

  if (!game.audioCtx) {
    game.audioCtx = initAudio();
  }

  if (game.state === "title" || game.state === "how-to-play" || game.state === "paused" || game.state === "game-over") {
    handleMenuInput(game, e.key);
    e.preventDefault();
    return;
  }

  handleInput(game, e.key);
  e.preventDefault();
});

window.addEventListener("keyup", (e) => {
  keysDown.delete(e.key);
});

window.addEventListener("keydown", (e) => {
  const gameKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Shift", "Escape", "p", "P", "w", "W", "a", "A", "s", "S", "d", "D", "m", "M"];
  if (gameKeys.includes(e.key)) {
    e.preventDefault();
  }
});

function gameLoop(time: number) {
  requestAnimationFrame(gameLoop);

  const dt = Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;

  if (game.state === "playing" || game.state === "dive") {
    accumulator += dt;
    while (accumulator >= FIXED_DT) {
      updateGame(game, FIXED_DT);
      accumulator -= FIXED_DT;
    }
  }

  if (game.state === "cleared") {
    game.clearedTimer = Math.max(0, game.clearedTimer - dt);
    if (game.clearedTimer <= 0) {
      resetForDepth(game);
    }
  }

  render(ctx, game, dt);
}

requestAnimationFrame(gameLoop);