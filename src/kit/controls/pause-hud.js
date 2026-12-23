// Top-right HUD (stats pill + circular pause button, matching mockups/ui-inspiration-wheels.jpg) and pause menu modal.
// Opening the pause modal offers the Controller layout overlay from anywhere in the game (replaces the old controls door).
import { el, svg, setText } from '../../core/ui.js';

const starIcon = () => svg('svg', { viewBox: '-16 -16 32 32', class: 'top-stat-icon', 'aria-hidden': 'true' },
  svg('path', { d: 'M0 -12 L3.5 -4.2 L12 -3.3 L5.6 2.4 L7.4 11 L0 6.6 L-7.4 11 L-5.6 2.4 L-12 -3.3 L-3.5 -4.2 Z' }));

const pauseIcon = () => svg('svg', { viewBox: '-16 -16 32 32', class: 'pause-icon', 'aria-hidden': 'true' },
  svg('rect', { x: -7, y: -9, width: 5, height: 18, rx: 2 }),
  svg('rect', { x: 2, y: -9, width: 5, height: 18, rx: 2 }));

const padIcon = () => svg('svg', { viewBox: '-20 -16 40 32', class: 'pause-item-icon', 'aria-hidden': 'true' },
  svg('rect', { x: -16, y: -10, width: 32, height: 20, rx: 10, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6 }),
  svg('path', { d: 'M-9 -4 V4 M-13 0 H-5', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round' }),
  svg('circle', { cx: 7, cy: -2.5, r: 2, fill: 'currentColor' }),
  svg('circle', { cx: 11, cy: 2, r: 2, fill: 'currentColor' }));

const outside = (e, node) => {
  const r = node.getBoundingClientRect?.();
  return !!r && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
};

// Attaches the persistent top-right stats + pause HUD and its modal menu to stage.ui.
// stat(): numeric or string stat to display; onController(): opens the controller layout overlay.
export function createPauseHud(ui, { stat = () => 0, onController = () => {} } = {}) {
  let open = false, lastStat = '', pressedOut = false;
  const stop = e => e.stopPropagation?.();

  const statVal = el('span', { class: 'top-stat-val' });
  const statPill = el('div', { class: 'top-stat', attrs: { 'aria-label': 'Stars' }, on: { pointerdown: stop } }, starIcon(), statVal);
  const pauseBtn = el('button', { class: 'pause-btn', attrs: { type: 'button', 'aria-label': 'Pause' },
    on: { pointerdown: stop, click: e => { stop(e); openModal(); } } }, pauseIcon());
  const bar = el('div', { class: 'top-hud' }, statPill, pauseBtn);

  const title = el('h1', { class: 'pause-title', attrs: { id: 'pause-title' } });
  setText(title, 'PAUSED');
  const closeBtn = el('button', { class: 'pause-close', attrs: { type: 'button', 'aria-label': 'Close' },
    on: { pointerdown: stop, click: e => { stop(e); close(); } } });
  setText(closeBtn, '✕');
  const ctrlLabel = el('span', { class: 'pause-item-label' });
  setText(ctrlLabel, 'CONTROLLER');
  const ctrlBtn = el('button', { class: 'pause-item', attrs: { type: 'button', autofocus: '' },
    on: { pointerdown: stop, click: e => { stop(e); close(); onController(); } } }, padIcon(), ctrlLabel);
  const modal = el('dialog', { class: 'pause-modal', attrs: { closedby: 'any', 'aria-labelledby': 'pause-title' } },
    el('div', { class: 'pause-head' }, title, closeBtn),
    el('div', { class: 'pause-menu' }, ctrlBtn));

  const openModal = () => {
    if (open) return;
    open = true;
    if (typeof modal.showModal === 'function') modal.showModal();
    else modal.setAttribute('open', '');
  };
  const close = () => {
    if (!open) return false;
    open = false;
    if (typeof modal.close === 'function') modal.close();
    else if (typeof modal.removeAttribute === 'function') modal.removeAttribute('open');
    else delete modal.attrs?.open;
    return true;
  };

  modal.addEventListener('close', () => { open = false; });
  modal.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation?.(); });
  // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g. Safari).
  if (!('closedBy' in (globalThis.HTMLDialogElement?.prototype ?? {}))) {
    modal.addEventListener('pointerdown', e => { pressedOut = outside(e, modal); });
    modal.addEventListener('pointerup', e => { if (pressedOut && outside(e, modal)) close(); pressedOut = false; });
  }

  ui.append(bar, modal);
  const update = () => {
    const next = String(stat());
    if (next === lastStat) return;
    lastStat = next;
    setText(statVal, next);
  };
  update();
  return {
    get isOpen() { return open; },
    open: openModal,
    close,
    update,
    dispose() { close(); bar.remove(); modal.remove(); },
  };
}
