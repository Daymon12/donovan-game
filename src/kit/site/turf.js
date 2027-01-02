// The land a capsule's board may have (S707): grass over the whole board, in layers he can dig down through a square at a time: grass,
// dark brown dirt, then tan. What was dug is the capsule's own (core/ground.js landOf: station.land while it is open). It has the same
// face as a map's ground (terrain-ground.js), so digging, fences and buildings ask it the same way. createTurf(scene, s, { origin, size,
// y, squares() }) (origin: the middle of its back edge; size: a square; y: the board's floor; squares(): { across, deep } now) gives
// { ground (that face, or null with no land), top(x, z) (how high it is there, or null off it), refresh(), grow(k) (0 sunk to 1 out) }.
// grid: a place whose land is not one even board gives its own squares: { square(x, z), middle(i, j), box(i, j), on(i, j),
// still() (where no wind blows, if any: [{ x0, x1, z0, z1 }]) }.
import { plain } from '../paint.js';
import { landOf, layerAt, digLand, paintLand, shovelTip, LAYERS } from '../../core/ground.js';
import { edgeOf } from './ground.js';
import { TUNING } from './tuning.js';

const L = TUNING.ground.layers, T = TUNING.turf;
const TOP = { tan: T.base + L.tan, brown: T.base + L.brown, green: T.base + L.green }; // (each layer's height over the board)
const BANDS = [['tan', 0, TOP.tan], ['brown', TOP.tan, TOP.brown], ['green', TOP.brown, TOP.green]];
const rgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255);
const PAINT = Object.fromEntries(Object.entries(T.paint).map(([name, hex]) => [name, rgb(hex)]));
const hash = (i, j, n = 0) => {
  const s = Math.sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
// Organic per-square colour tint; on zombie-infested boards ('desolate'), brown earth becomes parched post-apocalyptic ash-umber.
const tileRgb = (layer, i, j, desolate = false) => {
  const base = PAINT[layer], n = hash(i, j, 1) - 0.5, chk = (i + j) % 2 ? 1 : 0.985;
  if (layer === 'green') {
    if (desolate) return [base[0] * (0.9 + n * 0.1) * chk, base[1] * (0.86 + n * 0.09) * chk, base[2] * (0.78 - n * 0.08) * chk];
    return [base[0] * (1 + n * 0.08) * chk, base[1] * (1 + n * 0.07) * chk, base[2] * (1 - n * 0.08) * chk];
  }
  if (layer === 'brown') {
    if (desolate) {
      const ash = 0.25 + n * 0.07, scorch = hash(i, j, 9) > 0.72 ? 0.78 : 1;
      return [ash * 1.06 * scorch * chk, ash * 0.93 * scorch * chk, ash * 0.85 * scorch * chk];
    }
    return [base[0] * (1 + n * 0.16) * chk, base[1] * (1 + n * 0.14) * chk, base[2] * (1 + n * 0.12) * chk];
  }
  return base.map(v => v * (1 + n * 0.06) * chk);
};

// Painterly brushstrokes + fine parched-earth cracks (multiplied with vertex colours) for lush grass & desolate wasteland dirt.
function makeTurfGrain(scene) {
  if (!BABYLON.DynamicTexture || typeof document === 'undefined') return null;
  const tex = new BABYLON.DynamicTexture('turf-grain', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext?.();
  if (!ctx) return null;
  ctx.fillStyle = '#ececec';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = hash(i, 3, 1) * 256, y = hash(i, 7, 2) * 256, v = Math.floor(206 + hash(i, 11, 3) * 48);
    ctx.fillStyle = `rgba(${v},${v},${v},0.48)`;
    ctx.beginPath();
    ctx.ellipse(x, y, 5 + hash(i, 13, 4) * 11, 2.5 + hash(i, 17, 5) * 5, hash(i, 19, 6) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(120,115,112,0.34)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 42; i++) {
    let x = hash(i, 23, 7) * 256, y = hash(i, 29, 8) * 256, a = hash(i, 31, 9) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) { a += (hash(i, s + 40, 1) - 0.5) * 1.3; x += Math.cos(a) * 12; y += Math.sin(a) * 12; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  tex.wrapU = tex.wrapV = BABYLON.Texture?.WRAP_ADDRESSMODE ?? 1;
  tex.update();
  return tex;
}

// Lightweight 256x256 procedural bump texture so directional sunlight catches mud & grass micro-relief on phones.
function makeTurfBump(scene) {
  if (!BABYLON.DynamicTexture || typeof document === 'undefined') return null;
  const tex = new BABYLON.DynamicTexture('turf-bump', { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext?.();
  if (!ctx) return null;
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = hash(i, 5, 1) * 256, y = hash(i, 9, 2) * 256;
    const nx = Math.floor(104 + hash(i, 13, 3) * 48), ny = Math.floor(104 + hash(i, 17, 4) * 48);
    ctx.fillStyle = `rgb(${nx},${ny},242)`;
    ctx.beginPath();
    ctx.arc(x, y, 2 + hash(i, 21, 5) * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.wrapU = tex.wrapV = BABYLON.Texture?.WRAP_ADDRESSMODE ?? 1;
  tex.level = 0.45;
  tex.update();
  return tex;
}

const GRASS_VS = `precision highp float;
attribute vec3 position; attribute vec4 color; attribute vec2 uv;
uniform mat4 world; uniform mat4 worldViewProjection; uniform float uTime; uniform vec4 uStill[4];
varying vec4 vCol; varying float vGust;
void main() {
  vec3 pos = position;
  float tip = uv.y, t = uTime;
  for (int i = 0; i < 4; i++) if (pos.x > uStill[i].x && pos.x < uStill[i].y && pos.z > uStill[i].z && pos.z < uStill[i].w) t = 0.0;
  float wave = sin(t * 1.9 + pos.x * 0.022 + pos.z * 0.017) * 0.65 + sin(t * 3.1 + pos.x * 0.05 - pos.z * 0.03) * 0.35;
  pos.x += wave * tip * 3.4;
  pos.z += wave * tip * 2.1;
  vGust = max(0.0, wave) * tip;
  vCol = color;
  gl_Position = worldViewProjection * vec4(pos, 1.0);
}`;
const GRASS_FS = `precision highp float;
varying vec4 vCol; varying float vGust;
void main() {
  vec3 col = vCol.rgb + vec3(0.06, 0.09, 0.02) * vGust;
  gl_FragColor = vec4(col, 1.0);
}`;

// Mobile-fast 1-draw-call BOTW wind-wave grass material (falls back to plain in headless tests).
function makeGrassMat(scene, still = () => []) {
  if (!BABYLON.ShaderMaterial || typeof document === 'undefined') {
    const m = plain(scene, '#ffffff', { shine: 0 });
    m.backFaceCulling = false;
    return m;
  }
  const mat = new BABYLON.ShaderMaterial('turf-wind-grass', scene, { vertexSource: GRASS_VS, fragmentSource: GRASS_FS },
    { attributes: ['position', 'color', 'uv'], uniforms: ['world', 'worldViewProjection', 'uTime', 'uStill'] });
  mat.backFaceCulling = false;
  const start = performance.now();
  // (still: up to four places, { x0, x1, z0, z1 } each, where no wind blows)
  mat.onBindObservable?.add(() => {
    const boxes = still();
    mat.setFloat('uTime', (performance.now() - start) * 0.001);
    mat.setArray4('uStill', [0, 1, 2, 3].flatMap(n => { const b = boxes[n]; return b ? [b.x0, b.x1, b.z0, b.z1] : [0, 0, 0, 0]; }));
  });
  return mat;
}
const isSoil = l => l === 'green' || l === 'brown';
// Averages the 4 squares meeting at corner (ci, cj) for smooth organic grass-to-mud transitions (zero Minecraft 90-deg stairs).
function cornerAt(ci, cj, at, desolate) {
  let h = 0, r = 0, g = 0, b = 0, n = 0;
  for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
    const l = at(ci + di, cj + dj);
    if (!isSoil(l)) continue;
    const c = tileRgb(l, ci + di, cj + dj, desolate);
    h += TOP[l]; r += c[0]; g += c[1]; b += c[2]; n++;
  }
  return n ? { h: h / n, c: [r / n, g / n, b / n] } : null;
}

// Smooth organic terrain mesh: green<->brown blends across curved 4-tri tiles; crisp walls remain on board/tan edges.
export function turfArrays({ across, deep }, at, box, desolate = false) {
  const positions = [], colors = [], uvs = [], high = (i, j) => TOP[at(i, j)] ?? 0;
  const pushV = (p, c, k = 1) => { positions.push(...p); uvs.push(p[0] / 120, p[2] / 120); colors.push(...c.map(v => Math.min(1, v * k)), 1); };
  const quad = (spots, look, k) => { for (const p of [spots[0], spots[2], spots[1], spots[0], spots[3], spots[2]]) pushV(p, look, k); };
  for (let i = -across / 2 - 1; i <= across / 2; i++) {
    for (let j = -1; j <= deep; j++) {
      const layer = at(i, j), h = high(i, j), { x0, x1, z0, z1 } = box(i, j);
      if (isSoil(layer)) {
        const mc = tileRgb(layer, i, j, desolate), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        const cs = [[i, j + 1, x0, z0], [i, j, x0, z1], [i + 1, j, x1, z1], [i + 1, j + 1, x1, z0]]
          .map(([ci, cj, x, z]) => { const v = cornerAt(ci, cj, at, desolate); return { p: [x, v ? v.h : h, z], c: v ? v.c : mc }; });
        const mid = { p: [mx, (h * 2 + cs.reduce((s, v) => s + v.p[1], 0) / 4) / 3, mz], c: mc };
        for (let k = 0; k < 4; k++) { const a = cs[k], b = cs[(k + 1) % 4]; pushV(mid.p, mid.c); pushV(b.p, b.c); pushV(a.p, a.c); }
      } else if (layer) quad([[x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0]], tileRgb(layer, i, j, desolate), 1);
      const sides = [[0, 1, [x1, z0], [x0, z0]], [0, -1, [x0, z1], [x1, z1]], [-1, 0, [x0, z0], [x0, z1]], [1, 0, [x1, z1], [x1, z0]]];
      for (const [di, dj, [ax, az], [bx, bz]] of sides) {
        const nb = at(i + di, j + dj), up = high(i + di, j + dj);
        if (isSoil(layer) && isSoil(nb)) continue; // (blended smoothly across corners instead of a step wall)
        for (const [name, low, top] of BANDS) {
          const from = Math.max(low, h), to = Math.min(top, up);
          if (to > from) quad([[ax, to, az], [bx, to, bz], [bx, from, bz], [ax, from, az]], PAINT[name], di ? 0.75 : 0.85);
        }
      }
    }
  }
  return { positions, colors, uvs };
}

// Breath-of-the-Wild style curved grass ribbons (green) + sparse dead dry wasteland twigs (desolate brown) in 1 draw call.
export function tuftArrays({ across, deep }, at, box, desolate = false) {
  const positions = [], colors = [], normals = [], uvs = [];
  const tri = (a, b, c, ca, cb, cc, wa, wb, wc) => {
    positions.push(...a, ...b, ...c);
    colors.push(...ca, 1, ...cb, 1, ...cc, 1);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(0, wa, 0, wb, 0, wc);
  };
  for (let i = -across / 2; i < across / 2; i++) {
    for (let j = 0; j < deep; j++) {
      const l = at(i, j), dead = desolate && l === 'brown';
      if (l !== 'green' && !dead) continue;
      if (dead && hash(i, j, 15) > 0.36) continue; // (sparse dry wasteland weeds & rubble tufts)
      const wilt = dead || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([di, dj]) => at(i + di, j + dj) === 'brown');
      const { x0, x1, z0, z1 } = box(i, j), w = x1 - x0, d = z1 - z0, ground = tileRgb(l, i, j, desolate);
      const base = dead ? ground : wilt ? [ground[0] * 0.86, ground[1] * 0.78, ground[2] * 0.62] : ground;
      const mid = dead ? [0.34, 0.30, 0.24] : wilt ? [0.56, 0.52, 0.28] : [Math.min(1, ground[0] * 1.09), Math.min(1, ground[1] * 1.08), ground[2] * 0.92];
      const tip = dead ? [0.46, 0.40, 0.31] : wilt ? [0.68, 0.60, 0.32] : [Math.min(1, ground[0] * 1.24), Math.min(1, ground[1] * 1.20), ground[2] * 0.86];
      const g = dead ? TOP.brown - 0.3 : wilt ? TOP.green - 1.2 : TOP.green - 0.3, clumps = dead ? 2 : wilt ? 4 : 6;
      for (let c = 0; c < clumps; c++) {
        const cx = x0 + (0.06 + hash(i, j, c * 3 + 2) * 0.88) * w, cz = z0 + (0.06 + hash(i, j, c * 3 + 3) * 0.88) * d;
        const h = (dead ? 2.6 : wilt ? 3.8 : 6.0) + hash(i, j, c * 3 + 4) * (dead ? 2.4 : wilt ? 2.6 : 4.6), bw = dead ? 1.1 : wilt ? 2.0 : 2.7;
        for (let b = 0; b < (dead ? 3 : 4); b++) {
          const a = (b / (dead ? 3 : 4)) * Math.PI * 2 + hash(i, j, c * 7 + b) * 0.9, sa = Math.sin(a), ca = Math.cos(a);
          const l1 = h * 0.22, l2 = h * 0.65, mx = cx + sa * l1, mz = cz + ca * l1, mw = bw * 0.56;
          const b0 = [cx - ca * bw, g, cz + sa * bw], b1 = [cx + ca * bw, g, cz - sa * bw];
          const m0 = [mx - ca * mw, g + h * 0.55, mz + sa * mw], m1 = [mx + ca * mw, g + h * 0.55, mz - sa * mw];
          const tp = [cx + sa * l2, g + h, cz + ca * l2];
          tri(b0, b1, m1, base, base, mid, 0, 0, 0.45);
          tri(b0, m1, m0, base, mid, mid, 0, 0.45, 0.45);
          tri(m0, m1, tp, mid, mid, tip, 0.45, 0.45, 1);
        }
      }
    }
  }
  return { positions, colors, normals, uvs };
}

export function createTurf(scene, s, { origin, size, y, squares, parent = null, grid: own = null }) {
  const { save, station } = s, node = new BABYLON.TransformNode('turf', scene), mesh = new BABYLON.Mesh('turf-ground', scene);
  const tufts = new BABYLON.Mesh('turf-tufts', scene);
  node.parent = parent;
  const look = plain(scene, '#ffffff', { shine: 0 }), tuftMat = makeGrassMat(scene, own?.still);
  const grain = makeTurfGrain(scene), bump = makeTurfBump(scene);
  if (grain) look.diffuseTexture = grain;
  if (bump) look.bumpTexture = bump;
  Object.assign(mesh, { material: look, parent: node, isGround: true }); // (a tap on it walks him there)
  Object.assign(tufts, { material: tuftMat, parent: node, isPickable: false });
  node.position.y = y;
  node.setEnabled(false);
  let drawn = false;
  const square = own?.square ?? ((x, z) => ({ i: Math.floor((x - origin.x) / size), j: Math.floor((origin.z - z) / size) }));
  const middle = own?.middle ?? ((i, j) => ({ x: origin.x + (i + 0.5) * size, z: origin.z - (j + 0.5) * size }));
  const on = own?.on ?? ((i, j) => { const { across, deep } = squares(); return i >= -across / 2 && i < across / 2 && j >= 0 && j < deep; });
  const layer = (i, j) => (landOf(station) && on(i, j) ? layerAt(station, `${i},${j}`) : null);
  const colourAt = ({ x, z }) => { const q = square(x, z); return layer(q.i, q.j); };
  const top = (x, z) => { const at = colourAt({ x, z }); return at ? y + TOP[at] : null; };
  const box = own?.box ?? ((i, j) => { const m = middle(i, j), h = size / 2; return { x0: m.x - h, x1: m.x + h, z0: m.z - h, z1: m.z + h }; });
  const api = {
    node, top, size, squareOf: ({ x, z }) => square(x, z), middle, canDig: on,
    refresh() {
      drawn = !!landOf(station);
      if (!drawn) return;
      const apply = (target, { positions, colors, uvs, normals: preset }) => {
        target.setEnabled(positions.length > 0); // (an empty one would go on showing what it had)
        if (!positions.length) return;
        const indices = positions.filter((_, n) => n % 3 === 0).map((_, n) => n), normals = preset ?? [];
        if (!preset) BABYLON.VertexData.ComputeNormals?.(positions, indices, normals);
        Object.assign(new BABYLON.VertexData(), { positions, colors, ...(uvs ? { uvs } : {}), indices, normals }).applyToMesh(target, true);
      };
      const desolate = !!station.zombies?.length;
      apply(mesh, turfArrays(squares(), layer, box, desolate));
      apply(tufts, tuftArrays(squares(), layer, box, desolate));
    },
    grow(k) {
      node.setEnabled(k > 0 && drawn);
      node.scaling.y = Math.max(0.001, k);
    },
    digBlank(point) {
      const { i, j } = square(point.x, point.z);
      if (!on(i, j)) return false;
      if (!landOf(station)) {
        station.land = { cuts: {}, sparse: true };
        api.refresh();
        api.grow(1);
        s.ground = face;
      }
      return face.brush(point);
    },
    paint(point, targetLayer) {
      const { i, j } = square(point.x, point.z);
      if (!on(i, j)) return false;
      if (!landOf(station)) {
        if (targetLayer === 'blank') return false;
        station.land = { cuts: {}, sparse: true };
        s.ground = face;
      }
      if (!paintLand(save, station, `${i},${j}`, targetLayer)) return false;
      api.refresh();
      api.grow(1);
      return true;
    },
    get ground() { return landOf(station) ? face : null; },
  };
  const grid = { size, square, middle, box };
  const face = {
    size, middle, colourAt, canRemoveTan: true,
    paint: (point, targetLayer) => api.paint(point, targetLayer),
    squareOf: ({ x, z }) => square(x, z),
    heightAt: (x, z) => top(x, z) ?? s.heightAt(x, z),
    canDig: on,
    brush(point) { // (one layer down where he points)
      const { i, j } = square(point.x, point.z);
      if (!on(i, j) || !digLand(save, station, `${i},${j}`, shovelTip(save))) return false;
      api.refresh();
      return true;
    },
    // A fence goes only between two layers of the land (S662), or a layer and the bare board, never along the board's own edge.
    edgeNear(point) {
      const edge = edgeOf(grid, layer, point);
      if (!edge) return null;
      const dx = edge.turn ? size / 2 : 0, dz = edge.turn ? 0 : size / 2;
      return [1, -1].every(k => {
        const { i, j } = square(edge.x + k * dx, edge.z + k * dz);
        return on(i, j);
      }) ? edge : null;
    },
    board: true, // (the board he builds on: what he moves there is set down on any of it)
    // A building's box stands on the land only where it is all dug to tan (G31); off the land it is all floor.
    dirt: ({ x, z, w, d }) => [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].every(([u, v]) =>
      [null, LAYERS.at(-1)].includes(colourAt({ x: x + u * w / 2, z: z + v * d / 2 }))),
  };
  return api;
}
