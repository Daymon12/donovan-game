// Start-up: builds the stage and the engine, loads the save (core/save.js; a brand-new one the first time, or after ?reset),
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
import { loadMaps } from './core/maps.js';
import { routeSpace } from './shell/travel.js';
import { exportScene } from './core/export.js';
import { buildShelf, shelfSpot } from './kit/shelf.js';
import { areaOf, setArea, opacityOf, stepOpacity, zoomStopsOf, setZoomStop, resetZoomStops, flyHighOf, setFlyHigh } from './kit/controls/areas.js';
import { openAreaEditor } from './kit/controls/area-editor.js';
import { createPauseHud } from './kit/controls/pause-hud.js';

const SPLASH_FADE_MS = 650, SPLASH_MAX_MS = 8000;

// Holds the black logo curtain over start-up until the first place is ready, then fades it out.
function createSplash(doc) {
  const el = doc.getElementById('splash');
  if (!el) return () => {};
  let elapsed = 0, settled = 0, fading = -1;
  return (dtMs, ready) => {
    if (fading >= 0) {
      fading += dtMs;
      if (fading >= SPLASH_FADE_MS) el.remove();
      return;
    }
    elapsed += dtMs;
    if (ready) settled++;
    if (settled >= 2 || elapsed >= SPLASH_MAX_MS) {
      fading = 0;
      el.className = 'splash-fade';
      el.style.opacity = '0';
      el.style.pointerEvents = 'none';
    }
  };
}

// storage: where the save lives (the browser's own storage when not given; tests pass a fake one).
export function start(win = window, doc = document, { storage } = {}) {
  const stage = createStage(win, doc);
  const engine = createEngine(stage);
  // ?reset on the address starts over with a fresh save, straight into the space station (for working on the station's mechanics,
  // S168); the address is put back so a reload does not reset again.
  const query = new URLSearchParams(win.location?.search ?? '');
  if (query.has('reset')) {
    forget(storage);
    win.history?.replaceState?.(null, '', win.location.pathname);
  }
  const lists = stockLists(), save = load(lists, storage);
  // ?supplies (a test switch, S306): every empty ship slot gets a full crate of logs, to try building at once.
  if (query.has('supplies')) put(save.ship, lists, 'log', save.ship.slots.length * lists.get('items', 'log').stack);
  const sound = createSound({ win });
  stage.onPress(() => sound.unlock());
  sound.loadAll();
  // The update door (S326): keep the save, then reload; the service worker fetches network first, so the newest pushed version loads.
  // The controls door (S386): the control areas open over the game, and each change is kept at once; Back closes them.
  let areas = null;
  const controls = () => {
    areas ??= openAreaEditor({ ui: stage.ui, get: name => areaOf(save, name), onClose: () => { areas = null; },
      preview: (name, box) => setArea(save, name, box),
      set: (name, box) => { setArea(save, name, box); game.keep(); },
      see: { get: name => opacityOf(save, name), step: name => { stepOpacity(save, name); game.keep(); } },
      zooms: { get: () => [flyHighOf(save), ...zoomStopsOf(save).slice(1)], active: () => game.zoomStop?.() ?? 1,
        set: (i, v) => { if (i) setZoomStop(save, i, v); else setFlyHigh(save, v); game.keep(); game.previewZoom?.(zoomStopsOf(save)[i], i); },
        select: i => game.previewZoom?.(zoomStopsOf(save)[i], i),
        reset: () => { const s = resetZoomStops(save), i = game.zoomStop?.() ?? 1; game.keep(); game.previewZoom?.(s[i], i); } } }); // (S480, S481)
  };
  const visit = level => {
    if (level === 'update') return game.keep() && win.location?.reload?.();
    if (level === 'controls') return controls();
    if (Object.hasOwn(PLACES, level)) places.go(level);
  };
  const travel = routeSpace(save, () => places);
  const game = { lists, save, sound, keep: () => write(save, storage), visit, travel };
  const places = createPlaces({ engine, stage, game });
  addAll(places);
  const pauseHud = createPauseHud(stage.ui, { stat: () => save.wallet?.stars ?? 0, onController: controls });
  stage.onBack(() => areas?.close() || pauseHud.close() || travel.back() || places.back());
  win.addEventListener('resize', () => engine.resize());
  const splash = createSplash(doc);
  places.go(FIRST);
  engine.start(dt => {
    const scene = places.frame(dt);
    pauseHud.update();
    splash(dt, places.ready);
    return scene;
  });
  // rebuild.exportScene() in the console saves the open place as a .glb for Blender (S375), with the asset shelf beside it.
  const extras = async scene => {
    const shelf = buildShelf(scene, shelfSpot(scene));
    await shelf.ready;
    return [shelf];
  };
  return { stage, engine, places, game, exportScene: () => exportScene(places.scene, places.current, { extras }) };
}

// The game page only (not the smoke page or tests): start, and register the offline copy.
if (globalThis.document?.getElementById('stage') && !globalThis.document.getElementById('smoke')) {
  // (the Blender maps are in before any place opens, S397; one that cannot load says so when its place is entered)
  loadMaps().catch(() => null).then(() => { globalThis.rebuild = start(window, document); });
  if (globalThis.navigator?.serviceWorker) globalThis.navigator.serviceWorker.register('sw.js');
}
