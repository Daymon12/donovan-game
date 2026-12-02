// Start-up: builds the stage and the engine, adds every place from the place list, opens the first one, and keeps the
// game ready to play offline (the service worker, written by tools/offline.cjs). Back (edge swipe, Escape) always
// goes to the place manager, which never freezes when there is nowhere to go.
import { createStage } from './core/stage.js';
import { createEngine } from './core/engine.js';
import { createPlaces } from './core/places.js';
import { addAll, FIRST } from './shell/place-list.js';

export function start(win = window, doc = document) {
  const stage = createStage(win, doc);
  const engine = createEngine(stage);
  const places = createPlaces({ engine, stage });
  addAll(places);
  stage.onBack(() => places.back());
  win.addEventListener('resize', () => engine.resize());
  places.go(FIRST);
  engine.start(dt => places.frame(dt));
  return { stage, engine, places };
}

// The game page only (not the smoke page or tests): start, and register the offline copy.
if (globalThis.document?.getElementById('stage') && !globalThis.document.getElementById('smoke')) {
  globalThis.rebuild = start();
  if (globalThis.navigator?.serviceWorker) globalThis.navigator.serviceWorker.register('sw.js');
}
