// Spaceship parts for the ship builder (shipbuilder.js) and how a built ship
// looks and flies (ship.js, explore.js).
//
// A ship is a list of parts on a 7 x 7 grid: { id, col, row, color?, finish? }
// (col/row = the part's top-left square). Row 0 is the nose: the ship flies
// "up" the grid.
//
// It's built in two layers:
//
//   1. The BODY - the cockpit and hull pieces. This is the shape of your ship.
//      Hull pieces join together into one smooth body.
//   2. Everything else goes ON or AT THE EDGE of the body:
//        top   - guns, turrets, gas tanks sit on top of a body square
//                (front guns need open space in front of them to shoot).
//        back  - boosters and the grappling hook stick out the back
//                (a body square in front of them, open space behind).
//        side  - wings stick out the sides (body on one side, open on the other).
//                Some wings have a spot for a small gun.
//
// Every part has a weight. Boosters push, weight holds you back. Hulls and gas
// tanks hold gas. That's the whole trick: more stuff = slower, unless you add
// boosters, and boosters burn more gas.
import { hex, glowMaterial } from './world.js';

export const GRID = 7;
export const CORE_AT = { col: 3, row: 3 };

// place = which layer: body / top / back / side.
// weight, gas, armor, thrust, agility, cool = what it does to the ship.
// price = stars to unlock it (0 = free).
// wingGun = what a wing's weapon spot can carry: 'small' (blaster, twin), 'any' (any 1x1 gun), or none.
export const PARTS = {
  core:     { name: 'Cockpit',      place: 'body', kind: 'core', w: 1, h: 1, icon: '🧑‍🚀', weight: 1, gas: 0.5, price: 0,
              say: 'Where you sit. Every ship has one.' },
  hullL:    { name: 'Light Frame',  place: 'body', kind: 'hull', look: 'frame', w: 1, h: 1, icon: '🔲', weight: 0.4, gas: 0.05, armor: 0, price: 0,
              say: 'Super light, so you go fast.', bad: 'Hardly any gas or armor.' },
  hull1:    { name: 'Hull',         place: 'body', kind: 'hull', look: 'hull', w: 1, h: 1, icon: '⬜', weight: 1, gas: 0.15, armor: 1, price: 0,
              say: 'A piece of your ship\'s body. Parts sit on it.' },
  hull2:    { name: 'Long Hull',    place: 'body', kind: 'hull', look: 'hull', w: 1, h: 2, icon: '▮', weight: 2, gas: 0.3, armor: 2, price: 0,
              say: 'Two hull squares in one.' },
  hull4:    { name: 'Big Hull',     place: 'body', kind: 'hull', look: 'hull', w: 2, h: 2, icon: '⬛', weight: 4, gas: 0.6, armor: 4, price: 20,
              say: 'A big chunky body with lots of room.', bad: 'Heavy.' },
  tank:     { name: 'Tank Hull',    place: 'body', kind: 'hull', look: 'tank', w: 1, h: 2, icon: '🛢️', weight: 2.5, gas: 1, armor: 1, price: 0, noTop: true,
              say: 'Holds lots of gas so you can fly far.', bad: 'Heavy, and nothing can sit on it.' },
  armor:    { name: 'Armor Plate',  place: 'body', kind: 'hull', look: 'armor', w: 1, h: 1, icon: '🛡️', weight: 2, gas: 0, armor: 3, price: 15,
              say: 'Thick metal. Takes lots of hits.', bad: 'Heavy, and no gas.' },

  wing:     { name: 'Swept Wing',   place: 'side', kind: 'wing', look: 'swept', w: 1, h: 1, icon: '◢', weight: 0.4, agility: 0.03, wingGun: 'small', price: 0,
              say: 'Turns fast. Can hold a small gun.' },
  delta:    { name: 'Delta Wing',   place: 'side', kind: 'wing', look: 'delta', w: 1, h: 1, icon: '🔺', weight: 0.7, agility: 0.02, armor: 1, wingGun: 'any', price: 10,
              say: 'Big strong triangle. Holds any small gun.', bad: 'A bit heavier.' },
  stubby:   { name: 'Stubby Wing',  place: 'side', kind: 'wing', look: 'stubby', w: 1, h: 1, icon: '▬', weight: 0.5, agility: 0.01, wingGun: 'any', price: 10,
              say: 'Short and tough. Can even hold a turret.', bad: 'Doesn\'t help turning much.' },
  solar:    { name: 'Solar Wing',   place: 'side', kind: 'wing', look: 'solar', w: 1, h: 1, icon: '🟦', weight: 0.5, agility: 0.015, cool: 0.5, price: 20,
              say: 'Sun panels: lightning guns cool down faster.', bad: 'No spot for a gun.' },

  thrust:   { name: 'Booster',      place: 'back', kind: 'booster', w: 1, h: 1, icon: '🔥', weight: 0.8, thrust: 1, flame: '#ff9a2e', price: 0,
              say: 'Pushes you forward. More boosters = faster!', bad: 'Uses more gas.' },
  ion:      { name: 'Ion Drive',    place: 'back', kind: 'booster', w: 1, h: 1, icon: '💠', weight: 0.8, thrust: 1.5, flame: '#4fc8ff', price: 15,
              say: 'A stronger blue booster.', bad: 'Uses more gas.' },
  bigboost: { name: 'Big Booster',  place: 'back', kind: 'booster', w: 1, h: 2, icon: '🚀', weight: 1.6, thrust: 2.6, flame: '#ff6a1a', price: 30,
              say: 'A huge engine. Really fast!', bad: 'Uses lots of gas.' },
  hook:     { name: 'Grappling Hook', place: 'back', kind: 'hook', w: 1, h: 1, icon: '🪝', weight: 0.6, price: 20,
              say: 'Grab your friend\'s ship (or a rock) and pull it along!', bad: 'Takes a booster spot.' },

  blaster:  { name: 'Blaster',      place: 'top', kind: 'gun', front: true, small: true, w: 1, h: 1, icon: '🔫', weight: 0.5, shots: [0], rate: 1, speed: 1, size: 1, price: 0,
              say: 'Shoots one bolt at a time.' },
  twin:     { name: 'Twin Gun',     place: 'top', kind: 'gun', front: true, small: true, w: 1, h: 1, icon: '⏸️', weight: 0.6, shots: [-0.25, 0.25], rate: 1.2, speed: 1, size: 0.8, price: 10,
              say: 'Two shots side by side.' },
  spread:   { name: 'Spread Gun',   place: 'top', kind: 'gun', front: true, w: 1, h: 1, icon: '🔱', weight: 0.7, shots: [0], fan: [-0.35, 0, 0.35], rate: 1.5, speed: 0.95, size: 0.8, price: 20,
              say: 'Three shots in a fan.' },
  laser:    { name: 'Laser',        place: 'top', kind: 'gun', front: true, hot: 1.4, w: 1, h: 2, icon: '⚡', weight: 1, shots: [0], rate: 0.7, speed: 1.7, size: 0.75, price: 25,
              say: 'Fast thin shots.', bad: 'Lightning gets hot quicker.' },
  cannon:   { name: 'Big Cannon',   place: 'top', kind: 'gun', front: true, w: 2, h: 2, icon: '💣', weight: 2.5, shots: [0], rate: 2.6, speed: 0.8, size: 1.9, push: 2.5, price: 40,
              say: 'Huge slow shots that shove rocks hard.', bad: 'Heavy.' },
  turret:   { name: 'Turret',       place: 'top', kind: 'gun', w: 1, h: 1, icon: '🎯', weight: 1.2, shots: [0], aims: true, rate: 1.3, speed: 1, size: 0.9, price: 30,
              say: 'Turns by itself to aim at rocks.', bad: 'Heavy.' },
  gasTank:  { name: 'Gas Tank',     place: 'top', kind: 'tank', w: 1, h: 1, icon: '⛽', weight: 0.8, gas: 0.5, price: 15,
              say: 'Extra gas so you can fly farther.' },
  repair:   { name: 'Repair Bot',   place: 'top', kind: 'repair', w: 1, h: 1, icon: '🔧', weight: 0.8, price: 25,
              say: 'Fixes rock damage while you fly. No trip to the space station!', bad: 'Takes a spot on top.' },
};

