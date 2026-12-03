// The second story (S125): a metal platform deck along the back wall of the station, looking down at where the ship docks, like
// the upper level of a hangar. It is higher than the jetpack reaches from the floor, so the way up is one of its two ladders
// (running into one climbs it; the jetpack can reach a ladder but not all the way). A railing runs round it with a gap at each
// ladder, and it can be flown over from up there. The looks are plain boxes. This file is the deck's numbers for the
// walker (its ladders, kit/walker.js), for what stops them (solids.js), and its model.
import { modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const M = () => BABYLON.MeshBuilder;
const D = () => TUNING.deck;

// The deck's front edge (the face the ladders climb).
const frontZ = () => D().z - D().d / 2;

// The two ladders in the walker's terms (kit/walker.js): where he climbs, the foot to run into, the top edge to run into
// from above, and where he lands at the top and at the bottom.
export function deckLadders() {
  const { ladder, y } = D(), z = frontZ();
  return [-1, 1].map(side => {
    const x = side * ladder;
    const at = dz => ({ x, z: z + dz });
    return { at: at(-10), base: at(-28), edge: at(12), top: at(50), bottom: at(-50), height: y, r: 24, face: 0, x };
  });
}

// The floor the deck makes, a surface for the walker: walked beneath, stood on from above.
export const deckSurface = () => ({ x: 0, z: D().z, w: D().w, d: D().d, top: D().y, under: true });

// What the deck takes up on the floor that a building cannot stand in: the foot of each ladder and each leg.
export function deckFixed() {
  const { w, leg } = D(), z = frontZ();
  return [...deckLadders().map(l => ({ x: l.x, z: l.base.z, w: 60, d: 40 })), ...[-1, 1].map(s => ({ x: (s * w) / 2, z: z + 4, w: leg * 2, d: leg * 2 }))];
}

// The railing's pieces on the deck as boxes (centre and size) with the gaps left at the ladders, and the legs as circles.
export function deckRails() {
  const { w, d, z, entry, rail } = D(), edge = frontZ() + 4, gaps = deckLadders().map(l => l.x), t = TUNING.solid.rail;
  const cuts = [-w / 2, ...gaps.flatMap(x => [x - entry / 2, x + entry / 2]), w / 2];
  const front = [];
  for (let i = 0; i < cuts.length; i += 2) front.push({ x: (cuts[i] + cuts[i + 1]) / 2, z: edge, w: cuts[i + 1] - cuts[i], d: t });
  const sides = [-1, 1].map(s => ({ x: (s * w) / 2, z, w: t, d }));
  return { rails: [...front, ...sides], rail };
}

function ladder(scene, root, l) {
  const node = new BABYLON.TransformNode('ladder', scene), { y } = D();
  node.parent = root;
  node.position.set(l.x, 0, l.at.z);
  place(M().CreateBox('back', { width: 26, height: y + 30, depth: 1.5 }, scene), root.material('#4a5160'), node, 0, (y + 30) / 2, 3); // (a plate to tap)
  for (const sx of [-10, 10]) place(M().CreateBox('rail', { width: 3, height: y + 40, depth: 3 }, scene), root.material('#c9ced6'), node, sx, (y + 40) / 2, 0);
  for (let h = 14; h < y + 30; h += 22) place(M().CreateBox('rung', { width: 20, height: 3, depth: 3 }, scene), root.material('#8a93a0'), node, 0, h, 0);
  node.kind = 'ladder';
  node.ladder = l;
  return node;
}

// The deck and its two ladders as one node (kind 'deck'; each ladder inside it has its own kind).
export function buildDeck(scene) {
  const { w, d, z, y, rail, leg } = D(), root = modelRoot('deck', scene), metal = root.material('#b9c2cc'), dark = root.material('#6f7884');
  const part = (mat, [bw, bh, bd], [x, by, bz]) => place(M().CreateBox('part', { width: bw, height: bh, depth: bd }, scene), mat, root, x, by, bz);
  part(dark, [w, 8, d], [0, y - 4, z]);
  part(metal, [w, 10, 6], [0, y - 5, frontZ() - 3]); // (the front edge)
  for (const s of [-1, 1]) part(dark, [leg * 2, y, leg * 2], [(s * w) / 2, y / 2, frontZ() + 4]);
  const { rails } = deckRails();
  for (const r of rails) {
    for (const h of [rail / 2, rail]) part(metal, [r.w, 3, r.d], [r.x, y + h, r.z]);
    const along = r.w > r.d, ends = along ? r.w : r.d;
    for (const p of [-1, 1]) part(dark, [4, rail, 4], [r.x + (along ? (p * ends) / 2 : 0), y + rail / 2, r.z + (along ? 0 : (p * ends) / 2)]);
  }
  root.ladders = deckLadders().map(l => ladder(scene, root, l));
  root.kind = 'deck';
  return root;
}
