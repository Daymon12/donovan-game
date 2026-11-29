// Spaceship parts for the ship builder (shipbuilder.js) and how a built ship
// looks and flies in Space Rocks (ship.js).
//
// A ship is a list of parts on a 7 x 7 grid: { id, col, row } (col/row = the
// part's top-left square). Row 0 is the nose: the ship flies "up" the grid.
// The cockpit sits in the middle and can't be taken off; every other part has
// to touch the ship (side by side, not just corner to corner).
//
//   Hull    - small / long / big blocks: more armor (health), but heavier.
//   Wings   - make the ship turn and slide quicker.
//   Boosters- small / ion / big: more speed (heavier ships need more boosters).
//   Guns    - each gun fires from where it sits, with the power you picked (⚡❄🔥):
//             blaster (1 shot), twin (2 side by side), spread (3 in a fan),
//             laser (long barrel: fast thin shots), big cannon (huge slow shots),
//             turret (turns by itself to aim at the nearest rock).
import { hex, glowMaterial } from './world.js';

export const GRID = 7;
export const CORE_AT = { col: 3, row: 3 };

// w / h = size in squares. icon = what its button in the builder shows.
export const PARTS = {
  core:    { name: 'Cockpit',     kind: 'core',    w: 1, h: 1, icon: '🧑‍🚀' },
  hull1:   { name: 'Small Hull',  kind: 'hull',    w: 1, h: 1, icon: '▪️', armor: 1 },
  hull2:   { name: 'Long Hull',   kind: 'hull',    w: 1, h: 2, icon: '▮', armor: 2 },
  hull4:   { name: 'Big Hull',    kind: 'hull',    w: 2, h: 2, icon: '⬛', armor: 4 },
  wing:    { name: 'Wing',        kind: 'wing',    w: 1, h: 1, icon: '◢', agility: 0.02 },
  thrust:  { name: 'Booster',     kind: 'booster', w: 1, h: 1, icon: '🔥', thrust: 1, flame: '#ff9a2e' },
  ion:     { name: 'Ion Drive',   kind: 'booster', w: 1, h: 1, icon: '💠', thrust: 1.5, flame: '#4fc8ff' },
  bigboost:{ name: 'Big Booster', kind: 'booster', w: 1, h: 2, icon: '🚀', thrust: 2.6, flame: '#ff6a1a' },
  blaster: { name: 'Blaster',     kind: 'gun',     w: 1, h: 1, icon: '🔫', shots: [0],          rate: 1,   speed: 1,   size: 1 },
  twin:    { name: 'Twin Gun',    kind: 'gun',     w: 1, h: 1, icon: '⏸️', shots: [-0.25, 0.25], rate: 1.2, speed: 1,   size: 0.8 },
  spread:  { name: 'Spread Gun',  kind: 'gun',     w: 1, h: 1, icon: '🔱', shots: [0], fan: [-0.35, 0, 0.35], rate: 1.5, speed: 0.95, size: 0.8 },
  laser:   { name: 'Laser',       kind: 'gun',     w: 1, h: 2, icon: '⚡', shots: [0],          rate: 0.7, speed: 1.7, size: 0.75 },
  cannon:  { name: 'Big Cannon',  kind: 'gun',     w: 2, h: 2, icon: '💣', shots: [0],          rate: 2.6, speed: 0.8, size: 1.9, push: 2.5 },
  turret:  { name: 'Turret',      kind: 'gun',     w: 1, h: 1, icon: '🎯', shots: [0], aims: true, rate: 1.3, speed: 1,   size: 0.9 },
};

// The builder's buttons, in order (the cockpit isn't one: it's always there).
export const PALETTE = [
  ['Hull', ['hull1', 'hull2', 'hull4', 'wing']],
  ['Boosters', ['thrust', 'ion', 'bigboost']],
  ['Guns', ['blaster', 'twin', 'spread', 'laser', 'cannon', 'turret']],
];

