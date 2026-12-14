// The lab (S454, S457-S460): a room as big as the station beside it on the right, on the same floor, through an open doorway in
// the station's right wall, drawn as the owner made it in Blender (scene "Pit Room"). At its far end a gridded area where scanned
// things are let loose, with glass round it at ground level that nothing gets through at any height, and a catwalk on top of the
// glass wrapping round its left, right and front (a spectators' deck, walked beneath too), with two ladders up on the outside. On
// the back wall: the terminal (two screens: what will be spawned and a map of the grid), its spawn button and scanner stand, and
// two screens for the cameras watching the grid. buildLab(scene) draws it; addLab(s) makes it solid and climbable.
import { modelRoot, place, glow } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const M = () => BABYLON.MeshBuilder;
export const LAB = TUNING.lab;
// What is drawn: [name, colour, [x0, x1], [y0, y1], [z0, z1]] in the station's units, straight from the Blender scene.
// A colour ending in '/a' is see-through glass; '*' glows.
const PARTS = [
  ['safe-floor', '#3d4376', [750, 1398], [-1, 0], [-550, 550]], ['arena-side-floor', '#3d4376', [1398, 2250], [-1, 0], [-550, 550]],
  ['wall-back', '#1d213f', [750, 2320], [0, 420], [550, 620]], ['wall-right', '#1d213f', [2250, 2320], [0, 420], [-550, 550]],
  ['wall-front-lip', '#1d213f', [750, 2320], [0, 30], [-620, -550]],
  ['arena', '#343962', [1560, 2090], [0, 1], [-380, 550]],
  ['arena-glass-left', '#a8ebff/a', [1556, 1560], [0, 110], [-380, 550]], ['arena-glass-right', '#a8ebff/a', [2090, 2094], [0, 110], [-380, 550]],
  ['arena-glass-front', '#a8ebff/a', [1556, 2094], [0, 110], [-384, -380]],
  ['deck-left', '#5b6270', [1490, 1560], [110, 116], [-450, 550]], ['deck-right', '#5b6270', [2090, 2160], [110, 116], [-450, 550]],
  ['deck-front', '#5b6270', [1560, 2090], [110, 116], [-450, -380]],
  ['rail-in-left', '#a6afbe', [1558, 1562], [134, 138], [-382, 552]], ['rail-in-right', '#a6afbe', [2088, 2092], [134, 138], [-382, 552]],
  ['rail-in-front', '#a6afbe', [1558, 2092], [134, 138], [-382, -378]],
  ['terminal-bezel', '#2a2f39', [772, 1234], [151, 333], [550, 555]], ['terminal-screens', '#0a395b*', [782, 1224], [161, 323], [549, 550]],
  ['spawn-preview-body', '#7dff99*', [851, 879], [197, 257], [546, 548]], ['spawn-preview-head', '#7dff99*', [855, 875], [260, 282], [546, 548]],
  ['arena-map', '#343962', [976, 1197], [185, 298], [547, 548]], ['arena-map-marker', '#ff5959*', [1096, 1112], [236, 252], [545, 547]],
  ['scanner-base', '#99a3b4', [850, 910], [0, 80], [493, 537]], ['scanner-screen', '#1d6f8f', [847, 913], [72, 100], [492, 539]],
  ['spawn-button-ring', '#f2c94c', [900, 940], [94, 100], [485, 525]], ['spawn-button', '#e83f2f*', [904, 936], [96, 106], [489, 521]],
  ['feed-bezels', '#2a2f39', [1279, 1896], [151, 333], [550, 555]],
  ['feed-1-screen', '#0a192a*', [1289, 1542], [161, 323], [547, 549]], ['feed-2-screen', '#0a192a*', [1633, 1886], [161, 323], [547, 549]],
  ['feed-1-rec-dot', '#ff3030*', [1522, 1534], [300, 312], [545, 547]], ['feed-2-rec-dot', '#ff3030*', [1866, 1878], [300, 312], [545, 547]],
  ['feed-1-body', '#dfe3e9', [2218, 2260], [387, 420], [-564, -518]], ['feed-1-lens', '#101318', [2220, 2238], [387, 402], [-534, -517]],
  ['feed-2-body', '#dfe3e9', [1813, 1837], [397, 434], [522, 561]], ['feed-2-lens', '#101318', [1818, 1832], [394, 409], [518, 532]],
];
// The catwalk's legs (x, z of each), its outer rails ([x0, x1], [z0, z1], at two heights) and the ladders' x and which way the deck is.
const LEGS = [1490, 2160].flatMap(x => [-450, -283, -117, 50, 217, 383, 550].map(z => [x, z]))
  .concat([1658, 1825, 1992].map(x => [x, -450]));
const OUTER = [[[1488, 1492], [-452, 552]], [[2158, 2162], [-452, 552]], [[1488, 2162], [-452, -448]]];
const LADDERS = [{ x: 1484, deck: 1 }, { x: 2166, deck: -1 }];

