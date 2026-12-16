// A person: The player (and later the other players and drivers), about 60 tall standing, facing +z, with a jetpack on
// the back (person.flame switches and scales both blue jets together). person.arms and person.legs swing for walking and hang still in
// the air; person.pointing holds one arm out at something floating (the force, S111). While person.carrying is
// true both arms are held out in front, like the old farm's carry pose (S103); the carried thing is placed in front of
// the chest by whoever sets carrying. The jacket colour comes from the skin.
// What is drawn is always Cruiser Kid (explorer.js), the only character: the arms and legs here are pivots with nothing on them,
// holding the pose he takes, so nothing else is ever seen while his file loads.
import { modelRoot, place, glow } from './paint.js';
import { attachExplorer, KID } from './explorer.js';

const HIPS = 24;
// How far the jet flames tip back, away from him (radians).
export const JET_TILT = Object.freeze({ back: 0.35 });
export const HEIGHT = 60.8; // (to the top of his hair)
export const UNITS_PER_INCH = HEIGHT / 68; // The standing player is 5 ft 8 in.
const CARRY = -1.1; // (arms out in front, from the old farm)
const POINT = -1.5; // (one arm straight out at something floating, the force, S111)

function limb(node, scene, x, y) {
  const pivot = new BABYLON.TransformNode('limb', scene);
  pivot.parent = node;
  pivot.position.set(x, y, 0);
  return pivot;
}

export function makePerson(scene, { jacket = '#2ec4ff' } = {}) {
  const node = modelRoot('person', scene), M = BABYLON.MeshBuilder;
  node.arms = [-9, 9].map(x => limb(node, scene, x, HIPS + 20));
  node.legs = [-3.6, 3.6].map(x => limb(node, scene, x, HIPS));
  const k = HEIGHT / KID.height, N = KID.nozzle; // The kid's two tank bottoms (explorer.js), converted to the player's game units.
  node.flame = new BABYLON.TransformNode('jetpack-flames', scene);
  node.flame.parent = node;
  node.flame.position.set(0, N.up * k, -N.back * k);
  // Each flame hangs from a pivot at its nozzle and tips back, away from his body (S424).
  node.jetFlames = [-1, 1].map(side => {
    const pivot = new BABYLON.TransformNode(`jet-pivot-${side}`, scene);
    pivot.parent = node.flame;
    pivot.position.set(side * N.side * k, 0, 0);
    pivot.rotation.set(JET_TILT.back, 0, 0);
    const jet = M.CreateCylinder(`jet-${side}`, { diameterTop: N.width * k, diameterBottom: 0, height: 18, tessellation: 8 }, scene);
    return place(jet, glow(scene, '#45c9ff'), pivot, 0, -9, 0);
  });
  node.flame.setEnabled(false);
  node.jacket = node.material(jacket);
  node.kind = 'person';
  node.explorer = attachExplorer(node, scene, HEIGHT);
  return node;
}

// The kid sitting in a seat (the jeep's, the tractor's, the ship's cockpit, S427): knees up, hands forward on the wheel or stick;
// seated tells kit/explorer.js to pose his legs and arms from these. Shown only while someone sits there.
export function seatedPerson(scene, opts = {}) {
  const person = makePerson(scene, opts);
  person.seated = true;
  person.legs.forEach(leg => { leg.rotation.x = -1.3; });
  person.arms.forEach(arm => { arm.rotation.x = -1.0; });
  return person;
}

// One step of the walk: arms and legs swing with the distance walked (0 when standing still).
export function swing(person, walked) {
  const a = Math.sin(walked * 0.12) * 0.6;
  person.legs[0].rotation.x = a;
  person.legs[1].rotation.x = -a;
  person.arms[0].rotation.x = person.carrying ? CARRY : -a * 0.8;
  person.arms[1].rotation.x = person.pointing ? POINT : person.using ?? (person.carrying ? CARRY : a * 0.8); // (using: a tool's swing, S241)
  person.explorer?.pose(walked !== 0, false);
}

// In the air: his legs stay still under him, with no kick or fall (S492), his arms do what he is doing, and the flame flickers.
// t: time in ms.
export function hover(person, t) {
  person.legs.forEach(leg => { leg.rotation.x = 0; });
  person.arms[0].rotation.x = person.carrying ? CARRY : 0;
  person.arms[1].rotation.x = person.pointing ? POINT : person.using ?? (person.carrying ? CARRY : 0);
  if (person.flame) person.flame.scaling.y = 0.85 + Math.abs(Math.sin(t * 0.031)) * 0.4;
  person.explorer?.pose(false, true);
}
