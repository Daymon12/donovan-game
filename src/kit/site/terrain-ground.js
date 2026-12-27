// The ground of a place made in Blender (S397, S405, S410): drawn exactly as modelled (ground-mesh.js), while its map's points
// (terrain.js) answer how high it is and what it is, with the same face as the painted squares' ground (ground.js), so walking,
// digging, fences and building ask it the same way. Digging cuts the grid square under it (grid: size, square, middle,
// paintable) one layer down: grass to brown, brown to tan, never past the tip's layer; nothing is laid (S407); a cut square is
// drawn sunk to its layer in place of its piece of the model. A building goes only on flat tan (G31), a seed only on brown (G33),
// never on no-cut ground (S404). What was cut is the place's own: station.cuts, { point: layers cut }.
import { modelRoot, place } from '../paint.js';
import { cutTo, shovelTip } from '../../core/ground.js';
import { mayAct } from '../../core/members.js';
import { TUNING } from './tuning.js';
import { strokeOf, edgeOf } from './ground.js';
import { applyCuts, cutShape, canBuild, canPlant, heightAt, pointHeight, pointNear, pointsIn, steepAt, surfaceAt, noCut } from './terrain.js';
import { createGroundMesh } from './ground-mesh.js';

const PAINT = Object.freeze({ tan: '#c9a46b', brown: '#6b4a2b', green: '#7cb850' }); // (what each layer looks like)
const G = TUNING.ground;
// A box's corners: its middle (x, z), half as wide (hw) and half as deep (hd).
const corners = ({ x, z }, hw, hd = hw) => [[x - hw, z - hd], [x + hw, z - hd], [x + hw, z + hd], [x - hw, z + hd]];

// The bank of the nearest water from from (within T.fetch) that can be walked to: on its level, with no cliff on the straight way
// between, and nothing solid (blocked) on it if there is one like that. From that water, the first point toward from that is dry, flat
// ground; null with none.
function bankOf(map, from, blocked) {
  const T = TUNING.terrain, level = heightAt(map, from.x, from.z);
  const at = p => ({ x: map.x0 + (p % map.cols) * map.step, z: map.z0 + Math.floor(p / map.cols) * map.step });
  const far = p => Math.hypot(at(p).x - from.x, at(p).z - from.z);
  const waters = pointsIn(map, corners(from, T.fetch))
    .filter(p => surfaceAt(map, p) === 'water' && Math.abs(pointHeight(map, p) - level) < T.level).sort((a, b) => far(a) - far(b));
  let second = null;
  for (const water of waters.slice(0, 40)) {
    const w = at(water), d = far(water) || 1;
    let bank = null, clear = true, open = true;
    for (let k = map.step / 2; k < d && clear; k += map.step / 2) {
      const x = w.x + (from.x - w.x) * k / d, z = w.z + (from.z - w.z) * k / d;
      if (steepAt(map, x, z) > T.steep) clear = false;
      else if (!bank && surfaceAt(map, pointNear(map, x, z)) !== 'water') bank = { x, z };
      if (bank && blocked(x, z)) open = false;
    }
    if (clear && bank && open) return bank;
    if (clear) second ??= bank;
  }
  return second;
}

