// The tractor (S218): a riding mower, a vehicle of its own on
// every landing site. Tap it and he walks over, gets on and drives it like the jeep (S331, kit/jeep.js createSteering: tap a spot
// and it drives there, press and hold and it follows the finger, tap behind it or on its back and it backs up); a long press gets
// off, and on foot a long press lifts it with the Force. It goes into the trailer up the trailer's ramp, driven in from behind
// (forwards, or backing in), or set on the trailer with the Force (S219), and only into an empty trailer: the trailer carries its
// four boxes or the tractor (S220). The trailer's side stops it. Driven back down the ramp it is out. Where it is, is the save's
// (core/tractor.js). createSiteTractor(scene, s, game, walker, jacket) gives its parts.
import { modelRoot, place } from '../paint.js';
import { seatedPerson } from '../person.js';
import { createDrive, createSteering } from '../jeep.js';
import { clearExit } from '../collide.js';
import { parkInTrailer, outOfTrailer, placeTractor, tractorIn } from '../../core/tractor.js';
import { trailerOf } from '../../core/trailer.js';
import { BED } from './trailer.js';
import { createGrid } from '../grid.js';
import { TUNING } from './tuning.js';

const T = TUNING.tractor, RAMP = TUNING.ramp.length;
const HALF = { w: 23, l: 24 }; // (half its width and length in its own units: the cutting deck and the wheels)
const RISE = Math.asin(BED.top / RAMP), RUN = RAMP * Math.cos(RISE); // (the ramp's slope, and how far behind the bed its foot is)

export function makeTractor(scene) {
  const node = modelRoot('tractor', scene), M = BABYLON.MeshBuilder;
  node.kind = 'tractor';
  const green = node.material('#3f8f3a'), yellow = node.material('#f2c12e'), dark = node.material('#2a2a2a');
  const box = (name, w, h, d, mat, x, y, z) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), mat, node, x, y, z);
  box('mower-body', 26, 10, 44, green, 0, 16, 0);
  box('mower-hood', 24, 9, 16, green, 0, 23, 13);
  box('mower-grille', 18, 6, 1, dark, 0, 22, 21.5);
  box('mower-seat', 18, 5, 14, yellow, 0, 24, -10);
  box('mower-back', 18, 12, 3, yellow, 0, 30, -17);
  place(M.CreateCylinder('mower-column', { diameter: 2, height: 14, tessellation: 6 }, scene), dark, node, 0, 31, 6).rotation.x = -0.4;
  place(M.CreateTorus('mower-wheel', { diameter: 11, thickness: 1.6, tessellation: 16 }, scene), dark, node, 0, 37, 3).rotation.x = -0.5;
  place(M.CreateCylinder('mower-deck', { diameter: 40, height: 4, tessellation: 18 }, scene), node.material('#5d6470'), node, 0, 6, 4)
    .scaling.x = 1.15;
  const tyre = node.material('#1d1d1d');
  node.wheels = [[-17, -14, 20], [17, -14, 20], [-14, 16, 13], [14, 16, 13]].map(([x, z, d]) => {
    const axle = new BABYLON.TransformNode('mower-axle', scene);
    axle.parent = node;
    axle.position.set(x, d / 2, z);
    place(M.CreateCylinder('mower-tyre', { diameter: d, height: 7, tessellation: 14 }, scene), tyre, axle).rotation.z = Math.PI / 2;
    return axle;
  });
  return node;
}

// The driver on its seat, shown only while he drives (his own size, though the tractor is scaled by k).
function seatDriver(scene, node, k) {
  const driver = seatedPerson(scene);
  driver.parent = node;
  driver.scaling.setAll(1 / k);
  driver.position.set(0, 26.5 - driver.legs[0].position.y / k, -8);
  driver.setEnabled(false);
  driver.rider = true; // (a tap on him is a tap on the tractor, B75)
  return driver;
}

