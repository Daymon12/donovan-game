// Docks built from the flying ship (S294, S297): the ship's own build list, paid only from what its cargo slots carry, never from the
// storages on the ground; at the station and on planets alike. Only the dock is on it (the metal frame the ship parks at, for testing,
// so the ship can land at the zombie area); it costs RULES.dockLogs logs. A place keeps the docks built on it as { x, z, turn } in
// station.docks; the ship's own spot (layout.ship) is the dock it stands at. Landing at a built dock swaps the two: the ship's spot
// moves there, and the dock it left stands on as a built one (moveToDock). The ship's weapons (S296, S302) are the save's, one
// per socket (nose, left wing, right wing), the turret in the nose from the start; its thruster colour (S304) too, blue flying faster.
import { RULES } from './rules.js';
import { mayAct } from './members.js';
import { layoutOf } from './home.js';

const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
export const docksOf = station => (station.docks ??= []);
// A waypoint names the physical pad. Promoting a built pad to the active dock swaps records, not pad positions.
export const dockWaypoint = ({ x, z }) => `${x},${z}`;
// What the ship builds, and what each costs from its cargo: [item, rule].
export const SHIP_BUILDS = Object.freeze({ scaffold: Object.freeze(['log', 'dockLogs']) });
export const SHIP_WEAPONS = Object.freeze(['turret']);
export const shipBuildCost = kind => RULES[SHIP_BUILDS[kind]?.[1]] ?? Infinity;
// How many of item the ship's cargo slots hold.
export const inCargo = (save, item) => save.ship.slots.reduce((n, box) => n + (box?.item === item && !box.who ? box.count : 0), 0);
export const canShipBuild = (save, kind) => !!SHIP_BUILDS[kind] && inCargo(save, SHIP_BUILDS[kind][0]) >= shipBuildCost(kind);

// Takes n of item out of the ship's slots, emptied slots freed; false (nothing taken) when it holds fewer.
function payFromCargo(save, item, n) {
  if (inCargo(save, item) < n) return false;
  let owed = n;
  save.ship.slots.forEach((box, i, slots) => {
    if (!owed || box?.item !== item || box.who) return;
    const paid = Math.min(owed, box.count);
    owed -= paid;
    if (box.count > paid) box.count -= paid;
    else slots[i] = null;
  });
  return true;
}

// Builds a dock at { x, z, turn } from the ship's cargo. False (nothing paid) when it cannot be afforded or he may not.
export function buildDock(save, station, at) {
  if (!canAct(save, station) || !payFromCargo(save, SHIP_BUILDS.scaffold[0], shipBuildCost('scaffold'))) return false;
  docksOf(station).push({ x: at.x, z: at.z, turn: at.turn ?? 0 });
  return true;
}

// The ship lands at built dock i: its spot becomes that dock's, and the dock it left (its spot before) is a built one in its place.
export function moveToDock(save, station, i, here) {
  const docks = docksOf(station), there = docks[i];
  if (!canAct(save, station) || !there) return false;
  docks[i] = { x: here.x, z: here.z, turn: here.turn ?? 0 };
  layoutOf(station).ship = { x: there.x, z: there.z, turn: there.turn };
  return true;
}

// The ship's weapon sockets (S302): nose, left wing, right wing; each empty or one of SHIP_WEAPONS, the turret in the nose from the start.
// An old save's single weapon (S296) goes in the nose.
export const SHIP_SOCKETS = 3;
export function weaponsOf(save) {
  const ship = save.ship;
  if (!Array.isArray(ship.weapons)) ship.weapons = [ship.weapon ?? SHIP_WEAPONS[0], ...Array(SHIP_SOCKETS - 1).fill(null)];
  delete ship.weapon;
  return ship.weapons;
}
// The weapon in use: the first socket that has one.
export const weaponOf = save => weaponsOf(save).find(Boolean) ?? null;
// Puts weapon id in socket i (0 nose, 1 and 2 the wings); the same weapon again takes it out.
export function chooseWeapon(save, id, i = 0) {
  if (!SHIP_WEAPONS.includes(id) || !(i >= 0 && i < SHIP_SOCKETS)) return false;
  const weapons = weaponsOf(save);
  weapons[i] = weapons[i] === id ? null : id;
  return true;
}

// The thruster colours (S304): each with its two flame colours (outer, inner) and how much faster the ship flies with it.
export const THRUSTERS = Object.freeze({
  orange: Object.freeze({ flame: Object.freeze(['#ff2a1a', '#ffb02e']), speed: 1 }),
  blue: Object.freeze({ flame: Object.freeze(['#1f6bff', '#9fe6ff']), speed: 1.35 }),
});
export const thrusterOf = save => (THRUSTERS[save.ship.thruster] ? save.ship.thruster : 'orange');
export function chooseThruster(save, id) {
  if (!THRUSTERS[id]) return false;
  save.ship.thruster = id;
  return true;
}
