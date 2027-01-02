// A towable trailer, its parking square, and four separately accessible cargo boxes, or the tractor (S220): a ramp at its back
// swings down while it stands still, for the tractor to drive up (S219, tractor.js), and up while it is towed or in the ship. A
// trailer left at some other place is absent here (S343): hidden and out of reach, an empty stand-in that is never saved.
import { modelRoot, place } from '../paint.js';
import { SIZE } from '../jeep.js';
import { createGrid } from '../grid.js';
import { boxFollowingChicken, newTrailer, placeTrailer, trailerOf } from '../../core/trailer.js';
import { chickenIds } from '../../core/inventory.js';
import { makeCrate } from '../crate.js';
import { TUNING } from './tuning.js';
import { PARKING_IDS } from './layout.js';

const T = TUNING.trailer, PARK = TUNING.trailerParking;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// How far the trailer swings from straight, on its long drawbar (TUNING.trailer.offset, S336) still clear of the jeep's back bumper
// and wheels (S334). A move this long is a jump, not driving.
const BEND = 1.1, JUMP = 40;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// Its bed, in its own units: how high the top is, half its length, where the inside of its front end is, and how wide it is.
export const BED = Object.freeze({ top: 14, half: 31, front: 28.5, width: 59 });
const UNDER = 10; // (how high the underside of its bed is, in its own units: its tail scrapes there)
const RAMP = TUNING.ramp, DOWN = -Math.asin(BED.top / RAMP.length), UP = Math.PI / 2;

export function makeTrailer(scene) {
  const node = modelRoot('chicken-trailer', scene), M = BABYLON.MeshBuilder;
  node.kind = 'trailer';
  const box = (name, w, h, d, mat, x, y, z) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), mat, node, x, y, z);
  const wood = node.material('#a98354'), metal = node.material('#626e58'), tyre = node.material('#292b27');
  box('trailer-bed', 57, 4, 62, wood, 0, 12, 0);
  box('drawbar', 7, 4, 30, metal, 0, 10, 42); // (long enough to swing round a turn clear of the jeep, S336)
  for (const x of [-28, 28]) box('trailer-side', 3, 16, 62, metal, x, 20, 0);
  box('trailer-end', 56, 12, 3, metal, 0, 18, 30);
  const ramp = new BABYLON.TransformNode('trailer-hinge', scene); // (its back: a ramp hinged at the end of the bed, S219)
  ramp.parent = node;
  ramp.position.set(0, BED.top, -BED.half);
  ramp.rotation.x = DOWN;
  place(M.CreateBox('trailer-ramp', { width: 50, height: 2, depth: RAMP.length }, scene), metal, ramp, 0, -1, -RAMP.length / 2);
  const wheels = [-31, 31].map(x => {
    const wheel = M.CreateCylinder('trailer-wheel', { diameter: 22, height: 8, tessellation: 12 }, scene);
    place(wheel, tyre, node, x, 11, 0).rotation.z = Math.PI / 2;
    return wheel;
  });
  return { node, wheels, ramp };
}

