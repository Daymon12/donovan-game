// The small blue ship at a dock (S607, S608): the owner's Roaster Tilt-Jet Shuttle (kit/shuttle-model.js), the only small ship in the game,
// as a landing site wants a ship: nose toward +z, centred, kind 'ship', with size, its back ramp (bay) and canopy that open on their
// hinges, its pilot, its jets and its selection deck. Its size comes from the person (S612), at the scale it stands on the big ship. The
// unseen boxes over its ramp, canopy and hull are what a finger finds. A ship built in the ship builder keeps its block look (model.js).
// Numbers are in hull units, 40 to a grid square (cell): x to its right, y up from its middle, which is DROP over the ground, z ahead.
import { modelRoot, place, glow } from '../paint.js';
import { hinge } from './bay.js';
import { HEIGHT, seatedPerson } from '../person.js';
import { makeShuttleModel } from '../shuttle-model.js';
import { SHUTTLE_CELL } from '../../core/shuttle.js';

const METRE = (HEIGHT / 1.65) * 0.985; // (a metre of its file in the world: 7.72 m across beside him, S606)
const DROP = 30; // (world units: how high its middle is over the ground, parked)
const u = metres => metres * METRE / (SHUTTLE_CELL / 40), up = metres => (metres * METRE - DROP) / (SHUTTLE_CELL / 40);
// Its hold, from the file: between its floor rails, floor to roof, from its ramp's hinge to its middle (a little short of the bulkhead);
// ramp: how long its ramp is, hinge to tip on the ground.
export const BAY = Object.freeze({ w: u(3.36), h: u(2.27), d: u(5.389), floor: up(0.93), hinge: up(0.911), ramp: u(2.5) });
// What is solid about it, for walking round and on it (site/ship-physics.js): half widths, tops and where each begins and ends.
export const SHELL = Object.freeze({
  wall: u(2.37), shoulder: up(3.49), roof: up(3.7), bulkhead: [u(0.3), u(0.57)],
  collar: { half: u(2.14), from: u(0.57), to: u(2.0), top: up(3.39) }, nose: { half: u(1.94), to: u(5.4), top: up(2.33) },
  canopy: { half: u(1.02), from: u(2.0), to: u(4.45), top: up(3.6), bottom: up(2.33) },
  jet: { from: u(2.2), to: u(3.92), top: up(2.3), ahead: [u(2.45), u(3.95)], aft: [-u(4.1), -u(2.6)] },
});
const POD = { x: u(3.1), y: up(1.76), top: up(2.35), back: -u(4.05), ahead: u(3.1) }, DECK = 45;
const LOOK = { grey: '#33586b', trim: '#7fa3b5', steel: '#4a5a66', dark: '#1d262e', orange: '#e0a02f' };

// Two small blue burners at the back of its aft jets, seen only while it is powered up.
function addJets(scene, root, k) {
  const M = BABYLON.MeshBuilder, flames = [], pods = [];
  for (const side of [-1, 1]) {
    const pod = new BABYLON.TransformNode('sliding-jet', scene);
    pod.parent = root;
    pod.position.set(side * POD.x * k, POD.y * k, POD.back * k);
    pods.push({ pod, side });
    for (const [layer, color, diameter, length] of [[0, '#2f9dff', 8, 26], [1, '#c8f4ff', 5, 17]]) {
      const cone = M.CreateCylinder('flame', { diameterTop: 0, diameterBottom: diameter * k, height: length * k, tessellation: 10 }, scene);
      place(cone, glow(scene, color), pod, 0, 0, -length / 2 * k);
      cone.rotation.x = -Math.PI / 2;
      cone.setEnabled(false);
      flames.push({ cone, side, length, layer });
    }
  }
  let want = false, level = 0, clock = 0;
  return {
    pods,
    get on() {
      return want;
    },
    get level() {
      return level;
    },
    set(on) {
      want = on;
    },
    // The thruster colour (S304): the outer and inner flame colours.
    paint(colors) {
      flames.forEach(f => { f.cone.material = glow(scene, colors[f.layer]); });
    },
    update(dtMs) {
      clock += dtMs;
      level = Math.min(1, Math.max(0, level + (want ? dtMs / 500 : -dtMs / 300)));
      flames.forEach(({ cone, side, length }, i) => {
        cone.setEnabled(level > 0);
        const wave = 1 + 0.16 * Math.sin(clock / 55 + i * 1.7) + 0.09 * Math.sin(clock / 23 + i);
        cone.scaling.set(1 + 0.1 * Math.sin(clock / 41 + i), level * wave, 1 + 0.1 * Math.cos(clock / 37 + i));
        cone.rotation.y = side * 0.08 * Math.sin(clock / 90 + i); // (the flame sways)
        cone.position.z = -length * level * wave / 2 * k;
      });
    },
  };
}

// A round socket (S302, S304): a light rim round a dark middle, where a weapon or a thruster colour is chosen; tapped as kind.
function socket(scene, k, mat, parent, [x, y, z], kind, index) {
  const M = BABYLON.MeshBuilder;
  const rim = place(M.CreateCylinder(kind, { diameter: 17 * k, height: 3 * k, tessellation: 24 }, scene), mat.trim, parent, x * k, y * k, z * k);
  place(M.CreateCylinder(`${kind}-inset`, { diameter: 11 * k, height: k, tessellation: 24 }, scene), mat.dark, rim, 0, 1.6 * k, 0);
  Object.assign(rim, { kind, index });
  rim.setEnabled(false);
  return rim;
}

