// Home: moving things around in your station by hand (S52, S38, S6, S35). The player carries one thing at a time
// (save.hands): a crate taken out of a ship slot or off the open floor. A chicken is never carried: it is in save.hands only
// while the Force holds it up (S418), and a save loaded with one there puts it back (chickenOutOfHands). Carried things are
// kept in the save, so closing the game mid-carry loses nothing (guardrail G9). Every move asks members.js
// first (guardrail G19): in a station you are not a member of, you can do nothing. The pen's room is a rule (G10).
import { RULES } from './rules.js';
import { chickenIds, put, take, drop, putChicken, takeChicken } from './inventory.js';
import { mayAct } from './members.js';
import { chickenRank, LEADER_RANK } from './chickens.js';

// The station the player belongs to (their home), or null when they are homeless.
export const homeOf = save => save.stations.find(s => mayAct(s, save.player)) || null;

const chicken = (save, who) => save.chickens.find(c => c.id === who);
const canAct = (save, station) => mayAct(station, save.player) && !save.trip;

// Takes ship slot i into the player's arms. Returns true if they now carry it.
export function fromShip(save, i, station = homeOf(save)) {
  if (!canAct(save, station) || save.hands || !save.ship.slots[i]) return false;
  save.hands = save.ship.slots[i].who ? takeChicken(save.ship, i) : take(save.ship, i);
  if (save.hands.who) chicken(save, save.hands.who).at = 'hands';
  return true;
}

// Puts what the player carries into the ship (a chicken becomes crew). False if the ship has no room for it.
export function intoShip(save, lists, station = homeOf(save)) {
  const held = save.hands;
  if (!canAct(save, station) || !held?.item || held.tool) return false; // (an empty crate stays where it was built, S231; a tool is no cargo)
  if (held.who) {
    if (!putChicken(save.ship, lists, save.chickens, held.who)) return false;
    putChickenAt(chicken(save, held.who), 'ship');
    save.hands = null;
    return true;
  }
  const fits = box => put(box, lists, held.item, held.count, { single: held.single, holds: held.holds }) === 0;
  if (!fits(structuredClone(save.ship))) return false; // (tried on a copy first, so a crate never half goes in)
  fits(save.ship);
  save.hands = null;
  return true;
}

// Crates left on the open floor (S111; there are no floor spots, S250): the station's list of { item, count, x, z }, at most RULES.looseAtFirst.
export const looseOf = station => (station.floor.loose ??= []);
// (A single piece, like a log, lies on the floor without taking a crate's place.) A crate built at a workbench (S231) is made: emptied
// on the floor it stays there as an empty crate, { item: null, count: 0, made: true }, which only moves about on the ground.
export const looseCrates = station => looseOf(station).filter(c => !c.single).length;

// A box's contents move one unit at a time. The source locates the same box until the gesture finishes.
export function takeBoxItem(save, source, station = homeOf(save)) {
  const { box, slots, index, loose } = source;
  if (!canAct(save, station) || save.hands || slots[index] !== box || box.who || box.count < 1) return false;
  save.hands = { item: box.item, count: 1, single: true };
  if (box.count > 1) box.count--;
  else if (box.made || source.room) Object.assign(box, { item: null, count: 0 }); // (a built crate or a storage stays, empty)
  else if (loose) slots.splice(index, 1);
  else slots[index] = null;
  return true;
}

export function canPutBoxItem(save, lists, source, station = homeOf(save)) {
  const { box, slots, index, trailer } = source, held = save.hands;
  if (!canAct(save, station) || !held || held.tool || held.holds || slots[index] !== box) return false; // (a capsule is no crate's piece)
  if (box.item !== held.item && (box.item || box.who || held.who)) return false;
  if (box.who) {
    const hen = held.who && chicken(save, held.who);
    return !!(trailer && !save.ship.trailer && hen && chickenRank(hen) < LEADER_RANK && box.count < RULES.shipChickenPerSlot
      && !chickenIds(box).includes(held.who));
  }
  return !!held.single && held.count === 1 && box.count < (source.room ?? lists.get('items', held.item).stack); // (room: a storage's, S230)
}