export function createStationTrailer(scene, s, game) {
  const { jeep } = s.jeepKit, { save, station } = s;
  const { node, wheels, ramp } = makeTrailer(scene);
  const grid = createGrid(scene, 'trailerSquare', s.root ?? null);
  const shipGrid = createGrid(scene, 'shipTrailerSquare', s.root ?? null);
  const offset = SIZE.rear + T.offset * jeep.scaling.z;
  let boxes = [], previous = { x: jeep.position.x, z: jeep.position.z }, floating = false;
  const none = newTrailer(); // (the stand-in while it is somewhere else)
  const absent = () => !trailerOf(save, station);
  const state = () => trailerOf(save, station) ?? none;
  const towing = () => state().hitched;
  // The trailer swings on its hitch (S206): bend is its angle from the jeep, and it is dragged round after the hitch as the jeep goes.
  let bend = 0, axle = null;
  // From the hitch at the back of the jeep to the trailer's middle: its long drawbar, slid short in the ship's hold (S339).
  const longReach = offset - SIZE.rear, shortReach = T.stowed * jeep.scaling.z;
  const stowing = () => !!save.ship.trailer || s.jeepKit.park.inside; // (slid short once the jeep is in: on the ramp it hangs long)
  let reach = stowing() ? shortReach : longReach;
  const hitchPoint = ({ x, z } = jeep.position, yaw = jeep.rotation.y) =>
    ({ x: x - Math.sin(yaw) * SIZE.rear, z: z - Math.cos(yaw) * SIZE.rear });
  const towPoint = (extra = 0) => {
    const at = hitchPoint(), yaw = jeep.rotation.y + bend, d = reach + extra;
    return { x: at.x - Math.sin(yaw) * d, z: at.z - Math.cos(yaw) * d };
  };
  const swingTo = (at, yaw) => {
    if (!axle) return 0;
    return Math.max(-BEND, Math.min(BEND, wrap(Math.atan2(at.x - axle.x, at.z - axle.z) - yaw)));
  };
  const scale = jeep.scaling.x;
  const body = { half: 35 * scale, front: BED.half * scale, rear: BED.half * scale };
  function drag(travel) {
    const park = s.jeepKit.park;
    if (!towing() || save.ship.trailer || park.inside || park.busy || travel > JUMP) {
      bend = 0;
      axle = null;
      return;
    }
    if (!travel) return;
    const yaw = jeep.rotation.y, aside = giveWay((x, z, t) => trailerFits(s, body, x, z, t), hitchPoint(), yaw, yaw + swingTo(hitchPoint(), yaw), reach);
    bend = aside === null ? swingTo(hitchPoint(), yaw) : wrap(aside - yaw); // (it swings aside past what it hits, S361)
    axle = towPoint();
  }

  // How it tips on the jeep (S339): it pivots at the hitch so its wheels stay on what is under them (the floor, the ship's ramp, the
  // bay), whatever way the jeep tips climbing the ramp. Its own angle on the jeep, nose up negative.
  function towedPitch() {
    const tip = jeep.rotation.x, yaw = jeep.rotation.y, back = Math.cos(tip) * SIZE.rear;
    const hitch = { x: jeep.position.x - Math.sin(yaw) * back, y: jeep.position.y + Math.sin(tip) * SIZE.rear,
      z: jeep.position.z - Math.cos(yaw) * back };
    const groundAt = d => s.jeepKit.park.groundAt?.(hitch.x - Math.sin(yaw + bend) * d, hitch.z - Math.cos(yaw + bend) * d) ?? 0;
    const k = jeep.scaling.z, tail = reach + BED.half * k, under = UNDER * k, slope = Math.hypot(tail, under);
    const sine = x => Math.asin(Math.max(-1, Math.min(1, x)));
    const onWheels = sine((hitch.y - groundAt(reach)) / reach); // (tipped down till its wheels touch, or till its tail does)
    const onTail = sine((hitch.y - groundAt(tail)) / slope) + Math.atan2(under, tail);
    return -Math.min(onWheels, onTail) - tip;
  }

  function pose() {
    node.setEnabled(!absent());
    if (towing()) {
      node.parent = jeep;
      const k = jeep.scaling.z, pitch = towedPitch(), c = Math.cos(pitch);
      node.position.set(-Math.sin(bend) * c * reach / k, Math.sin(pitch) * reach / k, -(SIZE.rear + Math.cos(bend) * c * reach) / k);
      node.rotation.set(pitch, bend, 0);
      node.scaling.setAll(1);
    } else {
      node.rotation.x = 0;
      const at = state().parking === 'ship' ? s.layout.trailerSpot() : state().at ?? s.layout.trailerSpot('station');
      node.parent = s.root ?? null;
      node.position.set(at.x, 0, at.z);
      node.rotation.y = at.turn;
      node.scaling.setAll(jeep.scaling.x);
    }
  }

  function refresh() {
    boxes.forEach(box => box.dispose());
    boxes = [];
    state().slots.forEach((slot, i) => {
      if (!slot) return;
      const box = makeCrate(scene, { item: game.lists.get('items', slot.item), count: slot.count });
      box.parent = node;
      box.kind = 'trailer-box';
      box.boxIndex = i;
      box.scaling.setAll(T.boxScale);
      box.position.set(i % 2 ? 13 : -13, 14, i < 2 ? 14 : -14);
      if (slot.who) {
        const M = BABYLON.MeshBuilder, band = box.material('#e0bb62');
        place(M.CreateBox('chicken-cargo-mark', { width: 22, height: 0.8, depth: 9 }, scene), band, box, 0, 34.5, 0);
      }
      boxes.push(box);
    });
    s.cargo.refresh();
  }

  const changed = ok => {
    if (ok) { pose(); refresh(); game.keep(); }
    return ok;
  };
  const set = (hitched, at = null, parking = null) => changed(placeTrailer(save, station, { hitched, at, parking }));
  const position = () => towing() ? towPoint() : node.position;
  const spaces = s.layout.parks('trailer') ? ['ship', 'station'] : [];
  const onSquare = (point, margin = 0) => spaces.find(where => s.layout.inTrailerSquare(point, margin, where)) ?? null;
  // It hitches itself (S209): when the jeep and trailer come to be on the ship's two squares, however they got there, and when
  // the back of the jeep is backed onto the trailer's drawbar. Unhitched where they stand, they stay apart until one moves again.
  let together = false;
  function autoHitch() {
    const park = s.jeepKit.park;
    if (absent() || s.apart?.('jeep', 'trailer') || save.hands || save.ship.trailer || floating || s.jeepKit.floating || park.busy || park.inside) return;
    const squares = park.onSquare && (towing() || state().parking === 'ship');
    const snapped = squares && !together;
    together = squares;
    if (towing()) return;
    if (snapped) set(true, null, 'ship');
    else if (backedOn()) set(true);
  }
  function backedOn() {
    const { x, z } = jeep.position, yaw = jeep.rotation.y;
    const backing = (x - previous.x) * Math.sin(yaw) + (z - previous.z) * Math.cos(yaw) < -0.01;
    if (!s.jeepKit.driving || !backing || gap(previous, jeep.position) > JUMP) return false;
    const to = { x: node.position.x - x, z: node.position.z - z };
    const behind = to.x * Math.sin(yaw) + to.z * Math.cos(yaw) < 0;
    return behind && gap(hitchPoint(), node.position) <= reach + T.snapOn;
  }

  pose();
  refresh();
  s.blockers.add({ node, get x() { return position().x; }, get z() { return position().z; }, r: 24, h: 40,
    open: () => absent() || floating || towing() || !!s.tractor?.entering }); // (the tractor drives up its ramp lane, S219)

  // The ramp is down while it stands still out of the ship: towed along or packed, it is up.
  const rampDown = () => !save.ship.trailer && !(towing() && s.jeepKit.drive.moving);
  return {
    node, towPoint, position, onSquare, towing, refresh, boxes: () => boxes,
    get rampDown() { return rampDown(); },
    // Where it stands and which way it faces (k: its scale), towed or not.
    frame() {
      const at = position(), turn = towing() && !floating ? jeep.rotation.y + bend : node.rotation.y;
      return { x: at.x, z: at.z, turn, k: jeep.scaling.x };
    },
    // The tractor can go in (S219, S220): the ramp is down, nothing is in it, and it is on the floor.
    takesTractor: () => !absent() && rampDown() && !floating && !state().tractor && state().slots.every(box => !box),
    get floating() { return floating; },
    acceptsPoint: point => !absent() && !floating && gap(position(), point) <= PARK.w / 2 + 8,
    lift() {
      if (absent() || save.hands || save.ship.trailer || s.jeepKit.park.busy || s.jeepKit.driving) return null;
      const point = position(), from = { x: point.x, z: point.z };
      if (towing()) node.rotation.y = jeep.rotation.y + bend;
      floating = true;
      return { node, from, scale: jeep.scaling.x, reach: PARK.w / 2 };
    },
    size: [body.half * 2, body.front + body.rear],
    // Where it would stand, let go at pt: { x, z, turn } (snaps: the parking square it goes onto), or null.
    landing(pt) {
      const snaps = onSquare(pt, 12), turn = node.rotation.y;
      if (snaps) return { ...s.layout.trailerSpot(snaps), snaps };
      const d = PARK.w / 2 - 6;
      const clear = [[0, 0], [-d, -d], [-d, d], [d, -d], [d, d]].every(([x, z]) => !s.blockers.blocked(pt.x + x, pt.z + z));
      return clear && s.vehicleRoom?.(pt.x, pt.z, turn, body) !== false ? { x: pt.x, z: pt.z, turn } : null;
    },
    placeLifted(pt) {
      const at = this.landing(pt);
      return !!at && placeTrailer(save, station, { hitched: false, parking: at.snaps ?? null, at: at.snaps ? null : at });
    },
    finishLift() {
      floating = false;
      pose();
    },
    // Whether the jeep can go there towing it: the trailer fits behind, swung as it would be or swung aside past what it hits (S361).
    canTowAt(x, z, yaw) {
      if (!towing() || floating) return true;
      const at = hitchPoint({ x, z }, yaw), travel = gap(previous, { x, z });
      const park = s.jeepKit.park, swings = !stowing() && !park.busy && travel <= JUMP;
      const turn = yaw + (swings ? (travel ? swingTo(at, yaw) : bend) : 0);
      return giveWay((tx, tz, t) => trailerFits(s, body, tx, tz, t), at, yaw, turn, s.vehicleRoom ? reach : longReach, !swings) !== null;
    },
    hasChicken: who => state().slots.some(box => chickenIds(box).includes(who)),
    hopIn: who => changed(boxFollowingChicken(save, station, who)),
    park: where => !s.jeepKit.park.busy && set(false, null, where),
    onShipSquare: () => !towing() && state().parking === 'ship',
    hitchForLoad: () => set(true, null, 'ship'),
    hitch() {
      if (s.jeepKit.park.busy || absent() || (!towing() && s.apart?.('jeep', 'trailer'))) return false;
      if (towing()) return set(false, { ...towPoint(), turn: jeep.rotation.y + bend });
      return gap(position(), jeep.position) <= T.hitchReach && set(true);
    },
    get bend() { return bend; },
    // Its middle on the floor while towed, and a point `d` straight behind it.
    get middle() { return towPoint(); },
    behind: d => towPoint(d),
    backAim: (goal, dtMs) => backAim(goal, dtMs, { jeep, mid: towPoint(), bend, reach, speed: s.jeepKit.drive.speed }),
    // Swung round as far as its hitch lets it (S332): backing on would push it sideways, so the jeep stops.
    get jackknifed() { return towing() && !floating && Math.abs(bend) >= BEND - 0.01; },
    update() {
      autoHitch();
      const want = stowing() ? shortReach : longReach, slide = T.slide * jeep.scaling.z / 60; // (it slides while the jeep climbs)
      reach = s.jeepKit.park.busy ? reach + Math.max(-slide, Math.min(slide, want - reach)) : want;
      drag(gap(previous, jeep.position));
      if (!floating) pose();
      if (s.parkingPads?.moving(PARKING_IDS[1]) || !s.layout.parks('trailer')) grid.hide();
      else grid.show([{ ...s.layout.trailerSpot('station'), bad: false }]);
      if (save.ship.trailer || !s.layout.parks('trailer')) shipGrid.hide();
      else shipGrid.show([{ ...s.layout.trailerSpot(), bad: false }]);
      const travel = gap(previous, jeep.position);
      if (towing()) wheels.forEach(wheel => { wheel.rotation.x += travel / 11; });
      const swing = (rampDown() ? DOWN : UP) - ramp.rotation.x;
      ramp.rotation.x += Math.sign(swing) * Math.min(Math.abs(swing), RAMP.swing / 60);
      previous = { x: jeep.position.x, z: jeep.position.z };
    },
  };
}

