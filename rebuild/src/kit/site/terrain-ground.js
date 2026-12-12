// The ground of a place made in Blender (S397, S405): its map's points (terrain.js) drawn in chunks (terrain-view.js), with the
// same face as the painted squares' ground (ground.js), so walking, the shovel, fences and building ask it the same way. The
// shovel cuts the grid square under it (grid: size, square, middle, paintable) one layer down: grass to brown, brown to tan,
// never past the tip's layer; grass and grey are never laid. A building goes only on flat tan (G31), a seed only on brown (G33),
// never on no-cut ground (S404). What was cut is the place's own: station.cuts, { point: layers cut }.
import { modelRoot, place } from '../paint.js';
import { PAINT } from '../tools.js';
import { cutTo, shovelTip } from '../../core/ground.js';
import { mayAct } from '../../core/members.js';
import { TUNING } from './tuning.js';
import { strokeOf, edgeOf } from './ground.js';
import { applyCuts, cutShape, canBuild, canPlant, heightAt, pointNear, surfaceAt, noCut } from './terrain.js';
import { createTerrainView } from './terrain-view.js';

const G = TUNING.ground;
// Square i, j's corners.
const cornersOf = (grid, i, j) => {
  const m = grid.middle(i, j), h = grid.size / 2;
  return [[m.x - h, m.z - h], [m.x + h, m.z - h], [m.x + h, m.z + h], [m.x - h, m.z + h]];
};
// What the shovel and fences see of a point: its surface, rock as grey.
const shown = surface => (surface === 'rock' ? 'grey' : surface);

// map: the place's map as read (terrain.js readMap), fresh each visit; the place's cuts go back on it here.
export function createTerrainGround(scene, s, grid, map) {
  const { save, station } = s, root = modelRoot('map-ground', scene);
  applyCuts(map, station.cuts);
  const view = createTerrainView(scene, map, { parent: root });
  view.meshes.forEach(mesh => { mesh.isGround = true; });
  const colourAt = ({ x, z }) => {
    const p = pointNear(map, x, z);
    return p < 0 ? null : shown(surfaceAt(map, p));
  };
  const colour = (i, j) => colourAt(grid.middle(i, j));
  const cut = ({ i, j }, tip) => {
    if (!mayAct(station, save.player) || save.trip || !grid.paintable(i, j) || !['brown', 'tan'].includes(tip)) return false;
    const changed = cutShape(map, cornersOf(grid, i, j), tip);
    if (!changed.length) return false;
    station.cuts ??= {};
    for (const p of changed) station.cuts[p] = map.cut[p];
    view.refresh(changed);
    return true;
  };
  const preview = Object.assign(place(BABYLON.MeshBuilder.CreateGround('paint-preview', { width: grid.size, height: grid.size }, scene), null, root),
    { isPickable: false });
  preview.setEnabled(false);
  const looks = {}; // (the preview's material for each colour, made once)
  const show = (sq, tip) => {
    const to = sq && grid.paintable(sq.i, sq.j) ? cutTo(colour(sq.i, sq.j), tip) : null;
    if (!to || !['brown', 'tan'].includes(to) || !['green', 'brown'].includes(colour(sq.i, sq.j))) return preview.setEnabled(false);
    const at = grid.middle(sq.i, sq.j);
    preview.material = looks[to] ??= root.material(PAINT[to], { shine: 0 });
    preview.position.set(at.x, heightAt(map, at.x, at.z) + G.preview, at.z);
    preview.setEnabled(true);
  };
  const height = (x, z) => heightAt(map, x, z);
  return {
    map, view,
    size: grid.size,
    middle: grid.middle,
    nodes: () => [...view.meshes.values()],
    heightAt: height,
    surface: { x: 0, z: 0, w: 1, d: 1, top: height, contains: () => true, under: true },
    colourAt,
    brush: point => cut(grid.square(point.x, point.z), shovelTip(save)),
    stroke: tip => strokeOf(grid, sq => cut(sq, tip), sq => show(sq, tip)),
    // A building's box ({ x, z, w, d }) stands only on flat tan, never no-cut (G31, S404).
    dirt: box => canBuild(map, [[box.x - box.w / 2, box.z - box.d / 2], [box.x + box.w / 2, box.z - box.d / 2],
      [box.x + box.w / 2, box.z + box.d / 2], [box.x - box.w / 2, box.z + box.d / 2]]),
    plantable: point => canPlant(map, point.x, point.z),
    noCut: point => { const p = pointNear(map, point.x, point.z); return p < 0 || noCut(map, p); },
    edgeNear: point => edgeOf(grid, colour, point),
    dispose: () => view.dispose(),
  };
}
