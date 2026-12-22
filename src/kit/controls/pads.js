// The zoom bar, the one control drawn in a box of its own beside the sticks and the round controls (S465, S710).
import { el, setText } from '../../core/ui.js';

const place = (node, box) => Object.assign(node.style, { left: `${box.l * 100}%`, top: `${box.t * 100}%`,
  width: `${(box.r - box.l) * 100}%`, height: `${(box.b - box.t) * 100}%` });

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
