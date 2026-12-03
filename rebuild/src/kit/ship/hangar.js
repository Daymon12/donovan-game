// The hangar ship (S136): the starter ship drawn like the owner's reference picture: a long grey body with an orange top and a
// dark glass canopy, a raised grey hump behind it with two orange fins, swept wings with orange tips, two grey side pods at
// the back with a dark slot each and the square cargo bay between them with its folding ramp. The canopy lifts open on a
// hinge at its rear edge over a seat and a little dashboard of buttons (kit/ship/bay.js: hinge()). Plain boxes, built to the
// same shape as every ship (nose toward +z, centred, kind 'ship', size, bay, canopy, hinges), so the station treats it the
// same. A ship built in the ship builder keeps the block look (kit/ship/model.js).
import { modelRoot, place, glow } from '../paint.js';
import { hinge } from './bay.js';

// The cargo opening, as drawn at 40 to a grid square: how wide and tall (the jeep has to fit through it, S137).
export const BAY = Object.freeze({ w: 42, h: 40, d: 52 }); // (width, height and depth of the hold, at 40 to a grid square)
const LOOK = { grey: '#aeb4c0', steel: '#7d8594', dark: '#2a2f3c', glass: '#1b2638', orange: '#f28c28', inner: '#5d6573' };

// cell: how many pixels one grid square is (the starter ship is three squares long). drop: how far the hinge of the ramp is above
// the floor, so the open ramp reaches the floor.
// The two engines at the back, one at the foot of each pod: a dark nozzle and a red flame with a hotter orange core. They are dark
// and quiet until jets.set(true) (he is aboard and it is lifting off); then the flames spool up and ripple, each its own way, like an
// engine turned on and ready to go. update(dtMs) animates them.
function addJets(scene, root, k, mat) {
  const M = BABYLON.MeshBuilder, flames = [];
  for (const side of [-1, 1]) {
    const pipe = M.CreateCylinder('nozzle', { diameter: 12 * k, height: 8 * k, tessellation: 12 }, scene);
    const nozzle = place(pipe, mat.dark, root, side * 33 * k, 2 * k, -73 * k);
    nozzle.rotation.x = Math.PI / 2;
    for (const [color, diameter, length] of [['#ff2a1a', 11, 34], ['#ffb02e', 6, 22]]) {
      const cone = M.CreateCylinder('flame', { diameterTop: 0, diameterBottom: diameter * k, height: length * k, tessellation: 10 }, scene);
      place(cone, glow(scene, color), root, side * 33 * k, 2 * k, -(77 + length / 2) * k);
      cone.rotation.x = -Math.PI / 2;
      cone.setEnabled(false);
      flames.push({ cone, side, length });
    }
  }
  let want = false, level = 0, clock = 0;
  return {
    get on() {
      return want;
    },
    get level() {
      return level;
    },
    set(on) {
      want = on;
    },
    update(dtMs) {
      clock += dtMs;
      level = Math.min(1, Math.max(0, level + (want ? dtMs / 500 : -dtMs / 300)));
      flames.forEach(({ cone, side, length }, i) => {
        cone.setEnabled(level > 0);
        const wave = 1 + 0.16 * Math.sin(clock / 55 + i * 1.7) + 0.09 * Math.sin(clock / 23 + i);
        cone.scaling.set(1 + 0.1 * Math.sin(clock / 41 + i), level * wave, 1 + 0.1 * Math.cos(clock / 37 + i));
        cone.rotation.y = side * 0.08 * Math.sin(clock / 90 + i); // (the flame sways)
        cone.position.z = -(77 + (length * level * wave) / 2) * k;
      });
    },
  };
}