export function createSiteTractor(scene, s, game, walker, jacket) {
  const { save, station } = s, node = makeTractor(scene), k = s.jeepKit.jeep.scaling.x, driver = seatDriver(scene, node, k);
  let driving = false, floating = false, checking = false, homing = 0; // (homing: ms left driving itself to its space, S340)
  const pad = () => s.layout.parkingOf('tractor'), outline = createGrid(scene, 'tractorSquare', s.root ?? null);
  // Is (x, z) within reach of its parking space's middle? There it snaps square onto it, like the jeep (S342).
  const nearPad = (x, z, reach) => { const to = pad(); return s.layout.parks('tractor') && Math.hypot(x - to.x, z - to.z) <= reach; };
  const trailer = () => trailerOf(save, station), parked = () => tractorIn(trailer());
  const here = () => !!station.tractor || !!parked();
  // A point on the floor in the trailer's own frame (trailer units, z towards its drawbar), with the trailer's turn.
  const local = (x, z) => {
    if (s.apart?.('tractor', 'trailer')) return { x: Infinity, z: Infinity, turn: 0 }; // (on another deck: nothing to it)
    const f = s.trailer.frame(), dx = (x - f.x) / f.k, dz = (z - f.z) / f.k, c = Math.cos(f.turn), t = Math.sin(f.turn);
    return { x: dx * c - dz * t, z: dx * t + dz * c, turn: f.turn };
  };
  // Where its middle would be, against the trailer: 'clear' of it, in the 'lane' up its ramp and on its bed, or at its 'side'.
  function lane(x, z, heading) {
    if (save.ship.trailer || s.trailer.floating) return 'clear';
    const p = local(x, z), out = BED.width / 2 + HALF.w;
    if (Math.abs(p.x) > out || p.z < -BED.half - RUN - HALF.l || p.z > BED.half + HALF.l) return 'clear';
    const square = Math.abs(Math.cos(heading - p.turn)) >= T.square, open = s.trailer.takesTractor() || !!parked();
    return open && square && Math.abs(p.x) <= T.lane && p.z <= BED.front - HALF.l ? 'lane' : 'side';
  }
  const corners = [[-HALF.w, -HALF.l], [HALF.w, -HALF.l], [-HALF.w, HALF.l], [HALF.w, HALF.l]];
  const body = { half: HALF.w * k, front: HALF.l * k, rear: HALF.l * k };
  function fits(x, z, heading) {
    const where = lane(x, z, heading);
    if (where === 'side' || s.vehicleRoom?.(x, z, heading, body) === false) return false;
    const c = Math.cos(heading), t = Math.sin(heading);
    checking = true; // (its own solid, and in the lane the trailer's, let it through)
    api.entering = where === 'lane';
    const ok = corners.every(([u, v]) => !s.blockers.blocked(x + (c * u + t * v) * k, z + (-t * u + c * v) * k));
    checking = api.entering = false;
    return ok;
  }
  // Let go there it stands on the floor, clear of the trailer too.
  function clearAt({ x, z }, turn) {
    const was = floating;
    floating = false;
    const ok = lane(x, z, turn) === 'clear' && fits(x, z, turn);
    floating = was;
    return ok;
  }
  // It drives and steers the jeep's way (S331): the jeep's turning, at its own slower top speed.
  const drive = createDrive(node, { canDrive: fits, tuning: { speed: T.speed, boost: T.boost } });
  const steering = createSteering(node, drive, { rear: HALF.l * k, l: 2 * HALF.l * k });
  // Where it is on the floor, in the trailer or not.
  function position() {
    const turn = parked();
    if (!turn || node.parent !== s.trailer.node) return { x: node.position.x, z: node.position.z, turn: node.rotation.y };
    const f = s.trailer.frame();
    return { x: f.x, z: f.z, turn: f.turn + turn.turn };
  }
  function pose() {
    node.setEnabled(here());
    if (!here() || driving || floating || homing) return;
    const inside = parked();
    if (inside) {
      node.parent = s.trailer.node;
      node.position.set(0, BED.top, 0);
      node.rotation.set(0, inside.turn, 0);
      node.scaling.setAll(1);
      return;
    }
    const at = station.tractor.at ?? pad(); // (at null: on its own parking space, S340)
    node.parent = s.root ?? null;
    node.scaling.setAll(k);
    node.rotation.x = 0;
    drive.place(at.x, at.z, at.turn);
    node.position.y = 0;
  }
  // Off the trailer, into the room's frame where it stands now.
  function unpark() {
    const at = position();
    node.parent = s.root ?? null;
    node.scaling.setAll(k);
    drive.place(at.x, at.z, at.turn);
    node.position.y = BED.top * k;
  }
  // On the ramp and the bed it rides up, nose up going in forwards (down backing in).
  function ride() {
    const p = local(node.position.x, node.position.z), inLane = Math.abs(p.x) <= T.lane * 1.5 && p.z >= -BED.half - RUN && p.z <= BED.half;
    const onRamp = inLane && p.z < -BED.half, up = inLane ? (onRamp ? (p.z + BED.half + RUN) / RUN : 1) : 0;
    node.position.y = BED.top * k * up;
    node.rotation.x = onRamp ? -RISE * Math.sign(Math.cos(node.rotation.y - p.turn)) : 0;
    return p;
  }
  function getOff() {
    const exit = clearExit(s.blockers, node.position, node.rotation.y, -T.solid * 1.6, 0);
    if (!exit) return false;
    driving = false;
    drive.stop();
    driver.setEnabled(false);
    s.player.position.set(exit.x, s.footAt?.(exit.x, exit.z) ?? 0, exit.z);
    s.player.setEnabled(true);
    return true;
  }
  // Driving itself to its space: once there, or when its time is up, it stands square on it.
  function home(dtMs) {
    if (!driving) drive.update(dtMs);
    homing = Math.max(0, homing - dtMs);
    if (drive.moving && homing) return;
    homing = 0;
    const to = pad();
    drive.place(to.x, to.z, to.turn);
    placeTractor(save, station, null);
    game.keep();
  }
  s.blockers.add({ node, get x() { return position().x; }, get z() { return position().z; }, r: T.solid, h: 40,
    open: () => checking || floating || !here() || !!parked() });

  const api = {
    node, drive, position,
    entering: false, // (it is checking a step up the trailer's ramp lane: the trailer lets it through)
    get driving() { return driving; },
    get floating() { return floating; },
    board() {
      if (driving || floating || !here() || s.jeepKit.driving || s.cruiser?.driving || (save.ship.trailer && parked())) return false;
      if (parked()) unpark();
      driving = true;
      walker.stop();
      s.player.setEnabled(false);
      driver.setEnabled(true);
      driver.jacket.diffuseColor = BABYLON.Color3.FromHexString(jacket());
      return true;
    },
    steer(point) {
      if (driving) steering.steer(point);
    },
    boost: () => drive.boost(),
    reverseFromTail: point => driving && steering.reverseFromTail(point), // (a tap on its back backs it up, as on the jeep)
    // He gets off where it stands: still on the bed, it stays in the trailer.
    leave() {
      if (!driving || !getOff()) return;
      const { x, z } = node.position, onPad = nearPad(x, z, Math.max(pad().w, pad().d) / 2); // (on its space: square onto it, S342)
      if (!parked()) placeTractor(save, station, onPad ? null : { x, z, turn: node.rotation.y });
      game.keep();
      pose();
    },
    lift() {
      if (driving || save.hands || !here() || (save.ship.trailer && parked()) || s.trailer.floating) return null;
      if (parked()) unpark();
      floating = true;
      return { node, from: { x: node.position.x, z: node.position.z }, scale: k, reach: HALF.l * k };
    },
    size: [HALF.w * 2 * k, HALF.l * 2 * k],
    // Where it would stand, let go at pt: { x, z, turn } (snaps: on its own space, or in the trailer), or null.
    landing(pt) {
      const turn = node.rotation.y, f = s.trailer.frame();
      if (s.trailer.acceptsPoint(pt)) return parked() || s.trailer.takesTractor() ? { x: f.x, z: f.z, turn: f.turn, snaps: true } : null;
      if (nearPad(pt.x, pt.z, T.snap)) return { ...pad(), snaps: true };
      return clearAt(pt, turn) ? { x: pt.x, z: pt.z, turn } : null;
    },
    // Let go with the Force: onto the trailer it parks inside (the way it faces), onto clear floor it stands there.
    placeLifted(pt) {
      const turn = node.rotation.y;
      if (s.trailer.acceptsPoint(pt)) {
        return !!parked() || parkInTrailer(save, station, Math.cos(turn - s.trailer.frame().turn) >= 0 ? 0 : Math.PI);
      }
      if (nearPad(pt.x, pt.z, T.snap)) return parked() ? outOfTrailer(save, station, null) : placeTractor(save, station, null); // (S342)
      if (!clearAt(pt, turn)) return false;
      const at = { x: pt.x, z: pt.z, turn };
      return parked() ? outOfTrailer(save, station, at) : placeTractor(save, station, at);
    },
    finishLift() {
      floating = false;
      pose();
    },
    // A tap on its parking space (S340): it drives itself there (with him in it, if he is) and parks, its place saved as its own space.
    toPad() {
      if (floating || !station.tractor || parked()) return false;
      const to = pad();
      homing = 2000 + (1000 * Math.hypot(to.x - node.position.x, to.z - node.position.z)) / T.speed;
      drive.goTo(to);
      return true;
    },
    update(dtMs) {
      if (homing) home(dtMs);
      if (s.parkingPads?.moving(`station-tractor-parking`) || !s.layout.parks('tractor')) outline.hide();
      else outline.show([{ ...pad(), bad: false }]);
      if (driving) {
        drive.update(dtMs);
        const p = ride(), facing = Math.cos(node.rotation.y - p.turn);
        if (parked() && p.z < -BED.half - RUN / 2) {
          outOfTrailer(save, station, { x: node.position.x, z: node.position.z, turn: node.rotation.y });
          game.keep();
        } else if (!parked() && Math.abs(p.x) <= T.lane && p.z > -6 && p.z <= BED.half && s.trailer.takesTractor() && getOff()) {
          parkInTrailer(save, station, facing >= 0 ? 0 : Math.PI);
          game.keep();
        }
        const { x, z } = node.position;
        if (driving) s.player.position.set(x, s.footAt?.(x, z) ?? 0, z); // (the camera follows the player node)
      }
      pose();
    },
  };
  pose();
  return api;
}

// A tap on the tractor walks him over and he gets on; driving it, a tap on its back backs it up (S331); a long press gets off,
// or on foot lifts it with the Force.
export function addTractorTaps({ s, walker, on, force }) {
  const kit = s.tractor;
  const tap = ({ point }) => {
    if (kit.driving) return kit.reverseFromTail(point) || undefined;
    if (s.jeepKit.driving || s.cruiser?.driving) return undefined;
    return walker.goTo(kit.position(), () => kit.board());
  };
  on('tractor', {
    tap,
    doubleTap: target => (kit.driving ? kit.drive.boost() : tap(target)), // (a double tap while he drives it: a boost, S362)
    hold: ({ gesture }) => (kit.driving ? kit.leave() : force.begin({ kind: 'tractor', node: kit.node }, gesture)),
  });
}
