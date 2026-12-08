# Rebuild of Space Chickens

The game is rebuilt here, one plan step at a time, on a shared core and kit. Move the entire folder to run it on its own.
The commands below run from this folder with Node.js and Git installed.

## Run, check and ship

- Run `node tools/serve.cjs 8080` and open http://localhost:8080/. The smoke page is at http://localhost:8080/smoke.html.
- Run all checks with `node tools/check.cjs --quiet`. Babylon and the wave sound are bundled in `lib/` and `assets/`.
- To use a fresh standalone Git repository, run `git init -b main` and `git config core.hooksPath tools/git-hooks`.
  On macOS or Linux, if you moved a copy from Windows, run `chmod +x tools/git-hooks/pre-commit tools/git-hooks/commit-msg` once.
- Run `node tools/ship.cjs R<n> "<what changed>"` with the active plan step. It refreshes the offline file list, stages the rebuild
  and commits through both Git hooks. To publish to a repository you control, configure its URL with `git remote add origin <url>`
  and run `git push -u origin main` for the first push. Git history and remotes are stored in the repository's `.git` directory.
- With the original repo serving both games, open `/rebuild/?legacy=1` to enable the doors to original levels. The standalone
  station offers the rebuilt farm. Browser saves use the site's origin, so changing the host or port starts with that origin's saves.
- `memory/legacy.json` records the old revision, the plan's legacy paths and line counts, legacy save keys and completed steps.
  The standalone checks use that inventory. Tracking later old-game changes requires the old checkout.

## The spec (what the game should be)

Two files, kept apart on purpose (owner 2026-12-06: the spec must not carry history from past builds):

- **`rebuild/memory/SPEC.md` is what the game IS**, right now: one line per fact, present tense, no ids, no history. Read it
  before designing anything. When a built idea changes the game, update the fact here in the same commit.
- **`rebuild/memory/spec.yaml` is the inbox**: ideas not in the game yet, plus the pillars, modes and guardrails the gate checks.
  When an idea is built, its fact goes into SPEC.md and its entry is deleted. An idea that replaces another deletes the old one.

The funnel: owner's words -> inbox idea (raw -> shaped -> agreed) -> plan step -> gate and commits -> game -> SPEC.md.
**Nothing becomes a plan step until the owner has agreed it.** The rules are at the top of spec.yaml; the short version:

- The owner just talks. File every idea the same turn as `raw`, in the owner's words, one idea per entry. Never drop one silently.
- Shape it (`want` in a line, `questions`), ask the questions a few at a time, biggest first. The owner's yes makes it `agreed`
  (with `seen_when`). A plan step that carries it makes it `planned` (`step: R5`).
- Ideas that are rules ("never lose their chickens") also get a `guardrails` entry: the test or gate rule that keeps it true.
- `pillars` are the promises every mode keeps; `modes` say what each mode *is* and what must survive its port.
- `node tools/spec-file.cjs` shows it by area (`farm`, `space`, ...); `--open` lists what you still owe.
- While the plan is active, the prompt hook reminds you on every message to catch ideas: the spec takes ideas during
  every step. Before a step starts, agree with the owner the spec ideas it carries (mark them agreed, then planned).

## The problem log (how the funnel learns)

`rebuild/memory/problems.yaml` records every real problem the moment it is found (and drops it once closed): a check that failed for a real
reason, a bug seen in the preview, a wrong claim found in an audit, a correction from the owner. Each gets who caught
it and the check that would have caught it sooner, and is closed in the same step as **guarded** (a spec guardrail,
a named test, or a gate rule that now stops it) or **accepted** (why no guard is worth building). The owner's rule
(2026-12-02): the code gets better as it is built, through scripts, rules and memory, never through a big refactor or
audit later. So:

