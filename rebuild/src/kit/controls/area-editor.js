// The control areas screen (S386), opened by the controls door in the station: over the game it shows a coloured box for each place
// a finger is answered (kit/controls/areas.js): red the left thumbstick, green the right one, orange the zoom strip. Drag a box by
// its middle to move it or by a corner to resize it; it is kept the moment the finger comes up. A double tap on a box puts it back
// where it started out. A tap outside the boxes, or Back, closes the screen. No words on it (pillar P1): colours and corners only.
// In its middle, the zoom levels (S428, S429, kit/zoom-levels.js): a row each for him on foot, in a vehicle and in the ship, with a
// slider, 0 to 10, for how close the view sits standing still, how far it pulls out at full speed, and how quickly it moves.
import { el } from '../../core/ui.js';
import { dragBox } from './areas.js';

const NAMES = ['left', 'right', 'zoom'];
const CORNERS = ['tl', 'tr', 'bl', 'br'];
const DOUBLE_MS = 350;
const ZOOM_ROWS = [['foot', '🧑‍🚀'], ['vehicle', '🚙'], ['ship', '🚀']];
const ZOOM_SLIDERS = [['min', '🔍'], ['max', '🔭'], ['speed', '⏩']]; // (closest, farthest, how quickly)

const icon = (text, cls = 'zoom-icon') => Object.assign(el('span', { class: cls }), { textContent: text });

// The zoom panel: zoom.get(group) gives { min, max, speed }; zoom.set(group, which, level) keeps one. A finger on it stays on it.
function zoomPanel(zoom) {
  const sliders = [];
  const refresh = () => sliders.forEach(({ node, group, which }) => { node.value = String(zoom.get(group)[which]); });
  const head = el('div', { class: 'zoom-row zoom-head' }, icon(''), ...ZOOM_SLIDERS.map(([, mark]) => icon(mark)));
  const rows = ZOOM_ROWS.map(([group, mark]) => el('div', { class: 'zoom-row' }, icon(mark),
    ...ZOOM_SLIDERS.map(([which]) => {
      const node = el('input', { class: `zoom-slider zoom-${group}-${which}`, attrs: { type: 'range', min: 0, max: 10, step: 1 },
        on: { input: e => { zoom.set(group, which, Number(e.target.value)); refresh(); } } });
      sliders.push({ node, group, which });
      return node;
    })));
  const stop = e => e.stopPropagation();
  const panel = el('div', { class: 'zoom-levels', on: { pointerdown: stop, pointerup: stop, pointermove: stop } }, head, ...rows);
  refresh();
  return panel;
}

// ui: the layer for on-screen controls. get(name) and set(name, box or null for its default): the areas. onClose(): it closed.
// zoom: optional, the zoom levels' get and set (zoomPanel).
// Returns { close() }: true when it was open.
export function openAreaEditor({ ui, get, set, onClose = () => {}, now = () => performance.now(), zoom = null }) {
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
  if (zoom) sheet.append(zoomPanel(zoom));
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