const made = new WeakMap(); // (one material a colour, per lab)
function material(root, scene, colour) {
  const mats = made.get(root) ?? made.set(root, new Map()).get(root);
  if (mats.has(colour)) return mats.get(colour);
  const hex = colour.replace(/[/*].*$/, ''), mark = colour.slice(7);
  const m = mark === '*' ? glow(scene, hex) : root.material(hex);
  if (mark === '/a') m.alpha = LAB.glass;
  return mats.set(colour, m).get(colour);
}
function slab(scene, root, name, colour, [x0, x1], [y0, y1], [z0, z1]) {
  const mesh = M().CreateBox(name, { width: x1 - x0, height: Math.max(y1 - y0, 0.5), depth: z1 - z0 }, scene);
  return place(mesh, material(root, scene, colour), root, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
// The grid's glowing lines, every LAB.square across and along it.
function grid(scene, root) {
  const { x0, x1, z0, z1 } = LAB.arena;
  for (let x = x0; x <= x1 + 1; x += LAB.square) slab(scene, root, 'arena-grid', '#6fd8ff*', [x - 1, x + 1], [1, 1.5], [z0, z1]);
  for (let z = z0; z <= z1 + 1; z += LAB.square) slab(scene, root, 'arena-grid', '#6fd8ff*', [x0, x1], [1, 1.5], [z - 1, z + 1]);
}
function ladder(scene, root, { x }) {
  const z = LAB.ladderZ, wood = '#d8812a';
  for (const dz of [-14, 14]) slab(scene, root, 'ladder-side', wood, [x - 2, x + 2], [0, LAB.deck + 24], [z + dz - 2, z + dz + 2]);
  for (let y = 15; y < LAB.deck; y += 18) slab(scene, root, 'ladder-rung', wood, [x - 2, x + 2], [y - 1, y + 1], [z - 14, z + 14]);
}

export function buildLab(scene) {
  const root = modelRoot('lab', scene);
  for (const [name, colour, x, y, z] of PARTS) slab(scene, root, name, colour, x, y, z);
  grid(scene, root);
  for (const [x, z] of LEGS) slab(scene, root, 'leg', '#a6afbe', [x - 4, x + 4], [0, 148], [z - 4, z + 4]);
  for (const [x, z] of OUTER) for (const y of [132, 148]) slab(scene, root, 'rail-out', '#a6afbe', x, [y - 2, y + 2], z);
  LADDERS.forEach(l => ladder(scene, root, l));
  root.kind = 'lab';
  return root;
}

const boxOf = ([x0, x1], [z0, z1], more) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, ...more });
// What a ladder is to the walker (kit/walker.js): its foot outside, its top edge on the catwalk, and which way he faces climbing.
function climb({ x, deck }) {
  const z = LAB.ladderZ, p = dx => ({ x: x + deck * dx, z });
  return { at: p(0), base: p(-26), edge: p(10), top: p(28), bottom: p(-44), face: deck * Math.PI / 2, height: LAB.deck, r: 14, lab: true };
}

// The lab made solid (s: the station's parts): the station's right wall either side of the doorway, the far walls, the glass round
// the grid (as high as anything goes), the catwalk (a floor up there, walked beneath), its rails up there (open at the ladders),
// its legs, the terminal's stand; and the ladders for the walker.
export function addLab(s) {
  const b = s.blockers, tall = { h: LAB.high }, { door, arena: a } = LAB;
  for (const z of [[-550, -door], [door, 550]]) b.add(boxOf([744, 756], z, tall));
  b.add(boxOf([a.x0 - 4, a.x0 + 2], [a.z0, a.z1], tall));
  b.add(boxOf([a.x1 - 2, a.x1 + 4], [a.z0, a.z1], tall));
  b.add(boxOf([a.x0 - 4, a.x1 + 4], [a.z0 - 4, a.z0 + 2], tall));
  for (const [x, z] of [[[1490, 1560], [-450, 550]], [[2090, 2160], [-450, 550]], [[1560, 2090], [-450, -380]]]) {
    b.surface(boxOf(x, z, { top: LAB.deck, under: true }));
  }
  const up = { y0: LAB.deck - 6, h: LAB.deck + 40 }, gap = [LAB.ladderZ - 16, LAB.ladderZ + 16];
  for (const x of [[1486, 1492], [2158, 2164]]) for (const z of [[-452, gap[0]], [gap[1], 552]]) b.add(boxOf(x, z, up));
  b.add(boxOf([1486, 2164], [-454, -448], up));
  for (const [x, z] of LEGS) b.add({ x, z, r: 6, h: LAB.deck - 6 });
  b.add(boxOf([847, 913], [492, 539], { h: 106 }));
  s.ladders.push(...LADDERS.map(climb));
}