export function buildHangarShip(scene, { cell = 40, drop = 24 } = {}) {
  const M = BABYLON.MeshBuilder, k = cell / 40, root = modelRoot('ship', scene);
  const mat = Object.fromEntries(Object.entries(LOOK).map(([name, color]) => [name, root.material(color)]));
  const part = (parent, material, [w, h, d], [x, y, z], turn = [0, 0, 0]) => {
    const mesh = place(M.CreateBox('part', { width: w * k, height: h * k, depth: d * k }, scene), material, parent, x * k, y * k, z * k);
    mesh.rotation.set(...turn);
    return mesh;
  };
  // The body: grey, with the orange top and the dark glass of the canopy, the hump behind it and its two fins.
  part(root, mat.grey, [34, 16, 74], [0, 0, 19]); // (the front of the body; behind it is the cargo hold)
  part(root, mat.grey, [24, 12, 22], [0, -1, 60]); // (the nose)
  part(root, mat.orange, [30, 6, 56], [0, 9, 26]); // (the orange top in front of the hump)
  part(root, mat.grey, [38, 24, 38], [0, 17, 0]); // (the hump behind the cockpit)
  part(root, mat.grey, [30, 8, 14], [0, 31, 0], [0.35, 0, 0]);
  for (const side of [-1, 1]) part(root, mat.orange, [6, 22, 22], [side * 23, 18, -4], [0, 0, -side * 0.22]); // (the fins)

  // Swept wings, grey with orange tips.
  for (const side of [-1, 1]) {
    part(root, mat.grey, [62, 3, 30], [side * 50, -2, -8], [0, side * 0.5, 0]);
    part(root, mat.orange, [16, 3.2, 14], [side * 80, -2, -22], [0, side * 0.5, 0]);
  }

  // The back: two side pods with a dark slot each, and the cargo bay between them.
  for (const side of [-1, 1]) {
    part(root, mat.grey, [24, 48, 52], [side * 33, 16, -44]); // (the pods are the sides of the hold)
    part(root, mat.dark, [6, 24, 3], [side * 33, 16, -70.5]);
  }
  // The cargo hold itself, open at the back and wide and tall enough for the jeep with its gun (BAY): a steel floor, a lit
  // ceiling and a back wall, so you can see into it.
  part(root, mat.steel, [BAY.w, 3, BAY.d], [0, -6.5, -44]);
  part(root, mat.inner, [BAY.w, 3, BAY.d], [0, -5 + BAY.h + 1.5, -44]);
  part(root, mat.inner, [BAY.w, BAY.h + 6, 3], [0, 15, -19.5]);
  part(root, glow(scene, '#fff4c2'), [30, 1.2, 36], [0, -5 + BAY.h - 0.4, -44]);
  part(root, mat.steel, [42, 4, 6], [0, -8, -68]); // (the sill)
  const ramp = new BABYLON.TransformNode('ramp', scene), len = 36;
  ramp.parent = root;
  ramp.position.set(0, -6 * k, -70 * k);
  part(ramp, mat.grey, [38, 2.5, len], [0, 0, -len / 2]);
  for (const z of [0.3, 0.62]) part(ramp, mat.dark, [28, 0.6, 4], [0, 1.4, -len * z]);
  for (const x of [-1, 1]) {
    const pin = place(M.CreateCylinder('hinge', { diameter: 4 * k, height: 5 * k, tessellation: 8 }, scene), mat.steel, ramp, x * 15 * k, 0, 0);
    pin.rotation.z = Math.PI / 2;
  }
  const bay = hinge(ramp, Math.PI / 2, -Math.asin(Math.min(1, drop / (len * k)))); // (shut: standing up over the opening)

  // The cockpit: a seat with a backrest, a dashboard of buttons, and the canopy hinged at its rear edge.
  part(root, mat.dark, [14, 6, 14], [0, 9, 30]);
  part(root, mat.dark, [14, 14, 3], [0, 15, 23]);
  part(root, mat.steel, [26, 5, 8], [0, 12, 52], [0.3, 0, 0]);
  for (const x of [-7, 0, 7]) part(root, glow(scene, '#7dffb0'), [3.4, 1.4, 2.6], [x, 14.8, 52.6]);
  const canopy = new BABYLON.TransformNode('canopy', scene);
  canopy.parent = root;
  canopy.position.set(0, 18 * k, 18 * k);
  part(canopy, mat.glass, [24, 2.4, 42], [0, 0, 21]);
  for (const x of [-1, 1]) part(canopy, mat.orange, [4, 4, 44], [x * 13, 0, 22]);
  for (const z of [0, 44]) part(canopy, mat.orange, [30, 4, 4], [0, 0, z]);
  const lid = hinge(canopy, 0, -1.1);
  const jets = addJets(scene, root, k, mat);

  Object.assign(root, { bay, canopy: lid, jets, hinges: [bay, lid, jets], kind: 'ship', size: { w: 130 * k, h: 140 * k }, parts: [] });
  return root;
}
