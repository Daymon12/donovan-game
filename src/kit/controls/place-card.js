// A place's card (S584): a round picture of a planet in its colour and its name, low in the middle of the screen; a tap on it does
// go() (the orbit view's way down, S580). A picture and a name only, nothing to read about how (P1). createPlaceCard(ui, place, go)
// gives { node, name, shown, show(on), tap() }; place: { name, color }.
import { el, setText } from '../../core/ui.js';

export function createPlaceCard(ui, { name, color }, go) {
  const disc = el('div', { class: 'orbit-descent-planet' }), label = el('div', { class: 'orbit-descent-name' });
  setText(label, name);
  const node = el('div', { class: 'orbit-descent' }, disc, label);
  Object.assign(node.style ?? {}, { position: 'absolute', left: '50%', bottom: '12%', transform: 'translateX(-50%)', display: 'none',
    alignItems: 'center', gap: '12px', padding: '10px 18px 10px 10px', borderRadius: '40px', background: 'rgba(8, 30, 48, 0.82)',
    border: '2px solid #4fe3ff', color: '#e8fbff', font: '600 20px system-ui, sans-serif', pointerEvents: 'auto', cursor: 'pointer' });
  Object.assign(disc.style ?? {}, { width: '46px', height: '46px', borderRadius: '50%',
    background: `radial-gradient(circle at 35% 30%, #ffffff 0, ${color} 35%, #1d5f8a 100%)`, boxShadow: '0 0 12px #4fe3ff' });
  ui?.append(node);
  let shown = false;
  const api = {
    node, name,
    get shown() {
      return shown;
    },
    show(on) {
      if (on === shown) return;
      shown = on;
      node.style.display = on ? 'flex' : 'none';
    },
    tap() {
      if (shown) go();
    },
  };
  node.addEventListener?.('pointerdown', event => { event.stopPropagation?.(); api.tap(); });
  return api;
}
