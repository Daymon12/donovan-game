// Draggable capsule contents inspector: opens when a capsule is picked from his backpack.
// Shows one main swipeable preview with a red X to delete one item at a time (with a count badge for duplicates),
// a thumbnail grid below to pick any item into the main view, a drag handle to move the panel, and an X that cancels selection.
import { el, svg, setText } from '../../core/ui.js';

const P = (d, fill, stroke, sw = 0) => svg('path', { d, fill: fill ?? 'none', stroke: stroke ?? 'none', 'stroke-width': sw });
const C = (cx, cy, r, fill, stroke, sw = 0) => svg('circle', { cx, cy, r, fill: fill ?? 'none', stroke: stroke ?? 'none', 'stroke-width': sw });

function drawPic(kind) {
  const k = String(kind || 'item').toLowerCase();
  if (k.includes('chicken') || k.includes('hen')) {
    return svg('svg', { viewBox: '-36 -36 72 72' },
      P('M-16 8 A14 11 0 1 0 14 8 A14 11 0 1 0 -16 8 Z', '#ffffff'),
      C(12, -8, 8, '#ffffff'),
      P('M8 -16 L11 -22 L15 -16 L19 -20 L18 -13 Z', '#e63946'),
      P('M19 -9 L26 -6 L19 -3 Z', '#ff9f1c'),
      C(15, -10, 2, '#111111'),
      P('M-4 18 V24 M4 18 V24', null, '#ff9f1c', 3));
  }
  if (k === 'jeep' || k === 'tractor' || k === 'cruiser' || k === 'trailer') {
    return svg('svg', { viewBox: '-36 -36 72 72' },
      P('M-24 6 V-6 L-12 -14 H10 L22 -4 V6 Z', '#4ecdc4', '#e8fbff', 2.5),
      P('M-8 -11 H8 L14 -4 H-8 Z', '#0b3a5c'),
      C(-14, 10, 8, '#223344', '#e8fbff', 3),
      C(14, 10, 8, '#223344', '#e8fbff', 3));
  }
  if (k === 'barn' || k === 'house' || k === 'coop' || k === 'storage' || k === 'workshop' || k === 'pen') {
    return svg('svg', { viewBox: '-36 -36 72 72' },
      P('M-22 20 V-4 L0 -22 L22 -4 V20 Z', '#e8fbff'),
      P('M-7 20 V6 H7 V20 Z', '#0b3a5c'));
  }
  if (k === 'fence') {
    return svg('svg', { viewBox: '-36 -36 72 72' },
      P('M-22 20 V-14 L-16 -22 L-10 -14 V20 Z M-6 20 V-14 L0 -22 L6 -14 V20 Z M10 20 V-14 L16 -22 L22 -14 V20 Z', '#e8fbff'),
      P('M-26 -4 H26 M-26 10 H26', null, '#35d4ff', 4));
  }
  if (k === 'tree') {
    return svg('svg', { viewBox: '-36 -36 72 72' },
      P('M0 -24 L18 2 H8 L22 16 H-22 L-8 2 H-18 Z', '#5fb848', '#e8fbff', 2),
      P('M-5 16 H5 V24 H-5 Z', '#8b5a2b'));
  }
  if (k === 'capsule') {
    return svg('svg', { viewBox: '-36 -36 72 72' },
      P('M-11 -20 H11 L17 -10 V14 L11 22 H-11 L-17 14 V-10 Z', '#2a9d8f', '#7df9ff', 2.5),
      P('M-14 -4 H14 M0 -4 V16', null, '#7df9ff', 3));
  }
  if (k === 'ground') {
    return svg('svg', { viewBox: '-36 -36 72 72' },
      P('M-22 -12 L0 -22 L22 -12 L0 -2 Z', '#5fb848', '#e8fbff', 2),
      P('M-22 -12 L0 -2 V14 L-22 4 Z', '#8b5a2b', '#e8fbff', 1.5),
      P('M22 -12 L0 -2 V14 L22 4 Z', '#d8b474', '#e8fbff', 1.5));
  }
  return svg('svg', { viewBox: '-36 -36 72 72' },
    P('M-18 -14 H18 V18 H-18 Z', '#d8a45b', '#e8fbff', 2.5),
    P('M-18 -2 H18 M0 -14 V18', null, '#6b4226', 3));
}

export function entriesOf(cap) {
  const h = cap?.holds;
  if (!h) return [];
  if (h.kind === 'chicken') return [{ key: 'chicken', kind: 'chicken', label: 'CHICKEN', count: 1, bucket: 'single-chicken' }];
  if (h.kind === 'item') return [{ key: h.item || 'item', kind: h.item || 'item', label: (h.item || 'ITEM').toUpperCase(),
    count: h.count ?? 1, bucket: 'single-item' }];
  const map = new Map();
  const add = (kind, bucket, n = 1) => {
    const key = `${bucket}:${kind}`;
    const cur = map.get(key) ?? { key, kind, bucket, label: kind.toUpperCase(), count: 0 };
    cur.count += n;
    map.set(key, cur);
  };
  for (const k of Object.keys(h.vehicles ?? {})) add(k, 'vehicles', 1);
  if (h.hens?.length) add('chicken', 'hens', h.hens.length);
  for (const b of h.buildings ?? []) add(b.kind || 'building', 'buildings', 1);
  for (const l of h.loose ?? []) add(l.item || 'item', 'loose', l.count ?? 1);
  if (h.ground && Object.keys(h.ground).length) add('ground', 'ground', 1);
  return [...map.values()];
}