export function putBoxItem(save, lists, source, station = homeOf(save)) {
  if (!canPutBoxItem(save, lists, source, station)) return false;
  const { who } = save.hands, { box } = source;
  if (who) {
    (box.companions ??= []).push(who);
    putChickenAt(chicken(save, who), 'trailer');
  }
  box.item = save.hands.item; // (an empty box takes the kind of its first)
  box.count++;
  save.hands = null;
  return true;
}

export function returnBoxItem(save, source, station = homeOf(save)) {
  const { box, slots, index, loose } = source, held = save.hands;
  if (!canAct(save, station) || !held?.single || (box.item && held.item !== box.item)) return false;
  if (slots.includes(box)) Object.assign(box, { item: held.item, count: box.count + 1 });
  else if (loose) slots.splice(index, 0, box);
  else if (slots[index] === null) slots[index] = box;
  else return false;
  save.hands = null;
  return true;
}

// The loose crates for which near(x, z) is true go into the ship's free slots (S147: loading sweeps up what lies round the ship). One that
// has no room stays where it is. Returns how many went in.
export function scoopLoose(save, lists, near, station = homeOf(save)) {
  if (!canAct(save, station)) return 0;
  let n = 0;
  const loose = looseOf(station);
  for (let i = loose.length - 1; i >= 0; i--) {
    const { item, count, x, z, single, holds } = loose[i];
    if (!item || loose[i].tool || !near(x, z) || put(structuredClone(save.ship), lists, item, count, { single, holds }) !== 0) continue;
    put(save.ship, lists, item, count, { single, holds });
    loose.splice(i, 1);
    n++;
  }
  return n;
}

// Sets what the player carries down on the open floor at { x, z }. False when the floor has no room for another loose crate.
export function ontoFloor(save, at, station = homeOf(save)) {
  const held = save.hands;
  if (!canAct(save, station) || !held || held.who || (!held.single && looseCrates(station) >= RULES.looseAtFirst)) return false;
  looseOf(station).push({ ...held, x: at.x, z: at.z });
  save.hands = null;
  return true;
}

// Picks up loose crate i from the open floor.
export function fromFloor(save, i, station = homeOf(save)) {
  if (!canAct(save, station) || save.hands || !looseOf(station)[i]) return false;
  const { x, z, ...held } = looseOf(station).splice(i, 1)[0];
  save.hands = held;
  return true;
}

// Where the station's buildings and the ship stand and how they are turned (S122): the station's saved layout, { id: { x, z,
// turn } }, empty until something is moved (the place builds its own default from its tuning). Core only keeps it; where a
// building may go is the place's rule (it knows the room).
export const layoutOf = station => (station.layout ??= {});

// Where the jeep is (S139): { at: 'square' | 'station' | 'floor' | 'ship', x, z, turn }, or null until it is moved (the station parks it
// on its square). 'ship' means it is inside the ship's cargo bay.
export const jeepOf = station => station.jeep ?? null;
// Travel carries the ship's own cargo record to other worlds, including the jeep's stowed direction.
export const jeepOnShip = ship => ship.jeep ?? null;
// Is the jeep at this place (S343)? It is in one place only: the ship's hold (wherever the ship is), or on a station's or a planet
// dock's ground. A place's record 'ship' while the ship has none means it left in the ship and was left somewhere else; a dock it never
// came to has no record; the home station's missing record is its square (a new save), and so is any jeep no dock holds (never lost).
const onGround = place => !!place?.jeep && place.jeep.at !== 'ship';
export function jeepHere(save, station) {
  if (save.ship.jeep || onGround(station)) return true;
  return !station.open && !Object.values(save.sites ?? {}).some(onGround);
}

