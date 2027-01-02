// What stands between two points: the triangles of the meshes there, asked without the engine's own picking, which tries every triangle of a
// whole ship. trianglesOf(positions, indices) sorts a shape's triangles into columns over its floor once, and hits(a, b) then only tries those on the
// way from a to b (how far along the first one is, 0 to 1, or null). createHiders(scene) gives { look(from, to, leaves(node), wide) (finds the meshes near that
// way: not see-through, not small, not a person; leaves: those that do not count), between(from, to) (the first one's share of the way, or null),
// meshes }. Points are { x, y, z } in the scene's units.
import { HEIGHT } from './person.js';

const M = HEIGHT / 1.65, SMALL = 0.5 * M, WIDE = 3 * M, EACH = 6, MOST = 250000; // (EACH: triangles in a column, about; MOST: a shape with more is left out)

// Where the way from p along d meets a triangle (its first corner and its two edges), 0 to 1, or null.
function meets(t, o, p, d) {
  const ax = t[o], ay = t[o + 1], az = t[o + 2], ux = t[o + 3], uy = t[o + 4], uz = t[o + 5], vx = t[o + 6], vy = t[o + 7], vz = t[o + 8];
  const hx = d.y * vz - d.z * vy, hy = d.z * vx - d.x * vz, hz = d.x * vy - d.y * vx, det = ux * hx + uy * hy + uz * hz;
  if (Math.abs(det) < 1e-12) return null;
  const sx = p.x - ax, sy = p.y - ay, sz = p.z - az, u = (sx * hx + sy * hy + sz * hz) / det;
  if (u < 0 || u > 1) return null;
  const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d.x * qx + d.y * qy + d.z * qz) / det;
  if (v < 0 || u + v > 1) return null;
  const far = (vx * qx + vy * qy + vz * qz) / det;
  return far >= 0 && far <= 1 ? far : null;
}

export function trianglesOf(positions, indices) {
  const n = Math.floor(indices.length / 3), t = new Float32Array(n * 9), lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const [a, b, c] = [indices[i * 3] * 3, indices[i * 3 + 1] * 3, indices[i * 3 + 2] * 3];
    for (let k = 0; k < 3; k++) {
      t[i * 9 + k] = positions[a + k];
      t[i * 9 + 3 + k] = positions[b + k] - positions[a + k];
      t[i * 9 + 6 + k] = positions[c + k] - positions[a + k];
    }
    for (const at of [a, b, c]) {
      lo[0] = Math.min(lo[0], positions[at]); hi[0] = Math.max(hi[0], positions[at]);
      lo[1] = Math.min(lo[1], positions[at + 2]); hi[1] = Math.max(hi[1], positions[at + 2]);
    }
  }
  const side = Math.max(1, Math.min(128, Math.ceil(Math.sqrt(n / EACH)))), wx = (hi[0] - lo[0]) / side || 1, wz = (hi[1] - lo[1]) / side || 1;
  const columns = Array.from({ length: side * side }, () => []), cell = (v, from, w) => Math.max(0, Math.min(side - 1, Math.floor((v - from) / w)));
  for (let i = 0; i < n; i++) {
    const o = i * 9, x = t[o], z = t[o + 2], xs = [x, x + t[o + 3], x + t[o + 6]], zs = [z, z + t[o + 5], z + t[o + 8]];
    const i0 = cell(Math.min(...xs), lo[0], wx), i1 = cell(Math.max(...xs), lo[0], wx), j0 = cell(Math.min(...zs), lo[1], wz);
    const j1 = cell(Math.max(...zs), lo[1], wz);
    for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) columns[a * side + b].push(o);
  }
  // (the part of the way over the shape's floor, cut where it goes from one column into the next)
  return { hits(p, q) {
    const d = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z };
    let from = 0, to = 1;
    for (const [s, v, a, b] of [[p.x, d.x, lo[0], hi[0]], [p.z, d.z, lo[1], hi[1]]]) {
      if (Math.abs(v) < 1e-9) { if (s < a || s > b) return null; continue; }
      const [e, f] = [(a - s) / v, (b - s) / v];
      [from, to] = [Math.max(from, Math.min(e, f)), Math.min(to, Math.max(e, f))];
    }
    if (from > to) return null;
    const steps = Math.max(1, Math.ceil((to - from) * 2 * Math.max(Math.abs(d.x) / wx, Math.abs(d.z) / wz)));
    let best = null, last = -1;
    for (let k = 0; k <= steps; k++) {
      const far = from + (to - from) * k / steps;
      if (best !== null && best < far - (to - from) * 2 / steps) break;
      const at = cell(p.x + d.x * far, lo[0], wx) * side + cell(p.z + d.z * far, lo[1], wz);
      if (at === last) continue;
      last = at;
      for (const o of columns[at]) { const hit = meets(t, o, p, d); if (hit !== null && (best === null || hit < best)) best = hit; }
    }
    return best;
  } };
}

