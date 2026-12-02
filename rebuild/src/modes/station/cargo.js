// The station's things, drawn from the save (S52, S38: inventory is real things in the world): the ship's slots as a
// row of pads in front of it (shown while the ship is open), a crate on every filled floor spot, and whatever the
// player carries, held over their head. refresh() redraws them all from the save after every move.
import { makeCrate } from '../../kit/crate.js';
import { makeHen } from '../../kit/hen.js';
import { modelRoot, place } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

// A model of what a slot holds: a hen for a chicken, a crate for anything else.
function thing(scene, lists, save, slot) {
  if (slot.who) {
    const hen = makeHen(scene, { color: save.chickens.find(c => c.id === slot.who)?.color ?? 0 });
    hen.who = slot.who;
    return hen;
  }
  return makeCrate(scene, { item: lists.get('items', slot.item), count: slot.count });
}

// The x of ship slot i in the row.
export function slotX(i, n) {
  return TUNING.ship.x + (i - (n - 1) / 2) * TUNING.slots.gap;
}

export function createCargo(scene, { lists, save, station, player, spots }) {
  let shown = [], open = false;
  const clear = () => { shown.forEach(n => n.dispose()); shown = []; };
  const pads = () => save.ship.slots.forEach((slot, i) => {
    const pad = modelRoot('slot', scene);
    pad.position.set(slotX(i, save.ship.slots.length), 0, TUNING.ship.z + TUNING.slots.z);
    const s = TUNING.slots.pad;
    place(BABYLON.MeshBuilder.CreateBox('slotPad', { width: s, height: 3, depth: s }, scene), pad.material(slot ? '#2ec4ff' : '#1d5f80'), pad, 0, 1.5, 0);
    pad.kind = 'slot';
    pad.slot = i;
    shown.push(pad);
    if (!slot) return;
    const item = thing(scene, lists, save, slot);
    item.parent = pad;
    item.scaling?.setAll?.(0.8);
    item.position.set(0, 3, 0);
    item.kind = null; // (a tap on it is a tap on its slot)
  });
  const crates = () => station.floor.slots.forEach((slot, i) => {
    if (!slot) return;
    const crate = thing(scene, lists, save, slot);
    crate.parent = spots[i];
    crate.position.set(0, 2, 0);
    crate.spot = i;
    shown.push(crate);
  });
  const held = () => {
    if (!save.hands) return;
    const item = thing(scene, lists, save, save.hands);
    item.parent = player;
    item.position.set(0, 64, 0);
    item.kind = 'held';
    shown.push(item);
  };
  const refresh = () => { clear(); if (open) pads(); crates(); held(); };
  refresh();
  return {
    refresh,
    get open() { return open; },
    setOpen(v) { open = v; refresh(); },
    nodes: () => shown,
  };
}