export function placeJeep(save, where, station = homeOf(save)) {
  if (!canAct(save, station)) return false;
  const { at, x = 0, z = 0, turn = 0, facingOut = false } = where;
  station.jeep = { at, x, z, turn, ...(facingOut && at === 'square' ? { facingOut } : {}) };
  if (at === 'ship') save.ship.jeep = { ...save.ship.jeep, facingOut };
  else delete save.ship.jeep;
  return true;
}

// Sets building id down at { x, z, turn }. False for someone who is not a member of this station.
export function placeBuilding(save, id, at, station = homeOf(save)) {
  if (!canAct(save, station)) return false;
  layoutOf(station)[id] = { x: at.x, z: at.z, turn: at.turn };
  return true;
}

// Flings what the player carries away (S111): a crate is gone for good. Never a chicken: each one is someone (G9).
export function flingAway(save, station = homeOf(save)) {
  if (!canAct(save, station) || !save.hands || save.hands.who) return false;
  save.hands = null;
  return true;
}

// Puts what the player carries back into ship slot i, the one it came out of (S118), when that slot is still empty: unlike
// intoShip it never joins another stack. False when the slot is taken or nothing is carried.
export function backIntoShip(save, i, station = homeOf(save)) {
  const held = save.hands;
  if (!canAct(save, station) || !held?.item || save.ship.slots[i] !== null) return false;
  if (held.who) {
    if (!putChicken(save.ship, null, save.chickens, held.who, { emptySlot: i })) return false;
    putChickenAt(chicken(save, held.who), 'ship');
  } else save.ship.slots[i] = { ...held };
  save.hands = null;
  return true;
}

// A loose crate lying near one of the ship's circles goes into the ship when it has room (S148). Returns whether it moved (a crate
// that does not fit stays where it is).
export function looseIntoShip(save, lists, i, station = homeOf(save)) {
  const crate = looseOf(station)[i];
  if (!canAct(save, station) || !crate?.item || crate.tool) return false;
  const how = { single: crate.single, holds: crate.holds };
  if (put(structuredClone(save.ship), lists, crate.item, crate.count, how) !== 0) return false;
  put(save.ship, lists, crate.item, crate.count, how);
  looseOf(station).splice(i, 1);
  return true;
}

// The pen holds RULES.penAtFirst chickens (S6). A chicken picked up from it is in the player's arms.
export const penHasRoom = station => station.pen.length < RULES.penAtFirst;

export function fromPen(save, who, station = homeOf(save)) {
  if (!canAct(save, station) || save.hands || !station.pen.includes(who)) return false;
  station.pen = station.pen.filter(id => id !== who);
  save.hands = { item: 'chicken', count: 1, who };
  putChickenAt(chicken(save, who), 'hands');
  return true;
}

function putChickenAt(hen, at) {
  hen.at = at;
  delete hen.roam;
}

export function takeWalkingChicken(save, who, station = homeOf(save)) {
  const hen = chicken(save, who);
  if (!canAct(save, station) || save.hands || !hen || !(hen.at === 'jeep' || hen.roam?.station === station.id)) return false;
  save.hands = { item: 'chicken', count: 1, who };
  putChickenAt(hen, 'hands');
  return true;
}

export function returnJeepChicken(save, station = homeOf(save)) {
  const who = save.hands?.who;
  if (!canAct(save, station) || who !== 'jeep') return false;
  putChickenAt(chicken(save, who), 'jeep');
  save.hands = null;
  return true;
}

export function letChickenRoam(save, at, { who = save.hands?.who, leader, fromJeep = false, station = homeOf(save) } = {}) {
  if (!canAct(save, station) || !who || ![at.x, at.z].every(Number.isFinite)) return false;
  const hen = chicken(save, who);
  if (!hen) return false;
  if (save.hands?.who === who) save.hands = null;
  else if (leader && station.pen.includes(who)) station.pen = station.pen.filter(id => id !== who);
  else if (!fromJeep || hen.at !== 'jeep') return false;
  hen.at = 'station';
  hen.roam = { station: station.id, x: at.x, z: at.z, ...(leader ? { leader } : {}) };
  return true;
}

