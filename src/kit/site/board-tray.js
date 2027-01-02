// The floating buttons between the wheels while he builds on the board: a tile for each thing standing on it. A tap picks a thing, another puts it
// back. The first picked is lifted with the Force; the others float beside it and move as it moves, and are set down the same way off
// when it is. A box is one button, never what is in it. A button held and dragged onto another makes a folder (board-folders.js);
// a folder goes in a folder, and a tap on one picks all in it and opens it. createBoardTray(s, ui) gives { toggle(node), pick(button), tap(button),
// drop(button, onto, inRow), size, items(), landed(entry), update() }; s.moveThing and s.recordMoves are move-undo.js's.
import { el } from '../../core/ui.js';
import { createFolders } from './board-folders.js';
import { dragButton } from '../controls/drag-button.js';

const FACES = Object.freeze({ barn: '🛖', pen: '🚧', school: '🏫', military: '🎯', storage: '🗄️', chicken: '🐔', 'walking-hen': '🐔',
  'jeep-hen': '🐔', tractor: '🚜', trailer: '🛒', jeep: '🚙', cruiser: '🛵', crop: '🌾', hay: '🌾', 'seed-bag': '🌱', egg: '🥚',
  log: '🪵', rock: '🪨', capsule: '💊', box: '📦' });
const LEFT_OUT = new Set(['pail', 'parking-pad', 'slot', 'seed-spot', 'backpack-ring', 'trailer-box', 'crate-item']);
// The buttons float with nothing behind them, the bottom row filled first and more rows stacking up from it.
const BOX = Object.freeze({ position: 'absolute', left: '25%', width: '50%', bottom: '1%', display: 'none', flexWrap: 'wrap-reverse',
  gap: '6px', justifyContent: 'center', alignContent: 'flex-start', pointerEvents: 'none' });
const px = n => `calc(${n}px * var(--ui-boost, 1))`; // (bigger on a phone, core/stage.js)
const TILE = Object.freeze({ width: px(52), height: px(52), padding: '2px', borderRadius: '8px', border: '2px solid #2f7fa8',
  color: '#fff', fontSize: px(10), lineHeight: '1.1', overflow: 'hidden', pointerEvents: 'auto', touchAction: 'none' });
const OPEN = Object.freeze({ width: '100%', display: 'flex', flexWrap: 'wrap', gap: '6px', justifyContent: 'center', padding: '6px',
  borderRadius: '12px', border: '2px solid #4fe3ff', background: 'rgba(8,30,48,0.85)', pointerEvents: 'auto' });