// Where each kind of part can go (for the details card).
export const WHERE = {
  body: 'Touching the ship\'s body',
  top: 'On top of a hull square',
  back: 'Back of the ship',
  side: 'Side of the ship',
};

// The builder's buttons, in order (the cockpit isn't one: it's always there).
export const PALETTE = [
  ['Body', ['hullL', 'hull1', 'hull2', 'hull4', 'tank', 'armor']],
  ['Wings', ['wing', 'delta', 'stubby', 'solar']],
  ['Back', ['thrust', 'ion', 'bigboost', 'hook']],
  ['On top', ['blaster', 'twin', 'spread', 'laser', 'cannon', 'turret', 'gasTank', 'repair']],
];

// Ready-made ships to start from (all free parts).
export const BLUEPRINTS = {
  racer: { name: 'Racer', icon: '🏎️', parts: [
    { id: 'core', col: 3, row: 3 }, { id: 'hullL', col: 3, row: 2 }, { id: 'blaster', col: 3, row: 2 },
    { id: 'hullL', col: 2, row: 3 }, { id: 'hullL', col: 4, row: 3 },
    { id: 'wing', col: 1, row: 3 }, { id: 'wing', col: 5, row: 3 },
    { id: 'thrust', col: 2, row: 4 }, { id: 'thrust', col: 3, row: 4 }, { id: 'thrust', col: 4, row: 4 },
  ] },
  explorer: { name: 'Explorer', icon: '🔭', parts: [
    { id: 'core', col: 3, row: 2 }, { id: 'hull1', col: 3, row: 1 }, { id: 'blaster', col: 3, row: 1 },
    { id: 'tank', col: 2, row: 2 }, { id: 'tank', col: 4, row: 2 }, { id: 'hull1', col: 3, row: 3 },
    { id: 'wing', col: 1, row: 2 }, { id: 'wing', col: 5, row: 2 },
    { id: 'thrust', col: 2, row: 4 }, { id: 'thrust', col: 3, row: 4 }, { id: 'thrust', col: 4, row: 4 },
  ] },
  fighter: { name: 'Fighter', icon: '⚔️', parts: [
    { id: 'core', col: 3, row: 3 }, { id: 'hull2', col: 3, row: 1 }, { id: 'blaster', col: 3, row: 1 },
    { id: 'hull1', col: 2, row: 3 }, { id: 'hull1', col: 4, row: 3 },
    { id: 'wing', col: 1, row: 3 }, { id: 'blaster', col: 1, row: 3 },
    { id: 'wing', col: 5, row: 3 }, { id: 'blaster', col: 5, row: 3 },
    { id: 'thrust', col: 2, row: 4 }, { id: 'thrust', col: 4, row: 4 },
  ] },
};

