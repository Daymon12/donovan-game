// The nest in a pen: a ring of straw with up to three eggs in it. An egg lies still, then rocks now and then, then its shell cracks all
// round and its top lifts, and it opens: the top falls beside, the halves lie there a moment and are gone.
// makeNest(scene) gives its node, with setEggs(list) (for each egg, the oldest first: how long until it hatches, ms), hatch() (the oldest
// one opens now: its spot in the nest, { x, z }), stage(i) ('still', 'rocks', 'cracks' or null) and update(dtMs).
import { modelRoot } from './paint.js';

export const STAGES = Object.freeze({ rocks: 6000, cracks: 3000 }); // (how long before it hatches each begins)
const ROUND = 14, TALL = 9, WIDE = 6.6, CUT = 1.72, ZIG = 0.17, OPEN_MS = 450, SHELL_MS = 3500;
const SPOTS = Object.freeze([{ x: -4.2, z: -2 }, { x: 4.2, z: -2 }, { x: 0, z: 4.4 }]);
const STRAW = ['#f1cf6a', '#dcae45', '#c4943a', '#f7e09a'];

const shape = () => ({ positions: [], indices: [], normals: [], colors: [] });
function triangle(to, points, color = null) {
  const [a, b, c] = points, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], long = Math.hypot(...n) || 1, at = to.positions.length / 3;
  for (const p of points) {
    to.positions.push(...p);
    to.normals.push(...n.map(v => v / long));
    if (color) to.colors.push(...color, 1);
  }
  to.indices.push(at, at + 1, at + 2);
}

// The straw: many thin stalks laid round and round, some sticking out, and a floor under the eggs. The same nest every time.
function strawShape() {
  const to = shape(), rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
  let seed = 11;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const a = i * 2.4, r = 9.5 + rand() * 4.5, y = 0.8 + rand() * 5 * (1 - Math.abs(r - 11.8) / 5), out = (rand() - 0.35) * 0.7, long = 5 + rand() * 4;
    const way = [Math.cos(a + out), (rand() - 0.4) * 0.35, -Math.sin(a + out)], mid = [Math.sin(a) * r, y, Math.cos(a) * r], thick = 0.75;
    const end = (k, t) => { // (one of the three corners of an end)
      const s = t * 2 * Math.PI / 3 + a, round = [Math.sin(a) * Math.cos(s), Math.sin(s), Math.cos(a) * Math.cos(s)];
      return mid.map((v, j) => v + way[j] * k * long + round[j] * thick);
    };
    const color = rgb(STRAW[i % STRAW.length]);
    for (let t = 0; t < 3; t++) {
      triangle(to, [end(-1, t), end(1, t), end(1, t + 1)], color);
      triangle(to, [end(-1, t), end(1, t + 1), end(-1, t + 1)], color);
    }
  }
  for (let i = 0; i < ROUND; i++) {
    const rim = k => [Math.sin(k / ROUND * 2 * Math.PI) * 12, 1.2, Math.cos(k / ROUND * 2 * Math.PI) * 12];
    triangle(to, [[0, 0.7, 0], rim(i), rim(i + 1)], rgb(STRAW[2]));
  }
  return to;
}

// An egg's shell, a bit narrower at its top: the part under the jagged line it breaks along, the part over it, and that line as a crack.
const onEgg = (up, k, out = 1) => {
  const r = WIDE / 2 * Math.sin(up) * (1 + 0.16 * Math.cos(up)) * out, a = k / ROUND * 2 * Math.PI;
  return [Math.sin(a) * r, TALL / 2 * (1 - Math.cos(up)), Math.cos(a) * r];
};
const jag = k => CUT + (k % 2 ? ZIG : -ZIG);
function shellShape(from, to) {
  const all = shape(), rows = 5, up = (row, k) => from(k) + (to(k) - from(k)) * row / rows;
  for (let row = 0; row < rows; row++) {
    for (let k = 0; k < ROUND; k++) {
      const [a, b, c, d] = [onEgg(up(row, k), k), onEgg(up(row, k + 1), k + 1), onEgg(up(row + 1, k + 1), k + 1), onEgg(up(row + 1, k), k)];
      triangle(all, [a, b, c]);
      triangle(all, [a, c, d]);
    }
  }
  // (smooth: each point looks straight out of the egg)
  for (let i = 0; i < all.positions.length; i += 3) {
    const [x, y, z] = all.positions.slice(i, i + 3), n = [x / WIDE ** 2, (y - TALL / 2) / TALL ** 2, z / WIDE ** 2], long = Math.hypot(...n) || 1;
    n.forEach((v, j) => { all.normals[i + j] = v / long; });
  }
  return all;
}
function crackShape() {
  const all = shape(), wide = 0.05;
  for (let k = 0; k < ROUND; k++) {
    const [a, b, c, d] = [[k, -wide], [k + 1, -wide], [k + 1, wide], [k, wide]].map(([i, by]) => onEgg(jag(i) + by, i, 1.03));
    triangle(all, [a, b, c]);
    triangle(all, [a, c, d]);
  }
  return all;
}
let shapes = null;
const shapesOnce = () => (shapes ??= { straw: strawShape(), low: shellShape(() => 0, jag), top: shellShape(jag, () => Math.PI), crack: crackShape() });

