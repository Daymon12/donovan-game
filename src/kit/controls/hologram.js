// The hologram panel (S430): when the scanner locks onto a chicken or a zombie, a panel pops up at the right of the screen like
// the owner's picture: HOLOGRAM along its top, a window with a turning view of the thing (a second camera in the same scene, drawn
// where the window is, still, so it shows the way the thing faces (it never spins by itself, owner 2026-12-13); a finger dragged
// across it turns it by hand), DRAG TO ROTATE, its name, and its facts in framed rows (kit/site/inspect.js). The X (S433), or a
// tap on the panel (not its window), closes it; a new lock shows the new thing; when the Force drops or lets go of the thing it
// shows, any kind, it closes by itself (a thing only looked at, like a zombie, stays until the X). It opens small, with no model:
// the thing's name and the buttons that can be used now (S478); a tap on it grows it to the full panel and another shrinks it (S467);
// each size has its box, set behind the controls door (S470). Words, as the owner picked. While a scan goes on, SCANNING shows over a bar that fills (S453);
// a finished scan opens the panel saying SUCCESS, and a thing that can be capsulized gets EXIT and CAPSULIZE (S444). The window
// shows the thing alone on a plain hologram backdrop (S434): its camera sees only the hologram layer, the thing is put on it while
// shown, and the window is cleared to the backdrop colour before it is drawn.
import { el, button, setText } from '../../core/ui.js';