// A new ship starts like this.
export function starterShip() {
  return [
    { id: 'core', col: 3, row: 3 },
    { id: 'hull1', col: 3, row: 2 },
    { id: 'blaster', col: 3, row: 2 },
    { id: 'wing', col: 2, row: 3 },
    { id: 'wing', col: 4, row: 3 },
    { id: 'thrust', col: 3, row: 4 },
  ];
}

// ---------- The grid: what's where, and what's allowed ----------

export function cellsOf(p) {
  const P = PARTS[p.id];
  const out = [];
  for (let r = 0; r < P.h; r++) for (let c = 0; c < P.w; c++) out.push([p.col + c, p.row + r]);
  return out;
}

const key = (c, r) => `${c},${r}`;
const inGrid = (c, r) => c >= 0 && r >= 0 && c < GRID && r < GRID;

// What's on each square, layer by layer: base = body / wing / booster / hook,
// top = what sits on it. Each maps "col,row" -> part index.
export function layers(parts) {
  const base = new Map();
  const top = new Map();
  parts.forEach((p, i) => {
    const m = PARTS[p.id].place === 'top' ? top : base;
    for (const [c, r] of cellsOf(p)) m.set(key(c, r), i);
  });
  return { base, top };
}

// Which part is on a square (the one on top first). Used for tapping.
export function partAt(parts, c, r) {
  const { base, top } = layers(parts);
  return top.get(key(c, r)) ?? base.get(key(c, r));
}

// Is part i where it's allowed to be? (Checked against the whole ship.)
function partOk(parts, i, L) {
  const p = parts[i];
  const P = PARTS[p.id];
  const cells = cellsOf(p);
  if (cells.some(([c, r]) => !inGrid(c, r))) return false;
  const bodyAt = (c, r) => { const j = L.base.get(key(c, r)); return j !== undefined && PARTS[parts[j].id].place === 'body'; };
  const empty = (c, r) => !inGrid(c, r) || (!L.base.has(key(c, r)) && !L.top.has(key(c, r)));
  switch (P.place) {
    case 'body':
      return true; // (body pieces just have to join up - see connected())
    case 'top': {
      // Every square has to be a body square (or a wing's gun spot) with room on top.
      for (const [c, r] of cells) {
        const j = L.base.get(key(c, r));
        if (j === undefined) return false;
        const B = PARTS[parts[j].id];
        if (B.place === 'body') {
          if (B.noTop) return false;
        } else if (B.kind === 'wing') {
          if (P.kind !== 'gun' || P.w !== 1 || P.h !== 1) return false;
          if (B.wingGun === 'small' ? !P.small : B.wingGun !== 'any') return false;
        } else {
          return false;
        }
      }
      // Front guns shoot forward: the square in front has to be open space.
      if (P.front) {
        for (let c = p.col; c < p.col + P.w; c++) if (!empty(c, p.row - 1)) return false;
      }
      return true;
    }
    case 'back': {
      // Fixed to the back of a body square, with open space behind for the flame.
      if (!bodyAt(p.col, p.row - 1)) return false;
      return empty(p.col, p.row + P.h);
    }
    case 'side': {
      // Body on exactly one side, open space on the other (wings stick out).
      const left = bodyAt(p.col - 1, p.row);
      const right = bodyAt(p.col + 1, p.row);
      if (left === right) return false;
      return left ? empty(p.col + 1, p.row) : empty(p.col - 1, p.row);
    }
  }
  return false;
}

// Which way a wing points: -1 = out to the left, 1 = out to the right.
export function wingSide(parts, p) {
  const { base } = layers(parts);
  const j = base.get(key(p.col - 1, p.row));
  return j !== undefined && PARTS[parts[j].id].place === 'body' ? 1 : -1;
}

