// The placement grid (S130), the same in every place: while something is being moved, white grid lines mark exactly the
// squares it would take up, and the lines of any square where it cannot be set down turn red, like the placement ghost in
// building games. show(cells) takes squares { x, z, w, d, bad } (their middles on the floor and their size) and draws their
// edges; an edge shared with a red square is red. hide() takes it away. It only redraws when the squares change. The lines have
// their own materials, drawn over a planet's ground (whose dirt has a depth bias of its own), so from far off they never flicker (B46).
// A square with round is a ring instead (what lives has one).
// With seen (build mode, from up in the air) the grid shows through whatever stands before it, and a red square is tinted red all over.
import { glow } from './paint.js';

const THICK = 2.5, HIGH = 1.8, OVER = -4;

export function createGrid(scene, name = 'grid', parent = null, { seen = false } = {}) {
  const pool = [], plates = [], rings = [];
  let key = '', used = 0;
  const lines = new Map(); // (a line material for each colour, a glow with its own depth bias)
  const line = color => {
    if (!lines.has(color)) {
      const m = new BABYLON.StandardMaterial(`${name}-${color}`, scene), lit = glow(scene, color);
      Object.assign(m, { emissiveColor: lit.emissiveColor, diffuseColor: lit.diffuseColor, disableLighting: true, isGlow: true, zOffset: OVER });
      lines.set(color, m);
    }
    return lines.get(color);
  };
  const edge = i => {
    if (!pool[i]) {
      pool[i] = BABYLON.MeshBuilder.CreateBox(name, { width: 1, height: 0.5, depth: 1 }, scene);
      pool[i].parent = parent;
      pool[i].isPickable = false; // (a tap goes through the lines to the floor)
      if (seen) pool[i].renderingGroupId = 1;
    }
    return pool[i];
  };
  const tint = (cells) => {
    plates.forEach(m => m.setEnabled(false));
    if (seen) cells.filter(c => c.bad).forEach((c, i) => {
      const mesh = plates[i] ??= Object.assign(BABYLON.MeshBuilder.CreateBox(`${name}-red`, { width: 1, height: 0.2, depth: 1 }, scene),
        { parent, isPickable: false, renderingGroupId: 1, visibility: 0.35, material: line('#ff3b3b') });
      mesh.setEnabled(true);
      mesh.position.set(c.x, HIGH - 0.5, c.z);
      mesh.scaling.set(c.w, 1, c.d);
    });
  };
  const circles = cells => {
    rings.forEach(m => m.setEnabled(false));
    cells.forEach((c, i) => {
      const mesh = rings[i] ??= Object.assign(BABYLON.MeshBuilder.CreateTorus(`${name}-ring`, { diameter: 1, thickness: 0.07, tessellation: 32 }, scene),
        { parent, isPickable: false, ...(seen && { renderingGroupId: 1 }) });
      mesh.setEnabled(true);
      mesh.material = line(c.bad ? '#ff3b3b' : '#ffffff');
      mesh.position.set(c.x, HIGH, c.z);
      mesh.scaling.set(c.w, 8, c.d);
    });
  };
  const hide = () => {
    pool.forEach(m => m.setEnabled(false));
    circles([]);
    tint([]);
    used = 0;
    key = '';
  };
  return {
    show(all) {
      const next = all.map(c => `${c.x},${c.z},${c.w},${c.d},${c.bad ? 1 : 0}${c.round ? 'o' : ''}`).join(';');
      if (next === key) return;
      key = next;
      const cells = all.filter(c => !c.round);
      tint(cells);
      circles(all.filter(c => c.round));
      // Each edge once, red when either square beside it is red.
      const edges = new Map();
      for (const c of cells) {
        for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
          const ex = c.x + (dx * c.w) / 2, ez = c.z + (dz * c.d) / 2, k = `${ex.toFixed(2)},${ez.toFixed(2)}`;
          edges.set(k, { x: ex, z: ez, along: dx === 0 ? 'x' : 'z', len: dx === 0 ? c.w : c.d, bad: !!c.bad || edges.get(k)?.bad });
        }
      }
      pool.forEach(m => m.setEnabled(false));
      used = 0;
      for (const e of edges.values()) {
        const mesh = edge(used++);
        mesh.setEnabled(true);
        mesh.material = line(e.bad ? '#ff3b3b' : '#ffffff');
        mesh.position.set(e.x, e.bad ? HIGH + 0.4 : HIGH, e.z);
        mesh.scaling.set(e.along === 'x' ? e.len : THICK, 1, e.along === 'x' ? THICK : e.len);
      }
    },
    hide,
    get shown() {
      return used;
    },
  };
}
