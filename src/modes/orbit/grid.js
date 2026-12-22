// The projector's blue see-through grid, at any size (S524, S526, S528): whole squares, a blue border all round that names them (1, 2,
// 3 across and A, B, C from the ship outward), a strip back to the ship between the nubs (S537), and a hand on its front left corner
// to drag it bigger or smaller by. Its back edge stays at the ship, and it grows to both sides alike. The names are the ship file's
// own (tools/blender/export-orbit.py); the rest is made here. createGrid(scene, floor, header, names, table, sized, moded) gives {
// handle(gesture) (true when the hand had it), holds(x, y) (is the hand there?), set(across, deep), size, cell, border, hand, locked, mode, to(mode),
// update(dtMs) }; a tap on the hand locks the land's panning (it goes red) and unlocks it (S593); a long press turns it purple, the
// hologram's mode (S568), and another, or a tap, turns it white again. moded(mode, was) is told each change. sized(half, deep) is told the squares' size
// in metres each time it changes. createTable(scene, height) is the flat level the fingers move on: at(gesture) gives the spot on it,
// also past the edge of everything.
import { arraysOf, createPainter } from '../../kit/packed.js';
import { TUNING } from './tuning.js';

const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createTable(scene, height, { parent = null, toMetres = p => p } = {}) {
  const plane = BABYLON.MeshBuilder.CreateGround('orbit-table', { width: 160, height: 160 }, scene);
  plane.parent = parent; // (in metres, under the node that makes them the site's size: toMetres gives a spot on it back in metres)
  plane.position.y = height;
  plane.visibility = 0;
  plane.isPickable = false; // (only asked for by name)
  return {
    at({ x, y }) {
      const hit = scene.pick(x, y, mesh => mesh === plane);
      return hit?.hit ? toMetres(hit.pickedPoint) : null;
    },
  };
}

// A see-through shape put together from flat pieces, each with its own colour.
function sheet() {
  const positions = [], colors = [], indices = [];
  const put = (spots, corners, color) => {
    const n = positions.length / 3;
    for (const [x, y, z] of spots) { positions.push(x, y, z); colors.push(...color); }
    indices.push(...corners.map(c => c + n));
  };
  return {
    flat: (x0, x1, z0, z1, y, color) => put([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 2, 0, 2, 3], color),
    wall: (x0, x1, z0, z1, y0, y1, color) => put([[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]], [0, 1, 2, 0, 2, 3], color),
    shape(arrays, x, y, z) {
      const spots = [];
      for (let i = 0; i < arrays.positions.length; i += 3) spots.push([arrays.positions[i] + x, y, arrays.positions[i + 2] + z]);
      put(spots, [...arrays.indices], arrays.colors.slice(0, 4));
    },
    to(mesh) {
      Object.assign(new BABYLON.VertexData(), { positions, colors, indices }).applyToMesh(mesh, true);
    },
  };
}

// The hand, lying flat with its fingers out from the corner: the palm, four fingers and the thumb (x0, x1, z0, z1, a share of its size).
const HAND = [[-0.2, 0.2, -0.28, 0.1], [-0.2, -0.115, 0.12, 0.36], [-0.095, -0.01, 0.12, 0.44], [0.01, 0.095, 0.12, 0.42],
  [0.115, 0.2, 0.12, 0.32], [0.22, 0.36, -0.12, -0.02]];
// Shovel (replaces G) and Fence (replaces H) on the board's left border, drawn in the same flat white style as the hand.
const SHOVEL = [[-0.06, 0.06, -0.36, 0.08], [-0.22, 0.22, 0.08, 0.3], [-0.15, 0.15, 0.3, 0.4], [-0.14, 0.14, -0.4, -0.32]];
const FENCE = [[-0.32, -0.18, -0.32, 0.32], [-0.07, 0.07, -0.32, 0.32], [0.18, 0.32, -0.32, 0.32],
  [-0.38, 0.38, -0.16, -0.04], [-0.38, 0.38, 0.08, 0.2]];

