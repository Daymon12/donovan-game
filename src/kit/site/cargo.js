// The station's things, drawn from the save (S52, S38: inventory is real things in the world): the ship's slots as a
// row of pads always in view in front of it (S94: hidden slots left nothing to find), a crate on every filled floor
// spot, the loose crates on the open floor (S111), and whatever the player carries, held out in front of them in both
// hands (S103). refresh() redraws them all from the save after every move; ground() only the loose things, and pile(node) the pieces
// of a bundle the Force carries (S262), so what floats is never drawn again under the Force.
import { makeCargoItem, makeCrate } from '../crate.js';
import { looseOf } from '../../core/home.js';
import { makeHen } from '../hen.js';
import { modelRoot } from '../paint.js';
import { makePad } from '../pad.js';
import { TUNING } from './tuning.js';
import { chickenIds } from '../../core/inventory.js';
import { can } from '../../core/groups.js';

// A model of what a slot holds: a hen for a chicken, a crate for anything else.
export function thing(scene, lists, save, slot) {
  const node = slot.who ? makeHen(scene, save.chickens.find(c => c.id === slot.who))
    : slot.single ? makeCargoItem(scene, slot.item, slot)
      : makeCrate(scene, { item: slot.item ? lists.get('items', slot.item) : null, count: slot.count });
  if (slot.who) node.who = slot.who;
  node.rotation.y = Number.isFinite(slot.turn) ? slot.turn : 0;
  return node;
}

// A box of chickens (S216): an open crate, the size of every crate, with the chickens standing in it and their heads over its sides;
// with nobody in it (its chickens are out on a planet), the empty crate waiting for them.
export function henCrate(scene, lists, save, ids = []) {
  const crate = makeCrate(scene, { item: lists.get('items', 'chicken'), count: ids.length }), C = TUNING.henCrate;
  crate.setOpen(true);
  ids.forEach((who, i) => {
    const hen = thing(scene, lists, save, { item: 'chicken', who });
    hen.parent = crate;
    hen.kind = null;
    hen.scaling.setAll(C.scale);
    hen.position.set(...C.spots[i % C.spots.length]);
    hen.rotation.y = i * 1.3;
  });
  return crate;
}

// What stands on a ship's circle: a crate, or a box of chickens.
export const padCargo = (scene, lists, save, slot) => (slot.who ? henCrate(scene, lists, save, chickenIds(slot)) : thing(scene, lists, save, slot));

// layout: where the ship stands (its row of slots is in front of it, layout.js).
// binOpen(): whether the ship's cargo bin is open: its circles show only then (S129).
export function createCargo(scene, { lists, save, station, player, layout, binOpen = () => true, parent = null }) {
  let shown = [];
  // Its chickens are out on the planet (S216): the empty box waits on its circle for them.
  const out = i => save.chickens.some(c => c.at === 'station' && c.roam?.station === station.id && c.roam.box === i);
  const clear = () => { shown.forEach(n => n.dispose()); shown = []; };
  const pads = () => binOpen() && save.ship.slots.forEach((slot, i) => {
    const pad = modelRoot('slot', scene);
    pad.parent = parent;
    const at = layout.slot(i, save.ship.slots.length);
    pad.position.set(at.x, 0, at.z);
    makePad(scene, pad, TUNING.slots.pad);
    pad.kind = 'slot';
    pad.slot = i;
    shown.push(pad);
    if (!slot && !out(i)) return;
    const item = slot ? padCargo(scene, lists, save, slot) : henCrate(scene, lists, save);
    item.parent = pad;
    item.scaling?.setAll?.(TUNING.slots.fit); // (inside its circle)
    item.position.set(0, 3, 0);
    item.kind = null; // (a tap on it is a tap on its slot)
    pad.item = item;
  });
  // Crates left on the open floor, each where it was set down (S111). node.loose is its place in the station's list.
  const loose = () => looseOf(station).forEach((c, i) => {
    const crate = thing(scene, lists, save, c);
    crate.parent = parent;
    crate.position.set(c.x, 0, c.z);
    crate.loose = i;
    if (c.single) crate.kind = 'loose-item';
    shown.push(crate);
  });
  const held = () => {
    player.carrying = !!save.hands && !api.forcing && !can(save.hands.item, 'pack'); // (arms out; never hold capsules in hands)
    if (!save.hands) return;
    const item = thing(scene, lists, save, save.hands);
    item.parent = player;
    item.scaling.setAll(TUNING.hands.scale);
    item.position.set(0, TUNING.hands.y, TUNING.hands.z);
    item.kind = 'held';
    pile(item);
    shown.push(item);
  };
  const refresh = () => { clear(); pads(); loose(); held(); };
  // A bundle's pieces (S262): one model on node, the rest heaped round it, as many as save.hands.count.
  const pile = node => {
    const want = Math.max(0, (save.hands?.single ? save.hands.count ?? 1 : 1) - 1), P = TUNING.bundle;
    node.pile ??= [];
    while (node.pile.length > want) node.pile.pop().dispose();
    while (node.pile.length < want) {
      const k = node.pile.length + 1, piece = makeCargoItem(scene, save.hands.item);
      Object.assign(piece, { parent: node, kind: null });
      piece.position.set(Math.sin(k * 2.4) * P.gap * Math.sqrt(k) * 0.5, P.rise * Math.floor(k / 5), Math.cos(k * 2.4) * P.gap * Math.sqrt(k) * 0.5);
      piece.rotation.y = k * 0.9;
      node.pile.push(piece);
    }
  };
  const ground = () => {
    shown = shown.filter(n => (n.loose === undefined ? true : (n.dispose(), false)));
    loose();
  };
  // A slot's thing leaves its circle (the loading animation carries it off from there), or comes back.
  const showItem = (i, on) => shown.find(n => n.kind === 'slot' && n.slot === i)?.item?.setEnabled(on);
  // The ship is held in the air at pose ({ x, z, turn }): its circles, and what is in them, move with it.
  const follow = pose => shown.filter(n => n.kind === 'slot').forEach(pad => {
    const at = layout.slot(pad.slot, save.ship.slots.length, pose);
    pad.position.set(at.x, 0, at.z);
  });
  const api = {
    refresh,
    ground,
    pile,
    showItem,
    follow,
    nodes: () => shown,
    forcing: false, // (true while the player lifts something with the force: it floats instead of being carried, force.js)
  };
  refresh();
  return api;
}