export function takeOneFromCapsule(cap, entry) {
  const h = cap?.holds;
  if (!h || !entry) return null;
  if (entry.bucket === 'single-chicken') { const data = { who: h.who }; cap.holds = null; return { bucket: 'hens', kind: 'chicken', data }; }
  if (entry.bucket === 'single-item') {
    const { kind: _k, ...was } = h;
    if ((h.count ?? 1) > 1) h.count -= 1; else cap.holds = null;
    return { bucket: 'loose', kind: entry.kind, data: { ...was, count: 1 } };
  }
  if (entry.bucket === 'vehicles' && h.vehicles?.[entry.kind]) {
    const data = h.vehicles[entry.kind]; delete h.vehicles[entry.kind];
    return { bucket: 'vehicles', kind: entry.kind, data };
  }
  if (entry.bucket === 'hens' && h.hens?.length) return { bucket: 'hens', kind: 'chicken', data: h.hens.pop() };
  if (entry.bucket === 'buildings' && h.buildings?.length) {
    const idx = h.buildings.findLastIndex(b => (b.kind || 'building') === entry.kind);
    if (idx >= 0) return { bucket: 'buildings', kind: entry.kind, data: h.buildings.splice(idx, 1)[0] };
  }
  if (entry.bucket === 'loose' && h.loose?.length) {
    const idx = h.loose.findLastIndex(l => (l.item || 'item') === entry.kind);
    if (idx >= 0) {
      const it = h.loose[idx];
      if ((it.count ?? 1) > 1) it.count -= 1; else h.loose.splice(idx, 1);
      return { bucket: 'loose', kind: entry.kind, data: { ...it, count: 1 } };
    }
  }
  if (entry.bucket === 'ground' && h.ground) { delete h.ground; return { bucket: 'ground', kind: 'ground', data: null }; }
  return null;
}

function attachDrag(handle, panel, ui) {
  let drag = null;
  handle.addEventListener('pointerdown', e => {
    e.stopPropagation?.();
    const r = panel.getBoundingClientRect?.() ?? { left: 0, top: 0 };
    drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
    handle.setPointerCapture?.(e.pointerId);
  });
  handle.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    e.stopPropagation?.();
    const box = ui.getBoundingClientRect?.(), w = box?.width || 1200, h = box?.height || 800;
    const x = Math.max(8, Math.min(w - 260, e.clientX - drag.dx));
    const y = Math.max(8, Math.min(h - 120, e.clientY - drag.dy));
    panel.style.left = `${Math.round(x)}px`;
    panel.style.top = `${Math.round(y)}px`;
    panel.style.right = 'auto';
  });
  const end = e => { if (drag && e.pointerId === drag.id) drag = null; };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

function attachSwipe(box, onStep) {
  let start = null;
  box.addEventListener('pointerdown', e => {
    if (e.target?.closest?.('.cap-del')) return;
    e.stopPropagation?.();
    start = { id: e.pointerId, x: e.clientX };
  });
  box.addEventListener('pointerup', e => {
    if (!start || e.pointerId !== start.id) return;
    e.stopPropagation?.();
    const dx = e.clientX - start.x;
    start = null;
    if (Math.abs(dx) >= 28) onStep(dx < 0 ? 1 : -1);
  });
  box.addEventListener('pointercancel', () => { start = null; });
}

function attachRename(titleEl, getCap, onChange) {
  let editing = false;
  const stop = e => e.stopPropagation?.();
  titleEl.addEventListener('pointerdown', stop);
  titleEl.addEventListener('click', e => {
    stop(e);
    const cap = getCap();
    if (editing || !cap) return;
    editing = true;
    const input = el('input', { class: 'cap-input', type: 'text', maxlength: 20, placeholder: 'CAPSULE' });
    input.value = cap.name || '';
    const finish = save => {
      if (!editing) return;
      editing = false;
      if (save) {
        const next = String(input.value || '').trim();
        if (next) cap.name = next; else delete cap.name;
        onChange(cap);
      }
      input.remove();
      setText(titleEl, (cap.name || 'CAPSULE').toUpperCase());
      titleEl.className = 'cap-title';
    };
    input.addEventListener('pointerdown', stop);
    input.addEventListener('keydown', ev => {
      stop(ev);
      if (ev.key === 'Enter') finish(true);
      else if (ev.key === 'Escape') finish(false);
    });
    input.addEventListener('keyup', stop);
    input.addEventListener('blur', () => finish(true));
    titleEl.className = 'cap-title hide';
    const host = titleEl.parentElement ?? titleEl.parent;
    host?.insertBefore?.(input, titleEl) ?? host?.append?.(input);
    input.focus?.();
    input.select?.();
  });
}

