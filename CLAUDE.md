# Donovan's Games

Browser games (Babylon.js, plain JS modules, no build step). Kept short on purpose: this file is re-read every turn.

## Where things are
- **Everything outside `rebuild/` is reference only** (owner, 2026-12-03): read the old game to port from it, but new work
  goes in `rebuild/`. Don't build features in the old files.
- `index.html` + `src/` : the old game. `src/main.js` starts it; one file per game mode (`zombie.js`, `logroad.js`,
  `mountain.js`, `chickenflight.js`, `rock.js`, `bird.js`), shared scene in `world.js`, UI in `screens.js`/`hud.js`.
- `rebuild/` : the new game ("Space Chickens"), at http://localhost:8080/rebuild/?legacy=1. It has its own `rebuild/CLAUDE.md`
  (test first, then fix; commit only with `rebuild/tools/ship.cjs`); read it before changing anything in `rebuild/`.
- **"Chicken Planet 2" = the rebuild's farm: `rebuild/src/modes/farm/`** (`land.js` ground/dirt/stream, `tuning.js` numbers,
  tests in `rebuild/tests/mode-farm.tests.mjs`). Not the old `src/chickenfarm.js` (that's the original Chicken Planet).
  To jump there in the browser: `rebuild.places.go('farm')` in the console.
- `lib/` : vendored Babylon.js. Never read or search it (huge, minified).
- `sw.js` : offline cache. If a change doesn't show up, it's probably the cache.

## Running it
Preview server: `.claude/launch.json` config `game` (`node rebuild/tools/serve.cjs 8080 .`). If port 8080 already
answers, just open http://localhost:8080/ instead of starting another.

## Connectors: off by default for game work
Each connector adds its tool manuals to every turn, so keep off what the task doesn't need. Claude can't flip Blender,
Chrome, artifacts or scheduled tasks itself; when one is needed (or should go off), tell the owner which and where.

| Connector | Turn ON when | Where to switch |
|---|---|---|
| Claude Docs | Owner asks for a doc/write-up to share | Claude can switch it (account-wide); turn back off after |
| Blender | Making or exporting 3D models/textures (`.glb` for `assets/`) | `/mcp` in a terminal `claude` session, or Blender add-on |
| Claude in Chrome | Testing on the real Chrome (sign-ins, extensions). The built-in browser pane covers localhost | Chrome extension / app Settings → Preferred browser |
| Artifacts | Publishing a page to share | App Settings (built in) |
| Scheduled tasks | Recurring jobs | App Settings (built in) |

For normal game coding none of them are needed: files + PowerShell + the built-in browser pane are enough.

## Keep context small
- Go straight to the file for the mode in question; don't survey the repo.
- Search with Grep and a `glob` limited to `src/` or `rebuild/`; read files with offset/limit, not whole.
- Never read `lib/`, `assets/`, `.wrangler/`, `rebuild/memory/log/`, or minified/binary files.
- In the browser, prefer `get_page_text`/`read_page` with a `ref_id`; take screenshots only when looking is the point,
  and at `scale` 0.5.
- Don't load skills, spawn agents, or run workflows unless asked.
- Short answers. No recaps of what's already on screen.
