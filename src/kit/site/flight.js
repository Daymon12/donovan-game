// Flying the ship round the station (S172). The room is out in space: once he is aboard and it has lifted off, a tap or a held
// finger flies the ship there, the same finger controls as the jeep (kit/jeep.js's drive, with nothing in the way), and as it
// leaves its docking spot it climbs up over the walls and out into space; coming back it sinks again. Flown back to its docking
// spot (where it is parked, by its scaffold and ladder), it docks: it lines up, settles down onto its spot and lands, and then
// the landing runs as it does when he climbs out (station/loading.js exitShip: the bay opens and the cargo and the jeep come out).
// While it flies, its scaffold stays at the dock, the jeep in its hold rides along out of sight, and what is solid round the dock
// is not there (s.shipFloating), as when the force lifts it. Flown to a dock built from the ship (S294, built-docks.js) it docks
// there the same way, and that dock becomes its spot (the two swap).
import { createDrive } from '../jeep.js';
import { createWarp } from './warp.js';
import { TUNING } from './tuning.js';
import { THRUSTERS, dockWaypoint, thrusterOf } from '../../core/docks.js';
import { ridden } from './ridden.js';

const ease = t => t * t * (3 - 2 * t);

// The highest land under the flying ship and up to `ahead` in front of it, across its width (S426): it climbs to clear this.
export function landBelow(groundAt, x, z, yaw, { radius, ahead }) {
  let top = -Infinity;
  for (const d of ahead ? [0, ahead / 2, ahead] : [0]) {
    for (const [ox, oz] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]]) {
      top = Math.max(top, groundAt(x + Math.sin(yaw) * d + ox, z + Math.cos(yaw) * d + oz));
    }
  }
  return top;
}
const turnTo = (from, to, t) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;

function dockApproach(pad, distance, yaw = pad.turn ?? 0) {
  return { x: pad.x - distance * Math.sin(yaw), z: pad.z - distance * Math.cos(yaw), yaw };
}

// Prefer the dock's own runway. If another pad is in the way, approach from a clear side while still facing the requested pad.
function manualApproach(pad, pads, { reach, approach: distance }) {
  const yaw = pad.turn ?? 0;
  const others = pads.filter(other => dockWaypoint(other) !== dockWaypoint(pad));
  const options = [yaw, yaw + Math.PI / 2, yaw - Math.PI / 2, yaw + Math.PI];
  const clear = turn => others.every(other => {
    const dx = other.x - pad.x, dz = other.z - pad.z, sin = Math.sin(turn), cos = Math.cos(turn);
    const along = Math.max(0, Math.min(distance, -dx * sin - dz * cos));
    return Math.hypot(dx + along * sin, dz + along * cos) > reach;
  });
  return dockApproach(pad, distance, options.find(clear) ?? yaw);
}

// Where the finger points on the ground (B72): a pick can land on something tall, a treetop or a roof, nearer the camera than
// the ground under the finger; flying to that would jump the course about as the finger slides over the woods. So follow the
// camera's line through the picked spot on down to the ground.
function groundUnder(scene, point) {
  const camera = scene?.activeCamera, eye = camera?.globalPosition ?? camera?.position;
  if (!eye || !(point.y > 1) || !(eye.y > point.y)) return point;
  const k = eye.y / (eye.y - point.y);
  return { x: eye.x + (point.x - eye.x) * k, y: 0, z: eye.z + (point.z - eye.z) * k };
}

