// The jeep and the ship (S139): the parking square behind the ship's cargo ramp (drawn as a white outline, it moves with the ship),
// the jeep driving itself into the bay (it drives to the foot of the ramp, climbs it and goes in; the bay shuts and it is
// inside) and out again (the bay opens, it backs down the ramp onto the square), and where the jeep is kept in the save
// (core/home.js placeJeep): on its square, on the floor, or in the ship. The kit's drive (kit/jeep.js) does the ordinary driving.
import { createGrid } from '../../kit/grid.js';
import { jeepOf, placeJeep } from '../../core/home.js';
import { TUNING } from './tuning.js';

const PULSE_MS = 700;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Moves the jeep along points { x, z, y } at `speed`, its height following the points (a ramp); wheels turn as it goes (back:
// reversing). done() runs at the last point.
function createPath(jeep) {
  let points = [], at = 0, back = false, done = null, along = 0;
  return {
    get active() {
      return points.length > 0;
    },
    start(list, then, reverse = false) {
      [points, at, back, done, along] = [list, 0, reverse, then, 0];
      jeep.position.set(list[0].x, list[0].y, list[0].z);
    },
    update(dtMs) {
      if (!points.length) return;
      const from = points[at], to = points[at + 1], len = dist(from, to) || 1;
      along = Math.min(len, along + (TUNING.jeep.speed * dtMs) / 1000);
      const t = along / len;
      jeep.position.set(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t);
      for (const w of jeep.wheels) w.rotation.x += ((back ? -1 : 1) * TUNING.jeep.speed * dtMs) / 12000;
      if (along < len) return;
      along = 0;
      if (++at < points.length - 1) return;
      points = [];
      done?.();
    },
  };
}

export function createParking({ scene, s, game, kit }) {
  const { jeep, drive } = kit, L = s.layout, save = game.save, here = s.station, grid = createGrid(scene, 'jeepSquare'), path = createPath(jeep);
  let phase = null, inside = false; // phase: null, 'approach' (driving to the ramp), 'in' or 'out' (on the ramp)
  let pulse = 0; // (ms left of the square growing a little when it is tapped)
  let finish = null, holdOpen = false; // (what to do once the jeep is in the ship; whether it leaves the bay open)
  let onSquare = true; // (parked on its square: it goes wherever the ship takes the square)
  const keep = () => game.keep?.();
  const floorY = () => TUNING.ship.y - (6 * TUNING.ship.cell) / 40; // (the bay floor: where the ramp's hinge is)
  const at = (which, y = 0) => ({ ...L.rampPoint(which), y });
  // The square's outline, which swells for a moment when it is tapped so you can see the tap landed.
  const outline = () => {
    const { x, z, w, d } = L.jeepSpot(), grow = 1 + 0.3 * Math.sin(Math.PI * (pulse / PULSE_MS));
    grid.show([{ x, z, w: Math.round(w * grow), d: Math.round(d * grow), bad: false }]);
  };
  const park = (where, extra = {}) => placeJeep(save, { at: where, x: jeep.position.x, z: jeep.position.z, turn: jeep.rotation.y, ...extra }, here);
  const api = {
    kit,
    get busy() {
      return phase !== null;
    },
    get inside() {
      return inside;
    },
    // Sets the jeep on its square, facing the ship, whatever way it was turned.
    toSquare() {
      onSquare = true;
      const spot = L.jeepSpot();
      drive.place(spot.x, spot.z, spot.turn);
      jeep.position.y = 0;
    },
    // Where the jeep is saved to be when the station opens: on its square unless it was left on the floor or is in the ship.
    restore() {
      const saved = jeepOf(here);
      if (saved?.at === 'ship') {
        inside = true;
        api.followShip();
      } else if (saved?.at === 'floor') {
        onSquare = false;
        drive.place(saved.x, saved.z, saved.turn);
      } else api.toSquare();
    },
    // The jeep goes to the ship: to the foot of the ramp, up it and in; the bay shuts behind it.
    // Parked in the hold: it stands on the floor of the bay, wherever the ship is, facing the opening's way.
    followShip() {
      const y = floorY(), p = at('inside', y);
      drive.place(p.x, p.z, L.jeepSpot().turn);
      jeep.position.y = y + (s.ship.position.y - TUNING.ship.y); // (it rises with the ship when it lifts off)
    },
    get onSquare() {
      return onSquare;
    },
    // It is off its square (someone climbed in, or it is lifted).
    leaveSquare() {
      onSquare = false;
    },
    // quiet: the loading animation looks after the circles; then() runs when the jeep is in and the bay is shut.
    // A tap on the square: the jeep drives itself there and parks, whatever way it is turned. It does not unload anything: a jeep in
    // the ship stays in it. If he is driving it he stays in the seat.
    parkJeep() {
      pulse = PULSE_MS;
      if (phase || inside) return;
      onSquare = false;
      phase = 'park';
      drive.goTo(L.jeepSpot());
    },
    // keepOpen: leave the bay open when it is in (the cargo still has to go in after it).
    driveIn({ quiet = false, keepOpen = false, then = null } = {}) {
      if (phase || inside) return;
      onSquare = false;
      finish = then;
      holdOpen = keepOpen;
      s.ship.bay.set(true);
      if (!quiet) s.cargo.refresh();
      phase = 'approach';
      drive.goTo(at('approach'));
    },
    // The jeep drives out of the bay, down the ramp and onto its square.
    driveOut({ quiet = false, then = null } = {}) {
      if (phase || !inside) return;
      s.ship.bay.set(true);
      if (!quiet) s.cargo.refresh(); // (the bin is open: its circles are there)
      inside = false;
      phase = 'out';
      const spot = L.jeepSpot(), y = floorY();
      drive.place(at('inside').x, at('inside').z, spot.turn);
      path.start([at('inside', y), at('hinge', y), at('foot'), { x: spot.x, z: spot.z, y: 0 }], () => {
        phase = null;
        api.toSquare();
        park('square');
        keep();
        then?.();
      }, true);
    },
    // Lets go of a jeep that was moved with the force: onto the square if it was put near it (at the right angle), else where it is.
    put(pt) {
      const spot = L.jeepSpot();
      if (dist(pt, spot) <= TUNING.jeep.snap) {
        api.toSquare();
        park('square');
      } else {
        onSquare = false;
        drive.place(pt.x, pt.z, jeep.rotation.y);
        jeep.position.y = 0;
        park('floor');
      }
      keep();
    },
    update(dtMs) {
      pulse = Math.max(0, pulse - dtMs);
      if (inside) grid.hide(); // (the jeep is in the ship: its empty square is not drawn)
      else outline();
      if (onSquare && !phase && !inside && !kit.driving && !kit.floating) api.toSquare(); // (the ship was moved: it goes with its square)
      if (inside && !phase) api.followShip(); // (and in the hold it goes with the ship)
      if (phase === 'approach' && dist(jeep.position, at('approach')) < 30) {
        phase = 'in';
        drive.place(at('approach').x, at('approach').z, L.jeepSpot().turn);
        const y = floorY();
        path.start([at('foot'), at('hinge', y), at('inside', y)], () => {
          phase = null;
          inside = true;
          if (!holdOpen) s.ship.bay.set(false);
          if (!finish) s.cargo.refresh(); // (the bin is shut: its circles go; the loading animation does it itself)
          if (kit.driving && !holdOpen) kit.leave(L.shipFront()); // (loading: he stays in his seat until he moves to the ship's)
          park('ship');
          keep();
          finish?.();
          finish = null;
        });
      }
      if (phase === 'park' && dist(jeep.position, L.jeepSpot()) < 16) {
        phase = null;
        api.toSquare();
        park('square');
        keep(); // (he stays in the seat: tap the jeep to climb out)
      }
      path.update(dtMs);
    },
  };
  return api;
}
