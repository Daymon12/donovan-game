// The floating buttons between the wheels while he builds on the board: a tile for each thing standing on it. A tap picks a thing, another puts it
// back. The first picked is lifted with the Force; the others float beside it and move as it moves, and are set down the same way off
// when it is. createBoardTray(s, ui) gives { toggle(node), size, items(), landed(entry), update() }; s.moveThing and s.recordMoves are
// move-undo.js's.
import { el } from '../../core/ui.js';

const FACES = Object.freeze({ barn: '🛖', pen: '🚧', school: '🏫', military: '🎯', storage: '🗄️', chicken: '🐔', 'walking-hen': '🐔',
  'jeep-hen': '🐔', tractor: '🚜', trailer: '🛒', jeep: '🚙', cruiser: '🛵', crop: '🌾', hay: '🌾', 'seed-bag': '🌱', egg: '🥚',
  log: '🪵', rock: '🪨', capsule: '💊', crate: '📦' });
const LEFT_OUT = new Set(['pail', 'parking-pad', 'slot', 'seed-spot', 'backpack-ring', 'trailer-box', 'crate-item']);
// The buttons float with nothing behind them, the bottom row filled first and more rows stacking up from it.
const BOX = Object.freeze({ position: 'absolute', left: '25%', width: '50%', bottom: '1%', display: 'none', flexWrap: 'wrap-reverse',
  gap: '6px', justifyContent: 'center', alignContent: 'flex-start', pointerEvents: 'none' });
const TILE = Object.freeze({ width: '52px', height: '52px', padding: '2px', borderRadius: '8px', border: '2px solid #2f7fa8',
  color: '#fff', fontSize: '10px', lineHeight: '1.1', overflow: 'hidden', pointerEvents: 'auto' });

const text = (style, words) => Object.assign(el('div', { style }), { textContent: words });
const spot = node => ({ x: node.position.x, y: node.position.y, z: node.position.z });
const nameOf = node => (['crate', 'loose-item'].includes(node.kind) ? node.item ?? 'crate' : node.kind.replace('walking-', '').replace('jeep-h', 'h'));

export function createBoardTray(s, ui) {
  let picked = [], shown = '', box = null; // (picked: [{ node, kind, name, from }], the first is the one the Force holds)
  const open = () => !!s.onBoard && !!s.building?.() && !s.aboard;
  const standing = () => (s.scannerStick?.things?.() ?? []).filter(n => !LEFT_OUT.has(n.kind) && n.isEnabled?.() !== false
    && !n.isDisposed?.() && s.onBoard(n.position.x, n.position.z));
  const items = () => [...picked, ...standing().filter(n => n !== s.player.forceTarget && !picked.some(p => p.node === n))
    .map(node => ({ node, kind: node.kind, name: nameOf(node) }))].sort((a, b) => a.name.localeCompare(b.name)); // (a button stays put)
  const back = p => Object.assign(p.node.position, p.from);
  const lift = entry => !!s.scannerStick?.take(entry.node) && !!s.force.active;
  const toggle = node => {
    const i = picked.findIndex(p => p.node === node);
    if (i > 0) return void back(picked.splice(i, 1)[0]);
    if (i === 0) { // (the held one let go: it and the rest go back)
      picked.splice(1).forEach(back);
      s.force.cancel();
      picked = [];
      return;
    }
    const entry = { node, kind: node.kind, name: nameOf(node), from: spot(node) };
    if (picked.length && s.force.active) picked.push(entry);
    else if (lift(entry)) picked = [entry];
  };
  const draw = () => {
    const list = items(), sign = list.map(e => `${e.name}${picked.includes(e) ? '*' : ''}${e.node.uniqueId ?? ''}`).join();
    if (sign === shown) return;
    shown = sign;
    for (const old of [...box.children]) old.remove();
    box.append(...list.map(e => {
      const on = picked.some(p => p.node === e.node);
      const tile = el('button', { class: on ? 'tray-tile picked' : 'tray-tile', on: { click: () => toggle(e.node) } },
        text({ fontSize: '24px' }, FACES[e.name] ?? '❔'), text({}, e.name));
      Object.assign(tile.style, TILE, { background: on ? '#2fb6e8' : '#0d3550' });
      return tile;
    }));
  };
  if (ui) {
    box = el('div', { class: 'board-tray' });
    Object.assign(box.style, BOX);
    ui.append(box);
  }
  return {
    toggle,
    items,
    get size() { return picked.length; },
    // The held thing was set down (entry: where from and to) or put back (null): the rest follow it, or go back.
    landed(entry) {
      const rest = picked.slice(1);
      picked = [];
      rest.forEach(back);
      if (!entry?.to || !rest.length) return false;
      const dx = entry.to.x - entry.from.x, dz = entry.to.z - entry.from.z, along = p => p.from.x * dx + p.from.z * dz;
      const moved = rest.sort((a, b) => along(b) - along(a)) // (the front ones first, out of the way of those behind)
        .map(p => s.moveThing({ kind: p.kind, node: p.node, at: p.from, to: { x: p.from.x + dx, z: p.from.z + dz } }));
      s.recordMoves([entry, ...moved.filter(Boolean)]);
      return true;
    },
    update() {
      const lead = picked[0], held = s.player.forceTarget;
      if (lead && s.force.active && held) {
        for (const p of picked.slice(1)) {
          Object.assign(p.node.position, { x: p.from.x + held.position.x - lead.from.x, y: held.position.y,
            z: p.from.z + held.position.z - lead.from.z });
        }
      }
      if (!box) return;
      box.style.display = open() ? 'flex' : 'none';
      if (open()) draw();
    },
    dispose: () => box?.remove(),
  };
}