const HENS = new Set(['chicken', 'walking-hen', 'jeep-hen']);
const text = (style, words) => Object.assign(el('div', { style }), { textContent: words });
const spot = node => ({ x: node.position.x, y: node.position.y, z: node.position.z });
const QUARTER = Math.PI / 2;
const nameOf = node => (node.kind === 'loose-item' ? node.item : node.kind === 'crate' ? 'box' : HENS.has(node.kind) ? 'chicken' : node.kind);
const words = (style, content) => text({ ...style, pointerEvents: 'none' }, content);
const icon = name => FACES[name] ?? '❔';
// What a button shows: the thing, or for a folder what is in it and how many (chickens: one chicken and the number).
function face(b) {
  if (!b.folder) return [words({ fontSize: px(24) }, icon(b.name)), words({}, b.name)];
  if (b.members.every(m => m.name === 'chicken')) {
    return [words({ fontSize: px(19), display: 'inline-block' }, FACES.chicken),
      words({ fontSize: px(14), display: 'inline-block', fontWeight: 'bold' }, `${b.nodes.length}`)];
  }
  return [words({ fontSize: px(15) }, b.members.slice(0, 4).map(m => icon(m.name)).join('')), words({}, `folder ${b.nodes.length}`)];
}
export function createBoardTray(s, ui) {
  let picked = [], shown = '', box = null; // (picked: [{ node, kind, name, from }], the first is the one the Force holds)
  let path = [], pending = null, held = []; // (the open folders, outermost first; to pick again; the buttons being dragged)
  const folders = createFolders(), tiles = new Map(); // (tiles: button element -> its button)
  const showing = () => !!s.onBoard && !!s.building?.() && !s.aboard && !s.walker?.lofty; // (up in the air the ground is in view instead)
  const standing = () => (s.scannerStick?.things?.() ?? []).filter(n => !LEFT_OUT.has(n.kind) && n.isEnabled?.() !== false
    && !n.isDisposed?.() && s.onBoard(n.position.x, n.position.z));
  const items = () => folders.buttons([...picked, ...standing().filter(n => n !== s.player.forceTarget && !picked.some(p => p.node === n))
    .map(node => ({ node, name: nameOf(node) }))]);
  const isPicked = node => picked.some(p => p.node === node);
  const back = p => { Object.assign(p.node.position, p.from); if (p.node.rotation) p.node.rotation.y = p.turn; };
  // (turned: how many quarter-turns those beside the held one have gone round it, each turning as it goes)
  let turned = 0, gone = null; // (gone: { nodes, undo }: those squad.js has moved already, and what takes them back)
  const beside = p => {
    let [x, z] = [p.from.x - picked[0].from.x, p.from.z - picked[0].from.z];
    for (let i = 0; i < turned; i++) [x, z] = [z, -x];
    return { x, z, turn: p.turn + turned * QUARTER };
  };
  const float = () => {
    const held = s.player.forceTarget;
    if (!picked.length || !s.force.active || !held) return;
    for (const p of picked.slice(1)) {
      const { x, z, turn } = beside(p);
      Object.assign(p.node.position, { x: held.position.x + x, y: held.position.y, z: held.position.z + z });
      if (turned) p.node.rotation.y = turn;
    }
  };
  const lift = entry => !!s.scannerStick?.take(entry.node) && !!s.force.active;
  const toggle = node => {
    const i = picked.findIndex(p => p.node === node);
    if (i > 0) return void back(picked.splice(i, 1)[0]);
    if (i === 0) { // (the held one let go: all go back, and the others are picked again)
      const rest = picked.splice(1);
      rest.forEach(back);
      picked = [];
      s.force.cancel();
      pending = rest.length ? rest.map(p => p.node) : null;
      return;
    }
    const entry = { node, kind: node.kind, name: nameOf(node), from: spot(node), turn: node.rotation?.y ?? 0 };
    if (picked.length && s.force.active) picked.push(entry);
    else if (lift(entry)) [picked, turned] = [[entry], 0];
  };
  // Picks all a button stands for, or puts them all back.
  const pick = item => {
    const all = item.nodes.every(isPicked);
    for (const node of all ? [...item.nodes].reverse() : item.nodes) if (isPicked(node) === all) toggle(node);
    if (all) pending = null;
  };
  // A tap: a thing is picked or put back; a folder picks all in it and opens, and again puts all back and closes.
  const tap = item => {
    if (!item.folder) return pick(item);
    const all = item.nodes.every(isPicked), shut = all && path.includes(item.folder);
    if (shut || !all) pick(item);
    const chain = [];
    for (let f = item.folder; f; f = f.parent) chain.unshift(f);
    path = shut ? chain.slice(0, -1) : chain;
  };
  // A button let go on another one (onto), else outside the open rows: there it goes up a level out of its folder.
  const drop = (item, onto, inRow = false) => {
    if (onto && onto.item !== item.item) folders.join(item, onto);
    else if (!onto && !inRow) folders.remove(item);
    shown = '';
  };
  const tile = b => {
    const on = b.nodes.some(isPicked);
    const node = el('button', { class: on ? 'tray-tile picked' : 'tray-tile' }, ...face(b));
    Object.assign(node.style, TILE, { background: on ? '#2fb6e8' : '#0d3550' });
    tiles.set(node, b);
    held.push(dragButton(node, () => tap(b), target => {
      const onto = target?.closest?.('.tray-tile');
      drop(b, onto ? tiles.get(onto) : null, !!target?.closest?.('.tray-open'));
    }));
    return node;
  };
  // Each open folder's buttons in a row of their own over the rest, the innermost on top.
  const rows = list => {
    const out = [];
    let level = list;
    for (const folder of path) {
      const home = level.find(b => b.folder === folder);
      if (!home) break;
      level = home.kids;
      const row = el('div', { class: 'tray-open' }, ...level.map(tile));
      Object.assign(row.style, OPEN);
      out.push(row);
    }
    return out;
  };
  const sign = b => `${b.name}${path.includes(b.folder) ? '+' : ''}(${b.kids?.length ? b.kids.map(sign) :
    b.nodes.map(n => `${n.uniqueId ?? ''}${isPicked(n) ? '*' : ''}`)})`;
  const draw = () => {
    if (held.some(dragging => dragging())) return;
    const list = items(), now = list.map(sign).join(';');
    if (now === shown) return;
    shown = now;
    tiles.clear();
    held = [];
    for (const old of [...box.children]) old.remove();
    box.append(...list.map(tile), ...rows(list));
  };
  const again = () => {
    if (!pending || s.force.active) return;
    const nodes = pending;
    pending = null;
    items();
    for (const node of nodes) toggle(folders.now(node));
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
    tap,
    drop,
    get size() { return picked.length; },
    get picks() { return picked.map(({ kind, from }) => ({ kind, x: from.x, z: from.z })); }, // (what is in the air, and where each stood)
    set gone(them) { gone = them; },
    // Turns those beside the held one a quarter-turn round it (squad.js turns the held one).
    spin() { turned = (turned + 1) % 4; float(); },
    // The held thing was set down (entry: where from and to) or put back (null): the rest follow it, or go back.
    landed(entry) {
      const rest = picked.slice(1), to = entry?.to && new Map(rest.map(p => [p, beside(p)]));
      picked = [];
      path = [];
      rest.forEach(back);
      if (!entry?.to || !rest.length) return false;
      const dx = entry.to.x - entry.from.x, dz = entry.to.z - entry.from.z, along = p => p.from.x * dx + p.from.z * dz;
      const mine = p => !gone?.nodes.includes(p.node);
      const moved = rest.filter(mine).sort((a, b) => along(b) - along(a)) // (the front ones first, out of the way of those behind)
        .map(p => [p, to.get(p)]).map(([p, { x, z, turn }]) => s.moveThing({ kind: p.kind, node: p.node, at: p.from,
          to: { x: entry.to.x + x, z: entry.to.z + z }, turn }));
      s.recordMoves([entry, ...moved.filter(Boolean)].filter(mine), gone?.undo);
      return true;
    },
    update() {
      again();
      float();
      if (!box) return;
      box.style.display = showing() ? 'flex' : 'none';
      if (showing()) draw();
    },
    dispose: () => box?.remove(),
  };
}
