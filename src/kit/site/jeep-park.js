// The jeep and the ship (S139): the parking square behind the ship's cargo ramp (drawn as a white outline, it moves with the ship),
// the jeep driving itself into the bay (it drives to the foot of the ramp, climbs it and goes in; the bay shuts and it is
// inside) and out again (the bay opens, it backs down the ramp onto the square), and where the jeep is kept in the save
// (core/home.js placeJeep): on either parking rectangle, on the floor, or in the ship. A jeep at some other place is absent here:
// hidden, and nothing can reach it (S343).
import { createGrid } from '../grid.js';
import { SIZE } from '../jeep.js';
import { jeepOf, jeepOnShip, jeepHere, placeJeep } from '../../core/home.js';
import { BAY } from '../ship/blue-ship.js';
import { TUNING } from './tuning.js';
import { PARKING_IDS } from './layout.js';

const PULSE_MS = 700;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Moves the jeep along points { x, z } at `speed`, resting on the ground at its front and its back (ground(x, z): the floor, the ramp, the
// bay), so it tips over the ramp's foot and its top and neither end goes into it; back: reversing. done() runs at the last point.
function createPath(jeep, ground) {
  const rest = () => {
    const { x, z } = jeep.position, sin = Math.sin(jeep.rotation.y), cos = Math.cos(jeep.rotation.y);
    const front = ground(x + sin * SIZE.front, z + cos * SIZE.front), rear = ground(x - sin * SIZE.rear, z - cos * SIZE.rear);
    jeep.rotation.x = -Math.atan2(front - rear, SIZE.l);
    jeep.position.y = Math.max(rear + (front - rear) * SIZE.rear / SIZE.l, ground(x, z));
  };
  let points = [], at = 0, back = false, done = null, along = 0;
  return {
    get active() {
      return points.length > 0;
    },
    start(list, then, reverse = false) {
      [points, at, back, done, along] = [list, 0, reverse, then, 0];
      jeep.position.set(list[0].x, 0, list[0].z);
      rest();
    },
    update(dtMs) {
      if (!points.length) return;
      const from = points[at], to = points[at + 1], len = dist(from, to) || 1;
      along = Math.min(len, along + (TUNING.jeep.speed * dtMs) / 1000);
      const t = along / len;
      jeep.position.set(from.x + (to.x - from.x) * t, 0, from.z + (to.z - from.z) * t);
      rest();
      for (const w of jeep.wheels) w.rotation.x += ((back ? -1 : 1) * TUNING.jeep.speed * dtMs) / 12000;
      if (along < len) return;
      along = 0;
      if (++at < points.length - 1) return;
      points = [];
      jeep.rotation.x = 0;
      done?.();
    },
  };
}

// How far off the ship's middle line the jeep may be and still drive in (S612: its size never shuts it out of the ship).
const LINED = 6;

export function createParking({ scene, s, game, kit }) {
  const { jeep, drive } = kit, L = s.layout, save = game.save, here = s.station;
  const grid = createGrid(scene, 'jeepSquare', s.root ?? null), path = createPath(jeep, (x, z) => api.groundAt(x, z));
  const stationGrid = createGrid(scene, 'stationJeepSquare', s.root ?? null);
  let phase = null, inside = false; // phase: null, 'approach' (driving to the ramp), 'in' or 'out' (on the ramp)
  let pulse = 0, pulsing = null, parking = null, parkMs = 0;
  let finish = null, holdOpen = false; // (what to do once the jeep is in the ship; whether it leaves the bay open)
  let parked = 'square', facingOut = false, absent = false;
  const keep = () => game.keep?.();
  const bayY = local => TUNING.ship.y + local * TUNING.ship.cell / 40;
  const at = (which, y = 0) => ({ ...L.rampPoint(which), y });
  // The square's outline, which swells for a moment when it is tapped so you can see the tap landed.
  const outline = (where, drawing) => {
    const { x, z, w, d } = L.jeepSpot(where);
    const grow = pulsing === where ? 1 + 0.3 * Math.sin(Math.PI * (pulse / PULSE_MS)) : 1;
    drawing.show([{ x, z, w: Math.round(w * grow), d: Math.round(d * grow), bad: false }]);
  };
  const park = where => placeJeep(save, { at: where, x: jeep.position.x, z: jeep.position.z, turn: jeep.rotation.y, facingOut }, here);
  const dockHeading = () => L.get('ship').turn + (facingOut ? Math.PI : 0);
  const alignedOut = () => Math.cos(jeep.rotation.y - L.get('ship').turn) < -0.95;
  const snapTarget = pt => {
    if (!L.parks('jeep')) return null;
    const ship = dist(pt, L.jeepSpot()), station = dist(pt, L.jeepSpot('station'));
    if (Math.min(ship, station) > TUNING.jeep.snap) return null;
    return ship <= station ? 'square' : 'station';
  };
  const finishParking = where => {
    phase = null;
    parking = null;
    api.toSquare(where);
    park(where);
    keep();
  };
  const startRamp = from => {
    phase = 'in';
    drive.place(from.x, from.z, dockHeading());
    path.start([from, at('hinge', bayY(BAY.hinge)), at('inside', bayY(BAY.floor))], () => {
      phase = null;
      inside = true;
      if (!holdOpen) s.ship.bay.set(false);
      if (!finish) s.cargo.refresh();
      if (kit.driving && !holdOpen) kit.leave(L.shipFront());
      park('ship');
      s.jeepFlock?.stowRig();
      keep();
      finish?.();
      finish = null;
    }, facingOut);
  };
  const api = {
    kit,
    get busy() {
      return phase !== null;
    },
    get inside() {
      return inside;
    },
    // The jeep is at some other place (S343): left on another dock or in his station, not in this ship.
    get absent() {
      return absent;
    },
    get phase() {
      return phase;
    },
    // How high the ground is at (x, z) while the jeep climbs into the ship or out, or stands in it: the floor, then the ramp
    // up to its hinge, then the bay's floor (a towed trailer's wheels roll on it, S339). Otherwise the floor.
    groundAt(x, z) {
      if (phase !== 'in' && phase !== 'out' && !inside) return 0;
      const foot = at('foot'), hinge = at('hinge'), dx = hinge.x - foot.x, dz = hinge.z - foot.z;
      const t = ((x - foot.x) * dx + (z - foot.z) * dz) / (dx * dx + dz * dz || 1);
      if (t <= 0) return 0;
      return t < 1 ? bayY(BAY.hinge) * t : bayY(BAY.floor) + (inside ? s.ship.position.y - TUNING.ship.y : 0);
    },
    // Sets the jeep on its square, facing the ship, whatever way it was turned.
    toSquare(where = 'square', out = false) {
      parked = where;
      facingOut = where === 'square' && out;
      const spot = L.jeepSpot(where);
      drive.place(spot.x, spot.z, spot.turn + (facingOut ? Math.PI : 0));
      jeep.position.y = 0;
    },
    // Where the jeep is saved to be when the station opens: on its square unless it was left on the floor or is in the ship.
    restore() {
      const saved = jeepOf(here);
      const aboard = jeepOnShip(save.ship);
      absent = !jeepHere(save, here);
      jeep.setEnabled(!absent);
      if (absent) parked = null;
      else if (aboard) {
        parked = null;
        inside = true;
        facingOut = aboard?.facingOut === true;
        api.followShip();
        if (save.ship.trailer) { s.ship.bay.set(false, true); s.cargo.refresh(); }
      } else if (saved?.at === 'floor') {
        parked = null;
        drive.place(saved.x, saved.z, saved.turn);
      } else api.toSquare(saved?.at === 'station' ? 'station' : 'square', saved?.facingOut === true && saved?.at === 'square');
    },
    // The jeep goes to the ship: to the foot of the ramp, up it and in; the bay shuts behind it.
    // Parked in the hold: it stands on the floor of the bay, wherever the ship is, facing the opening's way.
    followShip() {
      const y = bayY(BAY.floor), p = at('inside', y);
      drive.place(p.x, p.z, dockHeading());
      jeep.position.y = y + (s.ship.position.y - TUNING.ship.y); // (it rises with the ship when it lifts off)
    },
    get onSquare() {
      return parked === 'square';
    },
    get parked() { return parked; },
    get facingOut() { return facingOut; },
    snapTarget,
    tryRamp(before) {
      if (absent || inside || phase || s.shipFloating || s.ship.parts.length || !s.ship.bay.open || s.ship.bay.amount < 0.96) return;
      const frame = point => L.inFrame('ship', point);
      const p = frame(jeep.position), foot = frame(at('foot')).z;
      const linedUp = Math.abs(p.x) <= Math.max(LINED, (BAY.w * TUNING.ship.cell / 40 - SIZE.w) / 2);
      const alignment = Math.cos(jeep.rotation.y - L.get('ship').turn);
      if (s.trailer?.towing() && alignment < 0) return;
      const entering = p.z > frame(before).z && Math.abs(alignment) > 0.95;
      const end = p.z + (alignment < 0 ? SIZE.rear : SIZE.front); // (its end that goes in first: a little way up, the ship takes it on)
      if (linedUp && entering && end >= foot + 12 && p.z <= foot + 20) s.loading.rampEntry(alignment < 0);
    },
    leaveAtStation() {
      if (absent || inside || parked) return;
      finishParking('station');
    },
    get parkingAtStation() { return phase === 'park' && parking === 'station'; },
    // It is off its square (someone climbed in, or it is lifted).
    leaveSquare() {
      parked = null;
    },
    // quiet: the loading animation looks after the circles; then() runs when the jeep is in and the bay is shut.
    // A tap on the square: the jeep drives itself there and parks, whatever way it is turned. It does not unload anything: a jeep in
    // the ship stays in it. If he is driving it he stays in the seat.
    parkJeep(where = 'square') {
      pulse = PULSE_MS;
      pulsing = where;
      if (phase || inside || absent) return;
      parked = null;
      parking = where;
      phase = 'park';
      const spot = L.jeepSpot(where);
      parkMs = 2000 + (1000 * dist(jeep.position, spot)) / TUNING.jeep.speed;
      drive.goTo(spot);
    },
    // keepOpen: leave the bay open when it is in (the cargo still has to go in after it).
    driveIn({ quiet = false, keepOpen = false, then = null, fromRamp = false, backIn } = {}) {
      if (phase || inside || absent) return;
      facingOut = !s.trailer?.towing() && (backIn ?? (api.onSquare ? facingOut : alignedOut() && dist(jeep.position, L.jeepSpot()) < 60));
      s.jeepFlock?.prepareRig();
      parked = null;
      finish = then;
      holdOpen = keepOpen;
      s.ship.bay.set(true);
      if (!quiet) s.cargo.refresh();
      if (fromRamp) return startRamp({ x: jeep.position.x, z: jeep.position.z, y: jeep.position.y });
      phase = 'approach';
      drive.goTo(at('approach'), { reverse: facingOut && alignedOut() });
    },
    // The jeep drives out of the bay, down the ramp and onto its square.
    driveOut({ quiet = false, then = null } = {}) {
      if (phase || !inside) return;
      s.ship.bay.set(true);
      if (!quiet) s.cargo.refresh(); // (the bin is open: its circles are there)
      inside = false;
      phase = 'out';
      const spot = L.jeepSpot();
      drive.place(at('inside').x, at('inside').z, dockHeading());
      path.start([at('inside', bayY(BAY.floor)), at('hinge', bayY(BAY.hinge)), at('foot'), { x: spot.x, z: spot.z, y: 0 }], () => {
        phase = null;
        api.toSquare('square', facingOut);
        s.jeepFlock?.rollOut();
        park('square');
        keep();
        then?.();
      }, !facingOut);
    },
    // Lets go of a jeep that was moved with the force: onto the square if it was put near it (at the right angle), else where it is.
    put(pt) {
      const where = snapTarget(pt);
      if (where) {
        api.toSquare(where);
        park(where);
      } else {
        parked = null;
        drive.place(pt.x, pt.z, jeep.rotation.y);
        jeep.position.y = 0;
        park('floor');
      }
      keep();
    },
    update(dtMs) {
      pulse = Math.max(0, pulse - dtMs);
      if (s.parkingPads?.moving(PARKING_IDS[0]) || !L.parks('jeep')) stationGrid.hide();
      else outline('station', stationGrid);
      if (inside || !L.parks('jeep')) grid.hide();
      else outline('square', grid);
      if (parked && !phase && !inside && !kit.driving && !kit.floating) api.toSquare(parked, facingOut);
      if (inside && !phase) api.followShip(); // (and in the hold it goes with the ship)
      if (absent) return path.update(dtMs);
      if (phase === 'approach' && dist(jeep.position, at('approach')) < 30) startRamp(at('foot'));
      if (phase === 'park') {
        parkMs -= dtMs;
        // Put the jeep away even if cargo blocks its route across the station floor.
        if (dist(jeep.position, L.jeepSpot(parking)) < 16 || (parking === 'station' && parkMs <= 0)) finishParking(parking);
      }
      path.update(dtMs);
    },
  };
  return api;
}