// Its selection deck (S302 to S304): a framed deck over its roof and the sockets on its nose and jets, out only in the overhead view.
function flightDeck(scene, root, k, mat, part, jets) {
  const deck = new BABYLON.TransformNode('selection-deck', scene);
  deck.parent = root;
  // A framed deck (S303): a steel frame, the grey plate in it and an orange stripe down each side.
  part(deck, mat.steel, [2 * DECK + 5, 3, 66], [0, -1, 0]);
  part(deck, mat.grey, [2 * DECK, 4, 61], [0, 0, 0]);
  for (const side of [-1, 1]) part(deck, mat.orange, [3, 4.4, 55], [side * (DECK - 4), 0.2, 0]);
  // The weapon sockets (S302): its nose, its left and right front jets; and a socket on each aft jet for its colour (S304).
  const mounts = [[0, 27, 78], [-POD.x, POD.top, POD.ahead], [POD.x, POD.top, POD.ahead]]
    .map((at, i) => socket(scene, k, mat, root, at, 'ship-socket', i));
  const jetMounts = jets.pods.map(({ pod }, i) => socket(scene, k, mat, pod, [0, POD.top - POD.y, 12], 'ship-jet', i));
  deck.setEnabled(false);
  return {
    deck, mounts, jetMounts, scale: k,
    pose(progress) {
      deck.position.set(0, (52 + 5 * progress) * k, (-42 - 8 * progress) * k);
      deck.scaling.z = 0.44 + 0.56 * progress;
      deck.setEnabled(progress > 0.08);
      for (const mount of [...mounts, ...jetMounts]) mount.setEnabled(progress > 0.16);
    },
  };
}

// A box nobody sees, for a finger to find.
function touch(scene, parent, name, [w, h, d], [x, y, z], k) {
  const box = BABYLON.MeshBuilder.CreateBox(name, { width: w * k, height: h * k, depth: d * k }, scene);
  box.parent = parent;
  box.position.set(x * k, y * k, z * k);
  box.visibility = 0;
  return box;
}

// A part of the model that opens: pivot turns from shut to opened (radians) with its touch box, and the model's own follows (show).
function opening(scene, root, kind, [x, y, z], k, [shut, opened], show) {
  const pivot = new BABYLON.TransformNode(kind, scene);
  pivot.kind = kind;
  pivot.parent = root;
  pivot.position.set(x * k, y * k, z * k);
  const h = hinge(pivot, shut, opened), own = { set: h.set, update: h.update };
  h.set = (open, instant) => { own.set(open, instant); show(h.amount); };
  h.update = dtMs => { own.update(dtMs); show(h.amount); };
  return h;
}

export function buildBlueShip(scene, { cell = SHUTTLE_CELL } = {}) {
  const k = cell / 40, root = modelRoot('ship', scene), model = makeShuttleModel(scene);
  model.node.parent = root;
  model.node.position.y = -DROP * cell / SHUTTLE_CELL;
  model.node.scaling.setAll(METRE * cell / SHUTTLE_CELL);
  const mat = Object.fromEntries(Object.entries(LOOK).map(([name, color]) => [name, root.material(color)]));
  const part = (parent, material, [w, h, d], [x, y, z]) => place(BABYLON.MeshBuilder.CreateBox('part',
    { width: w * k, height: h * k, depth: d * k }, scene), material, parent, x * k, y * k, z * k);
  const { nose, canopy, wall, roof } = SHELL, down = -Math.asin((DROP / (SHUTTLE_CELL / 40) + BAY.hinge) / BAY.ramp);
  touch(scene, root, 'hull-touch', [wall * 2, roof - BAY.floor, BAY.d], [0, (roof + BAY.floor) / 2, -BAY.d / 2], k);
  const bay = opening(scene, root, 'ramp', [0, BAY.hinge, -BAY.d], k, [Math.PI / 2, down], model.door);
  touch(scene, bay.pivot, 'ramp-shell', [BAY.w, 3, BAY.ramp], [0, 0, -BAY.ramp / 2], k);
  const lid = opening(scene, root, 'cockpit', [0, up(2.732), canopy.from], k, [0, -0.9774], model.lid);
  touch(scene, lid.pivot, 'canopy-touch', [canopy.half * 2, canopy.top - canopy.bottom, canopy.to - canopy.from],
    [0, 0, (canopy.to - canopy.from) / 2], k);
  touch(scene, root, 'nose-touch', [nose.half * 2, nose.top - BAY.floor, nose.to], [0, (nose.top + BAY.floor) / 2, nose.to / 2], k);
  const jets = addJets(scene, root, k), deck = flightDeck(scene, root, k, mat, part, jets);
  // The pilot in its seat, shown while he is aboard.
  const pilot = seatedPerson(scene);
  pilot.parent = root;
  pilot.position.set(0, up(1.95) * k - pilot.legs[0].position.y, u(2.7) * k);
  pilot.setEnabled(false);
  Object.assign(root, {
    bay, canopy: lid, jets, pilot, flightDeck: deck, hinges: [bay, lid, jets], ready: model.ready,
    kind: 'ship', size: { w: 130 * k, h: 2 * BAY.d * k }, parts: [],
  });
  return root;
}
