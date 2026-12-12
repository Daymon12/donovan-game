// The hologram panel (S430): when the scanner locks onto a chicken or a zombie, a panel pops up at the right of the screen like the
// owner's picture: HOLOGRAM along its top, a window with a turning view of the thing (a second camera in the same scene,
// drawn where the window is, turning by itself; a finger dragged across it turns it by hand), DRAG TO ROTATE, its name, and its facts
// in framed rows (kit/site/inspect.js). A tap on the panel (not its window) closes it; a new lock shows the new thing. Words, as the
// owner picked. (The picture's X is a button, which waits for the owner's yes: rule G25, the buttons' owners in tools/areas.json.)
import { el } from '../../core/ui.js';

// spin: how fast it turns by itself (radians a millisecond); drag: radians per pixel dragged; beta: how far above it looks down;
// fit: how far back the view sits for the thing's size (it looks at the thing's middle).
export const HOLO = Object.freeze({ spin: 0.0006, drag: 0.012, beta: 1.15, fit: 1.3 });

const text = (cls, words) => Object.assign(el('div', { class: cls }), { textContent: words });

// How big the thing is, for framing it: its height, its widest span, and where its middle is from its origin (a model's origin is
// often not its middle: the ship's is at its nose).
function sizeOf(node) {
  const box = node.getHierarchyBoundingVectors?.(), p = node.getAbsolutePosition?.() ?? node.position;
  if (!box) return { h: 30, w: 30, off: { x: 0, y: 15, z: 0 } };
  const mid = { x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: (box.min.z + box.max.z) / 2 };
  return { h: Math.max(1, box.max.y - box.min.y), w: Math.max(1, box.max.x - box.min.x, box.max.z - box.min.z),
    off: { x: mid.x - p.x, y: mid.y - p.y, z: mid.z - p.z } };
}

// ui: the on-screen layer; camera(): the game's camera, which keeps the fingers while the panel is open. held(): optional, what the
// Force holds now: lifting a thing can swap its model for a held copy, which the view then follows instead.
export function createHologram({ ui, scene, camera, held: holding = () => null }) {
  let panel = null, view = null, cam = null, node = null, size = null, held = null, restore = null;
  // The window's place on the canvas, as Babylon's viewport (shares, from the bottom left).
  const fitViewport = () => {
    const canvas = scene.getEngine?.().getRenderingCanvas?.(), r = view?.getBoundingClientRect?.(), c = canvas?.getBoundingClientRect?.();
    if (!r || !c || !c.width || !BABYLON.Viewport) return;
    cam.viewport = new BABYLON.Viewport((r.left - c.left) / c.width, 1 - (r.bottom - c.top) / c.height, r.width / c.width, r.height / c.height);
  };
  const close = () => {
    if (!panel) return false;
    panel.remove();
    if (restore) scene.onAfterRenderObservable?.remove(restore);
    scene.activeCameras = [];
    scene.activeCamera = camera();
    cam?.dispose?.();
    panel = view = cam = node = held = restore = null;
    return true;
  };
  const drag = {
    pointerdown: e => { e.stopPropagation?.(); held = { x: e.clientX, id: e.pointerId }; },
    pointermove: e => {
      if (!held || e.pointerId !== held.id) return;
      cam.alpha += (e.clientX - held.x) * HOLO.drag;
      held.x = e.clientX;
    },
    pointerup: e => { e.stopPropagation?.(); held = null; }, // (the end of a drag is not a tap on the panel)
  };
  drag.pointercancel = drag.pointerup;
  const api = {
    get isOpen() {
      return !!panel;
    },
    // Shows the panel for this thing: facts is { title, rows: [[label, value]] }.
    open(thing, facts) {
      close();
      node = thing;
      size = sizeOf(thing);
      view = el('div', { class: 'holo-view', on: drag });
      const rows = facts.rows.map(([label, value]) => el('div', { class: 'holo-row' }, text('holo-label', label), text('holo-value', value)));
      const stop = e => e.stopPropagation?.();
      panel = el('div', { class: 'holo', on: { pointerdown: stop, pointerup: e => { stop(e); if (!held) close(); } } },
        el('div', { class: 'holo-head' }, text('holo-name', 'HOLOGRAM')), view, text('holo-hint', 'DRAG TO ROTATE'),
        text('holo-title', facts.title), ...rows);
      ui.append(panel);
      const p = thing.getAbsolutePosition?.() ?? thing.position;
      cam = new BABYLON.ArcRotateCamera('holo-camera', -Math.PI / 2, HOLO.beta, Math.max(size.h, size.w) * HOLO.fit,
        new BABYLON.Vector3(p.x + size.off.x, p.y + size.off.y, p.z + size.off.z), scene);
      scene.activeCameras = [camera(), cam];
      scene.cameraToUseForPointers = camera();
      // (drawing with two cameras leaves the last one active: give the game its own back, for the sticks and the picks)
      restore = scene.onAfterRenderObservable?.add(() => { scene.activeCamera = camera(); }) ?? null;
      fitViewport();
      return api;
    },
    close,
    // Each frame: it turns by itself (not while dragged), follows the thing, and keeps to the window.
    update(dtMs) {
      if (!panel) return;
      if (node.isDisposed?.()) { // (lifted, it became a held copy: follow that; else it is gone)
        const next = holding();
        if (!next || next.isDisposed?.()) return void close();
        node = next;
      }
      if (!held) cam.alpha += HOLO.spin * dtMs;
      const p = node.getAbsolutePosition?.() ?? node.position;
      cam.target.x = p.x + size.off.x; cam.target.y = p.y + size.off.y; cam.target.z = p.z + size.off.z;
      fitViewport();
    },
  };
  return api;
}
