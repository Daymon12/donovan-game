// The site test world shared by the landing site's test files (src/kit/site/): the fake Babylon and page, the stock lists, a save, and
// enter(), which enters a plain floor with a landing site on it and a fake canvas (tap, gesture and byKind work on what is under the
// finger). The floor is no place of the game: the big ship and chicken planet are landing sites too, so what is tested here holds there.
import fixture from './fixture.cjs';
import { install as installBabylon } from './fake-babylon.mjs';
import { install as installDom, fire } from './fake-dom.mjs';
import { vehiclesOut } from './vehicles-out.mjs';

export const { run, assert } = fixture;
installBabylon();
installDom();
await import('./maps.mjs'); // (the Blender maps, read from disk as the game loads them at start-up)
const { createSite, updateSite } = await import('../../src/kit/site/site.js');
const { TUNING } = await import('../../src/kit/site/tuning.js');
const { stationBlockers, standBy } = await import('../../src/kit/site/solids.js');
const { stationSignals } = await import('../../src/kit/site/touch.js');
const { createLayout, IDS } = await import('../../src/kit/site/layout.js');

// The plain floor as a place: { make() } like a mode.
const station = { make() {
  let s = null, follow = null;
  return {
    enter(world) {
      const ground = () => { BABYLON.MeshBuilder.CreateGround('floor', { width: TUNING.room.width, height: TUNING.room.depth }, world.scene); };
      ({ s, follow } = createSite(world, { ground, origin: 'farm' }));
    },
    update(dtMs) { if (s) updateSite(s, follow, dtMs); },
    exit() { s = follow = null; },
    get camera() { return follow; },
    get parts() { return s; },
  };
} };
const { stockLists } = await import('../../src/core/lists.js');
const { brandNewSave } = await import('../../src/core/new-save.js');
const { upgrade } = await import('../../src/core/save.js');
const { RULES } = await import('../../src/core/rules.js');
const { put, putChicken } = await import('../../src/core/inventory.js');
const home = await import('../../src/core/home.js');
const { trailerOf } = await import('../../src/core/trailer.js');
const { MEMBERS } = await import('../../src/core/groups.js');

// Every kind the Force can lift, as if all had been scanned (S446): the tests of what lifting does start from a scanner that knows
// them all; a brand-new save (upgrade(brandNewSave())) knows only RULES.knownAtFirst, as a new player does.
export const everyKind = () => [...new Set([...Object.keys(MEMBERS), 'crate', ...lists.all('items').map(i => i.id)])];

export const lists = stockLists();
// A save with three chickens aboard the ship and a crate of rocks in it.
export function newSave() {
  const fresh = brandNewSave();
  for (const color of [1, 2, 3]) {
    fresh.chickens.push({ id: `c${color}`, color, xp: 0, age: 1, soldier: false, farmer: false, at: 'ship' });
    putChicken(fresh.ship, lists, fresh.chickens, `c${color}`, { emptySlot: fresh.ship.slots.indexOf(null) });
  }
  const save = upgrade(fresh);
  save.ship = { slots: save.ship.slots.map(x => (x?.who ? x : null)) };
  put(save.ship, lists, 'rock', 4);
  save.known = everyKind();
  return vehiclesOut(save);
}

// The jeep and the hitched trailer driven into the ship's hold at his station, as he packs them to take them away (S343: only what is
// in the ship travels).
export function rigAboard(save) {
  const station = home.homeOf(save);
  save.ship.trailer = { ...trailerOf(save, station), hitched: true };
  delete save.ship.trailer.parking;
  delete station.trailer;
  home.placeJeep(save, { at: 'ship' });
  return save;
}

// Enters the station with a fake canvas; tap(node) taps what is under the finger, then lets the player walk there.
export function enter(save = newSave(), { travel } = {}) {
  const scene = new BABYLON.Scene({}), place = station.make(), ui = document.createElement('div');
  const listeners = {}, kept = [];
  const canvas = { clientWidth: 100, clientHeight: 100, getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
    addEventListener: (t, fn) => { listeners[t] = fn; }, removeEventListener: t => { delete listeners[t]; } };
  const game = { lists, save, travel, keep: () => kept.push(structuredClone(save)), visited: [], visit: level => game.visited.push(level) };
  place.enter({ scene, canvas, ui, game, cleanup: () => {} });
  // The tests of what setting down does let go to set down, as before the hologram's check (S477); its own tests clear this.
  place.parts.dropOnRelease = true;
  const within = (mesh, node) => { for (let n = mesh; n; n = n.parent) if (n === node) return true; return false; };
  const tap = (node, point = node.position) => {
    const mesh = scene.meshes.find(m => within(m, node));
    scene.pickResult = { hit: true, pickedMesh: mesh || null, pickedPoint: point };
    listeners.pointerdown({ pointerId: 1, clientX: 5, clientY: 5 });
    listeners.pointerup({ pointerId: 1, clientX: 5, clientY: 5 });
    for (let i = 0; i < 400; i++) place.update(16);
  };
  const doubleTap = (node, point = node.position) => {
    const mesh = scene.meshes.find(m => within(m, node));
    scene.pickResult = { hit: true, pickedMesh: mesh || null, pickedPoint: point };
    const pointer = { pointerId: 1, clientX: 53, clientY: 53 };
    for (let i = 0; i < 2; i++) {
      listeners.pointerdown(pointer);
      listeners.pointerup(pointer);
    }
    for (let i = 0; i < 400; i++) place.update(16);
  };
  // Any gesture (hold, holdEnd) straight to the station's action map, on what is under the finger.
  const gesture = (type, node) => {
    const mesh = scene.meshes.find(m => within(m, node));
    scene.pickResult = { hit: true, pickedMesh: mesh || null, pickedPoint: node.position };
    place.parts.actions.handle({ type, x: 5, y: 5 });
    for (let i = 0; i < 30; i++) place.update(16);
  };
  // Takes hold of a floating node again and drags it, with the finger still down, to a spot on the floor (two moves, like a finger).
  const moveTo = (node, x, z) => {
    gesture('hold', node);
    const floor = scene.meshes.find(m => m.name === 'floor');
    for (const [px, pz] of [[x + 40, z + 30], [x, z]]) {
      scene.pickResult = { hit: true, pickedMesh: floor, pickedPoint: { x: px, y: 0, z: pz } };
      place.parts.actions.handle({ type: 'holdMove', x: 5, y: 5 });
      for (let i = 0; i < 120; i++) place.update(16);
    }
  };
  const emblem = id => ui.children.find(c => c.className.split(' ').pop() === id);
  // A tap on the right thumbstick (S387): turns what the Force holds. setDown: the finger that dragged it comes up, and it is set
  // down where it floats (buildings have no check mark, S390).
  const turn = () => { place.parts.forceStick.down(1000, 700); place.parts.forceStick.up(); };
  const setDown = () => place.parts.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
  const byKind = kind => scene.nodes.filter(n => n.kind === kind);
  return { game, scene, place, ui, save, kept, tap, doubleTap, gesture, moveTo, emblem, turn, setDown, listeners, s: place.parts, byKind };
}


// The floor with a storage standing on it.
export function withStorage() {
  const world = enter(), { s } = world;
  (s.station.storages ??= []).push({ x: -300, z: -300, turn: 0, slots: [{ item: 'log', count: 3 }] });
  s.station.freeStorageUsed = true;
  s.storages.refresh();
  return world;
}

export { fire, station, TUNING, stationBlockers, standBy, stationSignals, createLayout, IDS };
export { brandNewSave, upgrade, RULES, put, home };
