# Space Chickens

A browser game for all ages, no gore or sexual content (Babylon.js, plain JS modules, no build step). Kept short on purpose: this file is re-read every turn.

## Where things are
- This folder is the whole game, at http://localhost:8080/. **Read `RULES.md` before changing anything** (test first, then fix;
  commit only with `tools/ship.cjs`).
- **What the game is: `memory/SPEC.md`** (sections 1-7 built now, 8-9 decided but not built); new ideas: `memory/spec.yaml`.
- `src/core/` engine and save, `src/kit/` shared parts, `src/modes/` one folder per place, `tests/`, `tools/`, `harness/` (hooks).
- **"Chicken Planet" = the farm: `src/modes/farm/`** (`land.js` ground/dirt/stream, `tuning.js` numbers, tests in
  `tests/mode-farm.tests.mjs`). To jump there in the browser: `rebuild.places.go('farm')` in the console.
- `blender/` : the owner's Blender files and the Mixamo clips. Save new Blender work there. Models the game loads are exported to
  `assets/`. Never move or change the owner's files unasked.
- `mockups/` : pictures of ideas. `lib/` : vendored Babylon.js; never read or search it (huge, minified).
- `sw.js` : offline cache. If a change doesn't show up, it's probably the cache.

## Running it
Preview server: `.claude/launch.json` config `game` (`node tools/serve.cjs 8080`). If port 8080 already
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
- Search with Grep and a `glob` limited to `src/` or `tests/`; read files with offset/limit, not whole.
- Never read `lib/`, `assets/`, `blender/`, `memory/log/`, or minified/binary files.
- In the browser, prefer `get_page_text`/`read_page` with a `ref_id`; take screenshots only when looking is the point,
  and at `scale` 0.5.
- Don't load skills, spawn agents, or run workflows unless asked.
- Short answers. No recaps of what's already on screen.