// Body pieces have to join up with the cockpit (side by side, not just corners).
function connected(parts, L) {
  const body = new Set();
  parts.forEach((p) => { if (PARTS[p.id].place === 'body') for (const [c, r] of cellsOf(p)) body.add(key(c, r)); });
  const core = parts.find((p) => p.id === 'core');
  if (!core) return new Set();
  const seen = new Set([key(core.col, core.row)]);
  const todo = [[core.col, core.row]];
  while (todo.length) {
    const [c, r] = todo.pop();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(c + dc, r + dr);
      if (body.has(k) && !seen.has(k)) { seen.add(k); todo.push([c + dc, r + dr]); }
    }
  }
  return seen;
}

// Throw away anything that isn't allowed any more (after taking a part off).
function tidy(parts) {
  let list = parts;
  for (;;) {
    const L = layers(list);
    const joined = connected(list, L);
    const keep = list.filter((p, i) => {
      if (p.id === 'core') return true;
      if (PARTS[p.id].place === 'body' && !cellsOf(p).every(([c, r]) => joined.has(key(c, r)))) return false;
      return partOk(list, i, L);
    });
    if (keep.length === list.length) return list;
    list = keep;
  }
}

// Can part `id` go with its top-left at (col, row)?
export function canPlace(parts, id, col, row) {
  const P = PARTS[id];
  const cells = cellsOf({ id, col, row });
  if (cells.some(([c, r]) => !inGrid(c, r))) return false;
  const L = layers(parts);
  const mine = P.place === 'top' ? L.top : L.base;
  if (cells.some(([c, r]) => mine.has(key(c, r)))) return false;
  // Body pieces can't go under a wing / booster square either, and have to touch the body.
  if (P.place === 'body') {
    const joined = connected(parts, L);
    if (!cells.some(([c, r]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => joined.has(key(c + dc, r + dr))))) return false;
  } else if (P.place !== 'top' && cells.some(([c, r]) => L.top.has(key(c, r)))) {
    return false;
  }
  // Put it on, and check nothing on the ship is now in the wrong place.
  const next = [...parts, { id, col, row }];
  const L2 = layers(next);
  return next.every((p, i) => p.id === 'core' || partOk(next, i, L2));
}

// Take part i off. Anything that was held on by it (or needed it) falls off too.
// Returns the new list (the cockpit never comes off).
export function removePart(parts, i) {
  if (parts[i].id === 'core') return parts;
  return tidy(parts.filter((_, k) => k !== i));
}

// A ship needs at least one booster to fly.
export function canFly(parts) {
  return parts.some((p) => PARTS[p.id].kind === 'booster');
}

// ---------- What the ship can do ----------

export function stats(parts) {
  let cells = 0, weight = 0, armor = 0, thrust = 0, agility = 0, guns = 0, gas = 0, cool = 0, hot = 1, zaps = 0, hook = false, repair = 0;
  for (const p of parts) {
    const P = PARTS[p.id];
    cells += P.w * P.h;
    weight += P.weight || 0;
    armor += P.armor || 0;
    thrust += P.thrust || 0;
    agility += P.agility || 0;
    gas += P.gas || 0;
    cool += P.cool || 0;
    if (P.kind === 'gun') { guns += 1; zaps += 1; hot = Math.max(hot, P.hot || 1); }
    if (P.kind === 'hook') hook = true;
    if (P.kind === 'repair') repair += 1;
  }
  // Boosters push, weight holds you back. 0.04 = crawl, 0.4 = zippy.
  const follow = Math.min(0.4, Math.max(0.04, 0.04 + 0.5 * thrust / Math.pow(Math.max(weight, 1), 0.75) + agility));
  return {
    cells, guns, weight, hook,
    repair,                                      // Repair Bots: each one fixes damage faster
    maxHealth: Math.min(16, 8 + armor),
    follow,
    speedStars: Math.max(1, Math.min(5, Math.round(follow / 0.075))),
    gasCap: Math.max(0.4, gas),                  // how big the tank is (1 = normal)
    gasStars: Math.max(1, Math.min(5, Math.round(gas * 2.2))),
    burn: 0.6 + 0.2 * thrust,                    // more boosters burn more gas
    armorStars: Math.max(1, Math.min(5, Math.round(armor / 2) + 1)),
    // Lightning heat: more guns heat up faster; solar wings cool faster.
    heatUp: (1 + 0.25 * Math.max(0, zaps - 1)) * hot,
    coolDown: 1 + cool,
  };
}

// Bounds of the ship in squares (to centre it and size its hit box).
export function bounds(parts) {
  let c0 = GRID, r0 = GRID, c1 = 0, r1 = 0;
  for (const p of parts) for (const [c, r] of cellsOf(p)) {
    c0 = Math.min(c0, c); r0 = Math.min(r0, r); c1 = Math.max(c1, c + 1); r1 = Math.max(r1, r + 1);
  }
  return { c0, r0, c1, r1, cx: (c0 + c1) / 2, cy: (r0 + r1) / 2, w: c1 - c0, h: r1 - r0 };
}

// The same square on the other side of the ship (for "paint both sides").
export function mirrorOf(parts, i) {
  const p = parts[i];
  const P = PARTS[p.id];
  const core = parts.find((q) => q.id === 'core');
  const col = 2 * core.col - p.col - (P.w - 1);
  const j = parts.findIndex((q, k) => k !== i && q.id === p.id && q.col === col && q.row === p.row);
  return j < 0 ? null : j;
}

