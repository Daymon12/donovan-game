// A person: The player (and later the other players and drivers), about 60 tall standing, facing +z, with a jetpack on
// the back (person.flame switches and scales both blue jets together). person.arms and person.legs swing for walking and dangle and kick in
// the air (S100); person.pointing holds one arm out at something floating (the force, S111). While person.carrying is
// true both arms are held out in front, like the old farm's carry pose (S103); the carried thing is placed in front of
// the chest by whoever sets carrying. The jacket colour comes from the skin. Ported from the old src/zombie.js
// makePerson (standing; the seated driver comes with the jeep).
import { modelRoot, place, glow } from './paint.js';
import { attachExplorer, KID } from './explorer.js';

const HIPS = 24;
const HAIR_Y = HIPS + 30, HAIR_DIAMETER = 13.6;
// How far the jet flames tip back, away from him (radians).
export const JET_TILT = Object.freeze({ back: 0.35 });
export const HEIGHT = HAIR_Y + HAIR_DIAMETER / 2;
export const UNITS_PER_INCH = HEIGHT / 68; // The standing player is 5 ft 8 in.
const CARRY = -1.1; // (arms out in front, from the old farm)
const POINT = -1.5; // (one arm straight out at something floating, the force, S111)

function limb(node, scene, material, x, y, len, w) {
  const pivot = new BABYLON.TransformNode('limb', scene);
  pivot.parent = node;
  pivot.position.set(x, y, 0);
  place(BABYLON.MeshBuilder.CreateBox('limb', { width: w, height: len, depth: w }, scene), material, pivot, 0, -len / 2, 0);
  return pivot;
}

export function makePerson(scene, { jacket = '#2ec4ff', explorer = false } = {}) {
  const node = modelRoot('person', scene), M = BABYLON.MeshBuilder;
  const coat = node.material(jacket), skin = node.material('#f0c39a'), pants = node.material('#4b3a2a');
  const metal = node.material('#8a8f9c', { shine: 0.5 });
  place(M.CreateCapsule('body', { radius: 7, height: 24, tessellation: 10 }, scene), coat, node, 0, HIPS + 11, 0);
  place(M.CreateSphere('head', { diameter: 13, segments: 10 }, scene), skin, node, 0, HIPS + 29, 0.6);
  place(M.CreateSphere('hair', { diameter: HAIR_DIAMETER, segments: 10, slice: 0.55 }, scene), pants, node, 0, HAIR_Y, -0.4);
  node.arms = [-9, 9].map(x => limb(node, scene, coat, x, HIPS + 20, 17, 4));
  node.legs = [-3.6, 3.6].map(x => limb(node, scene, pants, x, HIPS, 24, 5));
  place(M.CreateBox('pack', { width: 11, height: 17, depth: 7 }, scene), metal, node, 0, HIPS + 12, -10);
  const k = HEIGHT / KID.height, N = KID.nozzle; // The kid's two tank bottoms (explorer.js), converted to the player's game units.
  node.flame = new BABYLON.TransformNode('jetpack-flames', scene);
  node.flame.parent = node;
  node.flame.position.set(0, explorer ? N.up * k : HIPS + 3.5, explorer ? -N.back * k : -10);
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
  node.jacket = coat;
  node.kind = 'person';
  if (explorer) node.explorer = attachExplorer(node, scene, HEIGHT);
  return node;
}

// The kid sitting in a seat (the jeep's, the tractor's, the ship's cockpit, S427): knees up, hands forward on the wheel or stick;
// seated tells kit/explorer.js to pose his legs and arms from these. Shown only while someone sits there.
export function seatedPerson(scene, opts = {}) {
  const person = makePerson(scene, { ...opts, explorer: true });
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
  person.explorer?.pose(walked !== 0, false, person.pace ?? 1);
}

// In the air (S100): legs hang a little bent and kick gently, arms lift out a bit, and the flame flickers. t: time in ms.
// Like the old games' dangling legs (src/zombie.js placeWalker), with a kick so the player never looks frozen.
export function dangle(person, t) {
  const kick = Math.sin(t * 0.009) * 0.3;
  person.legs[0].rotation.x = 0.3 + kick;
  person.legs[1].rotation.x = 0.15 - kick;
  person.arms[0].rotation.x = person.carrying ? CARRY : -0.25;
  person.arms[1].rotation.x = person.pointing ? POINT : person.using ?? (person.carrying ? CARRY : -0.25);
  if (person.flame) person.flame.scaling.y = 0.85 + Math.abs(Math.sin(t * 0.031)) * 0.4;
  person.explorer?.pose(false, true);
}