export function createFlight({ s, scene = null }) {
  const F = TUNING.flight, ship = s.ship;
  let cruise = F.cruise; // (the height it flies at: the zoom strip raises and lowers it, S472)
  ship.wheels ??= []; // (the drive spins wheels: a ship has none)
  const drive = createDrive(ship, { canDrive: () => true, tuning: {
    get speed() { return F.speed * THRUSTERS[thrusterOf(s.save)].speed; }, // (blue thrusters fly faster, S304)
    turn: F.turn, accel: F.accel, brake: F.brake, coast: F.coast, near: 10, slowBy: 2 } });
  let state = 'docked', out = false, t = 0, from = null, warp = null, goal = -1;
  let arrival = null, awaitingCourse = false;
  const dock = () => s.layout.get('ship');
  const far = at => Math.hypot(ship.position.x - at.x, ship.position.z - at.z);
  // The nearest dock: -1 its own spot, else a built dock's index; and how far it is.
  const nearest = () => (s.builtDocks?.spots() ?? []).reduce((best, at, i) => (far(at) < best.d ? { i, d: far(at) } : best), { i: -1, d: far(dock()) });
  const away = () => nearest().d;
  const goalSpot = () => (goal < 0 ? dock() : s.builtDocks.spots()[goal]);
  const hover = () => TUNING.ship.y + TUNING.ship.lift;
  // The scaffold belongs to the dock while the ship is away: it is left standing where the ship was parked.
  const scaffold = on => {
    const root = s.scaffold?.root;
    if (!root) return;
    if (on) {
      root.parent = ship;
      root.position.set(0, -ship.position.y, 0);
      root.rotation.y = 0;
    } else {
      const at = dock();
      root.parent = null;
      root.position.set(at.x, 0, at.z);
      root.rotation.y = at.turn;
    }
  };
  const ride = on => { if (s.jeepKit?.park.inside) s.jeepKit.jeep.setEnabled(on); }; // (in the hold, it goes with the ship)
  const launch = () => {
    state = 'flying';
    out = false;
    s.shipFloating = true;
    scaffold(false);
    ride(false);
    drive.place(ship.position.x, ship.position.z, ship.rotation.y);
  };
  const land = i => {
    state = 'docking';
    goal = i;
    t = 0;
    drive.stop();
    from = { x: ship.position.x, y: ship.position.y, z: ship.position.z, turn: ship.rotation.y };
  };
  const docked = () => {
    if (goal >= 0) s.builtDocks.swapTo(goal); // (a built dock: the ship's spot is there now)
    goal = -1;
    state = 'docked';
    s.shipFloating = false;
    scaffold(true);
    ride(true);
    s.loading.exitShip(); // (landed: the bay opens and the cargo and the jeep come out)
    const landed = arrival?.onLanded;
    arrival = null;
    landed?.();
  };
  const api = {
    // Flying or docking: the ship is not on its spot.
    get active() {
      return state !== 'docked';
    },
    get state() {
      return state;
    },
    // The height it flies at (S472): a scale above 1 (the zoom strip pushed up) raises it, below 1 lowers it, between F.lowest
    // and F.highest. height is how high the ship really is now, 0 (parked) to 1 (F.highest): it goes down with it as it parks.
    raise(scale) {
      cruise = Math.min(F.highest, Math.max(F.lowest, cruise * scale));
    },
    get height() {
      return Math.max(0, Math.min(1, (ship.position.y - TUNING.ship.y) / (F.highest - TUNING.ship.y)));
    },
    get moving() {
      return state === 'flying' && drive.moving;
    },
    get approaching() { return arrival !== null; },
    beginDeparture(heading = ship.rotation.y) {
      launch();
      state = 'departing';
      const from = ship.rotation.y;
      return progress => { ship.rotation.y = progress === 1 ? heading : turnTo(from, heading, ease(progress)); };
    },
    advanceDeparture(distance, dtMs) {
      ship.position.x += Math.sin(ship.rotation.y) * distance;
      ship.position.z += Math.cos(ship.rotation.y) * distance;
      ship.position.y += (cruise - ship.position.y) * Math.min(1, dtMs * 0.006);
      s.player.position.set(ship.position.x, 0, ship.position.z);
    },
    arriveAtDock(id, onLanded, { manual = false, lightSpeed = !manual } = {}) {
      const current = dock(), built = s.builtDocks.spots();
      const index = built.findIndex(at => dockWaypoint(at) === id);
      if (!manual && index < 0 && dockWaypoint(current) !== id) return false;
      const pad = index < 0 ? current : built[index];
      const at = manual ? manualApproach(pad, [current, ...built], F) : dockApproach(pad, 580);
      ship.rotation.y = at.yaw;
      api.arrive(at, { lightSpeed });
      if (manual) {
        awaitingCourse = true;
        return true;
      }
      arrival = { index, onLanded };
      if (state !== 'arriving') land(index);
      return true;
    },
    // Coming in from space (S212): he is aboard, high over at ({ x, z }) and flying, with the bay shut, until he flies it to its dock.
    // It drops out of light speed first (S214): it shoots in and stops over at, and only then does it take a tap.
    arrive(at, { lightSpeed = true } = {}) {
      s.aboard = true;
      s.player.setEnabled(false);
      s.ship.canopy.set(false);
      s.ship.bay.set(false, true);
      s.cargo.refresh();
      ship.position.set(at.x, cruise, at.z);
      s.player.position.set(at.x, 0, at.z);
      launch();
      out = true;
      awaitingCourse = false;
      if (!lightSpeed || !scene) return;
      state = 'arriving';
      warp = createWarp(scene, ship, { x: at.x, y: cruise, z: at.z });
    },
    // The thumbstick (S382): stop, throttle and boost while it flies.
    stop: () => state === 'flying' && drive.stop(),
    throttle: k => drive.throttle(k),
    boost: () => state === 'flying' && drive.boost(),
    // A tap or a held finger while he is aboard: fly there (the first one takes it off its spot).
    goTo(point) {
      if (!s.aboard || state === 'docking' || state === 'arriving' || !point || s.loading.busy) return;
      if (state === 'docked') launch();
      awaitingCourse = false;
      drive.goTo(groundUnder(scene, point));
    },
    update(dtMs) {
      if (state === 'arriving') { // (the camera waits where it will stop, and watches it shoot in)
        warp.update(dtMs);
        s.player.position.set(warp.to.x, 0, warp.to.z);
        drive.place(ship.position.x, ship.position.z, ship.rotation.y);
        if (warp.done) {
          [state, warp] = ['flying', null];
          if (arrival) land(arrival.index);
        }
        return;
      }
      if (state === 'flying') {
        const was = { x: ship.position.x, z: ship.position.z }, groundAt = s.ground?.heightAt, p = ship.position;
        drive.update(dtMs);
        // A cliff face higher than its hull stops it, like a wall, till it has risen over (S426).
        if (groundAt && landBelow(groundAt, p.x, p.z, ship.rotation.y, { radius: F.radius, ahead: 0 }) > p.y - TUNING.ship.y) {
          drive.place(was.x, was.z, ship.rotation.y);
        }
        const above = groundAt ? landBelow(groundAt, p.x, p.z, ship.rotation.y, F) + F.clear + TUNING.ship.y : -Infinity;
        const high = Math.max(above, hover() + (cruise - hover()) * ease(Math.min(1, away() / F.rise))); // (up over the walls)
        ship.position.y += (high - ship.position.y) * Math.min(1, dtMs * 0.003);
        if (away() > F.reach * 2) out = true;
        if (out && !awaitingCourse && away() < F.reach) land(nearest().i);
      } else if (state === 'docking') {
        t = Math.min(1, t + dtMs / F.dockMs);
        const k = ease(t), at = goalSpot();
        ship.position.set(from.x + (at.x - from.x) * k, from.y + (TUNING.ship.y - from.y) * k, from.z + (at.z - from.z) * k);
        ship.rotation.y = t === 1 ? at.turn : turnTo(from.turn, at.turn, k); // (exactly its parked turn at the end)
        if (t === 1) docked();
      }
      if (s.aboard) s.player.position.set(ship.position.x, 0, ship.position.z); // (the camera follows the ship)
    },
  };
  return api;
}

