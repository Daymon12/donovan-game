// The land on the projector (S527): always one to one with him, at life size (S590: no scaling it; a pinch on it is the view's), and a
// drag slides it about. It never leaves the square: what is past the edge is not drawn, and the cut sides are closed with earth up to
// the ground there. The square is any size (S528): the root is the middle of its back edge, and the land reaches from there away from
// the ship. createLand(scene, root, header, table, locked(), toWorld) (toWorld: a spot in metres as the scene has it, S592) gives
// { add(part), handle(gesture) (true when it was the land's), open(half, deep), node, sides, half, life, update(dtMs), and for the
// hologram middle(), slide(dx, dz), groundAt(x, z) }.
import { createPainter } from '../../kit/packed.js';
import { plain } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Nothing is drawn past the square's four edges, or under the grid (the planes are the scene's: toWorld). (Nothing to do where there
// is no card, as in the tests.)
function keepInside(materials, { x, y, z }, { w, d }, toWorld) {
  if (!BABYLON.Plane) return;
  const lo = toWorld({ x: x - w, y, z: z - d }), hi = toWorld({ x: x + w, y, z });
  const planes = [[1, 0, 0, -hi.x], [-1, 0, 0, lo.x], [0, 0, 1, -hi.z], [0, 0, -1, lo.z], [0, -1, 0, lo.y]].map(p => new BABYLON.Plane(...p));
  for (const m of materials) ['clipPlane', 'clipPlane2', 'clipPlane3', 'clipPlane4', 'clipPlane5'].forEach((name, i) => { m[name] = planes[i]; });
}

// How high the low ground is at a spot of the land (its own metres, at size 1), or -1 under the mountains and past it.
function groundHeight({ cols, step, unit, heights }, [w, d], x, z) {
  if (Math.abs(x) > w + 1e-6 || z > 1e-6 || z < -d * 2 - 1e-6) return -1; // (past the land)
  const rows = heights.length / cols, i = within((x + w) / step, 0, cols - 1.001), j = within((z + d * 2) / step, 0, rows - 1.001);
  const a = Math.floor(i), b = Math.floor(j), fx = i - a, fz = j - b, at = (p, q) => heights[q * cols + p];
  const four = [at(a, b), at(a + 1, b), at(a, b + 1), at(a + 1, b + 1)];
  if (four.some(h => h < 0)) return -1;
  return ((four[0] * (1 - fx) + four[1] * fx) * (1 - fz) + (four[2] * (1 - fx) + four[3] * fx) * fz) * unit;
}

export function createLand(scene, root, { half, life, ground }, table, locked = () => false, toWorld = p => p) {
  const T = TUNING.land, [w, d] = half, square = { w: 1, d: 1 }, // (square: half its width, and its depth)
    painter = createPainter(scene), node = new BABYLON.TransformNode('land', scene);
  const now = { k: life, x: 0, z: 0 }, want = { ...now };
  const low = ground.heights.reduce((least, h) => (h < 0 ? least : Math.min(least, h)), Infinity) * ground.unit;
  node.parent = root;
  const touch = BABYLON.MeshBuilder.CreateBox('land-touch', { width: 1, height: 0.16, depth: 1 }, scene);
  touch.parent = root;
  touch.visibility = 0;
  const sides = new BABYLON.Mesh('land-sides', scene);
  sides.parent = root;
  sides.isPickable = false;
  sides.material = plain(scene, T.earth, { shine: 0 });
  sides.material.backFaceCulling = false;
  const lit = painter.paint('lit'), glass = painter.paint('glass');
  lit.backFaceCulling = false; // (a tree cut by the edge shows its inside, not a hole)

  // The land grows from its lowest ground, so it lies just over the grid at every size.
  const lift = () => low * (1 - now.k);
  const close = () => {
    const positions = [], indices = [], n = [Math.ceil(square.w * 2 / T.every), Math.ceil(square.d / T.every)];
    const top = (x, z) => {
      const h = groundHeight(ground, half, (x - now.x) / now.k, (z - now.z) / now.k);
      return h < 0 ? -1 : Math.max(0, lift() + h * now.k);
    };
    for (const [count, spot] of [[n[0], t => [(t * 2 - 1) * square.w, -square.d]], [n[0], t => [(t * 2 - 1) * square.w, 0]],
      [n[1], t => [-square.w, -t * square.d]], [n[1], t => [square.w, -t * square.d]]]) {
      for (let i = 0; i < count; i++) {
        const [[ax, az], [bx, bz]] = [i, i + 1].map(q => spot(q / count)), a = top(ax, az), b = top(bx, bz), v = positions.length / 3;
        if (a < 0 || b < 0) continue;
        positions.push(ax, 0, az, bx, 0, bz, bx, b, bz, ax, a, az);
        indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
      }
    }
    sides.setEnabled(indices.length > 0);
    if (indices.length) Object.assign(new BABYLON.VertexData(), { positions, indices }).applyToMesh(sides, true);
  };
  const put = () => {
    node.scaling.setAll(now.k);
    node.position.set(now.x, lift(), now.z);
    glass.alpha = now.k ** -T.faint;
    close();
  };

  const keepOver = () => { // (it covers its square, as far as there is land: else it stands in its middle, at the back)
    const over = Math.max(0, w * want.k - square.w), past = Math.max(0, d * 2 * want.k - square.d);
    want.x = within(want.x, -over, over);
    want.z = within(want.z, 0, past);
  };
  const onLand = ({ x, y }) => { const hit = scene.pick(x, y); return !!hit?.hit && hit.pickedMesh === touch; };
  const spotAt = gesture => {
    const at = table.at(gesture);
    return at && { x: at.x - root.position.x, z: at.z - root.position.z };
  };
  const free = () => w * want.k > square.w + 0.05 || d * 2 * want.k > square.d + 0.05; // (is there more land than the square shows?)
  let held = null; // (the spot of the land under the dragging finger)
  return {
    node, sides, half, life,
    add: part => painter.mesh(part, node),
    // For the hologram (S545): the middle of the square (in the scene); how big it is to be; sliding it, as far as there is land
    // (gives how far it went); and how high the ground is at a spot of the scene (null past it, or under the mountains).
    middle: () => ({ x: root.position.x, y: root.position.y, z: root.position.z - square.d / 2 }),
    slide(dx, dz) {
      const was = { x: want.x, z: want.z };
      want.x += dx;
      want.z += dz;
      keepOver();
      const moved = { x: want.x - was.x, z: want.z - was.z };
      now.x += moved.x;
      now.z += moved.z;
      put();
      return moved;
    },
    groundAt(x, z) {
      const h = groundHeight(ground, half, (x - root.position.x - now.x) / now.k, (z - root.position.z - now.z) / now.k);
      return h < 0 ? null : root.position.y + Math.max(0, lift() + h * now.k);
    },
    // How big the square is now: half its width, and how deep.
    open(wide, deep) {
      Object.assign(square, { w: wide, d: deep });
      touch.scaling.set(wide * 2, 1, deep);
      touch.position.set(0, 0.08, -deep / 2);
      keepInside([lit, glass], root.position, square, toWorld);
      keepOver();
      put();
    },
    handle(gesture) {
      if (locked()) return false; // (the board is locked: it stays as it is, S544)
      if (gesture.type === 'pinch') return false; // (the view's: the land is always life size, S590)
      if (gesture.type === 'dragStart') {
        const at = free() && onLand(gesture) ? spotAt(gesture) : null;
        held = at && { x: (at.x - want.x) / want.k, z: (at.z - want.z) / want.k };
        return !!held;
      }
      if (!held || !gesture.type.startsWith('drag')) return false;
      const at = gesture.type === 'drag' && spotAt(gesture);
      if (at) {
        want.x = at.x - held.x * want.k;
        want.z = at.z - held.z * want.k;
        keepOver();
      }
      if (gesture.type === 'dragEnd') held = null;
      return true;
    },
    update(dtMs) {
      const far = Math.abs(want.k - now.k) + Math.abs(want.x - now.x) + Math.abs(want.z - now.z);
      if (far === 0) return;
      const step = far < 1e-4 ? 1 : Math.min(1, T.ease * dtMs);
      for (const way of ['k', 'x', 'z']) now[way] += (want[way] - now[way]) * step;
      put();
    },
  };
}
