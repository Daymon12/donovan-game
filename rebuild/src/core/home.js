// Home: moving things around in your station by hand (S52, S38, S6, S35). The player carries one thing at a time
// (save.hands): a crate taken out of a ship slot or off a floor spot, or a chicken picked up from the pen. Carried
// things are kept in the save, so closing the game mid-carry loses nothing (guardrail G9). Every move asks members.js
// first (guardrail G19): in a station you are not a member of, you can do nothing. The pen's room is a rule (G10).
import { RULES } from './rules.js';
import { put, take, drop } from './inventory.js';
import { mayAct } from './members.js';

// The station the player belongs to (their home), or null when they are homeless.
export const homeOf = save => save.stations.find(s => mayAct(s, save.player)) || null;

const chicken = (save, who) => save.chickens.find(c => c.id === who);
const canAct = (save, station) => mayAct(station, save.player) && !save.trip;

// Takes ship slot i into the player's arms. Returns true if they now carry it.
export function fromShip(save, i, station = homeOf(save)) {
  if (!canAct(save, station) || save.hands || !save.ship.slots[i]) return false;
  save.hands = take(save.ship, i);
  if (save.hands.who) chicken(save, save.hands.who).at = 'hands';
  return true;
}

// Puts what the player carries into the ship (a chicken becomes crew). False if the ship has no room for it.
export function intoShip(save, lists, station = homeOf(save)) {
  const held = save.hands;
  if (!canAct(save, station) || !held) return false;
  const fits = box => put(box, lists, held.item, held.count, { who: held.who }) === 0;
  if (!fits(structuredClone(save.ship))) return false; // (tried on a copy first, so a crate never half goes in)
  fits(save.ship);
  if (held.who) chicken(save, held.who).at = 'ship';
  save.hands = null;
  return true;
}

// Floor spot i (a station slot): set a crate down on an empty spot, or pick one up. Chickens live in the pen, not on spots.
export function ontoSpot(save, i, station = homeOf(save)) {
  const held = save.hands;
  if (!canAct(save, station) || !held || held.who || station.floor.slots[i] !== null) return false;
  station.floor.slots[i] = held;
  save.hands = null;
  return true;
}

export function fromSpot(save, i, station = homeOf(save)) {
  if (!canAct(save, station) || save.hands || !station.floor.slots[i]) return false;
  save.hands = take(station.floor, i);
  return true;
}

// The pen holds RULES.penAtFirst chickens (S6). A chicken picked up from it is in the player's arms.
export const penHasRoom = station => station.pen.length < RULES.penAtFirst;

export function fromPen(save, who, station = homeOf(save)) {
  if (!canAct(save, station) || save.hands || !station.pen.includes(who)) return false;
  station.pen = station.pen.filter(id => id !== who);
  save.hands = { item: 'chicken', count: 1, who };
  chicken(save, who).at = 'hands';
  return true;
}

export function intoPen(save, station = homeOf(save)) {
  const held = save.hands;
  if (!canAct(save, station) || !held?.who || !penHasRoom(station)) return false;
  station.pen.push(held.who);
  chicken(save, held.who).at = 'pen';
  save.hands = null;
  return true;
}

// Throwing away (S79, S28): empties ship slot i or floor spot i for good. Never a chicken: each one is someone (G9).
export function throwAway(save, lists, where, i, station = homeOf(save)) {
  if (!canAct(save, station)) return false;
  const box = where === 'ship' ? save.ship : where === 'spot' ? station.floor : null;
  return !!box && drop(box, lists, i);
}

// The changing room (S55): the next look in the skins list.
export function nextSkin(save, lists) {
  const ids = lists.all('skins').map(s => s.id);
  save.skin = ids[(ids.indexOf(save.skin) + 1) % ids.length];
  return save.skin;
}