- Before fixing a bug, write the test that fails because of it; that test is its guard.
- Several problems of one kind mean a missing guardrail: propose it in the spec.
- `check.cjs` logs every failing run; the Stop hook and `ship.cjs` say when failures are not reviewed yet. Look at
  them, log the real ones, then set `reviewed:` to now. `node tools/problems.cjs` shows open problems and the
  checks that fail most.
- The gate refuses a guard that points at nothing, and a done step that leaves a problem open.

### When problems get fixed: the gates

Nothing waits for a clean-up later. Each gate is code, not a promise:

| Gate | When | What it refuses |
|---|---|---|
| Review gate (`commit-guard.cjs`) | every commit | committing while a new kind of failure, or a test failing in a file you did not touch, is not reviewed (known gate rules and tests being written pass by themselves) |
| Checks (`check.cjs`) | every commit | any gate rule or test failing |
| Problem gate (`problems.cjs`) | every commit | a guard that points at nothing; an open problem whose step is done (found in old code = fix it now) |
| Step gate (`gate-steps.cjs`) | marking a step done | a guard in its `guards:` not built; a spec idea it carries not built; a replaced old file not named in the code |
| Deferral rule (`gate-steps.cjs`) | every commit | a guardrail not built that no step's `guards:` holds (deferring = moving it to a later step, in the diff) |
| Stop hook | every turn | ending a turn with uncommitted rebuild work, unreviewed failures, or a done step with no commit |

So a problem loops back at the first of: the next commit (review gate), the end of the step it belongs to (step and
problem gates), or at once if it is in a finished step's code (problem gate blocks every commit until it is guarded).

## Memory

The rebuild's memory is four files, brought in by the hooks (`harness/prompt.cjs`: a one-line status on a session's
first prompt, the full brief, with plan, spec and problem log, the first time the rebuild comes up). Rebuild facts go
in them, never in Claude's own memory folder. Each holds only what is true or open now; git keeps the history.

- `memory/SPEC.md`: what the game is (see The spec).
- `memory/plan.yaml`: goal, how-we-work **decisions** (with the date; game facts go in SPEC.md), steps (R0, R1, ...) and
  **lessons** (what a step taught that the next step should know, one line each).
- `memory/spec.yaml`: the inbox of ideas not built yet, pillars, modes and guardrails.
- `memory/problems.yaml`: open problems only; a closed one leaves its lesson in the plan and its guard in the tests.

The loop: build, a check fails or a bug shows, it is logged with its guard, the guard runs on every later commit, and
the brief carries the lesson into the next session. It is there to make building easier: known kinds of failure and
tests being written pass by themselves; it only stops you for something new to learn.
- Quote a list item that starts with `word:` so it stays text. `node tools/plan-file.cjs` prints where things stand.

## Architecture (enforced by the gate)

`rebuild/tools/areas.json` is the architecture. Game layers import only downward: **core < kit < mode < shell**.

| Layer | Folder | What |
|---|---|---|
| core | `src/core/` | engine, stage, one scene per mode, screen manager, save, settings, sound, ui helpers, net |
| kit | `src/kit/` | entities, controls, camera: the parts every mode builds from |
| mode | `src/modes/<name>/` | one area per folder, automatically. `index.js` exports default `{ enter, update, exit }`; numbers in `tuning.js` |
| shell | `src/main.js`, `src/shell/` | start-up, title, space map. Reaches a mode only through its `index.js` |

- One mode never imports another; what two modes share moves down to kit.
- Imports are relative paths inside this folder. Babylon is the global `BABYLON` from `lib/`. Assets load from `assets/`.
- **Owners:** some capabilities have one owner file, and only it may touch them: the engine and render loop (`core/engine.js`),
  making a scene (`core/scene.js`), storage (`core/save.js`), screen size (`core/stage.js`), audio (`core/sound.js`),
  touch and pointer listeners (`kit/controls/`), the network (`core/net.js`, `core/assets.js`). Everyone else asks the owner.
- Changing `layers`, `owners` or an area in `areas.json` is a design decision: tell the owner first.

