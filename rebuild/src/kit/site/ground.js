// Painted ground on a landing site (S243, S244, S246): a place with a grid (a planet's land: size, square(x, z), middle(i, j),
// base(i, j), paintable(i, j)) can be painted square by square; the painted squares are drawn flat over the land in their colour.
// brush(point) paints the square there in his shovel's tip colour (the Force calls it as the shovel passes over, lift.js);
// edgeNear(point) is where a fence snaps: the edge between two colours nearest it, metal when it touches grey (S245).
// createGround(scene, s, grid) gives it.
import { modelRoot, place } from '../paint.js';
import { PAINT } from '../tools.js';
import { paintOf, paintSquare, shovelTip } from '../../core/ground.js';
import { TUNING } from './tuning.js';

const G = TUNING.ground;

export function createGround(scene, s, grid) {
  const { save, station } = s, root = modelRoot('painted-ground', scene), S = grid.size;
  const looks = {};
  const look = colour => (looks[colour] ??= Object.assign(root.material(PAINT[colour], { shine: 0 }), { zOffset: G.over }));
  const drawn = new Map();
  const draw = (key, colour) => {
    drawn.get(key)?.dispose();
    const [i, j] = key.split(',').map(Number), at = grid.middle(i, j);
    const tile = BABYLON.MeshBuilder.CreateGround('paint', { width: S, height: S }, scene);
    drawn.set(key, Object.assign(place(tile, look(colour), root, at.x, G.y, at.z), { isPickable: false }));
  };
  Object.entries(paintOf(station)).forEach(([key, colour]) => draw(key, colour));
  const colour = (i, j) => paintOf(station)[`${i},${j}`] ?? grid.base(i, j);
  return {
    size: S,
    middle: grid.middle,
    nodes: () => [...drawn.values()],
    colourAt(point) {
      const { i, j } = grid.square(point.x, point.z);
      return colour(i, j);
    },
    // Paints the square under point with the shovel's tip; false under a tree or rock, or when it is that colour already.
    brush(point) {
      const { i, j } = grid.square(point.x, point.z), tip = shovelTip(save);
      if (!grid.paintable(i, j) || !paintSquare(save, station, `${i},${j}`, tip)) return false;
      draw(`${i},${j}`, tip);
      return true;
    },
    // The edge between two colours nearest point, within reach of it: { x, z, turn, metal }, or null.
    edgeNear(point) {
      const { i, j } = grid.square(point.x, point.z), m = grid.middle(i, j), dx = point.x - m.x, dz = point.z - m.z;
      const across = Math.abs(dx) >= Math.abs(dz); // (the nearer side: left or right, else back or front)
      const step = across ? Math.sign(dx) || 1 : Math.sign(dz) || 1;
      const next = across ? colour(i + step, j) : colour(i, j - step); // (squares count towards the front: back is j - 1)
      const edge = across ? { x: m.x + step * S / 2, z: m.z, turn: Math.PI / 2 } : { x: m.x, z: m.z + step * S / 2, turn: 0 };
      const off = Math.hypot(point.x - edge.x, point.z - edge.z);
      if (off > G.snap || next === colour(i, j)) return null;
      return { ...edge, metal: next === 'grey' || colour(i, j) === 'grey' };
    },
  };
}
