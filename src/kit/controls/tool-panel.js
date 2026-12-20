// The panel of tools (S708, S709): a long press on the scanner's or the gun's pad opens it to that pad's left, an emblem for each thing the
// device on his arm can do; a tap on one equips the pad with it and shuts the panel; a tap anywhere else only shuts it.
// createToolPanel(target, ui, { area(pad), current(pad), pick(pad, name) }) (area: a pad's box) gives { open(pad), close(), isOpen, update(),
// dispose() }. The emblems' looks are in style.css (tool-<name>), shared with the pads themselves.
import { el, button } from '../../core/ui.js';
import { TOOLS } from './areas.js';

export const TOOL_ICONS = Object.freeze({ scanner: '📡', blaster: '🎯', dig: '⛏️', fence: '' }); // (the fence is drawn: there is no emoji of one)

export function createToolPanel(target, ui, { area, current, pick }) {
  let shown = null; // (the pad it is open for)
  const buttons = TOOLS.map(name => {
    const node = button(TOOL_ICONS[name], () => { const pad = shown; close(); if (pad) pick(pad, name); });
    node.setAttribute('aria-label', name);
    node.addEventListener('pointerdown', e => e.stopPropagation?.());
    return { name, node };
  });
  const panel = el('div', { class: 'tool-panel hide' }, ...buttons.map(b => b.node));
  ui.append(panel);
  const draw = () => {
    const pad = shown ?? 'gun', b = area(pad), w = b.r - b.l;
    Object.assign(panel.style, {
      right: `${(1 - b.l) * 100 + 1}%`, top: `${b.t * 100}%`, height: `${(b.b - b.t) * 100}%`, width: `${w * TOOLS.length * 100}%`,
    });
    panel.className = `tool-panel${shown ? '' : ' hide'}`;
    for (const { name, node } of buttons) node.className = `btn tool tool-${name}${current(pad) === name ? ' lit' : ''}`;
  };
  function close() { shown = null; draw(); }
  const elsewhere = () => shown && close(); // (a finger put down on the game)
  target.addEventListener('pointerdown', elsewhere, { capture: true });
  draw();
  return {
    buttons,
    get isOpen() { return !!shown; },
    open(pad) { shown = pad; draw(); },
    close,
    update: draw,
    dispose() {
      target.removeEventListener('pointerdown', elsewhere, { capture: true });
      panel.remove();
    },
  };
}