## Gate rules (all hard; there is no baseline)

`node tools/gate.cjs` (`--areas` for each area's size). A failure means fix the code. Never weaken a rule, a test or the
area map to pass.

- File at most **800 lines** (past 600, plan the split), function at most **60**, line at most **160** characters.
- Every file opens with a comment saying what it is for.
- No `console.log`/`debugger` in `src/`, no TODO/FIXME/"for now", no empty `catch`, no HTML strings (`innerHTML`,
  `insertAdjacentHTML`) in `src/`: screens are built with the ui helpers.
- Every file is in exactly one area; every `src/` file is named by a test in `tests/`; every area with files has a test.
- The plan reads, step ids are unique, one step is `doing`, and a `done` step has `audited: <date> | <what was fixed, or clean>`.

## The funnel

1. **Start a step:** set it `doing` in the plan (one at a time). `node tools/plan-file.cjs` lists the old files it
   replaces and the old-game commits since `legacy_base` that touched them: port those too.
2. **Port in small pieces:** read the old code, copy it in, and reshape it to fit the layers and limits. Never import the old game.
   Pull shared parts down to kit or core instead of copying them twice.
3. **Test behaviour:** `tests/<area>-<topic>.tests.mjs` for game files (plain node, `node:assert`), named after the files they cover.
4. **Check:** `node tools/check.cjs --quiet` (gate plus every test).
5. **Ship:** `node tools/ship.cjs R<n> "<what changed>"`. It stages all of `rebuild/` and commits. The git hooks refuse a
   commit unless it holds only `rebuild/` files, everything in `rebuild/` is staged, the checks pass, and it is named
   `Rebuild R<n>: ...` for a step that is doing or done. A step may take many ships. Never `--no-verify`. Never push (the owner does).
6. **See it:** for anything that renders, start the `game` preview server and open `http://localhost:8080/` at iPad size.
7. **Finish the step (audit):** the done_when is met and seen; `check.cjs` passes; no file in the touched areas is near 800 lines
   without a planned split; nothing duplicated across areas; nothing half-switched left behind; every old file in `replaces` is
   fully covered. Then write `status: done`, the `audited:` line, any lessons and problems, and ship that as the step's last commit.

The Stop hook (`harness/stop.cjs`) holds a turn once while `rebuild/` has uncommitted work or a done step has no commit.
Answer it by shipping, or say in one line what is half done.

## Asset groups (S265-S267, G29)

Every asset is in one group (buildings, vehicles, items, chickens, tools); a group may sit inside a parent group (trucks in
vehicles) and keeps all its parent's standards. Every member meets every standard, no skips. A feature added to a group
reaches all its members in the same commit.

**Changing a group's rules is important and is never quiet** (owner 2026-12-04): it can break every asset in the group.
Before adding, removing or changing a group's standard, or making a new group (or when one might be needed), say so plainly
to the owner: the group, the standard, and every asset it reaches. Then wait for the owner's yes. The commit message says
it too ("Group change: ...").

The table is `src/core/groups.js` (groups, their parents and standards; every kind's one group). Code asks `can(kind, standard)`,
never a list of kinds; `tests/mode-*-groups.tests.mjs` walk every member through its standards.

**Spot the grouping** (owner 2026-12-04, S270): the owner wants help keeping the game consistent as it scales. Whenever an idea,
bug or new asset is like something already there (two parking spots that behave differently, a rock that cannot do what a log
does), say so: name the group it should join, or propose a new group or parent group, or say it is really a rule (spec
guardrail). Code that names kinds one by one (`item === 'log'`) is a sign of a missing group standard.

## Never

- Change old-game files in a rebuild commit. Fixes to the old game are their own commits, outside the funnel.
- Turn the hooks off or work around them. Set `core.hooksPath` to `tools/git-hooks` in a standalone clone or
  `rebuild/tools/git-hooks` in the original repo.