function makeHand(scene, root, paint, border) {
  const hand = new BABYLON.TransformNode('grid-hand', scene), shape = new BABYLON.Mesh('grid-hand-shape', scene), b = border / 2;
  const paintHand = mode => { // (white; red while the land's panning is locked, S593; purple for the hologram, S568)
    const s = sheet(), G = TUNING.grid, [pad, top] = { free: [G.pad, G.hand], locked: [G.lockedPad, G.locked],
      hologram: [G.hologramPad, G.hologram] }[mode];
    s.flat(-b, b, -b, b, 0, pad);
    for (const [x0, x1, z0, z1] of HAND) s.flat(x0 * border, x1 * border, z0 * border, z1 * border, 0.012, top);
    s.to(shape);
  };
  paintHand('free');
  Object.assign(shape, { material: paint, parent: hand, isPickable: false, hasVertexAlpha: true });
  const touch = BABYLON.MeshBuilder.CreateBox('grid-hand-touch', { width: border * 2.4, height: 0.3, depth: border * 2.4 }, scene);
  touch.parent = hand;
  touch.visibility = 0;
  hand.parent = root;
  return { hand, shape, touch, paintHand };
}

export function createGrid(scene, floor, { edge, grid }, names, table, sized, moded = () => undefined) {
  const T = TUNING.grid, { cell, border, most } = grid, paint = createPainter(scene).paint('glass');
  const mesh = new BABYLON.Mesh('floor', scene), name = new Map(names.map(part => [part.name.slice('name-'.length), arraysOf(part)]));
  Object.assign(mesh, { material: paint, parent: floor, hasVertexAlpha: true, isPickable: true });
  const { hand, shape, touch, paintHand } = makeHand(scene, floor, paint, border), size = { across: 0, deep: 0 };

  const draw = () => {
    const s = sheet(), across1 = (x, from, to, half) => s.flat(x - half, x + half, from, to, edge[1] + 0.006, T.line);
    const [cx, top, back] = edge, { across, deep } = size, w = across * cell / 2, d = deep * cell, b = border;
    const x0 = cx - w - b, x1 = cx + w + b, z1 = back, z0 = back - d - b * 2;
    for (const y of [top - T.thick, top]) s.flat(x0, x1, z0, z1, y, T.fill);
    // The strip back to the ship, between the nubs, so there is no gap to fall through (S537).
    const [n0, n1] = TUNING.aboard.nubs, wide = TUNING.aboard.nub / 2, front = TUNING.aboard.front + 0.02;
    for (const y of [top - T.thick, top]) s.flat(n0 - wide, n1 + wide, z1, front, y, T.fill);
    for (const x of [n0 - wide, n1 + wide]) across1(x, z1, front, T.rim);
    for (const [ax, bx, az, bz] of [[x0, x1, z0, z0], [x0, x1, z1, z1], [x0, x0, z0, z1], [x1, x1, z0, z1]]) {
      s.wall(ax, bx, az, bz, top - T.thick, top, T.fill);
    }
    const along = (z, from, to, half) => s.flat(from, to, z - half, z + half, top + 0.006, T.line);
    for (const x of [x0, x1]) across1(x, z0, z1, T.rim);
    for (const z of [z0, z1]) along(z, x0, x1, T.rim);
    for (let i = 0; i <= across; i++) across1(cx - w + i * cell, z0 + b, z1 - b, i % across ? T.thin : T.rim);
    for (let j = 0; j <= deep; j++) along(z1 - b - j * cell, cx - w, cx + w, j % deep ? T.thin : T.rim);
    for (let i = 0; i < across; i++) for (const z of [z1 - b / 2, z0 + b / 2]) s.shape(name.get(`${i + 1}`), cx - w + (i + 0.5) * cell, top + 0.01, z);
    for (let j = 0; j < deep; j++) {
      const z = z1 - b - (j + 0.5) * cell;
      if (j === 6 || j === 7) {
        const icon = j === 6 ? SHOVEL : FENCE, lx = x0 + b / 2, pb = b * 0.46;
        s.flat(lx - pb, lx + pb, z - pb, z + pb, top + 0.008, T.pad);
        for (const [ax, bx, az, bz] of icon) s.flat(lx + ax * b, lx + bx * b, z + az * b, z + bz * b, top + 0.014, T.hand);
        s.shape(name.get(String.fromCharCode(65 + j)), x1 - b / 2, top + 0.01, z);
      } else {
        for (const x of [x0 + b / 2, x1 - b / 2]) s.shape(name.get(String.fromCharCode(65 + j)), x, top + 0.01, z);
      }
    }
    s.to(mesh);
    hand.position.set(x0 + b / 2, top + 0.02, z0 + b / 2);
  };
  const api = { needs: () => [0, 0], pans: () => true }; // (the place's: the fewest squares it may have, and is there land on it to pan)
  // (across is always even: one square more or less on each side)
  const set = (across, deep) => {
    const [a, d] = api.needs(); // (never smaller than what stands on it)
    const next = { across: within(Math.round(across / 2) * 2, Math.min(most[0], Math.max(T.least[0], a)), most[0]),
      deep: within(Math.round(deep), Math.min(most[1], Math.max(T.least[1], d)), most[1]) };
    if (next.across === size.across && next.deep === size.deep) return;
    Object.assign(size, next);
    draw();
    sized(size.across * cell / 2, size.deep * cell);
  };
  let held = null, glowing = 0, mode = 'free', pressed = false; // (held: how far the finger is from the corner it drags)
  const to = next => {
    if (next === mode) return;
    const was = mode;
    mode = next;
    paintHand(mode);
    moded(mode, was);
  };
  const onHand = ({ x, y }) => { const hit = scene.pick(x, y); return !!hit?.hit && hit.pickedMesh === touch; };
  // Locked (red, S593) the land keeps its place; in the hologram's mode (S568) it moves only as he runs, and the board keeps its size
  // (land.js asks).
  Object.defineProperties(api, { mode: { get: () => mode }, locked: { get: () => mode !== 'free' } });
  Object.assign(api, {
    set, size, hand, cell, border, edge, to,
    holds: (x, y) => onHand({ x, y }),
    handle(gesture) {
      if (!api.pans() && (gesture.type === 'tap' || gesture.type.startsWith('hold')) && onHand(gesture)) return true; // (nothing to lock)
      if (gesture.type === 'hold' && onHand(gesture)) { // (a long press on the hand: the hologram, S545)
        pressed = true;
        to(mode === 'hologram' ? 'free' : 'hologram');
        return true;
      }
      if (pressed && gesture.type.startsWith('hold')) { // (the rest of that press is the hand's too)
        if (gesture.type === 'holdEnd') pressed = false;
        return true;
      }
      if (gesture.type === 'tap' && onHand(gesture)) {
        to(mode === 'free' ? 'locked' : 'free'); // (white to red and back, S593; from purple, the hologram ends)
        return true;
      }
      if (gesture.type === 'dragStart') {
        const at = onHand(gesture) && table.at(gesture);
        held = at ? { x: at.x - hand.position.x, z: at.z - hand.position.z } : null;
        return !!held;
      }
      if (!held || !gesture.type.startsWith('drag')) return false;
      if (mode === 'hologram') return gesture.type === 'dragEnd' ? ((held = null), true) : true; // (held, it does nothing)
      const at = gesture.type === 'drag' && table.at(gesture);
      if (at) set((edge[0] - (at.x - held.x) - border / 2) * 2 / cell, (edge[2] - (at.z - held.z) - border * 1.5) / cell);
      if (gesture.type === 'dragEnd') held = null;
      return true;
    },
    // The hand swells a little while it is held.
    update(dtMs) {
      const want = held ? 1 : 0;
      if (glowing === want) return;
      glowing = want ? Math.min(1, glowing + dtMs / T.swell) : Math.max(0, glowing - dtMs / T.swell);
      shape.scaling.setAll(1 + 0.35 * glowing);
    },
  });
  set(grid.across, grid.deep);
  return api;
}