// The walker as the controls see it (kit/controls/actions.js addJetpack): aboard, a held finger flies the ship; in the jeep it
// drives; on foot it walks.
export function flyingPilot(s) {
  const pilot = Object.create(s.jeepKit.pilot);
  pilot.goTo = (point, arrive, via) => (s.aboard ? s.flight.goTo(point) : s.jeepKit.pilot.goTo(point, arrive, via));
  Object.defineProperty(pilot, 'walking', { get: () => (s.aboard ? s.flight.moving : s.jeepKit.pilot.walking) });
  return pilot;
}

// What the thumbstick moves (S382): him on foot, or the vehicle he is in (the jeep, the tractor, the cruiser, the ship aboard), the same
// way: a push steers it (through flyingPilot) at a pace up to its top speed, and the stick's full reach is the vehicle's boost
// where on foot it is the jetpack. Not while he gets out, nor on the jeep's gun.
export function stickMover(s, walker) {
  const pilot = flyingPilot(s);
  const vehicle = () => (s.aboard ? s.flight : ridden(s) ? ridden(s).drive : s.jeepKit.driving ? s.jeepKit.drive : null);
  const boost = () => (s.aboard ? s.flight.boost() : ridden(s) ? (ridden(s).boost ?? ridden(s).drive.boost)() : s.jeepKit.boost());
  return {
    node: s.player,
    get ahead() {
      return vehicle() ? 1200 : undefined;
    },
    ready: () => !s.exiting && !s.departure?.active && !(s.jeepKit.driving && s.jeepKit.seat === 'gunner'),
    goTo: point => pilot.goTo(point),
    stop: () => (vehicle() ? vehicle().stop() : walker.stop()),
    pace: k => (vehicle() ? vehicle().throttle(k) : walker.pace(k)),
    jetpack: on => (vehicle() ? on && boost() : walker.jetpack(on)),
  };
}
