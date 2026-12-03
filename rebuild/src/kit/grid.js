// The placement grid (S130), the same in every place: while something is being moved, white grid lines mark exactly the
// squares it would take up, and the lines of any square where it cannot be set down turn red, like the placement ghost in
// building games. show(cells) takes squares { x, z, w, d, bad } (their middles on the floor and their size) and draws their
// edges; an edge shared with a red square is red. hide() takes it away. It only redraws when the squares change.
import { glow } from './paint.js';

const THICK = 2.5, HIGH = 1.8;

export function createGrid(scene, name = 'grid') {
  const pool = [];
  let key = '', used = 0;
  const edge = i => {
    if (!pool[i]) {
      pool[i] = BABYLON.MeshBuilder.CreateBox(name, { width: 1, height: 0.5, depth: 1 }, scene);
      pool[i].isPickable = false; // (a tap goes through the lines to the floor)
    }
    return pool[i];
  };
  const hide = () => {
    pool.forEach(m => m.setEnabled(false));
    used = 0;
    key = '';
  };
  return {
    show(cells) {
      const next = cells.map(c => `${c.x},${c.z},${c.w},${c.d},${c.bad ? 1 : 0}`).join(';');
      if (next === key) return;
      key = next;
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
        mesh.material = glow(scene, e.bad ? '#ff3b3b' : '#ffffff');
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
