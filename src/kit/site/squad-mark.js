// What shows which things are selected, up in build mode (squad.js): blue bounds on the ground round each (a ring, if it lives), the thing the
// crosshair is on and
// all he has flown into with the button held. createSquadMark(scene, s) gives { shown (how many), update() }.
import { glow } from '../paint.js';
import { membersOf } from '../../core/groups.js';
import { boundsOf } from './bounds.js';

const BLUE = '#2fa8ff', OVER = 3, PAD = 5, WIDE = 6, WALL = 16, SHEER = 0.35; // (PAD: how far round it; WALL: how high the see-through rim is)

const HENS = ['chicken', 'walking-hen', 'jeep-hen'], SIDES = 28;

// The bounds of a thing w x d as one mesh's points and triangles, round its middle: a flat frame, and a rim standing on it.
export function frame(w, d, round = false) {
  const x = w / 2 + PAD, z = d / 2 + PAD, sides = round ? SIDES : 4, positions = [], indices = [], normals = [];
  const quad = points => {
    const n = positions.length / 3;
    points.forEach(p => { positions.push(...p); normals.push(0, 1, 0); });
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const ring = r => Array.from({ length: SIDES }, (_, i) => i / SIDES * 2 * Math.PI).map(a => [-Math.cos(a) * r, -Math.sin(a) * r]);
  const around = r => (round ? ring(Math.max(x, z) + r) : [[-x - r, -z - r], [x + r, -z - r], [x + r, z + r], [-x - r, z + r]]);
  const inner = around(0), outer = around(WIDE);
  const flat = indices, each = f => Array.from({ length: sides }, (_, i) => f(i, (i + 1) % sides));
  each((i, j) => quad([outer[i], outer[j], inner[j], inner[i]].map(([a, b]) => [a, 0, b])));
  const edge = { positions: [...positions], indices: [...flat], normals: [...normals] };
  [positions, indices, normals].forEach(list => list.splice(0));
  each((i, j) => quad([[...inner[i], 0], [...inner[j], 0], [...inner[j], WALL], [...inner[i], WALL]].map(([a, b, h]) => [a, h, b])));
  return { edge, rim: { positions, indices, normals } };
}

export function createSquadMark(scene, s) {
  const blue = glow(scene, BLUE), sheer = new BABYLON.StandardMaterial('bounds-rim', scene), marks = [];
  Object.assign(sheer, { emissiveColor: blue.emissiveColor, diffuseColor: blue.diffuseColor, disableLighting: true, alpha: SHEER, backFaceCulling: false });
  blue.backFaceCulling = false;
  const make = () => {
    const edge = new BABYLON.Mesh('bounds', scene), rim = new BABYLON.Mesh('bounds-rim', scene);
    Object.assign(edge, { material: blue, isPickable: false });
    Object.assign(rim, { material: sheer, isPickable: false, parent: edge });
    return { edge, rim, size: '' };
  };
  const lives = thing => HENS.includes(thing.kind) || membersOf('enemy').includes(thing.kind) || !!s.floaters?.[thing.kind]?.lives?.(thing);
  const draw = (mark, thing) => {
    const { x, z, turn, w, d } = boundsOf(thing), round = lives(thing), size = `${Math.round(w)},${Math.round(d)},${round}`;
    const p = thing.getAbsolutePosition?.() ?? thing.position;
    if (size !== mark.size) {
      const shape = frame(w, d, round);
      for (const part of ['edge', 'rim']) {
        Object.assign(new BABYLON.VertexData(), shape[part]).applyToMesh(mark[part], true);
        mark[part].refreshBoundingInfo?.();
      }
      mark.size = size;
    }
    mark.edge.setEnabled(true);
    mark.edge.position.set(x, s.blockers.floorAt(p.x, p.z, p.y + 20) + OVER, z); // (the floor it stands on, not a roof over it)
    mark.edge.rotation.y = turn;
  };
  let shown = 0;
  return {
    get shown() { return shown; },
    update() {
      const on = s.aim.selected, all = s.walker.lofty ? [...new Set([...s.squad.marked(), ...(on ? [on] : [])])] : [];
      all.forEach((thing, i) => draw(marks[i] ??= make(), thing));
      marks.slice(all.length).forEach(({ edge }) => edge.setEnabled(false));
      shown = all.length;
    },
  };
}