// A new ship starts like this: cockpit, a blaster on the nose, two wings, a booster.
export function starterShip() {
  return [
    { id: 'core', col: 3, row: 3 },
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

// Map "col,row" -> index of the part on that square.
export function occupancy(parts) {
  const m = new Map();
  parts.forEach((p, i) => cellsOf(p).forEach(([c, r]) => m.set(`${c},${r}`, i)));
  return m;
}

// Can part `id` go with its top-left at (col, row)? It has to fit on the grid,
// not cover anything, and touch the ship.
export function canPlace(parts, id, col, row) {
  const occ = occupancy(parts);
  const cells = cellsOf({ id, col, row });
  if (cells.some(([c, r]) => c < 0 || r < 0 || c >= GRID || r >= GRID || occ.has(`${c},${r}`))) return false;
  return cells.some(([c, r]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => occ.has(`${c + dc},${r + dr}`)));
}

// Take part i off. Anything that was only held on by it falls off too.
// Returns the new list (the cockpit never comes off).
export function removePart(parts, i) {
  if (parts[i].id === 'core') return parts;
  const left = parts.filter((_, k) => k !== i);
  const occ = occupancy(left);
  const core = left.findIndex((p) => p.id === 'core');
  const keep = new Set([core]);
  const todo = [core];
  while (todo.length) {
    const k = todo.pop();
    for (const [c, r] of cellsOf(left[k])) {
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = occ.get(`${c + dc},${r + dr}`);
        if (j !== undefined && !keep.has(j)) { keep.add(j); todo.push(j); }
      }
    }
  }
  return left.filter((_, k) => keep.has(k));
}

// ---------- What the ship can do ----------

export function stats(parts) {
  let cells = 0, armor = 0, thrust = 0, agility = 0, guns = 0;
  for (const p of parts) {
    const P = PARTS[p.id];
    cells += P.w * P.h;
    armor += P.armor || 0;
    thrust += P.thrust || 0;
    agility += P.agility || 0;
    if (P.kind === 'gun') guns += 1;
  }
  // Boosters push, size (weight) holds it back. 0.04 = crawl, 0.4 = zippy.
  const follow = Math.min(0.4, Math.max(0.04, 0.04 + 0.5 * thrust / Math.pow(cells, 0.75) + agility));
  return {
    cells, guns,
    maxHealth: Math.min(16, 8 + armor),
    follow,
    speedStars: Math.max(1, Math.min(5, Math.round(follow / 0.075))),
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

// ---------- Saving (each player keeps their ship on this device) ----------

const KEY = (player) => `donovan-ship-${player}`;

export function load(player) {
  try {
    const parts = JSON.parse(localStorage.getItem(KEY(player)));
    if (Array.isArray(parts) && parts.some((p) => p.id === 'core') && parts.every((p) => PARTS[p.id])) return parts;
  } catch { /* nothing saved */ }
  return null; // = the classic ship
}

export function save(player, parts) {
  try {
    if (parts) localStorage.setItem(KEY(player), JSON.stringify(parts));
    else localStorage.removeItem(KEY(player));
  } catch { /* private mode etc.: just not remembered */ }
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
  const core = parts.find((p) => p.id === 'core');
  root.parts = parts.map((p) => {
    const P = PARTS[p.id];
    const ox = (p.col + P.w / 2 - b.cx) * cell;
    const oy = (p.row + P.h / 2 - b.cy) * cell;
    const side = Math.sign(p.col + P.w / 2 - (core.col + 0.5)) || 1; // which side of the cockpit
    const node = makePart(scene, p.id, cell, mats, side);
    node.parent = root;
    node.position.set(ox, 0, -oy);
    return { ...p, P, node, ox, oy };
  });
  root.onDisposeObservable.add(() => Object.values(mats).forEach((m) => { if (!m.isGlow) m.dispose(); }));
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
  const darker = (c, k) => '#' + hex(c).scale(k).toHexString().slice(1, 7);
  const glow = (c) => Object.assign(glowMaterial(scene, c), { isGlow: true });
  return {
    body: std('ship-body', '#9aa0b0'),
    dark: std('ship-dark', '#1c1f2c'),
    paint: std('ship-paint', darker(color, 0.6), null),
    glass: std('ship-glass', '#0c1c38', '#1a4a90'),
    metal: std('ship-metal', '#3c4254'),
    glowPaint: glow(color),
    flameOrange: glow('#ff9a2e'),
    flameBlue: glow('#4fc8ff'),
    flameRed: glow('#ff6a1a'),
    tip: glow('#fff3a0'),
  };
}

// One part's 3D shape, centred, its front toward +z (up the screen).
// side = which side of the cockpit it's on (-1 left, 1 right): wings point outward.
function makePart(scene, id, cell, m, side) {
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

  switch (P.kind) {
    case 'core':
      box(s * 0.92, s * 0.5, s * 0.92, m.body);
      box(s * 0.92, s * 0.08, s * 0.2, m.paint, 0, s * 0.26, -s * 0.3);
      add(BABYLON.MeshBuilder.CreateSphere('dome', { diameter: s * 0.62, segments: 12 }, scene), m.glass, 0, s * 0.25, s * 0.06);
      break;
    case 'hull':
      box(W * 0.96, s * 0.42, L * 0.96, m.body);
      box(W * 0.96, s * 0.06, s * 0.16, m.paint, 0, s * 0.22, 0);       // stripe across
      if (P.armor >= 2) box(s * 0.16, s * 0.06, L * 0.8, m.paint, 0, s * 0.22, 0); // stripe along
      if (P.armor >= 4) {
        for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          add(BABYLON.MeshBuilder.CreateCylinder('bolt', { diameter: s * 0.14, height: s * 0.1, tessellation: 8 }, scene), m.metal, x * W * 0.36, s * 0.23, z * L * 0.36);
        }
      }
      break;
    case 'wing': {
      // A triangle with its point out to the side (the same on both sides, mirrored).
      const tri = BABYLON.MeshBuilder.CreateCylinder('wing', { diameter: s * 1.25, height: s * 0.14, tessellation: 3 }, scene);
      tri.rotation.y = side > 0 ? 0 : Math.PI;
      tri.scaling.set(0.9, 1, 1);
      add(tri, m.paint, side * s * 0.05, 0, -s * 0.05);
      box(s * 0.5, s * 0.16, s * 0.9, m.body, -side * s * 0.22, 0.02 * s, 0);
      add(BABYLON.MeshBuilder.CreateSphere('light', { diameter: s * 0.14, segments: 6 }, scene), m.tip, side * s * 0.42, s * 0.1, -s * 0.15);
      break;
    }
    case 'booster': {
      const big = P.h > 1;
      const flameMat = id === 'ion' ? m.flameBlue : big ? m.flameRed : m.flameOrange;
      tube(W * 0.62, L * 0.8, m.dark, 0, 0, s * 0.06);
      tube(W * 0.74, s * 0.22, m.paint, 0, 0, L * 0.3);
      if (id === 'ion') {
        add(BABYLON.MeshBuilder.CreateTorus('ring', { diameter: W * 0.62, thickness: s * 0.1, tessellation: 16 }, scene), m.flameBlue, 0, s * 0.3, -L * 0.1);
      }
      // Flame out of the back (grows and flickers while the ship moves).
      const flame = tube(W * 0.5, L * 0.55, flameMat, 0, 0, -L * 0.52, 0);
      flame.rotation.x = -Math.PI / 2; // point backward
      node.flame = flame;
      node.flameLen = L * 0.55;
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
