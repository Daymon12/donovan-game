// Start-up: builds the stage and the engine, loads the save (core/save.js; the first time, or after ?reset, from the old game's saves),
// adds every place from the place list, opens the first one (the station: no title screen, S2), and keeps the
// game ready to play offline (the service worker, written by tools/offline.cjs). Back (edge swipe, Escape) always
// goes to the place manager, which never freezes when there is nowhere to go.
import { createStage } from './core/stage.js';
import { createEngine } from './core/engine.js';
import { createPlaces } from './core/places.js';
import { stockLists } from './core/lists.js';
import { load, write, forget } from './core/save.js';
import { put } from './core/inventory.js';
import { createSound } from './core/sound.js';
import { addAll, FIRST, PLACES } from './shell/place-list.js';

// storage: where the save lives (the browser's own storage when not given; tests pass a fake one).
export function start(win = window, doc = document, { storage } = {}) {
  const stage = createStage(win, doc);
  const engine = createEngine(stage);
  // ?reset on the address starts over with a fresh save, straight into the space station (for working on the station's mechanics,
  // S168); the address is put back so a reload does not reset again.
  const query = new URLSearchParams(win.location?.search ?? '');
  const legacyDoors = query.get('legacy') === '1';
  if (query.has('reset')) {
    forget(storage);
    const suffix = legacyDoors ? '?legacy=1' : '';
    win.history?.replaceState?.(null, '', win.location.pathname + suffix);
  }
  const lists = stockLists(), save = load(lists, storage);
  // ?supplies (a test switch, S306): every empty ship slot gets a full crate of logs, to try building at once.
  if (query.has('supplies')) put(save.ship, lists, 'log', save.ship.slots.length * lists.get('items', 'log').stack);
  const sound = createSound({ win });
  stage.onPress(() => sound.unlock());
  sound.loadAll();
  // The original game explicitly enables its doors when it launches the rebuild next to it.
  // The update door (S326): keep the save, then reload; the service worker fetches network first, so the newest pushed version loads.
  const visit = level => {
    if (level === 'update') return write(save, storage) && win.location?.reload?.();
    if (Object.hasOwn(PLACES, level)) return places.go(level);
    if (legacyDoors) win.location?.assign?.(`../?play=${encodeURIComponent(level)}`);
  };
  const game = { lists, save, sound, keep: () => write(save, storage), visit, legacyDoors };
  const places = createPlaces({ engine, stage, game });
  addAll(places);
  stage.onBack(() => places.back());
  win.addEventListener('resize', () => engine.resize());
  places.go(FIRST);
  engine.start(dt => places.frame(dt));
  return { stage, engine, places, game };
}

// The game page only (not the smoke page or tests): start, and register the offline copy.
if (globalThis.document?.getElementById('stage') && !globalThis.document.getElementById('smoke')) {
  globalThis.rebuild = start();
  if (globalThis.navigator?.serviceWorker) globalThis.navigator.serviceWorker.register('sw.js');
}
