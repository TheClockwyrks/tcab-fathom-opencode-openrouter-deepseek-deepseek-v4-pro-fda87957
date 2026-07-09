import type { DirectionName as _DirectionName } from "./constants";
export type DirectionName = _DirectionName;

export type TileType = "wall" | "open" | "den" | "den-gate";

export type Visibility = "unrevealed" | "remembered" | "lit";

export type PredatorState = "patrol" | "hunt";

export interface Position {
  x: number;
  y: number;
}

export interface TilePos {
  col: number;
  row: number;
}

export interface PredatorData {
  type: "lure" | "listener" | "flarefish";
  px: number;
  py: number;
  speed: number;
  facing: DirectionName;
  state: PredatorState;
  fixTile: TilePos | null;
  huntTimer: number;
  released: boolean;
  moving: boolean;
  // Listener-specific
  currentSpeed: number;
  pulseTimer: number;
  // Flarefish-specific
  flareTimer: number;
  flarePhase: "idle" | "charge" | "bloom" | "fade";
  flarePhaseTimer: number;
  // Lure bob
  bobTimer: number;
  // Animation
  animTimer: number;
  animFrame: number;
}

export interface InkCloud {
  x: number;
  y: number;
  radius: number;
  timer: number;
}

export interface Drifter {
  px: number;
  py: number;
  col: number;
  row: number;
  dir: DirectionName;
  timer: number;
  visible: boolean;
}

export interface Plankton {
  col: number;
  row: number;
  eaten: boolean;
}

export interface SonarPulse {
  x: number;
  y: number;
  color: string;
  timer: number;
  duration: number;
  maxRange: number;
}

export interface FlareBloom {
  x: number;
  y: number;
  timer: number;
  phase: "charge" | "bloom" | "fade";
}

export type GameState = "title" | "how-to-play" | "dive" | "playing" | "paused" | "cleared" | "game-over";

export interface GameData {
  state: GameState;
  score: number;
  lives: number;
  depth: number;
  grid: TileType[][];
  px: number;
  py: number;
  dir: DirectionName;
  desiredDir: DirectionName;
  moving: boolean;
  animTimer: number;
  animFrame: number;
  brightness: number;
  tileRevealed: boolean[][];
  plankton: Plankton[][];
  predators: PredatorData[];
  releaseTimer: number;
  inkCooldown: number;
  inkClouds: InkCloud[];
  sonarCooldown: number;
  sonarPulses: SonarPulse[];
  flareBlooms: FlareBloom[];
  drifter: Drifter | null;
  drifterTimer: number;
  diveTimer: number;
  clearedTimer: number;
  menuSelection: number;
  audioCtx: AudioContext | null;
  muted: boolean;
  accumulator: number;
  wrapRow: number;
}