export function penWalkingChicken(save, who, station = homeOf(save)) {
  const hen = chicken(save, who);
  if (!canAct(save, station) || !hen || !penHasRoom(station) || !(hen.at === 'jeep' || hen.roam?.station === station.id)) return false;
  station.pen.push(who);
  putChickenAt(hen, 'pen');
  return true;
}

export function boardShipChicken(save, lists, who, station = homeOf(save)) {
  const hen = chicken(save, who);
  if (!canAct(save, station) || !hen || !(hen.at === 'jeep' || hen.roam?.station === station.id)) return false;
  if (!putChicken(save.ship, lists, save.chickens, who)) return false;
  putChickenAt(hen, 'ship');
  return true;
}

// On a planet's dock (S216): one chicken hops out of its box in ship slot i onto the ground at `at` and roams there, remembering its
// box. Gives who hopped out, or null.
export function hopOutOfShip(save, i, at, station = homeOf(save)) {
  if (!canAct(save, station)) return null;
  const out = takeChicken(save.ship, i);
  if (!out) return null;
  const hen = chicken(save, out.who);
  hen.at = 'station';
  hen.roam = { station: station.id, x: at.x, z: at.z, box: i };
  return out.who;
}

// And back in (S216): into the box it came out of (a new box on that circle if it is empty), else wherever there is room.
export function hopIntoShip(save, lists, who, station = homeOf(save)) {
  const hen = chicken(save, who), box = hen?.roam?.box;
  if (!canAct(save, station) || hen?.roam?.station !== station.id) return false;
  const own = Number.isInteger(box) && save.ship.slots[box] === null
    ? putChicken(save.ship, lists, save.chickens, who, { emptySlot: box }) : putChicken(save.ship, lists, save.chickens, who, { into: box });
  if (!own && !putChicken(save.ship, lists, save.chickens, who)) return false;
  putChickenAt(hen, 'ship');
  return true;
}

export function intoPen(save, station = homeOf(save)) {
  const held = save.hands;
  if (!canAct(save, station) || !held?.who || !penHasRoom(station)) return false;
  station.pen.push(held.who);
  putChickenAt(chicken(save, held.who), 'pen');
  save.hands = null;
  return true;
}

// A chicken left in his hands (an old save from when he carried them, or one kept while the Force held it) goes back (S418): the
// jeep's own to the jeep, any other into his station's pen while it has room, else onto its floor, where it walks home.
export function chickenOutOfHands(save) {
  const who = save.hands?.who, hen = who && chicken(save, who), station = homeOf(save);
  if (!who) return save;
  save.hands = null;
  if (!hen) return save;
  if (who === 'jeep') putChickenAt(hen, 'jeep');
  else if (station && penHasRoom(station) && !station.pen.includes(who)) {
    station.pen.push(who);
    putChickenAt(hen, 'pen');
  } else if (station) Object.assign(hen, { at: 'station', roam: { station: station.id, x: 0, z: 0 } });
  return save;
}

// Throwing away (S79, S28): empties ship slot i or loose crate i on the floor for good. Never a chicken: each one is someone (G9).
export function throwAway(save, lists, where, i, station = homeOf(save)) {
  if (!canAct(save, station)) return false;
  if (where === 'floor') return !!looseOf(station).splice(i, 1).length;
  return where === 'ship' && drop(save.ship, lists, i);
}

// The changing room (S55): the next look in the skins list.
export function nextSkin(save, lists) {
  const ids = lists.all('skins').map(s => s.id);
  save.skin = ids[(ids.indexOf(save.skin) + 1) % ids.length];
  return save.skin;
}
