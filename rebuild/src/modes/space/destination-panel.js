// Information only appears after selecting a destination or a dock. Land confirms the selected waypoint.
import { button, el, setText } from '../../core/ui.js';

export function destinationPanel(ui, approach) {
  const title = el('h2', { class: 'space-destination-name' });
  const status = el('p', { class: 'space-destination-status' });
  const dockName = el('p', { class: 'space-dock-name' });
  const land = button('Land', () => {
    if (!dock || !approach(destination, dock)) return;
    land.disabled = true;
    setText(dockName, `Approaching ${dock.name}`);
  }, { class: 'space-land' });
  const panel = el('section', { class: 'space-destination-panel', attrs: { 'aria-label': 'Landing details' } }, title, status, dockName, land);
  panel.hidden = true;
  ui.append(panel);
  let destination = null, dock = null;
  return {
    select(place, pad = null) {
      destination = place;
      dock = pad ?? (place.docks.length === 1 ? place.docks[0] : null);
      setText(title, place.name);
      setText(status, `${place.status} · ${place.detail}`);
      setText(dockName, dock?.name ?? 'Select a dock pin');
      land.disabled = !dock;
      panel.hidden = false;
      return dock;
    },
    hide() { panel.hidden = true; },
  };
}