// Backing up with it on (S360), the trailer steers and the jeep follows it: it picks the swing that turns the trailer toward
// `goal` (never past T.backBend) and the jeep turns to hold that swing. Gives where the jeep should aim its back this frame, or
// null once the trailer's middle (mid) is there, or the point is no longer behind the jeep as its steering reckons it
// (kit/jeep.js createSteering: past it, a finger still held there drives the jeep forwards instead, as without the trailer).
function backAim(goal, dtMs, { jeep, mid, bend, reach, speed }) {
  const dx = goal.x - mid.x, dz = goal.z - mid.z, dist = Math.hypot(dx, dz), yaw = jeep.rotation.y, { x, z } = jeep.position;
  const behind = (goal.x - x) * Math.sin(yaw) + (goal.z - z) * Math.cos(yaw) < -8;
  if (dist < T.backArrive || !behind) return null;
  const off = wrap(Math.atan2(-dx, -dz) - yaw - bend);
  const want = Math.max(-T.backBend, Math.min(T.backBend, T.backAim * off));
  const turn = yaw + ((speed / reach) * Math.sin(bend) + T.backHold * (bend - want)) * dtMs / 1000;
  const lead = Math.min(T.backLead, dist) * (1 - 0.6 * Math.abs(bend) / BEND);
  return { x: x - Math.sin(turn) * lead, z: z - Math.cos(turn) * lead };
}

// Whether the trailer fits with its middle at (x, z), facing turn: clear of a planet's trees and of anything solid.
function trailerFits(s, body, x, z, turn) {
  if (s.vehicleRoom?.(x, z, turn, body) === false) return false;
  const c = Math.cos(turn), sin = Math.sin(turn), k = body.half / 35;
  return [[-32, -30], [32, -30], [-32, 30], [32, 30]].every(([a, b]) => !s.blockers.blocked(x + c * a * k + sin * b * k, z - sin * a * k + c * b * k));
}

// The trailer gives way (S361): the nearest swing to `turn` at which it fits behind the hitch `at` (never past BEND from the jeep's
// yaw), or null when none does and the jeep has to stop. straight: it does not swing here (the station's floor), so only turn.
function giveWay(fits, at, yaw, turn, length, straight = false) {
  for (const d of straight ? [0] : [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6]) {
    const t = turn + d;
    if (Math.abs(wrap(t - yaw)) > BEND + 1e-9) continue;
    if (fits(at.x - Math.sin(t) * length, at.z - Math.cos(t) * length, t)) return t;
  }
  return null;
}
