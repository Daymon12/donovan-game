// The panel of tools and actions (S708-S710): a long press on any of the four favourites opens it over that wheel, a round button for
// each thing the device on his arm can do (plus undo and backpack); a tap on one makes it that favourite and shuts the panel; a tap
// anywhere else only shuts it. createToolPanel(target, ui, { place(slot), current(slot), pick(slot, tool) }) (place: { x, y, k }, where
// the wheel is, main-button.js wheelLayout/leftWheelLayout) gives { open(slot, at), close(), isOpen, update(), dispose() }.
import { el, svg, button } from '../../core/ui.js';
import { CHOICES } from './areas.js';
import { toolIcon } from './tool-icons.js';

const SIZE = 84, GAP = 10, OVER = 160; // (pixels on the wheel's own scale: a button, between two, how far over the main button's middle)

export function createToolPanel(target, ui, { place, current, pick, items = CHOICES }) {
  let shown = null, anchor = null; // (the favourite it is open for, and an optional layout override)
  const buttons = items.map(name => {
    const node = button('', () => { const slot = shown; close(); if (slot) pick(slot, name); });
    node.setAttribute('aria-label', name);
    node.append(svg('svg', { viewBox: '-42 -42 84 84' }, toolIcon(name)));
    node.addEventListener('pointerdown', e => e.stopPropagation?.());
    return { name, node };
  });
  const panel = el('div', { class: 'tool-panel hide' }, ...buttons.map(b => b.node));
  ui.append(panel);
  const draw = () => {
    const { x, y, k } = (anchor ?? place(shown)) || place(), size = SIZE * k;
    const wide = items.length * size + (items.length - 1) * GAP * k;
    const left = Math.max(10, Math.min(target.clientWidth - wide - 10, x - wide / 2)); // (kept on the screen)
    Object.assign(panel.style, { left: `${left}px`, top: `${y - OVER * k - size}px`, gap: `${GAP * k}px` });
    panel.className = `tool-panel${shown ? '' : ' hide'}`;
    for (const { name, node } of buttons) {
      node.className = `btn tool${shown && current(shown) === name ? ' lit' : ''}`;
      Object.assign(node.style, { width: `${size}px`, height: `${size}px` });
    }
  };
  function close() { shown = null; anchor = null; draw(); }
  const elsewhere = () => shown && close(); // (a finger put down on the game)
  target.addEventListener('pointerdown', elsewhere, { capture: true });
  return {
    buttons,
    get isOpen() { return !!shown; },
    open(slot, at = null) { shown = slot; anchor = at; draw(); },
    close,
    update: draw,
    dispose() {
      target.removeEventListener('pointerdown', elsewhere, { capture: true });
      panel.remove();
    },
  };
}
