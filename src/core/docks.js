// What the small ship carries on it (S296, S302, S304), the save's: its weapons, one per socket (nose, left wing, right wing), the turret
// in the nose from the start; and its thruster colour, blue flying faster. And the name of the dock a place's ship stands at.
// A waypoint names the physical pad.
export const dockWaypoint = ({ x, z }) => `${x},${z}`;
export const SHIP_WEAPONS = Object.freeze(['turret']);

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
