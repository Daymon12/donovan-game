// Right-side draggable chicken throw lineup panel: tap the throw button to show what chicken gets thrown next, drag rows up or down
// to reorder the queue, and tap the throw button again to hide it.
import { el, setText } from '../../core/ui.js';
import { FEATHERS } from '../hen.js';

const SWATCH = Object.freeze({ white: '#f5f5f0', rust: '#c95c2b', gold: '#e8b93c', cocoa: '#6e472b' });
const BOX_STYLE = Object.freeze({
  position: 'fixed', right: '12px', top: '44%', transform: 'translateY(-50%)', zIndex: '45', width: '164px', padding: '8px',
  borderRadius: '14px', background: 'rgba(6,24,38,0.88)', border: '2px solid rgba(56,216,255,0.75)', color: '#e8f8ff',
  font: '700 12px/1.2 system-ui,sans-serif', touchAction: 'none', userSelect: 'none', boxShadow: '0 6px 20px rgba(0,0,0,0.45)', display: 'none',
});
const HEAD_STYLE = Object.freeze({
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px',
  fontSize: '11px', letterSpacing: '0.6px', color: '#7de6ff',
});
const ROW_BASE = Object.freeze({
  display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 8px', marginTop: '5px',
  borderRadius: '9px', cursor: 'grab', touchAction: 'none',
});

function labelOf(c) {
  if ((c.age ?? 1) < 1) return { name: 'CHICK', bg: '#7a6a1c', text: '#fff2a8' };
  if (c.soldier) return { name: 'ARMY', bg: '#3f5f2a', text: '#d8ff9e' };
  if (c.farmer) return { name: 'FARMER', bg: '#7a521c', text: '#ffe29a' };
  return { name: 'HEN', bg: '#27465c', text: '#d8f3ff' };
}

export function createChickenLineup(ui, { items, max = 6, onReorder = null }) {
  if (!ui) return { get isOpen() { return false; }, open() {}, close() {}, toggle() {}, sync() {}, move() {}, dispose() {} };
  const root = el('div', { class: 'chicken-lineup', style: BOX_STYLE });
  const head = el('div', { style: HEAD_STYLE });
  const listEl = el('div', { class: 'chicken-lineup-list' });
  root.append(head, listEl);
  ui.append(root);
  let open = false, dragIdx = -1, dragPid = null, lastKey = '';

  const move = (from, to) => {
    const arr = items();
    if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) return false;
    const [picked] = arr.splice(from, 1);
    arr.splice(to, 0, picked);
    onReorder?.();
    render(true);
    return true;
  };
  const onMove = e => {
    if (dragIdx < 0 || e.pointerId !== dragPid) return;
    e.stopImmediatePropagation?.();
    const rows = [...listEl.children];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect?.();
      if (!r || !r.height) continue;
      if (e.clientY >= r.top && e.clientY <= r.bottom && i !== dragIdx) {
        move(dragIdx, i);
        dragIdx = i;
        break;
      }
    }
  };
  const onUp = e => {
    if (e.pointerId !== dragPid) return;
    e.stopImmediatePropagation?.();
    dragIdx = -1;
    dragPid = null;
    render(true);
  };
  const makeRow = (c, i) => {
    const { name, bg, text } = labelOf(c), dot = SWATCH[FEATHERS[(c.color ?? 0) % FEATHERS.length]] ?? '#fff';
    const next = i === 0, active = i === dragIdx;
    const border = active ? '2px solid #ffaa2b' : next ? '1.5px solid #38e8ff' : '1px solid rgba(120,210,255,0.28)';
    const background = active ? 'rgba(255,170,43,0.26)' : next ? 'rgba(56,232,255,0.18)' : 'rgba(14,42,64,0.75)';
    const txt = (style, s) => setText(el('span', { style }), s);
    const row = el('div', { style: { ...ROW_BASE, background, border } });
    row.append(
      txt({ minWidth: '18px', color: next ? '#ffcf54' : '#8ecae6', fontSize: '11px' }, next ? '1st' : `#${i + 1}`),
      el('span', { style: { width: '10px', height: '10px', borderRadius: '50%', background: dot, border: '1px solid #06202e', flexShrink: '0' } }),
      txt({ flex: '1', padding: '2px 5px', borderRadius: '5px', background: bg, color: text, fontSize: '10px', textAlign: 'center' }, name),
      txt({ opacity: '0.65', fontSize: '13px', paddingLeft: '2px' }, '≡'),
    );
    row.addEventListener?.('pointerdown', e => {
      e.stopImmediatePropagation?.();
      e.preventDefault?.();
      dragIdx = i;
      dragPid = e.pointerId;
      root.setPointerCapture?.(e.pointerId);
      render(true);
    });
    return row;
  };
  function render(force = false) {
    const arr = items(), key = `${open ? 1 : 0}:${dragIdx}:${arr.map(c => `${c.color}|${c.soldier ? 1 : 0}|${c.farmer ? 1 : 0}`).join(',')}`;
    if (!force && key === lastKey) return;
    lastKey = key;
    root.style.display = open ? 'block' : 'none';
    if (!open) return;
    setText(head, `LINEUP (${arr.length}/${max})`);
    for (const old of [...listEl.children]) old.remove();
    if (!arr.length) {
      listEl.append(setText(el('div', { style: { padding: '8px 4px', color: '#99c7dd', fontSize: '11px', textAlign: 'center' } }),
        'Hold Capture & run over chickens'));
      return;
    }
    arr.forEach((c, i) => listEl.append(makeRow(c, i)));
  }
  root.addEventListener?.('pointermove', onMove);
  root.addEventListener?.('pointerup', onUp);
  root.addEventListener?.('pointercancel', onUp);
  return {
    get isOpen() { return open; },
    open() { open = true; render(true); },
    close() { open = false; dragIdx = -1; dragPid = null; render(true); },
    toggle() { open = !open; dragIdx = -1; dragPid = null; render(true); return open; },
    sync() { render(false); },
    move,
    dispose() { root.remove(); },
  };
}
