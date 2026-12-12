// The ground of a place made in Blender (S397, S405, S410): drawn exactly as modelled (ground-mesh.js), while its map's points
// (terrain.js) answer how high it is and what it is, with the same face as the painted squares' ground (ground.js), so walking,
// the shovel, fences and building ask it the same way. The shovel cuts the grid square under it (grid: size, square, middle,
// paintable) one layer down: grass to brown, brown to tan, never past the tip's layer; nothing is laid (S407); a cut square is
// drawn sunk to its layer in place of its piece of the model. A building goes only on flat tan (G31), a seed only on brown (G33),
// never on no-cut ground (S404). What was cut is the place's own: station.cuts, { point: layers cut }.
import { modelRoot, place } from '../paint.js';
import { PAINT } from '../tools.js';
import { cutTo, shovelTip } from '../../core/ground.js';
import { mayAct } from '../../core/members.js';
import { TUNING } from './tuning.js';
import { strokeOf, edgeOf } from './ground.js';
import { applyCuts, cutShape, canBuild, canPlant, heightAt, pointHeight, pointNear, pointsIn, surfaceAt, noCut } from './terrain.js';
import { createGroundMesh } from './ground-mesh.js';

const G = TUNING.ground;
// A box's corners: its middle (x, z), half as wide (hw) and half as deep (hd).
const corners = ({ x, z }, hw, hd = hw) => [[x - hw, z - hd], [x + hw, z - hd], [x + hw, z + hd], [x - hw, z + hd]];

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
  const cut = ({ i, j }, tip) => {
    if (!mayAct(station, save.player) || save.trip || !grid.paintable(i, j) || !['brown', 'tan'].includes(tip)) return false;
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
    nodes: () => [...view.meshes.values()],
    heightAt: height,
    surface: { x: 0, z: 0, w: 1, d: 1, top: height, contains: () => true, under: true },
    colourAt,
    brush: point => cut(grid.square(point.x, point.z), shovelTip(save)),
    stroke: tip => strokeOf(grid, sq => cut(sq, tip), sq => show(sq, tip)),
    // A building's box ({ x, z, w, d }) stands only on flat tan, never no-cut (G31, S404).
    dirt: box => canBuild(map, corners(box, box.w / 2, box.d / 2)),
    plantable: point => canPlant(map, point.x, point.z),
    noCut: point => { const p = pointNear(map, point.x, point.z); return p < 0 || noCut(map, p); },
    edgeNear: point => edgeOf(grid, colour, point),
    dispose: () => view.dispose(),
  };
}