// ---------- Paint ----------

export const COLORS = ['#ff4d4d', '#ff9a2e', '#ffd84d', '#7bd389', '#1fbf6a', '#2ec4ff',
  '#3d6bff', '#9b5cff', '#ff5d8f', '#ffffff', '#c0c6d4', '#2a2d3a'];
export const FINISHES = { matte: '◼ Plain', shiny: '✨ Shiny', glow: '🔆 Glow' };

// Which parts can be painted (guns keep their look so you can tell what they are).
export function paintable(id) {
  const k = PARTS[id].kind;
  return k === 'core' || k === 'hull' || k === 'wing' || k === 'booster';
}

// ---------- Saving (each player keeps their ship on this device) ----------

const KEY = (player) => `donovan-ship2-${player}`;
const OLD_KEY = (player) => `donovan-ship-${player}`;

export function load(player) {
  try {
    const parts = JSON.parse(localStorage.getItem(KEY(player)));
    if (Array.isArray(parts) && parts.some((p) => p.id === 'core') && parts.every((p) => PARTS[p.id])) return parts;
    // A ship made in the old builder: put a hull under its guns so it still works.
    const old = JSON.parse(localStorage.getItem(OLD_KEY(player)));
    if (Array.isArray(old) && old.some((p) => p.id === 'core')) {
      const out = [];
      for (const p of old) {
        if (!PARTS[p.id]) continue;
        const P = PARTS[p.id];
        if (P.place === 'top') {
          for (const [c, r] of cellsOf(p)) out.push({ id: 'hull1', col: c, row: r });
        }
        out.push({ id: p.id, col: p.col, row: p.row });
      }
      const fixed = tidy(out);
      for (const p of fixed) own(p.id); // you keep the parts you'd already used
      return fixed;
    }
  } catch { /* nothing saved */ }
  return null; // = the classic ship
}

export function save(player, parts) {
  try {
    if (parts) localStorage.setItem(KEY(player), JSON.stringify(parts));
    else localStorage.removeItem(KEY(player));
    localStorage.removeItem(OLD_KEY(player));
  } catch { /* private mode etc.: just not remembered */ }
}

// ---------- Unlocking parts with stars ----------

function owned() {
  try { return new Set(JSON.parse(localStorage.getItem('donovan-owned') || '[]')); } catch { return new Set(); }
}
export function isOwned(id) {
  return !PARTS[id].price || owned().has(id);
}
export function own(id) {
  const s = owned();
  s.add(id);
  try { localStorage.setItem('donovan-owned', JSON.stringify([...s])); } catch { /* fine */ }
}

// ---------- 3D ----------

// Build the whole ship as one 3D model, centred on its middle.
// cell = how many pixels one square is. Returns the model; model.parts lists
// each part's node with its centre offset (x right, y down, in pixels).
export function buildModel(scene, parts, color, cell) {
  const root = new BABYLON.TransformNode('built-ship', scene);
  const mats = materials(scene, color);
  root.mats = mats;
  const b = bounds(parts);
  const L = layers(parts);
  const bodySet = new Set();
  parts.forEach((p) => { if (PARTS[p.id].place === 'body') for (const [c, r] of cellsOf(p)) bodySet.add(key(c, r)); });
  bodySet.noseCol = (parts.find((p) => p.id === 'core') || CORE_AT).col;
  root.parts = parts.map((p, i) => {
    const P = PARTS[p.id];
    const ox = (p.col + P.w / 2 - b.cx) * cell;
    const oy = (p.row + P.h / 2 - b.cy) * cell;
    const side = P.place === 'side' ? wingSide(parts, p) : 1;
    // Things on top sit higher (on the hull), on a wing a little lower.
    const onWing = P.place === 'top' && PARTS[parts[L.base.get(key(p.col, p.row))]?.id]?.kind === 'wing';
    const node = P.place === 'body'
      ? makeBody(scene, p, cell, mats, bodySet)
      : makePart(scene, p, cell, mats, side);
    node.parent = root;
    node.position.set(ox, P.place === 'top' ? (onWing ? cell * 0.12 : cell * 0.22) : 0, -oy);
    return { ...p, index: i, P, node, ox, oy };
  });
  root.onDisposeObservable.add(() => {
    for (const m of Object.values(mats)) if (m && m.dispose && !m.isGlow) m.dispose();
    for (const m of mats.custom.values()) if (!m.isGlow) m.dispose();
  });
  return root;
}

