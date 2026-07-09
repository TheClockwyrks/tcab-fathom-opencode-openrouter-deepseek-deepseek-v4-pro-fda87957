export const TILE = 32;
export const COLS = 36;
export const ROWS = 18;
export const MAZE_X = 64;
export const MAZE_Y = 80;
export const MAZE_W = COLS * TILE; // 1152
export const MAZE_H = ROWS * TILE; // 576
export const STAGE_W = 1280;
export const STAGE_H = 720;

export const FIXED_DT = 1 / 120;

export const PLAYER_SPEED = 128;
export const VISION_BASE = 96;
export const VISION_MAX = 160;

export const BRIGHTNESS_PER_PLANKTON = 0.34;
export const BRIGHTNESS_HALF_LIFE = 0.9;

export const SONAR_COOLDOWN = 3.5;
export const SONAR_RANGE_BASE = 9;
export const SONAR_MARK_DURATION = 1.5;

export const INK_COOLDOWN = 8;
export const INK_RADIUS = 80;
export const INK_DURATION = 3;

export const LURE_PATROL_SPEED = 116;
export const LURE_LINGER = 2;
export const LURE_DETECT_BASE = 128;
export const LURE_DETECT_RANGE = 192;
export const LURE_TELL_GLOW = 3 * TILE;

export const LISTENER_PATROL_SPEED = 120;
export const LISTENER_TOP_SPEED = 184;
export const LISTENER_ACCEL = 50;
export const LISTENER_CORNER_SPEED = 130;
export const LISTENER_HUNT_DURATION = 5;
export const LISTENER_CLOSE_RANGE = 2 * TILE;
export const LISTENER_PULSE_INTERVAL = 3;

export const FLAREFISH_PATROL_SPEED = 116;
export const FLARE_INTERVAL = 7;
export const FLARE_RADIUS = 192;
export const FLARE_BLOOM_DURATION = 1;
export const FLARE_CHARGE_DURATION = 0.5;
export const FLARE_HUNT_DURATION = 4;

export const DRIFTER_SPAWN_INTERVAL = 25;
export const DRIFTER_SPEED = 64;
export const DRIFTER_LIFETIME = 12;

export const PLANKTON_SCORE = 10;
export const DRIFTER_SCORE = 200;
export const CLEAR_BONUS = 500;

export const INITIAL_LIVES = 3;
export const DEPTH_SPEED_SCALE = 0.08;
export const DEPTH_SPEED_CAP = 1.40;
export const DEPTH_SPEED_CAP_LEVEL = 6;

export const DIVE_COUNTDOWN_DURATION = 2;

export const COLORS = {
  trench: "#03060c",
  floor: "#0a1422",
  wall: "#16293d",
  wallRim: "#24506b",
  forager: "#46f0e0",
  plankton: "#b8f5c8",
  sonar: "#5ef2ff",
  lure: "#ffd166",
  listener: "#c46bff",
  flarefish: "#ff7a59",
  ink: "#0b0a1f",
  primary: "#e6edf3",
  secondary: "#8a94a6",
} as const;

export const DIRECTIONS = [
  { dx: 0, dy: 1, name: "down" },
  { dx: 0, dy: -1, name: "up" },
  { dx: -1, dy: 0, name: "left" },
  { dx: 1, dy: 0, name: "right" },
] as const;

export type Direction = (typeof DIRECTIONS)[number];
export type DirectionName = Direction["name"];