# Neon Pinball

A browser-based pinball game built with HTML5 Canvas, vanilla JavaScript, and custom-generated PNG assets. Includes a full play loop with scoring, combos, ball save, drop targets, multiball, pause/restart, and local high score.

## Features

- Real-time pinball physics (flippers, bumpers, slingshots, spinner, posts, walls)
- 3-ball gameplay with ball-save timer
- Combo multiplier, drop-target jackpot, and multiball
- Keyboard/mouse/touch controls
- Sound effects (Web Audio) with mute toggle
- Best score persisted in `localStorage` (with safe fallback)
- Self-contained static assets (no external dependencies)

## Tech Stack

- Static site: HTML + CSS + vanilla JavaScript
- Asset generation: Python 3 script (`generate_assets.py`, stdlib only)
- CI/CD: GitHub Actions (checks + GitHub Pages deploy)

## Requirements

- Modern web browser (Chrome/Safari/Firefox/Edge)
- Python 3 (optional, for local static server and asset regeneration)
- Node.js (optional, for local JS syntax check)

## Run Locally

### Option 1: Open directly
```bash
open index.html
```

### Option 2: Serve locally (recommended)
```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Controls

- `←` / `A`: left flipper
- `→` / `D`: right flipper
- Hold `Space`: charge plunger, release to launch
- `↑` / `W`: nudge table
- `P`: pause/resume
- `R`: restart
- `M`: mute/unmute
- `Enter`: start/resume
- Mouse/touch: press left/right side for flippers, press shooter lane to charge plunger

## Gameplay Notes

- Drop all four top targets to trigger a jackpot and multiball.
- Consecutive hits build a score multiplier.
- Ball save activates when a ball is launched.
- Excessive nudging causes a temporary tilt (flippers disabled briefly).

## Project Structure

```text
.
├── .github/workflows/
│   ├── ci.yml            # syntax/file/reference checks on push/PR
│   └── pages.yml         # GitHub Pages deployment
├── assets/               # game art (PNG)
├── game.js               # game logic, physics, rendering, input, audio
├── generate_assets.py    # regenerates PNG assets (stdlib only)
├── index.html            # page markup / HUD
├── style.css             # UI styling
├── .gitignore
└── README.md
```

## Development / Checks

```bash
# JS syntax check
node --check game.js

# Python syntax check
python3 -m py_compile generate_assets.py

# Regenerate assets
python3 generate_assets.py
```

## CI / Deployment

- **CI** (`.github/workflows/ci.yml`): runs on push/PR; performs JS/Python syntax checks and verifies required files/asset references.
- **Deploy** (`.github/workflows/pages.yml`): deploys the static site to GitHub Pages on pushes to `main`.
- **Live site (GitHub Pages):** https://jnad95.github.io/neon-pinball/

## Notes

- No build step is required; this is a static web game.
- `localStorage` and Web Audio are used when available; the game falls back gracefully if blocked.
