// The control areas screen (S386), opened by the controls door in the station: over the game it shows a coloured box for each place
// a finger is answered (kit/controls/areas.js): red the left thumbstick, green the round controls (S710), orange the zoom
// strip, and the hologram's big square with its small square inside (S470). Drag a box by
// its middle to move it or by a corner to resize it; it is kept the moment the finger comes up. A double tap on a box puts it back
// where it started out. A tap outside the boxes, or Back, closes the screen. No words on it (pillar P1): colours and corners only.
import { el, setText } from '../../core/ui.js';
import { dragBox } from './areas.js';

const NAMES = ['left', 'right']; // (the two active control wheels: left stick+zoom, right guns+jetpack)
const CORNERS = ['tl', 'tr', 'bl', 'br'];
const DOUBLE_MS = 350;
// In each control's box a round button steps how see-through it is (S480, S481): solid, two thirds, a third, hidden (a thumbstick
// shown resting in its box, or only under a finger); see: { get(name), step(name) }, optional.
const SEE = Object.freeze({ 1: '●', [2 / 3]: '◕', [1 / 3]: '◑', 0: '○' });
const NO_SEE = Object.freeze([]);

// The see-through button in a box: a tap steps it round; it shows the level now. A finger on it never moves the box.
function seeButton(see, name) {
  const show = node => setText(node, SEE[see.get(name)] ?? '●');
  const stop = e => e.stopPropagation?.();
  const node = el('div', { class: `area-see area-see-${name}`, on: { pointerdown: stop, pointerup: e => { stop(e); see.step(name); show(node); } } });
  show(node);
  return node;
}

// (the first is how high he flies up on his jetpack: right is higher; the others how near the view is on the ground)
const ZOOM_LABELS = Object.freeze([[0, 'FLYING'], [1, 'MID'], [2, 'CLOSE']]);

function zoomPanel(zooms) {
  const stop = e => e.stopPropagation?.();
  let cur = zooms.active?.() ?? 1, dragging = null;
  const val = el('span', { class: 'area-zoom-val' });
  const fill = el('div', { class: 'area-zoom-fill' }), thumb = el('div', { class: 'area-zoom-thumb' });
  const track = el('div', { class: 'area-zoom-track' }, fill, thumb);
  const tabs = ZOOM_LABELS.map(([idx, name]) => {
    const tab = el('div', { class: 'area-zoom-tab', role: 'button' });
    setText(tab, name);
    tab.addEventListener('pointerdown', stop);
    tab.addEventListener('pointerup', e => { stop(e); cur = idx; zooms.select?.(cur); sync(); });
    return { idx, tab };
  });
  const sync = () => {
    const pct = Math.round((zooms.get()[cur] ?? 0.5) * 100);
    fill.style.width = `${pct}%`;
    thumb.style.left = `${pct}%`;
    setText(val, `${pct}%`);
    for (const { idx, tab } of tabs) tab.className = `area-zoom-tab${idx === cur ? ' active' : ''}`;
  };
  const slideAt = e => {
    const r = track.getBoundingClientRect?.();
    if (!r?.width) return;
    zooms.set(cur, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
    sync();
  };
  track.addEventListener('pointerdown', e => { stop(e); dragging = e.pointerId; track.setPointerCapture?.(e.pointerId); slideAt(e); });
  track.addEventListener('pointermove', e => { if (dragging === e.pointerId) { stop(e); slideAt(e); } });
  const endSlide = e => { if (dragging === e.pointerId) { stop(e); dragging = null; } };
  track.addEventListener('pointerup', endSlide);
  track.addEventListener('pointercancel', endSlide);
  const title = el('div', { class: 'area-zoom-title' }), reset = el('div', { class: 'area-zoom-reset', role: 'button' });
  setText(title, 'ZOOM VIEW');
  setText(reset, 'RESET');
  reset.addEventListener('pointerdown', stop);
  reset.addEventListener('pointerup', e => { stop(e); zooms.reset?.(); sync(); });
  const box = el('div', { class: 'area-zooms', on: { pointerdown: stop, pointerup: stop } },
    el('div', { class: 'area-zoom-head' }, title, reset),
    el('div', { class: 'area-zoom-tabs' }, ...tabs.map(t => t.tab)),
    el('div', { class: 'area-zoom-row' }, track, val));
  sync();
  return box;
}

// ui: the layer for on-screen controls. get(name) and set(name, box or null for its default): the areas. onClose(): it closed.
// Returns { close() }: true when it was open.
export function openAreaEditor({ ui, get, set, preview = null, onClose = () => {}, now = () => performance.now(), see = null, zooms = null }) {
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
    const dial = see && !NO_SEE.includes(name) ? seeButton(see, name) : null;
    boxes[name] = el('div', { class: `area area-${name}`, on: { pointerdown: grab(name, 'move') } }, ...corners, ...(dial ? [dial] : []));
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
      preview?.(held.name, box);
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
  if (zooms) sheet.append(zoomPanel(zooms));
  ui.append(sheet);
  return { close };
}