// drag: radians per pixel dragged; beta: how far above it looks down;
// fit: how far back the view sits for the thing's size (it looks at the thing's middle).
// layer: the camera layer only the window sees; backdrop: the colour behind the thing in the window.
export const HOLO = Object.freeze({ drag: 0.012, beta: 1.15, fit: 1.3, layer: 0x10000000, backdrop: '#0a2a45' });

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
// Force holds now: lifting a thing can swap its model for a held copy, which the view then follows instead. grabbed(): optional,
// what the Force took hold of (the shown thing itself, before any copy).
export function createHologram({ ui, scene, camera, held: holding = () => null, grabbed = () => null }) {
  let panel = null, view = null, cam = null, node = null, size = null, held = null, restore = null, clear = null, tagged = [];
  let lifted = false; // (the Force has held the thing shown since it opened)
  let bar = null, fill = null; // (SCANNING and its bar, while a scan goes on)
  let big = false; // (it opens small, S467; a tap on it grows it to the full panel, another shrinks it)
  let name = null, title = ''; // (HOLOGRAM along its top when big; small, the thing's name is there instead, S478)
  let corner = null; // (the X at its top right; while the Force holds the thing it is the check that sets it down, S477)
  const holdingNow = () => lifted && !!api.held && (api.held.needsCheck ? api.held.needsCheck() : true);
  const shape = () => {
    if (!panel) return;
    panel.className = `holo${big ? '' : ' small'}${lifted ? ' holding' : ''}`;
    setText(name, big ? 'HOLOGRAM' : title);
    // Small, it has no model (S478): only the grown panel's window camera draws.
    scene.activeCameras = big ? [camera(), cam] : [];
    scene.activeCamera = camera();
    setText(corner, holdingNow() ? '✓' : '✕');
    corner.className = `btn holo-close${holdingNow() ? ' holo-check' : ''}`;
  };
  // While the Force holds the thing shown (S477): rotate left and right beside its window.
  const turnButtons = () => {
    const h = api.held;
    if (!h) return { left: [], right: [] };
    return { left: [button('⟲', () => h.left(), { class: 'holo-turn holo-turn-left' })],
      right: [button('⟳', () => h.right(), { class: 'holo-turn holo-turn-right' })] };
  };
  const pressCorner = () => (holdingNow() ? api.held.check() : (lifted && api.held?.cancel?.(), close()));
  const onButton = e => e.target?.tagName === 'BUTTON' || !!e.target?.closest?.('button'); // (a button's tap is not the panel's)
  // The thing's meshes go on the window's layer too while it is shown (the game camera still sees them), and back after.
  const tag = thing => {
    untag();
    tagged = (thing.getChildMeshes?.() ?? []).concat(thing.layerMask !== undefined ? [thing] : []).map(m => [m, m.layerMask]);
    for (const [m, was] of tagged) m.layerMask = was | HOLO.layer;
  };
  const untag = () => { for (const [m, was] of tagged) m.layerMask = was; tagged = []; };
  // The window is cleared to the backdrop before its camera draws, so nothing of the game shows behind the thing.
  const backdrop = drawing => {
    if (drawing !== cam) return;
    const engine = scene.getEngine?.(), vp = cam.viewport;
    if (!engine?.enableScissor || !vp) return;
    const w = engine.getRenderWidth(), h = engine.getRenderHeight();
    engine.enableScissor(vp.x * w, vp.y * h, vp.width * w, vp.height * h);
    engine.clear(BABYLON.Color4.FromHexString(`${HOLO.backdrop}ff`), true, true);
    engine.disableScissor();
  };
  // The window's place on the canvas, as Babylon's viewport (shares, from the bottom left).
  const fitViewport = () => {
    const canvas = scene.getEngine?.().getRenderingCanvas?.(), r = view?.getBoundingClientRect?.(), c = canvas?.getBoundingClientRect?.();
    if (!big || !r || !c || !c.width || !BABYLON.Viewport) return;
    cam.viewport = new BABYLON.Viewport((r.left - c.left) / c.width, 1 - (r.bottom - c.top) / c.height, r.width / c.width, r.height / c.height);
  };
  const close = () => {
    if (!panel) return false;
    panel.remove();
    if (restore) scene.onAfterRenderObservable?.remove(restore);
    if (clear) scene.onBeforeCameraRenderObservable?.remove(clear);
    untag();
    scene.activeCameras = [];
    scene.activeCamera = camera();
    cam?.dispose?.();
    panel = view = cam = node = held = restore = clear = name = null;
    lifted = false;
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
    // Shows the panel for this thing: facts is { title, rows: [[label, value]] }. success: it was just scanned; capsulize: what
    // CAPSULIZE does (null: no choice).
    open(thing, facts, { success = false, capsulize = null } = {}) {
      close();
      node = thing;
      size = sizeOf(thing);
      view = el('div', { class: 'holo-view', on: drag });
      const rows = facts.rows.map(([label, value]) => el('div', { class: 'holo-row' }, text('holo-label', label), text('holo-value', value)));
      const stop = e => e.stopPropagation?.();
      big = false;
      const hb = turnButtons();
      corner = button('✕', pressCorner, { class: 'holo-close' });
      name = text('holo-name', 'HOLOGRAM');
      title = facts.title;
      panel = el('div', { class: 'holo small', on: { pointerdown: stop, pointerup: e => { stop(e); if (!held && !onButton(e)) { big = !big; shape(); } } } },
        el('div', { class: 'holo-head' }, name, corner),
        el('div', { class: 'holo-stage' }, ...hb.left, view, ...hb.right),
        text('holo-hint', 'DRAG TO ROTATE'),
        ...(success ? [text('holo-success', 'SUCCESS')] : []), text('holo-title', facts.title), ...rows,
        ...(capsulize ? [el('div', { class: 'holo-choices' }, button('EXIT', close, { class: 'holo-exit' }),
          button('CAPSULIZE', () => { close(); capsulize(); }, { class: 'holo-capsulize' }))] : []));
      ui.append(panel);
      const p = thing.getAbsolutePosition?.() ?? thing.position;
      cam = new BABYLON.ArcRotateCamera('holo-camera', -Math.PI / 2, HOLO.beta, Math.max(size.h, size.w) * HOLO.fit,
        new BABYLON.Vector3(p.x + size.off.x, p.y + size.off.y, p.z + size.off.z), scene);
      cam.layerMask = HOLO.layer;
      tag(thing);
      clear = scene.onBeforeCameraRenderObservable?.add(backdrop) ?? null;
      shape();
      scene.cameraToUseForPointers = camera();
      // (drawing with two cameras leaves the last one active: give the game its own back, for the sticks and the picks)
      restore = scene.onAfterRenderObservable?.add(() => { scene.activeCamera = camera(); }) ?? null;
      fitViewport();
      return api;
    },
    close,
    // The scan in progress (S453): progress 0 to 1 fills the bar under SCANNING; null takes it away.
    scanning(progress) {
      if (progress == null) return void (bar?.remove(), bar = fill = null);
      if (!bar) {
        fill = el('div', { class: 'scan-fill' });
        const word = el('div', { class: 'scan-word' });
        setText(word, 'SCANNING');
        bar = el('div', { class: 'scan-bar' }, word, el('div', { class: 'scan-track' }, fill));
        ui.append(bar);
      }
      fill.style.width = `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`;
    },
    get scanBar() { return bar; },
    // Where it sits (S470): { small, big } boxes in shares of the screen ({ l, t, r, b }); null keeps the page's own place.
    boxes: () => null,
    // What the held buttons do (S477): { left(), right(), check() }, check being the X turned into a check. Set by the place.
    held: null,
    get big() { return big; },
    get holding() { return !!panel && lifted; },
    // Each frame: it turns by itself (not while dragged), follows the thing, keeps to its box and the window.
    update(dtMs) {
      if (!panel) return;
      const box = api.boxes()?.[big ? 'big' : 'small'];
      const pct = v => `${Math.round(v * 1e4) / 100}%`;
      if (box) Object.assign(panel.style, { left: pct(box.l), top: pct(box.t), right: 'auto', width: pct(box.r - box.l) });
      if (node.isDisposed?.()) { // (lifted, it became a held copy: follow that; else it is gone)
        const next = holding();
        if (!next || next.isDisposed?.()) return void close();
        node = next;
        tag(node);
      }
      if ((holding() === node || grabbed() === node) && !lifted) { lifted = true; shape(); } // (its held buttons show, S477)
      else if (lifted && holding() !== node && grabbed() !== node) return void close(); // (dropped or let go: the panel goes with it)
      const p = node.getAbsolutePosition?.() ?? node.position;
      cam.target.x = p.x + size.off.x; cam.target.y = p.y + size.off.y; cam.target.z = p.z + size.off.z;
      fitViewport();
    },
  };
  return api;
}