export function createCapsuleUi({ ui, onCancel = () => {}, onDeleteCapsule = () => {}, onDropItem = () => {}, onChange = () => {} } = {}) {
  let cap = null, idx = 0, panel = null, titleEl = null, mainPic = null, mainLbl = null, mainCnt = null, delBtn = null, grid = null, emptyEl = null;
  const stop = e => e.stopPropagation?.();
  const build = () => {
    const dragBtn = el('div', { class: 'cap-drag', role: 'button', 'aria-label': 'Move capsule UI' });
    setText(dragBtn, '✥');
    titleEl = el('div', { class: 'cap-title', role: 'button', 'aria-label': 'Rename capsule' });
    setText(titleEl, 'CAPSULE');
    attachRename(titleEl, () => cap, onChange);
    const closeBtn = el('div', { class: 'cap-close', role: 'button', 'aria-label': 'Cancel selection' });
    setText(closeBtn, '✕');
    closeBtn.addEventListener('pointerdown', stop);
    closeBtn.addEventListener('click', e => { stop(e); close(); onCancel(); });
    mainPic = el('div', { class: 'cap-pic' });
    mainLbl = el('div', { class: 'cap-lbl' });
    mainCnt = el('div', { class: 'cap-badge hide' });
    const dropIcon = svg('svg', { viewBox: '-16 -16 32 32' },
      P('M0 -10 V5 M-6 -1 L0 6 L6 -1', null, '#ffffff', 3.2),
      P('M-9 10 H9', null, '#ffffff', 3.2));
    delBtn = el('div', { class: 'cap-del', role: 'button', 'aria-label': 'Drop one near player' }, dropIcon);
    delBtn.addEventListener('pointerdown', stop);
    delBtn.addEventListener('click', e => {
      stop(e);
      const list = entriesOf(cap), cur = list[idx], taken = cur && takeOneFromCapsule(cap, cur);
      if (!taken) return;
      onDropItem(taken, cap);
      onChange(cap);
      render();
    });
    emptyEl = el('div', { class: 'cap-empty hide' });
    setText(emptyEl, 'EMPTY CAPSULE');
    const main = el('div', { class: 'cap-main' }, mainPic, mainLbl, mainCnt, delBtn, emptyEl);
    attachSwipe(main, step => {
      const list = entriesOf(cap);
      if (list.length > 1) { idx = (idx + step + list.length) % list.length; render(); }
    });
    grid = el('div', { class: 'cap-grid' });
    const trashBtn = el('div', { class: 'cap-trash', role: 'button', 'aria-label': 'Delete capsule' });
    setText(trashBtn, 'DELETE CAPSULE');
    trashBtn.addEventListener('pointerdown', stop);
    trashBtn.addEventListener('click', e => { stop(e); const target = cap; close(); onDeleteCapsule(target); });
    const foot = el('div', { class: 'cap-foot' }, trashBtn);
    panel = el('div', { class: 'cap-ui' }, el('div', { class: 'cap-head' }, dragBtn, titleEl, closeBtn), main, grid, foot);
    panel.addEventListener('pointerdown', stop);
    attachDrag(dragBtn, panel, ui);
    ui.append(panel);
  };
  const render = () => {
    if (!panel || !cap) return;
    setText(titleEl, (cap.name || 'CAPSULE').toUpperCase());
    const list = entriesOf(cap);
    if (idx >= list.length) idx = Math.max(0, list.length - 1);
    const cur = list[idx] ?? null;
    for (const c of [...mainPic.children]) c.remove();
    if (cur) {
      mainPic.append(drawPic(cur.kind));
      setText(mainLbl, cur.label);
      setText(mainCnt, String(cur.count));
      mainCnt.className = `cap-badge${cur.count > 1 ? '' : ' hide'}`;
      delBtn.className = 'cap-del';
      emptyEl.className = 'cap-empty hide';
    } else {
      setText(mainLbl, '');
      mainCnt.className = 'cap-badge hide';
      delBtn.className = 'cap-del hide';
      emptyEl.className = 'cap-empty';
    }
    for (const c of [...grid.children]) c.remove();
    list.forEach((entry, i) => {
      const badge = el('span', { class: `cap-thumb-cnt${entry.count > 1 ? '' : ' hide'}` });
      setText(badge, String(entry.count));
      const tile = el('div', { class: `cap-thumb${i === idx ? ' active' : ''}`, role: 'button' }, drawPic(entry.kind), badge);
      tile.addEventListener('pointerdown', stop);
      tile.addEventListener('click', e => { stop(e); idx = i; render(); });
      grid.append(tile);
    });
  };
  const close = () => { if (!panel) return; panel.remove(); panel = null; cap = null; };
  return {
    get isOpen() { return !!panel; },
    get current() { return cap; },
    get index() { return idx; },
    open(capsule) {
      if (panel && cap === capsule) return;
      cap = capsule;
      idx = 0;
      if (!panel) build();
      render();
    },
    refresh: render,
    close,
  };
}