function materials(scene, color) {
  const std = (name, diffuse, emissive) => {
    const m = new BABYLON.StandardMaterial(name, scene);
    m.diffuseColor = hex(diffuse);
    if (emissive) m.emissiveColor = hex(emissive);
    m.specularColor = new BABYLON.Color3(0.15, 0.15, 0.15);
    return m;
  };
  // (The scene's lights are strong, so these are darker than they end up looking.)
  const glow = (c) => Object.assign(glowMaterial(scene, c), { isGlow: true });
  const mats = {
    body: std('ship-body', '#9aa0b0'),
    dark: std('ship-dark', '#1c1f2c'),
    paint: std('ship-paint', darker(color, 0.6), null),
    glass: std('ship-glass', '#0c1c38', '#1a4a90'),
    metal: std('ship-metal', '#3c4254'),
    solar: std('ship-solar', '#1b3f9e', '#0a1f55'),
    glowPaint: glow(color),
    flameOrange: glow('#ff9a2e'),
    flameBlue: glow('#4fc8ff'),
    flameRed: glow('#ff6a1a'),
    tip: glow('#fff3a0'),
    custom: new Map(), // painted colours, made when needed
  };
  // A part's own paint: colour + finish (plain / shiny / glow).
  mats.painted = (c, finish = 'matte') => {
    const k = `${c}|${finish}`;
    if (!mats.custom.has(k)) {
      const m = std('ship-painted', darker(c, finish === 'glow' ? 0.7 : 0.62));
      if (finish === 'shiny') {
        m.specularColor = new BABYLON.Color3(0.9, 0.9, 0.9);
        m.specularPower = 24;
      }
      if (finish === 'glow') m.emissiveColor = hex(c).scale(0.55);
      mats.custom.set(k, m);
    }
    return mats.custom.get(k);
  };
  return mats;
}

function darker(c, k) {
  return '#' + hex(c).scale(k).toHexString().slice(1, 7);
}

// The body: each square is a rounded block, with the edges between body
// squares filled in so they join into one smooth shape. The squares at the
// very front get a pointed nose.
function makeBody(scene, p, cell, m, bodySet) {
  const P = PARTS[p.id];
  const node = new BABYLON.TransformNode(p.id, scene);
  const s = cell;
  const look = P.kind === 'core' ? 'hull' : P.look;
  const tall = look === 'frame' ? s * 0.22 : look === 'armor' ? s * 0.5 : s * 0.4;
  const mainMat = p.color ? m.painted(p.color, p.finish) : (look === 'frame' ? m.metal : look === 'armor' ? m.metal : m.body);
  const add = (mesh, mat, x, y, z) => {
    mesh.material = mat;
    mesh.parent = node;
    mesh.position.set(x, y, z);
    return mesh;
  };
  const box = (w, h, d, mat, x, y, z) => add(BABYLON.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene), mat, x, y, z);
  const has = (c, r) => bodySet.has(key(c, r));
  const R = s * 0.22; // corner roundness

  // Each square of this piece, relative to the piece's middle.
  for (let rr = 0; rr < P.h; rr++) {
    for (let cc = 0; cc < P.w; cc++) {
      const c = p.col + cc;
      const r = p.row + rr;
      const x = (cc + 0.5 - P.w / 2) * s;
      const z = -(rr + 0.5 - P.h / 2) * s;
      const n = { up: has(c, r - 1), down: has(c, r + 1), left: has(c - 1, r), right: has(c + 1, r) };
      // A cross of two blocks + the four corners (round if both sides there are open).
      box(s - 2 * R, tall, s, mainMat, x, 0, z);
      box(s, tall, s - 2 * R, mainMat, x, 0, z);
      for (const [dx, dz, a, b2] of [[-1, 1, 'left', 'up'], [1, 1, 'right', 'up'], [-1, -1, 'left', 'down'], [1, -1, 'right', 'down']]) {
        const cx = x + dx * (s / 2 - R / 2);
        const cz = z + dz * (s / 2 - R / 2);
        if (n[a] || n[b2]) box(R, tall, R, mainMat, cx, 0, cz);
        else add(BABYLON.MeshBuilder.CreateCylinder('c', { diameter: 2 * R, height: tall, tessellation: 12 }, scene), mainMat,
          x + dx * (s / 2 - R), 0, z + dz * (s / 2 - R));
      }
      // Nose: the front of the cockpit's column comes to a point.
      if (!n.up && r > 0 && c === bodySet.noseCol && look !== 'tank') {
        const d = s * 1.15;                     // (a triangle this size is one square wide)
        const nose = BABYLON.MeshBuilder.CreateCylinder('nose', { diameter: d, height: tall * 0.9, tessellation: 3 }, scene);
        nose.rotation.y = -Math.PI / 2;         // a corner pointing forward
        nose.scaling.set(1, 1, 0.5);
        add(nose, mainMat, x, -tall * 0.02, z + s / 2 + (d / 4) * 0.5);
      }
      // Looks: stripes on hulls, struts on frames, bolts on armor, a bulge on tanks.
      if (look === 'hull' && P.kind !== 'core') box(s * 0.6, s * 0.04, s * 0.12, m.paint, x, tall / 2 + 0.5, z);
      if (look === 'frame') {
        box(s * 0.12, s * 0.05, s * 0.9, m.paint, x - s * 0.3, tall / 2, z);
        box(s * 0.12, s * 0.05, s * 0.9, m.paint, x + s * 0.3, tall / 2, z);
      }
      if (look === 'armor') {
        for (const [bx, bz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          add(BABYLON.MeshBuilder.CreateCylinder('bolt', { diameter: s * 0.12, height: s * 0.08, tessellation: 8 }, scene), m.dark, x + bx * s * 0.3, tall / 2, z + bz * s * 0.3);
        }
      }
    }
  }
  if (look === 'tank') {
    const t = BABYLON.MeshBuilder.CreateCapsule('tank', { radius: s * 0.34, height: P.h * s * 0.92, tessellation: 12 }, scene);
    t.rotation.x = Math.PI / 2;
    add(t, p.color ? m.painted(p.color, p.finish) : m.paint, 0, tall * 0.45, 0);
    box(s * 0.72, s * 0.06, s * 0.1, m.dark, 0, tall * 0.45 + s * 0.32, 0);
  }
  if (P.kind === 'core') {
    box(s * 0.92, s * 0.06, s * 0.2, m.glowPaint, 0, tall / 2, -s * 0.3); // your colour, always
    add(BABYLON.MeshBuilder.CreateSphere('dome', { diameter: s * 0.62, segments: 12 }, scene), m.glass, 0, tall / 2, s * 0.06);
  }
  return node;
}

