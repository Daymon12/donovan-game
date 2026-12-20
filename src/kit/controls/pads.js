// On-screen pads (S466, S468) and the zoom bar (S465): each pad is a box on the screen (kit/controls/areas.js, moved behind the
// controls door like the sticks, S469) with an icon, lit while it is the one in use. A finger put down in a pad is the pad's
// alone (the game behind it never sees it): down() when it lands, up() when it lifts. The jetpack pad lights the jetpack while
// held; the gun and probe pads choose what the right thumbstick does. On a PC, Space holds the jetpack pad.
// attachPads(target, ui, pads) wires them: pads is [{ name, icon, area(), down(), up?(), lit?(), shown?(), long?() (held LONG_MS),
// face?() (an emblem that changes) }]; it gives
// { update(), dispose() }: update() moves each pad to its box and lights it. The zoom bar (attachZoomBar) is a track in the zoom
// strip with a marker that shows how far in the view is: at the top all the way in, at the bottom all the way out.
import { el, setText } from '../../core/ui.js';
import { inArea } from './areas.js';

const place = (node, box) => Object.assign(node.style, { left: `${box.l * 100}%`, top: `${box.t * 100}%`,
  width: `${(box.r - box.l) * 100}%`, height: `${(box.b - box.t) * 100}%` });

const LONG_MS = 450; // (a finger held on a pad this long is a long press, S708)

export function attachPads(target, ui, pads, { keys = { Space: 'jet' }, win = globalThis.window, now = () => performance.now() } = {}) {
  const drawn = pads.map(pad => {
    const icon = el('div', { class: 'pad-icon' });
    if (!pad.face) setText(icon, pad.icon);
    const node = el('div', { class: `pad pad-${pad.name}` }, icon);
    ui.append(node);
    return { pad, node, icon };
  });
  const held = new Map(), since = new Map(); // (finger -> pad, and when it landed on one with a long press)
  const at = e => {
    const r = target.getBoundingClientRect();
    return [(e.clientX - r.left) * (target.clientWidth / r.width), (e.clientY - r.top) * (target.clientHeight / r.height)];
  };
  const shown = pad => pad.shown?.() ?? true;
  const on = {
    pointerdown: e => {
      const [x, y] = at(e), W = target.clientWidth, H = target.clientHeight;
      const hit = pads.find(p => shown(p) && inArea(p.area(), x, y, W, H));
      if (!hit) return;
      e.stopImmediatePropagation();
      held.set(e.pointerId, hit);
      hit.down();
      if (hit.long) since.set(e.pointerId, now());
    },
    pointermove: e => { if (held.has(e.pointerId)) e.stopImmediatePropagation(); },
    pointerup: e => {
      const pad = held.get(e.pointerId);
      if (!pad) return;
      e.stopImmediatePropagation();
      held.delete(e.pointerId);
      since.delete(e.pointerId);
      pad.up?.();
    },
  };
  on.pointercancel = on.pointerup;
  for (const [type, fn] of Object.entries(on)) target.addEventListener(type, fn, { capture: true });
  const typing = e => typeof e.target?.closest === 'function' && !!e.target.closest('input, textarea, select, [contenteditable]');
  const byKey = code => pads.find(p => p.name === keys[code] && shown(p));
  const key = {
    keydown: e => { const p = byKey(e.code); if (p && !e.repeat && !typing(e)) { e.preventDefault?.(); p.down(); } },
    keyup: e => { const p = byKey(e.code); if (p) p.up?.(); },
  };
  for (const [type, fn] of Object.entries(key)) win?.addEventListener?.(type, fn);
  return {
    update() {
      for (const [id, at] of since) {
        if (now() - at < LONG_MS) continue;
        since.delete(id);
        held.get(id)?.long();
      }
      for (const { pad, node, icon } of drawn) {
        const face = pad.face?.(); // (a pad whose emblem changes: { icon, look })
        if (face && icon.className !== `pad-icon ${face.look}`) { icon.className = `pad-icon ${face.look}`; setText(icon, face.icon); }
        place(node, pad.area());
        node.className = `pad pad-${pad.name}${pad.lit?.() ? ' lit' : ''}${shown(pad) ? '' : ' hide'}`;
        node.style.opacity = String(pad.alpha?.() ?? 1); // (how see-through, set behind the controls door, S480)
      }
    },
    dispose() {
      for (const [type, fn] of Object.entries(on)) target.removeEventListener(type, fn, { capture: true });
      for (const [type, fn] of Object.entries(key)) win?.removeEventListener?.(type, fn);
      for (const [, pad] of held) pad.up?.();
      drawn.forEach(({ node }) => node.remove());
    },
  };
}

// The zoom bar (S465) in the zoom strip: area() is the strip's box; inness() is how far in the view is now, 0 (all the way out)
// to 1 (all the way in). emblem(): { icon, lit } shown at its top, the zoom of the way he goes now (S471); a tap on it calls
// onEmblem() (in the ship it switches the strip between its height and the zoom, S472). Gives { update(), dispose() }.
export function attachZoomBar(ui, { area, inness, emblem = () => null, onEmblem = () => {}, alpha = () => 1 }) {
  const mark = el('div', { class: 'zoom-mark' }), icon = el('div', { class: 'zoom-emblem' });
  const stop = e => e.stopPropagation?.();
  icon.addEventListener('pointerdown', stop);
  icon.addEventListener('pointerup', e => { stop(e); onEmblem(); });
  const node = el('div', { class: 'zoom-bar' }, el('div', { class: 'zoom-track' }), mark, icon);
  ui.append(node);
  let shown = null;
  return {
    update() {
      place(node, area());
      node.style.opacity = String(alpha());
      const k = Math.max(0, Math.min(1, inness()));
      mark.style.top = `${(1 - k) * 100}%`;
      const e = emblem();
      if (e?.icon !== shown) { shown = e?.icon ?? null; setText(icon, shown ?? ''); }
      icon.className = `zoom-emblem${e?.lit ? ' lit' : ''}${e ? '' : ' hide'}`;
    },
    tap: () => onEmblem(),
    get share() { return Math.max(0, Math.min(1, inness())); },
    dispose: () => node.remove(),
  };
}
