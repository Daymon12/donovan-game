// The floating buttons between the wheels while he builds on the board: a tile for each thing standing on it. A tap picks a thing, another puts it
// back. The first picked is lifted with the Force; the others float beside it and move as it moves, and are set down the same way off
// when it is. A box is one button, never what is in it; chickens share a button, five to each. createBoardTray(s, ui) gives
// { toggle(node), pick(item), size, items(), landed(entry), update() }; s.moveThing and s.recordMoves are move-undo.js's.
import { el } from '../../core/ui.js';

const FACES = Object.freeze({ barn: '🛖', pen: '🚧', school: '🏫', military: '🎯', storage: '🗄️', chicken: '🐔', 'walking-hen': '🐔',
  'jeep-hen': '🐔', tractor: '🚜', trailer: '🛒', jeep: '🚙', cruiser: '🛵', crop: '🌾', hay: '🌾', 'seed-bag': '🌱', egg: '🥚',
  log: '🪵', rock: '🪨', capsule: '💊', box: '📦' });
const LEFT_OUT = new Set(['pail', 'parking-pad', 'slot', 'seed-spot', 'backpack-ring', 'trailer-box', 'crate-item']);
// The buttons float with nothing behind them, the bottom row filled first and more rows stacking up from it.
const BOX = Object.freeze({ position: 'absolute', left: '25%', width: '50%', bottom: '1%', display: 'none', flexWrap: 'wrap-reverse',
  gap: '6px', justifyContent: 'center', alignContent: 'flex-start', pointerEvents: 'none' });
const TILE = Object.freeze({ width: '52px', height: '52px', padding: '2px', borderRadius: '8px', border: '2px solid #2f7fa8',
  color: '#fff', fontSize: '10px', lineHeight: '1.1', overflow: 'hidden', pointerEvents: 'auto' });

const HENS = new Set(['chicken', 'walking-hen', 'jeep-hen']), PACK = 5;
const text = (style, words) => Object.assign(el('div', { style }), { textContent: words });
const spot = node => ({ x: node.position.x, y: node.position.y, z: node.position.z });
const nameOf = node => (node.kind === 'loose-item' ? node.item : node.kind === 'crate' ? 'box' : HENS.has(node.kind) ? 'chicken' : node.kind);
// One button for each thing, chickens five to a button (in the order they were made, so a chicken keeps its button).
function buttons(things) {
  const hens = things.filter(e => e.name === 'chicken').sort((a, b) => (a.node.uniqueId ?? 0) - (b.node.uniqueId ?? 0));
  const packs = [];
  for (let i = 0; i < hens.length; i += PACK) {
    const nodes = hens.slice(i, i + PACK).map(e => e.node);
    packs.push({ name: 'chicken', node: nodes[0], nodes, count: nodes.length });
  }
  const others = things.filter(e => e.name !== 'chicken').map(e => ({ ...e, nodes: [e.node] }));
  return [...others, ...packs].sort((a, b) => a.name.localeCompare(b.name)); // (a button stays put)
}

export function createBoardTray(s, ui) {
  let picked = [], shown = '', box = null; // (picked: [{ node, kind, name, from }], the first is the one the Force holds)
  const open = () => !!s.onBoard && !!s.building?.() && !s.aboard;
  const standing = () => (s.scannerStick?.things?.() ?? []).filter(n => !LEFT_OUT.has(n.kind) && n.isEnabled?.() !== false
    && !n.isDisposed?.() && s.onBoard(n.position.x, n.position.z));
  const items = () => buttons([...picked, ...standing().filter(n => n !== s.player.forceTarget && !picked.some(p => p.node === n))
    .map(node => ({ node, name: nameOf(node) }))]);
  const isPicked = node => picked.some(p => p.node === node);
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
  // A button's tap: picks all it stands for, or puts them all back.
  const pick = item => {
    const all = item.nodes.every(isPicked);
    for (const node of all ? [...item.nodes].reverse() : item.nodes) if (isPicked(node) === all) toggle(node);
  };
  const face = e => (e.count
    ? [text({ fontSize: '24px', display: 'inline-block' }, FACES.chicken),
      text({ fontSize: '18px', display: 'inline-block', fontWeight: 'bold' }, `${e.count}`)]
    : [text({ fontSize: '24px' }, FACES[e.name] ?? '❔'), text({}, e.name)]);
  const draw = () => {
    const list = items(), sign = list.map(e => e.name + e.nodes.map(n => `${n.uniqueId ?? ''}${isPicked(n) ? '*' : ''}`)).join();
    if (sign === shown) return;
    shown = sign;
    for (const old of [...box.children]) old.remove();
    box.append(...list.map(e => {
      const on = e.nodes.some(isPicked);
      const tile = el('button', { class: on ? 'tray-tile picked' : 'tray-tile', on: { click: () => pick(e) } }, ...face(e));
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
    pick,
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
