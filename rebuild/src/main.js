// Start-up: builds the stage and the engine, loads the save (core/save.js; the first time, or after ?reset, from the old game's saves),
// adds every place from the place list, opens the first one (the station: no title screen, S2), and keeps the
// game ready to play offline (the service worker, written by tools/offline.cjs). Back (edge swipe, Escape) always
// goes to the place manager, which never freezes when there is nowhere to go.
import { zoomLevels, setZoomLevel } from './kit/zoom-levels.js';
import { createStage } from './core/stage.js';
import { createEngine } from './core/engine.js';
import { createPlaces } from './core/places.js';
import { stockLists } from './core/lists.js';
import { load, write, forget } from './core/save.js';
import { put } from './core/inventory.js';
import { createSound } from './core/sound.js';
import { addAll, FIRST, PLACES } from './shell/place-list.js';
import { oldGameBeside } from './core/assets.js';
import { loadMaps } from './core/maps.js';
import { routeSpace } from './shell/travel.js';
import { exportScene } from './core/export.js';
import { buildShelf, shelfSpot } from './kit/shelf.js';
import { areaOf, setArea } from './kit/controls/areas.js';
import { openAreaEditor } from './kit/controls/area-editor.js';

// storage: where the save lives (the browser's own storage when not given; tests pass a fake one). oldGame: the old game was found
// beside the rebuild (S330), so its doors show even when the address has no ?legacy=1.
export function start(win = window, doc = document, { storage, oldGame = false } = {}) {
  const stage = createStage(win, doc);
  const engine = createEngine(stage);
  // ?reset on the address starts over with a fresh save, straight into the space station (for working on the station's mechanics,
  // S168); the address is put back so a reload does not reset again.
  const query = new URLSearchParams(win.location?.search ?? '');
  const legacyDoors = query.get('legacy') === '1' || oldGame;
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
  // The original game's doors: it asks for them (?legacy=1) when it launches the rebuild, or it was found beside it (S330).
  // The update door (S326): keep the save, then reload; the service worker fetches network first, so the newest pushed version loads.
  // The controls door (S386): the control areas open over the game, and each change is kept at once; Back closes them.
  let areas = null;
  const controls = () => {
    areas ??= openAreaEditor({ ui: stage.ui, get: name => areaOf(save, name), onClose: () => { areas = null; },
      set: (name, box) => { setArea(save, name, box); game.keep(); },
      zoom: { get: group => zoomLevels(save, group), set: (group, which, level) => { setZoomLevel(save, group, which, level); game.keep(); } } });
  };
  const visit = level => {
    if (level === 'update') return game.keep() && win.location?.reload?.();
    if (level === 'controls') return controls();
    if (Object.hasOwn(PLACES, level)) return places.go(level);
    if (legacyDoors) win.location?.assign?.(`../?play=${encodeURIComponent(level)}`);
  };
  const travel = routeSpace(save, () => places);
  const game = { lists, save, sound, keep: () => travel.canSave && write(save, storage), visit, legacyDoors, travel };
  const places = createPlaces({ engine, stage, game });
  addAll(places);
  stage.onBack(() => areas?.close() || travel.back() || places.back());
  win.addEventListener('resize', () => engine.resize());
  places.go(FIRST);
  engine.start(dt => places.frame(dt));
  // rebuild.exportScene() in the console saves the open place as a .glb for Blender (S375), with the asset shelf beside it.
  const extras = scene => [buildShelf(scene, shelfSpot(scene))];
  return { stage, engine, places, game, exportScene: () => exportScene(places.scene, places.current, { extras }) };
}

// The game page only (not the smoke page or tests): start, and register the offline copy. Without ?legacy=1 it first looks for the
// old game beside it (S330), so the old game's doors show however the page was opened.
if (globalThis.document?.getElementById('stage') && !globalThis.document.getElementById('smoke')) {
  const asked = new URLSearchParams(globalThis.location?.search ?? '').get('legacy') === '1';
  // (the Blender maps are in before any place opens, S397; one that cannot load says so when its place is entered)
  Promise.all([asked ? false : oldGameBeside(), loadMaps().catch(() => null)])
    .then(([oldGame]) => { globalThis.rebuild = start(window, document, { oldGame }); });
  if (globalThis.navigator?.serviceWorker) globalThis.navigator.serviceWorker.register('sw.js');
}
