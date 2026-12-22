// Places: the screen manager. A place is one thing you can be in (the station, space, a planet). Every place has the
// same shape: { enter(ctx), update(dtMs), exit() }. Going to a place gives it a fresh scene and its own ui layer;
// leaving calls exit() and then throws both away, so nothing is left behind. Back returns to the place you came
// from, and does nothing (never freezes) when there is nowhere to go back to.
import { makeScene, endScene } from './scene.js';
import { el } from './ui.js';

// A place's context: its scene, its ui layer, the canvas, the board size, the game (the lists, the save and keep() to
// save it), how to move on, and cleanup(fn): anything
// registered there (gesture listeners, timers) is undone when the place is left, even if exit() forgets it.
function contextFor(manager, entry, stage, game, args) {
  const { scene, layer, cleanups } = entry;
  return { scene, ui: layer, canvas: stage.canvas, W: stage.W, H: stage.H, game, args, go: manager.go, back: manager.back,
    cleanup: fn => cleanups.push(fn) };
}

export function createPlaces({ engine, stage, game = null }) {
  const kinds = new Map(), history = [];
  let current = null, busy = false;

  const leave = next => {
    if (!current) return null;
    const { name, args, place, scene, layer, cleanups } = current;
    current = null;
    try {
      place.exit(next);
    } finally {
      for (const fn of cleanups.splice(0)) fn();
      layer.remove();
      endScene(scene);
    }
    return { name, args };
  };

  const open = (name, args) => {
    const kind = kinds.get(name);
    if (!kind) throw Error(`No place called "${name}"`);
    const scene = makeScene(engine.engine), layer = el('div', { class: 'place-ui' });
    stage.ui.append(layer);
    const place = kind.make();
    current = { name, args, place, scene, layer, cleanups: [] };
    place.enter(contextFor(manager, current, stage, game, args));
  };

  const manager = {
    // kind: { make() } returning a fresh place each time it is entered.
    add(name, kind) {
      kinds.set(name, kind);
    },
    go(name, args = {}, { remember = true, resetHistory = false } = {}) {
      if (busy) return;
      busy = true;
      try {
        const from = leave(name);
        if (resetHistory) history.length = 0;
        if (from && remember) history.push(from);
        open(name, args);
      } finally {
        busy = false;
      }
    },
    back() {
      const to = history.pop();
      if (to) manager.go(to.name, to.args, { remember: false });
    },
    // One frame: update the place and hand its scene to the engine to draw.
    frame(dtMs) {
      if (!current) return null;
      current.place.update(dtMs);
      return current.scene;
    },
    get current() {
      return current ? current.name : null;
    },
    // The open place's scene (for the developer export, S375).
    get scene() {
      return current ? current.scene : null;
    },
    get depth() {
      return history.length;
    },
    get ready() {
      return current ? (current.place.ready ?? true) : false;
    },
  };
  return manager;
}
