# Space Chickens

A browser game for children (Babylon.js, plain JS modules, no build step). Kept short on purpose: this file is re-read every turn.

## Where things are
- `rebuild/` : the whole game, at http://localhost:8080/rebuild/. It has its own `rebuild/CLAUDE.md` (test first, then fix; commit
  only with `rebuild/tools/ship.cjs`); read it before changing anything in `rebuild/`.
  **What the game is: `rebuild/memory/SPEC.md`** (current facts only); ideas not built yet: `rebuild/memory/spec.yaml`.
- **"Chicken Planet" = the farm: `rebuild/src/modes/farm/`** (`land.js` ground/dirt/stream, `tuning.js` numbers,
  tests in `rebuild/tests/mode-farm.tests.mjs`). To jump there in the browser: `rebuild.places.go('farm')` in the console.
- `rebuild/lib/` : vendored Babylon.js. Never read or search it (huge, minified).
- `rebuild/sw.js` : offline cache. If a change doesn't show up, it's probably the cache.
- Loose `.blend`, `.fbx` and `.glb` files beside `rebuild/` are the owner's Blender work. Never move or change them unasked.

## Running it
Preview server: `.claude/launch.json` config `game` (`node rebuild/tools/serve.cjs 8080 .`). If port 8080 already
answers, just open http://localhost:8080/rebuild/ instead of starting another.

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
- Search with Grep and a `glob` limited to `rebuild/src/` or `rebuild/tests/`; read files with offset/limit, not whole.
- Never read `rebuild/lib/`, `rebuild/assets/`, `rebuild/memory/log/`, or minified/binary files.
- In the browser, prefer `get_page_text`/`read_page` with a `ref_id`; take screenshots only when looking is the point,
  and at `scale` 0.5.
- Don't load skills, spawn agents, or run workflows unless asked.
- Short answers. No recaps of what's already on screen.