// How near the way from a to b comes to c.
function apart(a, b, c) {
  const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, k = ((c.x - a.x) * x + (c.y - a.y) * y + (c.z - a.z) * z) / (x * x + y * y + z * z || 1);
  const t = Math.max(0, Math.min(1, k));
  return Math.hypot(a.x + x * t - c.x, a.y + y * t - c.y, a.z + z * t - c.z);
}

const through = ({ x, y, z }, m) => BABYLON.Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, m, new BABYLON.Vector3(0, 0, 0));
const shapes = new WeakMap(); // (a shape's columns, by its geometry: copies of it share them)
function shapeOf(mesh) {
  const own = mesh.geometry;
  if (!shapes.has(own)) {
    const places = mesh.getVerticesData('position'), corners = mesh.getIndices();
    shapes.set(own, places && corners?.length && corners.length / 3 < MOST ? trianglesOf(places, corners) : null);
  }
  return shapes.get(own);
}

export function createHiders(scene) {
  let near = []; // ([{ mesh, shape, into: [the way into its own frame, one for each copy] }])
  // (not glass or light, but a screen's picture, which is clear only in places)
  const clear = paint => paint.needAlphaBlending() && !(paint.opacityTexture && paint.alpha > 0.99);
  const solid = mesh => mesh.geometry && mesh.isEnabled() && mesh.isVisible && mesh.visibility > 0.99 && !mesh.skeleton && mesh.material
    && mesh.material.getClassName() !== 'ShaderMaterial' && !clear(mesh.material);
  const copies = mesh => (mesh.thinInstanceCount ? mesh.thinInstanceGetWorldMatrices().map(m => m.multiply(mesh.getWorldMatrix())) : [mesh.getWorldMatrix()]);
  return {
    get meshes() { return near.map(n => n.mesh); },
    look(from, to, leaves = () => false, wide = WIDE) {
      near = [];
      for (const mesh of scene.meshes) {
        if (!solid(mesh) || leaves(mesh)) continue;
        const { boundingSphere: all } = mesh.getBoundingInfo();
        if (!mesh.thinInstanceCount && (all.radiusWorld < SMALL || apart(from, to, all.centerWorld) > all.radiusWorld + wide)) continue;
        const ball = mesh.getRawBoundingInfo?.().boundingSphere ?? all, into = copies(mesh).filter(m => {
          if (!mesh.thinInstanceCount) return true;
          const size = Math.hypot(m.m[0], m.m[1], m.m[2]) * ball.radius;
          return size > 0 && apart(from, to, through(ball.center, m)) < size + wide;
        }).map(m => BABYLON.Matrix.Invert(m));
        const shape = into.length ? shapeOf(mesh) : null;
        if (shape) near.push({ mesh, shape, into });
      }
    },
    between(from, to) {
      let best = null;
      for (const { shape, into } of near) for (const m of into) {
        const a = through(from, m), b = through(to, m), hit = shape.hits(a, b);
        if (hit !== null && (best === null || hit < best)) best = hit;
      }
      return best;
    },
  };
}