export const stageOf = left => (left === undefined ? null : left > STAGES.rocks ? 'still' : left > STAGES.cracks ? 'rocks' : 'cracks');

export function makeNest(scene) {
  const node = modelRoot('nest', scene), all = shapesOnce();
  const mesh = (name, part, material, parent) => {
    const m = new BABYLON.Mesh(name, scene), data = Object.assign(new BABYLON.VertexData(), all[part]);
    if (!data.colors?.length) data.colors = null;
    data.applyToMesh(m);
    return Object.assign(m, { material, parent, isPickable: false });
  };
  const straw = node.material('#ffffff', { shine: 0.02 }), shell = node.material('#fff1d6'), dark = node.material('#6b4a2b');
  [straw, shell, dark].forEach(m => { m.backFaceCulling = false; });
  mesh('nest-straw', 'straw', straw, node);
  const eggs = SPOTS.map(({ x, z }, i) => {
    const egg = new BABYLON.TransformNode('egg', scene);
    egg.parent = node;
    egg.position.set(x, 1.4, z);
    egg.rotation.y = i * 2.1;
    const [low, top, crack] = [['low', shell], ['top', shell], ['crack', dark]].map(([part, paint]) => mesh(`egg-${part}`, part, paint, egg));
    return Object.assign(egg, { low, top, crack, left: undefined, open: Infinity });
  });
  let first = 0, clock = 0; // (first: where the oldest egg lies)
  const at = i => eggs[(first + i) % eggs.length];
  const pose = egg => {
    const stage = stageOf(egg.left), opened = egg.open < SHELL_MS, k = Math.min(1, egg.open / OPEN_MS);
    egg.setEnabled(!!stage || opened);
    egg.crack.setEnabled(stage === 'cracks');
    // (rocking: a burst now and then, and all the time once it cracks)
    const busy = stage === 'cracks' || (stage === 'rocks' && egg.left % 1500 < 600), lift = stage === 'cracks' ? Math.max(0, 1 - egg.left / 700) : 0;
    egg.rotation.z = busy ? Math.sin(clock * 0.03) * (stage === 'cracks' ? 0.2 : 0.13) : 0;
    egg.top.position.set(stage ? 0 : 3 * k, stage ? lift * 1.2 : 9 * k * (1 - k) + 7 * k, 0); // (it lies upside down in the straw)
    egg.top.rotation.z = stage ? 0 : -2.6 * k;
    egg.scaling.setAll(opened && !stage ? Math.min(1, (SHELL_MS - egg.open) / 400) : 1);
  };
  return Object.assign(node, {
    setEggs(list) {
      eggs.forEach((_, i) => { at(i).left = list[i]; if (list[i] !== undefined) at(i).open = Infinity; });
      eggs.forEach(pose);
    },
    hatch() {
      const egg = at(0);
      Object.assign(egg, { left: undefined, open: 0 });
      first = (first + 1) % eggs.length;
      pose(egg);
      return { x: egg.position.x, z: egg.position.z };
    },
    stage: i => stageOf(at(i).left),
    update(dtMs) {
      clock += dtMs;
      for (const egg of eggs) {
        if (egg.left === undefined && egg.open >= SHELL_MS) continue;
        egg.open += dtMs;
        pose(egg);
      }
    },
  });
}
