// Fence sections and gates on a landing site (S229, S244, S245, S260, S261), each on an edge between two colours of dug ground (ground.js
// says where): a fence a log, a metal fence 5 rocks (S407), a gate 2 logs, never touching another gate; a double gate is two squares
// wide. They stand there and he walks round them; a gate swings open as he walks up to it and shuts behind him (only for people:
// chickens that open gates come later, S263). Where they stand is the place's own (core/storage.js). Nothing on a place lays them
// now: building is the board's (S617), which will ask lay(). makeFence(scene, { metal, kind, len }) is the model; createFences(scene,
// s, game) draws the place's fences.
import { modelRoot, place } from '../paint.js';
import { buildFence, fencesOf, GATES, takeFence } from '../../core/storage.js';
import { TUNING } from './tuning.js';

const T = TUNING.fence;
const NEAR = 0.2; // (of a square: as the next edge on, where a square at a board's rim is a little narrower)
export const FENCES = ['fence', 'metal-fence', ...GATES]; // (what can be laid, S260, S407)

// A fence's posts and rails, or a gate: posts at its ends and a leaf (two for a double gate) hinged on them that swings open.
export function makeFence(scene, { metal: asked = false, kind: chosen = 'fence', len = T.w } = {}) {
  const metal = asked || chosen === 'metal-fence', kind = chosen === 'metal-fence' ? 'fence' : chosen; // (a metal fence is a fence of metal)
  const node = modelRoot('fence', scene), M = BABYLON.MeshBuilder;
  const look = metal ? node.material('#aab1bb', { shine: 0.6 }) : node.material('#a8743a');
  const box = (name, w, h, d, x, y, parent = node) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), look, parent, x, y, 0);
  const post = metal ? 3 : 5;
  for (const x of [-len / 2 + 2, len / 2 - 2]) box('fence-post', post, T.h, post, x, T.h / 2);
  node.leaves = [];
  if (kind === 'fence') for (const y of [T.h * 0.4, T.h * 0.8]) box('fence-rail', len, metal ? 2 : 4, metal ? 2 : 3, 0, y);
  else {
    const n = kind === 'double-gate' ? 2 : 1, w = (len - 2 * post) / n;
    for (let k = 0; k < n; k++) {
      const side = k ? 1 : -1, leaf = modelRoot('gate-leaf', scene); // (hinged on its post: at the left end, or the right for the second)
      leaf.parent = node;
      leaf.position.set(side * (len / 2 - post), 0, 0);
      leaf.hinge = side;
      for (const y of [T.h * 0.35, T.h * 0.75]) box('gate-rail', w, 4, 3, -side * w / 2, y, leaf);
      box('gate-brace', 3, T.h * 0.7, 3, -side * (w - 3), T.h * 0.55, leaf);
      node.leaves.push(leaf);
    }
  }
  Object.assign(node, { kind: 'fence', gate: kind !== 'fence' });
  return node;
}

