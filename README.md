# Neon Pinball

A browser-based pinball game built with HTML5 Canvas, vanilla JavaScript, and custom-generated PNG assets. Includes a full play loop with scoring, combos, ball save, drop targets, multiball, pause/restart, and local high score.

## Features

- Real-time pinball physics (flippers, bumpers, slingshots, spinner, posts, walls)
- 3-ball gameplay with ball-save timer
- Combo multiplier, drop-target jackpot, and multiball
- Keyboard/mouse/touch controls
- Sound effects (Web Audio) with mute toggle
- Best score persisted in `localStorage`
- Self-contained static assets (no external dependencies)

## Run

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
- Mouse/touch: press left/right side for flippers, press shooter lane to charge plunger

## Gameplay Notes

- Drop all four top targets to trigger a jackpot and multiball.
- Consecutive hits build a score multiplier.
- Ball save is active briefly after a new ball is launched.

## Project Structure

- `index.html` - game page and HUD markup
- `style.css` - UI styling
- `game.js` - game logic, physics, rendering, input, audio
- `assets/` - game art (table, ball, bumpers, flippers, etc.)
- `generate_assets.py` - script to regenerate PNG assets (Python stdlib only)

## Regenerate Assets

```bash
python3 generate_assets.py
```

## Requirements

- Modern web browser (Chrome/Safari/Firefox/Edge)
- Python 3 only needed for local serving or asset regeneration