// One part's 3D shape, centred, its front toward +z (up the screen).
// side = which way a wing points (-1 left, 1 right).
function makePart(scene, p, cell, m, side) {
  const id = p.id;
  const P = PARTS[id];
  const node = new BABYLON.TransformNode(id, scene);
  const W = P.w * cell;
  const L = P.h * cell;
  const add = (mesh, mat, x = 0, y = 0, z = 0) => {
    mesh.material = mat;
    mesh.parent = node;
    mesh.position.set(x, y, z);
    return mesh;
  };
  const box = (w, h, d, mat, x, y, z) => add(BABYLON.MeshBuilder.CreateBox('b', { width: w, height: h, depth: d }, scene), mat, x, y, z);
  // A tube lying flat, pointing up the screen (+z).
  const tube = (dia, len, mat, x, y, z, dTop) => {
    const t = BABYLON.MeshBuilder.CreateCylinder('t', { diameterBottom: dia, diameterTop: dTop ?? dia, height: len, tessellation: 16 }, scene);
    t.rotation.x = Math.PI / 2;
    return add(t, mat, x, y, z);
  };
  const s = cell;
  const own = p.color ? m.painted(p.color, p.finish) : m.paint;

  switch (P.kind) {
    case 'wing': {
      // Wings are fixed to the body on one side (-side) and stick out the other.
      const root = -side * s * 0.5; // the edge that touches the body
      if (P.look === 'swept') {
        // A thin triangle swept back.
        const tri = BABYLON.MeshBuilder.CreateCylinder('wing', { diameter: s * 1.3, height: s * 0.12, tessellation: 3 }, scene);
        tri.rotation.y = side > 0 ? 0 : Math.PI;
        tri.scaling.set(0.85, 1, 0.8);
        add(tri, own, side * s * 0.02, 0, -s * 0.12);
      } else if (P.look === 'delta') {
        // A big wide triangle.
        const tri = BABYLON.MeshBuilder.CreateCylinder('wing', { diameter: s * 1.55, height: s * 0.16, tessellation: 3 }, scene);
        tri.rotation.y = side > 0 ? 0 : Math.PI;
        tri.scaling.set(0.75, 1, 1.05);
        add(tri, own, side * s * 0.02, 0, 0);
      } else if (P.look === 'stubby') {
        box(s * 0.9, s * 0.2, s * 0.75, own, side * s * 0.02, 0, 0);
        box(s * 0.12, s * 0.24, s * 0.75, m.dark, side * s * 0.42, 0, 0);
      } else {
        // Solar: a flat blue panel with grid lines.
        box(s * 0.95, s * 0.06, s * 0.85, m.solar, side * s * 0.02, 0, 0);
        for (const g of [-0.2, 0.2]) box(s * 0.95, s * 0.08, s * 0.03, m.metal, side * s * 0.02, 0, g * s);
        box(s * 0.03, s * 0.08, s * 0.85, m.metal, side * s * 0.02, 0, 0);
      }
      box(s * 0.3, s * 0.18, s * 0.6, m.body, root + side * s * 0.12, 0.01 * s, 0); // the joint
      if (P.look !== 'solar') add(BABYLON.MeshBuilder.CreateSphere('light', { diameter: s * 0.14, segments: 6 }, scene), m.tip, side * s * 0.4, s * 0.1, -s * 0.15);
      break;
    }
    case 'booster': {
      const big = P.h > 1;
      const flameMat = p.color ? glowMaterial(scene, p.color) : id === 'ion' ? m.flameBlue : big ? m.flameRed : m.flameOrange;
      if (p.color) flameMat.isGlow = true;
      // The nozzle is fixed to the hull in front of it.
      tube(W * 0.62, L * 0.8, m.dark, 0, 0, s * 0.12);
      tube(W * 0.74, s * 0.22, m.paint, 0, 0, L * 0.38);
      if (id === 'ion') {
        add(BABYLON.MeshBuilder.CreateTorus('ring', { diameter: W * 0.62, thickness: s * 0.1, tessellation: 16 }, scene), m.flameBlue, 0, s * 0.3, -L * 0.05);
      }
      // Flame out of the back (grows and flickers while the ship moves).
      const flame = tube(W * 0.5, L * 0.55, flameMat, 0, 0, -L * 0.46, 0);
      flame.rotation.x = -Math.PI / 2; // point backward
      node.flame = flame;
      node.flameLen = L * 0.55;
      break;
    }
    case 'hook': {
      tube(s * 0.4, s * 0.7, m.dark, 0, 0, s * 0.1);
      // The claw: three prongs.
      for (const a of [-0.6, 0, 0.6]) {
        const prong = box(s * 0.08, s * 0.08, s * 0.32, m.metal, Math.sin(a) * s * 0.14, 0, -s * 0.32);
        prong.rotation.y = a;
      }
      add(BABYLON.MeshBuilder.CreateTorus('ring', { diameter: s * 0.36, thickness: s * 0.07, tessellation: 12 }, scene), m.glowPaint, 0, 0, -s * 0.12);
      node.hookTip = -s * 0.45;
      break;
    }
    case 'tank': {
      const t = BABYLON.MeshBuilder.CreateCapsule('gas', { radius: s * 0.28, height: s * 0.8, tessellation: 12 }, scene);
      t.rotation.x = Math.PI / 2;
      add(t, m.flameRed, 0, s * 0.12, 0);
      box(s * 0.6, s * 0.05, s * 0.1, m.dark, 0, s * 0.4, 0);
      break;
    }
    case 'repair': {
      // A little dome with a glowing green + on top.
      add(BABYLON.MeshBuilder.CreateCylinder('base', { diameter: s * 0.8, height: s * 0.18, tessellation: 16 }, scene), m.dark);
      add(BABYLON.MeshBuilder.CreateSphere('dome', { diameter: s * 0.56, segments: 10, slice: 0.5 }, scene), m.metal, 0, s * 0.08, 0);
      const plus = glowMaterial(scene, '#2ecc71');
      box(s * 0.5, s * 0.08, s * 0.14, plus, 0, s * 0.36, 0);
      box(s * 0.14, s * 0.08, s * 0.5, plus, 0, s * 0.36, 0);
      break;
    }
    case 'gun': {
      const tipZ = L * 0.5;
      if (id === 'turret') {
        add(BABYLON.MeshBuilder.CreateCylinder('base', { diameter: s * 0.85, height: s * 0.2, tessellation: 16 }, scene), m.dark);
        const aim = new BABYLON.TransformNode('aim', scene);
        aim.parent = node;
        aim.position.y = s * 0.2;
        const dome = BABYLON.MeshBuilder.CreateSphere('dome', { diameter: s * 0.6, segments: 10 }, scene);
        dome.material = m.paint; dome.parent = aim;
        const barrel = BABYLON.MeshBuilder.CreateCylinder('barrel', { diameter: s * 0.16, height: s * 0.6, tessellation: 8 }, scene);
        barrel.rotation.x = Math.PI / 2; barrel.position.z = s * 0.35; barrel.material = m.metal; barrel.parent = aim;
        node.aim = aim;
      } else if (id === 'cannon') {
        add(BABYLON.MeshBuilder.CreateCylinder('base', { diameter: W * 0.85, height: s * 0.36, tessellation: 20 }, scene), m.dark);
        add(BABYLON.MeshBuilder.CreateSphere('dome', { diameter: W * 0.6, segments: 12 }, scene), m.paint, 0, s * 0.2, -s * 0.1);
        tube(s * 0.5, L * 0.6, m.metal, 0, s * 0.3, L * 0.22);
        tube(s * 0.62, s * 0.16, m.dark, 0, s * 0.3, L * 0.5);
      } else if (id === 'laser') {
        box(s * 0.7, s * 0.3, L * 0.5, m.dark, 0, 0, -L * 0.2);
        tube(s * 0.2, L * 0.9, m.metal, 0, s * 0.12, s * 0.05);
        for (const z of [-0.1, 0.12, 0.34]) tube(s * 0.32, s * 0.08, m.flameBlue, 0, s * 0.12, z * L);
      } else {
        box(s * 0.62, s * 0.3, s * 0.62, m.dark, 0, 0, -s * 0.12);
        const xs = id === 'twin' ? [-0.2, 0.2] : [0];
        const fan = id === 'spread' ? [-0.4, 0, 0.4] : [0];
        for (const x of xs) {
          for (const a of fan) {
            const t = tube(s * 0.16, s * 0.62, m.metal, x * s + Math.sin(a) * s * 0.18, s * 0.14, s * 0.2);
            t.rotation.y = a;
          }
        }
        box(s * 0.62, s * 0.06, s * 0.14, m.paint, 0, s * 0.17, -s * 0.3);
      }
      node.tipZ = tipZ;
      break;
    }
  }
  return node;
}