export function createFences(scene, s, game) {
  const { station } = s, list = () => fencesOf(station), S = () => s.ground?.size ?? T.w;
  let shown = [], solids = 0, refused = null;
  const near = f => Math.hypot(s.player.position.x - f.x, s.player.position.z - f.z) < T.open; // (a gate opens for him, S260)
  // How high one stands: on the higher ground of its two sides.
  const heightOn = ({ x, z, turn = 0 }) => {
    const dx = Math.sin(turn), dz = Math.cos(turn), at = s.ground?.heightAt ?? s.heightAt;
    return at ? Math.max(at(x + dx, z + dz), at(x - dx, z - dz)) : 0;
  };
  const refresh = () => {
    shown.forEach(n => n.dispose());
    shown = list().map(fence => {
      const node = makeFence(scene, { metal: !!fence.metal, kind: fence.kind, len: fence.len ?? T.w });
      node.parent = s.root ?? null;
      node.position.set(fence.x, 0, fence.z);
      node.rotation.y = fence.turn ?? 0;
      node.stands = () => heightOn(fence);
      return node;
    });
    for (; solids < list().length; solids++) { // (each is solid; he walks round it, or through a gate as it opens)
      const i = solids, f = () => list()[i];
      s.blockers.add({ get x() { return f()?.x ?? 0; }, get z() { return f()?.z ?? 0; }, get r() { return T.solid * ((f()?.len ?? T.w) / T.w); },
        h: () => T.h + (f() && s.ground ? heightOn(f()) : 0), open: () => !!f() && GATES.includes(f().kind) && near(f()) });
    }
  };
  // The edges a fence covers: one for a fence or gate, two side by side for a double gate.
  const covers = ({ x, z, turn = 0, len = T.w }) => {
    if (len <= S() * 1.5) return [{ x, z }];
    const dx = Math.cos(turn) * S() / 2, dz = -Math.sin(turn) * S() / 2;
    return [{ x: x + dx, z: z + dz }, { x: x - dx, z: z - dz }];
  };
  const taken = at => list().some(f => covers(f).some(a => covers(at).some(b => Math.hypot(a.x - b.x, a.z - b.z) < 1)));
  const off = (e, point) => { // (how far point is from an edge's line, not from its middle)
    const c = Math.cos(e.turn), t = Math.sin(e.turn), x = point.x - e.x, z = point.z - e.z;
    return Math.hypot(Math.max(0, Math.abs(x * c - z * t) - S() / 2), x * t + z * c);
  };
  // The edge nearest point, up to a square away, whichever side of whichever square it is, or null; free: only one with no fence on it.
  const nearest = (point, free = false) => {
    const size = S(), steps = [0, 0.45, -0.45, 0.9, -0.9], found = new Map();
    for (const u of steps) for (const v of steps) {
      const e = s.ground?.edgeNear({ x: point.x + u * size, z: point.z + v * size });
      if (e && !(free && taken({ ...e, len: size }))) found.set(`${e.x},${e.z}`, e);
    }
    const [best] = [...found.values()].sort((a, b) => off(a, point) - off(b, point));
    return best && off(best, point) <= size ? best : null;
  };
  // The edge that goes on from this one, straight or round a corner, nearer to point than it: null when none is, or point is far off.
  const next = (edge, point) => {
    const half = S() / 2, dx = Math.cos(edge.turn) * half, dz = -Math.sin(edge.turn) * half, on = [];
    if (off(edge, point) > T.follow * S()) return null;
    for (const k of [1, -1]) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const at = { x: edge.x + k * dx + u * half, z: edge.z + k * dz + v * half }, e = s.ground.edgeNear(at);
      if (e && Math.hypot(e.x - at.x, e.z - at.z) < S() * NEAR) on.push(e);
    }
    const [best] = on.sort((a, b) => off(a, point) - off(b, point));
    return best && off(best, point) < off(edge, point) - 0.01 ? best : null;
  };
  // The free edge next to this one on the same line, that way (k 1 or -1), or null.
  const along = (edge, k) => {
    const x = edge.x + k * Math.cos(edge.turn) * S(), z = edge.z - k * Math.sin(edge.turn) * S(), e = s.ground.edgeNear({ x, z });
    return e && e.turn === edge.turn && Math.hypot(e.x - x, e.z - z) < S() * NEAR && !taken({ ...e, len: S() }) ? e : null;
  };
  // Where a fence of kind goes for point: on the colour edge there; a double gate on it and the next edge along the same line.
  const spot = (point, kind, edge = s.ground?.edgeNear(point)) => {
    if (!edge) return null;
    const at = { x: edge.x, z: edge.z, turn: edge.turn, kind, len: S(), ...(S() === T.w ? {} : { short: true }) };
    if (kind !== 'double-gate') return at;
    const beside = [1, -1].map(k => along(edge, k)).find(Boolean);
    return beside ? { ...at, x: (edge.x + beside.x) / 2, z: (edge.z + beside.z) / 2, len: 2 * S() } : null;
  };
  // The gate that fills the hole at point: a double one where just two free edges lie side by side, else a single one; null: no hole.
  const gateAt = point => {
    const edge = nearest(point, true);
    if (!edge) return null;
    const run = 1 + [1, -1].reduce((n, k) => {
      const one = along(edge, k);
      return n + (one ? 1 + (along(one, k) ? 1 : 0) : 0);
    }, 0);
    return spot(point, run === 2 ? 'double-gate' : 'gate', edge);
  };
  // The fence or gate standing at point, no farther off than T.touch squares, or null.
  const standing = point => {
    const far = f => Math.min(...covers(f).map(c => off({ ...c, turn: f.turn ?? 0 }, point)));
    const [best] = [...list()].sort((a, b) => far(a) - far(b));
    return best && far(best) <= T.touch * S() ? best : null;
  };
  // Builds what stands at at; one he cannot pay for, or a gate touching a gate, shakes what lays it, once for each place.
  const put = (at, held) => {
    if (!buildFence(game.save, station, at)) {
      const key = `${at.x},${at.z}`;
      if (refused !== key) s.feel.shake(held);
      refused = key;
      return false;
    }
    refresh();
    game.keep();
    return true;
  };
  refresh();
  return {
    refresh,
    nodes: () => shown,
    nearest, next, heightOn, gateAt, standing, put,
    // Where one of kind would go for point, on the nearest free edge, or null.
    goes(point, kind) { const edge = nearest(point, true); return edge && spot(point, kind, edge); },
    again() { refused = null; }, // (pressed anew: one he cannot pay for shakes again)
    freeAt: edge => !taken({ ...edge, len: S() }), // (does no fence stand on that edge?)
    // Lays one of kind at point: it goes on the colour edge there, if nothing stands on it (put, above).
    lay(point, held, kind = 'fence') {
      const at = spot(point, kind);
      return !!at && !taken(at) && put(at, held);
    },
    // Takes that fence or gate down; what it cost comes back.
    take(fence) {
      if (!takeFence(game.save, station, list().indexOf(fence))) return false;
      refresh();
      game.keep();
      return true;
    },
    // Each frame: a gate's leaves swing toward open while he is near it, and shut again behind him.
    update(dtMs = 16) {
      shown.forEach((node, i) => {
        const f = list()[i], want = f && GATES.includes(f.kind) && near(f) ? T.swing : 0;
        for (const leaf of node.leaves) leaf.rotation.y += (leaf.hinge * want - leaf.rotation.y) * Math.min(1, dtMs * T.ease);
      });
    },
  };
}
