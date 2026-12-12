// The smoke test (guardrail G3): enters every place in the place list, runs it for a while, presses Back, and reports
// any place that threw or left something behind (an extra scene or ui layer). smokeAll is plain logic, tested in node
// with a fake engine; on rebuild/smoke.html it runs in the real browser and puts its verdict in the page title
// ("SMOKE OK" or "SMOKE FAIL") and the full report on window.smokeReport, with no text drawn on screen.
import { PLACES, FIRST } from './place-list.js';
import { start } from '../main.js';
import { loadMaps } from '../core/maps.js';

// count(): { scenes, ui } right now. Returns { ok, places: { name: { ok, error, left } } }.
export function smokeAll({ places, count, names = Object.keys(PLACES), frames = 120, home = FIRST }) {
  const report = { ok: true, places: {} };
  places.go(home);
  const base = count();
  for (const name of names.filter(n => n !== home)) {
    const result = { ok: true, error: null, left: null };
    try {
      places.go(name);
      for (let i = 0; i < frames; i++) places.frame(16);
      places.back();
    } catch (error) {
      result.ok = false;
      result.error = String(error.message || error);
      places.go(home, {}, { remember: false });
    }
    const now = count();
    if (now.scenes !== base.scenes || now.ui !== base.ui) {
      result.ok = false;
      result.left = { scenes: now.scenes - base.scenes, ui: now.ui - base.ui };
    }
    report.places[name] = result;
    report.ok = report.ok && result.ok;
  }
  return report;
}

// On smoke.html: start the game, then smoke every place, including the first one (entered from a second copy).
export function runPage(win = window, doc = document) {
  const game = start(win, doc);
  game.places.add('first-again', PLACES[FIRST]);
  const count = () => ({ scenes: game.engine.engine.scenes.length, ui: game.stage.ui.children.length });
  const report = smokeAll({ places: game.places, count, names: [...Object.keys(PLACES), 'first-again'] });
  win.smokeReport = report;
  doc.title = report.ok ? 'SMOKE OK' : 'SMOKE FAIL';
  return report;
}

if (globalThis.document?.getElementById('smoke')) loadMaps().then(() => runPage()); // (the Blender maps first, as the game page)
