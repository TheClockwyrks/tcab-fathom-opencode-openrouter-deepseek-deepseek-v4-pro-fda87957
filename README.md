# Fathom

A bioluminescent deep-sea maze chase that runs entirely in the browser.

You are a small glowing forager threading the flooded corridors of a pitch-dark trench, grazing drifting plankton while three very different predators hunt you. The trench is dark: you only know what your own light has touched or what a sonar pulse has revealed.

## Controls

| Key | Action |
| --- | --- |
| Arrow Keys / WASD | Move |
| Space | Sonar pulse |
| Shift | Ink cloud |
| Esc / P | Pause |

## How to Play

### Predators
- **The Lure** — hunts your light. Eat less to dim your glow, or drop ink to hide.
- **The Listener** — hunts your sound. Juke it at corners — it overshoots junctions when fast.
- **The Flarefish** — hunts in its flare. Get behind a wall or ink before the bloom.

### Sensing
- Your passive light travels in straight lines (line of sight).
- Sonar pulses bend around corners through corridors.
- Pinging alerts the Listener — use it carefully.

### Scoring
- Plankton: 10 points each
- Bonus drifter: 200 points
- Clearing a trench: 500 bonus points

## Setup

### Install dependencies
```bash
npm ci
```

### Development
```bash
npm run dev
```
Opens a dev server with hot reloading at `http://localhost:5173`.

### Production build
```bash
npm run build
```
Outputs a static site to `dist/`. Serve it with any static file server.

## Technical Details

Built with TypeScript, Vite, and Canvas 2D. The game runs at a fixed 1280×720 logical resolution, scaled to fit any window size while preserving 16:9 aspect ratio.

The simulation runs on a fixed 120 Hz timestep decoupled from rendering for reproducible movement.