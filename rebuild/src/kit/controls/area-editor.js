// The control areas screen (S386), opened by the controls door in the station: over the game it shows a coloured box for each place
// a finger is answered (kit/controls/areas.js): red the left thumbstick, green the right one, orange the zoom strip, blue the pads
// (probe, gun and jetpack, S469), and the hologram's big square with its small square inside (S470). Drag a box by
// its middle to move it or by a corner to resize it; it is kept the moment the finger comes up. A double tap on a box puts it back
// where it started out. A tap outside the boxes, or Back, closes the screen. No words on it (pillar P1): colours and corners only.
import { el } from '../../core/ui.js';
import { dragBox } from './areas.js';

const NAMES = ['left', 'right', 'zoom', 'probe', 'gun', 'jet', 'holo', 'holoSmall']; // (the pads and the hologram too, S469, S470)
const CORNERS = ['tl', 'tr', 'bl', 'br'];
const DOUBLE_MS = 350;
// ui: the layer for on-screen controls. get(name) and set(name, box or null for its default): the areas. onClose(): it closed.
// Returns { close() }: true when it was open.
export function openAreaEditor({ ui, get, set, onClose = () => {}, now = () => performance.now() }) {
  const sheet = el('div', { class: 'areas' }), boxes = {}, taps = {};
  let held = null, outside = false, open = true;
  const share = e => {
    const r = ui.getBoundingClientRect();
    return { x: (e.clientX - r.left) / (r.width || 1), y: (e.clientY - r.top) / (r.height || 1) };
  };
  const show = (name, box = get(name)) => Object.assign(boxes[name].style, {
    left: `${(box.l * 100).toFixed(2)}%`, top: `${(box.t * 100).toFixed(2)}%`,
    width: `${((box.r - box.l) * 100).toFixed(2)}%`, height: `${((box.b - box.t) * 100).toFixed(2)}%` });
  const grab = (name, how) => e => {
    e.stopPropagation();
    held = { name, how, from: share(e), box: get(name), moved: false };
    sheet.setPointerCapture?.(e.pointerId);
  };
  // A finger up on a box that did not move it: the second within DOUBLE_MS puts the box back.
  const tapped = name => {
    const t = now(), again = taps[name] !== undefined && t - taps[name] <= DOUBLE_MS;
    taps[name] = again ? undefined : t;
    if (!again) return;
    set(name, null);
    show(name);
  };
  for (const name of NAMES) {
    const corners = CORNERS.map(how => el('div', { class: `area-corner ${how}`, on: { pointerdown: grab(name, how) } }));
    boxes[name] = el('div', { class: `area area-${name}`, on: { pointerdown: grab(name, 'move') } }, ...corners);
    sheet.append(boxes[name]);
    show(name);
  }
  const close = () => {
    if (!open) return false;
    open = false;
    sheet.remove();
    onClose();
    return true;
  };
  const on = {
    pointerdown: () => { outside = true; },
    pointermove: e => {
      if (!held) return;
      const at = share(e), box = dragBox(held.box, held.how, at.x - held.from.x, at.y - held.from.y);
      held.moved ||= box.l !== held.box.l || box.t !== held.box.t || box.r !== held.box.r || box.b !== held.box.b;
      held.now = box;
      show(held.name, box);
    },
    pointerup: () => {
      if (outside) return outside = false, close();
      if (!held) return undefined;
      const { name, moved, now: box } = held;
      held = null;
      if (moved) set(name, box);
      else tapped(name);
      return undefined;
    },
  };
  on.pointercancel = () => { held = null; outside = false; };
  for (const [type, fn] of Object.entries(on)) sheet.addEventListener(type, fn);
  ui.append(sheet);
  return { close };
}
