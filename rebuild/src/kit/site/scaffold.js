// The shuttle's boarding scaffold surrounds the cockpit and follows the ship during station placement (S141). The dock's frame
// (drawScaffold) is drawn the same for a dock built from the flying ship that stands on its own (S294, built-docks.js).
import { modelRoot, place } from '../paint.js';
import { TUNING } from './tuning.js';

const D = TUNING.scaffold;
const halfGap = D.gap / 2;
const box = (x, z, w, d) => ({ x, z, w, d });
const strip = (x0, x1, z0, z1) => box((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(z1 - z0));
const decks = [strip(-D.inner, D.inner, D.bow, D.front)];
const gangways = [];
const legs = []; // (exported for a built dock's solid legs)
const rails = [strip(-D.outer, D.outer, D.front - 3, D.front), strip(-D.inner, D.inner, D.bow, D.bow + 3)];
for (const side of [-1, 1]) {
  const outer = side * D.outer, inner = side * D.inner;
  decks.push(strip(inner, outer, D.aft, D.front));
  gangways.push(strip(side * D.sill, inner, D.gangwayZ - halfGap, D.gangwayZ + halfGap));
  for (const z of [D.aft + 6, D.front - 6]) legs.push(box(side * (D.outer - 6), z, 9, 9));
  for (const [from, to] of [[D.aft, D.gangwayZ - halfGap], [D.gangwayZ + halfGap, D.bow]]) {
    rails.push(strip(inner, inner + side * 3, from, to));
  }
  rails.push(strip(inner, outer, D.aft, D.aft + 3));
  const outerRail = (from, to) => strip(outer, outer - side * 3, from, to);
  if (side < 0) rails.push(outerRail(D.aft, D.ladderZ - halfGap), outerRail(D.ladderZ + halfGap, D.front));
  else rails.push(outerRail(D.aft, D.front));
}

function makeLadder(scene, root, part, mat, layout, available) {
  const node = modelRoot('boarding-ladder', scene);
  node.parent = root;
  node.position.set(-D.outer, 0, D.ladderZ);
  node.kind = 'ladder';
  const at = offset => layout.local('ship', [-D.outer + offset, D.ladderZ]);
  node.ladder = {
    get at() { return at(0); },
    get base() { return at(-26); },
    get edge() { return at(10); },
    get top() { return at(28); },
    get bottom() { return at(-44); },
    get face() { return layout.get('ship').turn + Math.PI / 2; },
    height: D.height, r: 14, available,
  };
  part(node, mat.dark, box(2, 0, 1.5, 28), (D.height + 16) / 2, D.height + 16);
  for (const z of [-16, 16]) part(node, mat.metal, box(0, z, 4, 4), (D.height + 27) / 2, D.height + 27);
  for (let y = 10; y <= D.height + 1; y += 13) part(node, mat.trim, box(-1, 0, 5, 32), y, 3);
  return node;
}

// The frame's decks, gangways, legs and rails under root; gives { mat, part } to add more.
export function drawScaffold(scene, root, { grey = false } = {}) {
  const tint = c => (grey ? '#9a9a9a' : c);
  const mat = { dark: root.material(tint('#505b69')), metal: root.material(tint('#8796a4')), trim: root.material(tint('#bdc7ce')),
    edge: root.material(tint('#dda04a')) };
  const part = (owner, material, area, y, h) => place(BABYLON.MeshBuilder.CreateBox('scaffold-part',
    { width: area.w, height: h, depth: area.d }, scene), material, owner, area.x, y, area.z);
  for (const area of decks) part(root, mat.metal, area, D.height - 3, 6);
  for (const area of gangways) {
    part(root, mat.trim, area, D.height - 2, 4);
    part(root, mat.edge, box(area.x, area.z, 3, area.d - 2), D.height - 0.1, 0.6);
  }
  for (const area of legs) {
    part(root, mat.dark, area, D.height / 2, D.height - 2); // (its ends inside the deck and the foot, never flush with them: S329)
    part(root, mat.metal, box(area.x, area.z, 16, 16), 2, 4);
  }
  for (const area of rails) {
    const alongX = area.w > area.d, half = (alongX ? area.w : area.d) / 2;
    for (const height of [12, D.rail]) part(root, mat.trim, area, D.height + height, 3);
    for (const offset of [-half + 2.5, half - 2.5]) { // (posts stand a little in from the ends and over the top: flush faces flicker, S329)
      const post = box(area.x + (alongX ? offset : 0), area.z + (alongX ? 0 : offset), 4, 4);
      part(root, mat.metal, post, D.height + D.rail / 2 + 0.5, D.rail + 4);
    }
  }
  return { mat, part };
}

export function buildScaffold(scene, s) {
  const root = modelRoot('boarding-scaffold', scene);
  root.kind = 'scaffold';
  root.parent = s.ship;
  root.position.y = -TUNING.ship.y;
  const { mat, part } = drawScaffold(scene, root);
  const ladder = makeLadder(scene, root, part, mat, s.layout, () => !s.shipFloating);
  const collision = area => (x, z) => {
    const p = s.layout.inFrame('ship', { x, z });
    return Math.abs(p.x - area.x) <= area.w / 2 && Math.abs(p.z - area.z) <= area.d / 2;
  };
  for (const area of [...decks, ...gangways]) {
    s.blockers.surface({ contains: collision(area), top: D.height, under: true, open: () => !!s.shipFloating });
  }
  for (const area of legs) s.blockers.add({ contains: collision(area), h: D.height, open: () => !!s.shipFloating });
  for (const area of rails) {
    s.blockers.add({ contains: collision(area), y0: D.height - 3, h: D.height + D.rail + 2, open: () => !!s.shipFloating });
  }
  return {
    root, ladder,
    boardingPoint: side => s.layout.local('ship', [side * (D.sill + 4), D.gangwayZ]),
    update() { if (root.parent === s.ship) root.position.y = s.shipFloating ? -TUNING.ship.y : -s.ship.position.y; }, // (left at the dock while it flies)
  };
}
export const SCAFFOLD_LEGS = legs;
