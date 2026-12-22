// Top-right scan counter badge (matching mockups/ui-inspiration-wheels.jpg) and 2-square scanned items tray with CAPSULIZE.
import { el, svg, setText } from '../../core/ui.js';
import { toolIcon } from './tool-icons.js';

export function createScanHud(ui, { items = () => [], onCapsulize = () => {}, onRemove = () => {} } = {}) {
  let open = false, lastKey = '';
  const count = el('span', { class: 'scan-count' });
  const badge = el('div', { class: 'scan-badge hide', role: 'button', 'aria-label': 'Scanned items' },
    svg('svg', { viewBox: '-42 -42 84 84' }, toolIcon('scanner')), count);
  badge.addEventListener('pointerdown', e => e.stopPropagation?.());
  badge.addEventListener('click', () => { open = !open; update(); });

  const grid = el('div', { class: 'scan-grid' });
  const capBtn = el('div', { class: 'scan-cap', role: 'button' });
  setText(capBtn, 'CAPSULIZE');
  capBtn.addEventListener('pointerdown', e => e.stopPropagation?.());
  capBtn.addEventListener('click', () => onCapsulize());
  const tray = el('div', { class: 'scan-tray hide' }, grid, capBtn);
  tray.addEventListener('pointerdown', e => e.stopPropagation?.());

  ui.append(badge, tray);

  const update = () => {
    const list = items();
    badge.className = `scan-badge${list.length ? '' : ' hide'}`;
    setText(count, String(list.length));
    tray.className = `scan-tray${open ? '' : ' hide'}`;
    const key = list.join('|');
    if (key === lastKey) return;
    lastKey = key;
    for (const old of [...grid.children]) old.remove();
    if (!list.length) {
      const empty = el('div', { class: 'scan-empty' });
      setText(empty, 'Scan items to add');
      return void grid.append(empty);
    }
    for (let i = 0; i < list.length; i++) {
      const kind = list[i];
      const card = el('div', { class: 'scan-card', role: 'button' });
      setText(card, kind);
      card.addEventListener('pointerdown', e => e.stopPropagation?.());
      card.addEventListener('click', () => { onRemove(i, kind); update(); });
      grid.append(card);
    }
  };
  update();
  return {
    get isOpen() { return open; },
    toggle() { open = !open; update(); },
    close() { open = false; update(); },
    update,
    dispose() { badge.remove(); tray.remove(); },
  };
}