// map: the place's map as read (terrain.js readMap), fresh each visit; the place's cuts go back on it here. ground: its model as
// read (ground-mesh.js readGround).
export function createTerrainGround(scene, s, grid, map, ground) {
  const { save, station } = s, root = modelRoot('map-ground', scene), S = grid.size;
  applyCuts(map, station.cuts);
  // How a square (named by its middle / S) looks once cut: its points inside, sunk to their layer, in that layer's colour.
  const cutOf = (si, sj) => {
    const inside = pointsIn(map, corners({ x: si * S, z: sj * S }, S / 2 - 1)).filter(p => map.cut[p] > 0);
    if (!inside.length) return null;
    const mean = f => inside.reduce((sum, p) => sum + f(p), 0) / inside.length;
    return { top: mean(p => pointHeight(map, p)), rim: mean(p => map.heights[p]), colour: PAINT[surfaceAt(map, inside[0])] ?? PAINT.tan };
  };
  const view = createGroundMesh(scene, ground, { cutOf, size: S, parent: root });
  const colourAt = ({ x, z }) => {
    const p = pointNear(map, x, z);
    return p < 0 ? null : surfaceAt(map, p);
  };
  const colour = (i, j) => colourAt(grid.middle(i, j));
  // (not under a standing tree or rock, nor a crop, nor on no-cut ground)
  const canDig = (i, j) => {
    const m = grid.middle(i, j), p = pointNear(map, m.x, m.z);
    return grid.paintable(i, j) && !station.crops?.[`${i},${j}`] && p >= 0 && !noCut(map, p);
  };
  const cut = ({ i, j }, tip) => {
    if (!mayAct(station, save.player) || save.trip || !grid.paintable(i, j) || station.crops?.[`${i},${j}`] || !['brown', 'tan'].includes(tip)) return false;
    const m = grid.middle(i, j), changed = cutShape(map, corners(m, S / 2), tip);
    if (!changed.length) return false;
    station.cuts ??= {};
    for (const p of changed) station.cuts[p] = map.cut[p];
    const si = Math.round(m.x / S), sj = Math.round(m.z / S); // (it and the squares beside it: their walls change too)
    view.refresh([[si, sj], [si + 1, sj], [si - 1, sj], [si, sj + 1], [si, sj - 1]]);
    return true;
  };
  const preview = Object.assign(place(BABYLON.MeshBuilder.CreateGround('paint-preview', { width: S, height: S }, scene), null, root),
    { isPickable: false });
  preview.setEnabled(false);
  const looks = {}; // (the preview's material for each colour, made once)
  const show = (sq, tip) => {
    const to = sq && grid.paintable(sq.i, sq.j) ? cutTo(colour(sq.i, sq.j), tip) : null;
    if (!to) return preview.setEnabled(false);
    const at = grid.middle(sq.i, sq.j);
    preview.material = looks[to] ??= root.material(PAINT[to], { shine: 0 });
    preview.position.set(at.x, heightAt(map, at.x, at.z) + G.preview, at.z);
    preview.setEnabled(true);
  };
  const height = (x, z) => heightAt(map, x, z);
  return {
    map, view,
    size: S,
    middle: grid.middle,
    squareOf: ({ x, z }) => grid.square(x, z),
    nodes: () => [...view.meshes.values()],
    heightAt: height,
    // The ground as a floor he walks on (kit/collide.js surface): up and down gentle slopes and a cut's steps; a rise steeper than a
    // step (a cliff) stops him, unless he jets over it (S372).
    surface: { x: 0, z: 0, w: 1, d: 1, top: height, contains: () => true, under: false },
    // Its cliffs and water as a solid (kit/collide.js): where the ground is steeper than T.steep it is a wall up to the ground's
    // height there, so he cannot walk up a cliff's face, while above it he jets over and lands on its top; water is a low wall he
    // jets over (S211).
    cliffs: { x: map.x0 + (map.cols - 1) * map.step / 2, z: map.z0 + (map.rows - 1) * map.step / 2, w: (map.cols - 1) * map.step,
      d: (map.rows - 1) * map.step, h: (x, z) => {
        if (steepAt(map, x, z) > TUNING.terrain.steep) return height(x, z);
        return colourAt({ x, z }) === 'water' ? Math.max(0, height(x, z)) + TUNING.terrain.wade : -Infinity;
      } },
    colourAt,
    canDig,
    brush: point => cut(grid.square(point.x, point.z), shovelTip(save)),
    preview: (point, tip) => show(point && grid.square(point.x, point.z), tip), // (what digging there would leave)
    stroke: tip => strokeOf(grid, sq => cut(sq, tip), sq => show(sq, tip)),
    // A building's box ({ x, z, w, d }) stands only on flat tan, never no-cut (G31, S404).
    dirt: box => canBuild(map, corners(box, box.w / 2, box.d / 2)),
    plantable: point => canPlant(map, point.x, point.z),
    // Is there water within reach of point (the pail fills there, a field beside it waters itself)?
    nearWater: (point, reach) => pointsIn(map, corners(point, reach)).some(p => surfaceAt(map, p) === 'water'),
    // Where to stand to fetch water nearest from: on the bank of the nearest water, on flat ground, or null with none near.
    bankNear: from => bankOf(map, from, (x, z) => s.blockers.blocked(x, z)),
    noCut: point => { const p = pointNear(map, point.x, point.z); return p < 0 || noCut(map, p); },
    edgeNear: point => edgeOf(grid, colour, point),
    dispose: () => view.dispose(),
  };
}
