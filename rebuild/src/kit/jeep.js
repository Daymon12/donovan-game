// The jeep (S139), the same one in the station and on every planet: the model and how it drives, ported from the old Zombie
// Jeep (src/zombie.js makeJeep and driveJeep) without the guns, shield, armour and blade, which belong to the Zombie Jeep
// planet. It faces +z. makeJeep() gives the model with its wheels (jeep.wheels), a seat for a driver (jeep.setDriver) and
// jeep.kind 'jeep'. createDrive() drives it like the old game: it turns toward where you point and speeds up, slowing as it
// gets there, and stops when you let go (the same numbers; the old ones were in pixels per second, as here).
import { modelRoot, place, glow } from './paint.js';
import { makePerson, UNITS_PER_INCH } from './person.js';
import { makeHen } from './hen.js';

// boost (S362): a double tap on the vehicle being driven lifts its top speed to `boost` times over boostUp ms, holds it boostHold
// ms and eases back over boostEase ms. slide (S361): run into something and it slides along it, losing only the part of its speed
// that went into it; it tries turning its way by up to `slide` (radians) before it stops head on.
export const TUNING = Object.freeze({ speed: 300, turn: 5, brake: 1400, coast: 260, accel: 900, radius: 34, near: 6, slowBy: 4,
  boost: 1.45, boostUp: 250, boostHold: 1300, boostEase: 1500, slide: 1.2 });
const SLIDES = [0.2, 0.4, 0.6, 0.8, 1, 1.2]; // (the turns it tries, in radians, each way, nearest first)
const SEAT = [-11, 0, 9]; // (where the driver sits, in the jeep's own frame: his feet are at the floor and his hips on the seat)
const GUNNER = [0, 23, -42]; // (where he stands on the gun: on the bed's floor behind the post, S164)
// Match the Willys MB's length using a single scale for the original model.
const FRONT = 53.5, REAR = 56.3;
const SCALE = (132.25 * UNITS_PER_INCH) / (FRONT + REAR);
// Clearance includes the spare tire and the chicken gunner.
export const SIZE = Object.freeze({ w: 61 * SCALE, h: 77 * SCALE, l: (FRONT + REAR) * SCALE, front: FRONT * SCALE, rear: REAR * SCALE });
const GUN_Z = -28.5; // (the gun's post: the middle of the truck bed)
// Which side he climbs out on, from each seat (S182): -1 left, 1 right, and how far along the jeep (its own frame, world units).
export const DOORS = Object.freeze({
  driver: { side: Math.sign(SEAT[0]), along: SEAT[2] * SCALE },
  passenger: { side: -Math.sign(SEAT[0]), along: SEAT[2] * SCALE },
  gunner: { side: 1, along: GUNNER[2] * SCALE }, // (the gun stands in the middle: he climbs down on the right, by the gun)
});

export function placeJeepChicken(jeep, hen, seat) {
  const positions = { driver: [SEAT[0], 23.5, SEAT[2]], passenger: [-SEAT[0], 23.5, SEAT[2]], gunner: [0, -11.75, -11] };
  hen.parent = seat === 'gunner' ? jeep.turret : jeep;
  hen.position.set(...positions[seat]);
  hen.scaling.setAll(0.85);
}

const PAINT = { green: '#4f7a32', orange: '#e07b1a' };

// The box and cylinder helpers for building one jeep's parts.
function parts(scene, jeep) {
  const M = BABYLON.MeshBuilder;
  return {
    box: (w, h, d, material, x, y, z, parent = jeep) => {
      return place(M.CreateBox('jeepPart', { width: w, height: h, depth: d }, scene), material, parent, x, y, z);
    },
    cyl: (dia, h, material, x, y, z, parent = jeep) => {
      return place(M.CreateCylinder('jeepPart', { diameter: dia, height: h, tessellation: 18 }, scene), material, parent, x, y, z);
    },
  };
}

// The body: the underside and bumpers, the hood and grille, the open cab, the truck bed, fenders, windscreen, seats and wheel.
function buildBody(scene, jeep, { box, cyl }, m) {
  box(40, 6, 96, m.dark, 0, 12, 0);
  box(54, 5, 4, m.dark, 0, 14, 51.5);
  box(52, 5, 4, m.dark, 0, 15, -51);
  box(38, 11, 22, m.body, 0, 29, 37.5);
  box(36, 21, 3, m.body, 0, 25, 48);
  for (let i = 0; i < 7; i++) box(2.2, 14, 1, m.black, -9 + i * 3, 24, 49.8);
  for (const x of [-13.5, 13.5]) cyl(7, 2, m.lamp, x, 30, 49.9).rotation.x = Math.PI / 2;
  box(46, 3, 33, m.body, 0, 18, 9.5);
  for (const x of [-21.5, 21.5]) box(3, 17, 33, m.body, x, 25, 9.5);
  box(46, 20, 3, m.body, 0, 26, 26.5);
  box(46, 22, 3, m.body, 0, 30, -7.5);
  box(46, 3, 41, m.dark, 0, 21.5, -28.5);
  for (const x of [-21.5, 21.5]) box(3, 13, 41, m.body, x, 28, -28.5);
  box(46, 13, 3, m.body, 0, 28, -49.5);
  for (const x of [-25, 25]) {
    box(11, 3, 28, m.body, x, 27, 34);
    box(10, 3, 26, m.body, x, 36, -30);
  }
  const screen = new BABYLON.TransformNode('windscreen', scene);
  screen.parent = jeep;
  screen.position.set(0, 35, 26);
  screen.rotation.x = -0.2;
  for (const x of [-20, 20]) box(2, 20, 2, m.dark, x, 10, 0, screen);
  box(42, 2, 2, m.dark, 0, 20, 0, screen);
  box(38, 18, 0.6, m.glass, 0, 10, 0, screen);
  for (const x of [-11, 11]) {
    box(14, 4, 14, m.seat, x, 21.5, 9);
    box(14, 14, 3, m.seat, x, 29, 1.5).rotation.x = -0.15;
  }
  const wheel = new BABYLON.TransformNode('steering', scene);
  wheel.parent = jeep;
  wheel.position.set(-11, 36, 20);
  wheel.rotation.x = -1.0;
  place(BABYLON.MeshBuilder.CreateTorus('steer', { diameter: 11, thickness: 1.4, tessellation: 18 }, scene), m.black, wheel, 0, 0, 0);
  cyl(20, 5, m.tyre, 0, 28, -53.5).rotation.x = Math.PI / 2; // (a spare wheel on the tailgate)
  cyl(9, 5.6, m.dark, 0, 28, -53.5).rotation.x = Math.PI / 2;
}

// The machine gun on a post in the middle of the truck bed, over the top of the cab. jeep.turret swings to aim (it points
// forward to start with; the planets that shoot turn it).
function buildGun(scene, jeep, { box, cyl }, m, gunner, chicken) {
  cyl(4, 38, m.gunDark, 0, 42, GUN_Z);
  const turret = new BABYLON.TransformNode('turret', scene);
  turret.parent = jeep;
  turret.position.set(0, 61, GUN_Z);
  cyl(8, 4, m.gun, 0, 0, 0, turret);
  box(7, 7, 18, m.gunDark, 0, 4, 7.5, turret);
  box(3, 3, 36, m.gunDark, 0, 5, 32.5, turret);
  box(5, 5, 4, m.gun, 0, 5, 49.5, turret);
  box(7, 6, 9, m.dark, 6, 3, 5.5, turret); // (the ammo box)
  jeep.turret = turret;
  // A chicken mans the gun: it sits on a little seat on an arm off the post, its head just over the gun, and spins round with
  // it (jeep.hen; jeep.henWorld() is where it sits, for the hop in and out that the planets with zombies play).
  if (gunner) {
    box(3, 3, 11, m.body, 0, -13, -5.5, turret);
    box(11, 2.5, 11, m.body, 0, -13, -11, turret);
    const hen = makeHen(scene, chicken);
    hen.parent = turret;
    hen.position.set(0, -11.75, -11);
    hen.scaling.setAll(0.85);
    jeep.hen = hen;
    jeep.henWorld = () => {
      hen.computeWorldMatrix(true);
      return hen.getAbsolutePosition().clone();
    };
    // Which seat the chicken is in (S183): on its arm at the gun, sitting at the wheel or in the passenger seat, or out (null).
    jeep.henAt = seat => {
      hen.setEnabled(!!seat);
      if (seat) placeJeepChicken(jeep, hen, seat);
      jeep.henSeat = seat;
    };
    jeep.henSeat = 'gunner';
  }
}

// gunner: a chicken sits on the gun (the Zombie Jeep and Mountain games' jeep, which the station keeps).
export function makeJeep(scene, { paint = 'green', gunner = true, chicken } = {}) {
  const jeep = modelRoot('jeep', scene), p = parts(scene, jeep), mat = (color, opts) => jeep.material(color, opts);
  jeep.scaling.setAll(SCALE);
  const m = { body: mat(PAINT[paint] || paint), dark: mat(paint === 'orange' ? '#9c5a1a' : '#3f5a28'), black: mat('#1c2216'), seat: mat('#cdb37a'),
    tyre: mat('#26282b'), lamp: glow(scene, '#fff4c2'), glass: mat('#cfe8ff', { shine: 0.6 }), gun: mat('#8a8f9c', { shine: 0.5 }),
    gunDark: mat('#3a3f46') };
  buildBody(scene, jeep, p, m);
  buildGun(scene, jeep, p, m, gunner, chicken);
  jeep.wheels = []; // (they spin as it drives)
  for (const z of [34, -30]) {
    for (const x of [-25, 25]) {
      const w = new BABYLON.TransformNode('wheel', scene);
      w.parent = jeep;
      w.position.set(x, 12, z);
      p.cyl(24, 8, m.tyre, 0, 0, 0, w).rotation.z = Math.PI / 2;
      p.cyl(12, 8.6, m.dark, 0, 0, 0, w).rotation.z = Math.PI / 2;
      jeep.wheels.push(w);
    }
  }
  // The driver: a person sitting at the wheel, shown only while someone drives.
  const driver = makePerson(scene, { jacket: '#2ec4ff' });
  driver.parent = jeep;
  driver.scaling.setAll(1 / SCALE);
  const hips = driver.legs[0].position.y;
  driver.position.set(SEAT[0], SEAT[1] + hips * (1 - 1 / SCALE), SEAT[2]);
  driver.legs.forEach(leg => { leg.rotation.x = -1.3; }); // (sitting, knees up)
  driver.arms.forEach(arm => { arm.rotation.x = -1.0; });
  driver.setEnabled(false);
  driver.rider = true; // (a tap on him is a tap on the jeep, kit/controls/actions.js, B75)
  jeep.driver = driver;
  jeep.setDriver = jacket => {
    driver.setEnabled(!!jacket);
    if (jacket) driver.jacket.diffuseColor = BABYLON.Color3.FromHexString(jacket);
  };
  // Which seat he is in (S164): 'driver', sitting at the wheel, or 'gunner', standing on the bed at the gun, hands on it.
  jeep.seatAt = seat => {
    const gun = seat === 'gunner', spot = gun ? GUNNER : SEAT;
    driver.position.set(spot[0], spot[1] + (gun ? 0 : hips * (1 - 1 / SCALE)), spot[2]);
    driver.legs.forEach(leg => { leg.rotation.x = gun ? 0 : -1.3; });
    driver.arms.forEach(arm => { arm.rotation.x = gun ? -1.4 : -1.0; });
    jeep.seat = seat;
  };
  jeep.seat = 'driver';
  jeep.kind = 'jeep';
  jeep.radius = TUNING.radius;
  return jeep;
}

// How the driver steers a vehicle (S331: the jeep's way, which the tractor shares): steer(point) drives there, backing up to a
// point behind it; reverseFromTail(point) backs it up when the point is on its back (S161) and says whether it did. node faces +z;
// size: { rear, l }, how far its back is behind its middle and its length, in world units.
export function createSteering(node, drive, size) {
  const forward = point => {
    const { x, z } = node.position, heading = node.rotation.y;
    return (point.x - x) * Math.sin(heading) + (point.z - z) * Math.cos(heading);
  };
  const steer = point => drive.goTo(point, { reverse: forward(point) < -8 });
  return {
    steer,
    reverseFromTail(point) {
      if (!point || forward(point) > -size.rear * 0.4) return false;
      const { x, z } = node.position, yaw = node.rotation.y, distance = size.l * 0.6;
      steer({ x: x - Math.sin(yaw) * distance, z: z - Math.cos(yaw) * distance });
      return true;
    },
  };
}

// Drives a jeep node over the floor. blockers: kit/collide.js (optional). Returns goTo(point), stop(), boost(), update(dtMs) and
// what it is doing (moving, speed, heading). It turns toward the point (the shortest way round) and speeds up, slowing as it gets
// near; at the point it brakes to a stop. Running into something it slides along it (S361), and stops only head on. A new goTo
// replaces the last. Faces +z at heading 0. Every vehicle drives with it (the jeep, the tractor, the ship in space).
export function createDrive(jeep, { blockers = null, canDrive = null, tuning = TUNING } = {}) {
  let goal = null, throttle = 1, speed = 0, heading = jeep.rotation.y, spun = 0, gear = 1, coasting = false, boosted = null, scraping = false;
  const num = key => tuning[key] ?? TUNING[key];
  const free = (x, z, turn) => (canDrive ? canDrive(x, z, turn) : !blockers?.blocked(x, z, 0));
  // How much faster a boost makes it this frame (S362): up, held, then eased back down.
  const boostFactor = dtMs => {
    if (boosted === null) return 1;
    boosted += dtMs;
    const up = num('boostUp'), hold = num('boostHold'), ease = num('boostEase'), extra = num('boost') - 1;
    if (boosted < up) return 1 + extra * boosted / up;
    if (boosted < up + hold) return 1 + extra;
    const k = (boosted - up - hold) / ease;
    if (k >= 1) boosted = null;
    return k >= 1 ? 1 : 1 + extra * (1 + Math.cos(Math.PI * k)) / 2;
  };
  // Moves it `step` along `turn` (backwards when step is negative). Blocked, it slides (S361): the nearest turn either way that is
  // clear, keeping only the part of its speed that goes that way (its body keeps facing as it was); head on it stops.
  const move = (turn, step) => {
    const p = jeep.position, at = (dir, len) => [p.x + Math.sin(dir) * len, p.z + Math.cos(dir) * len];
    const [nx, nz] = at(turn, step);
    if (free(nx, nz, turn)) return void ([p.x, p.z, heading, scraping] = [nx, nz, turn, false]);
    for (const a of SLIDES.filter(v => v <= num('slide') + 1e-9)) {
      const ways = [1, -1].map(side => ({ side, to: at(turn + side * a, step * Math.cos(a)), head: heading }))
        .filter(w => free(...w.to, w.head));
      if (!ways.length) continue;
      const near = w => (goal ? Math.hypot(w.to[0] - goal.x, w.to[1] - goal.z) : 0);
      const way = ways.sort((u, v) => near(u) - near(v))[0];
      [p.x, p.z, heading] = [...way.to, way.head];
      speed *= scraping ? 0.99 : Math.cos(a); // (the knock is lost once; scraping on along it only rubs)
      scraping = true;
      return undefined;
    }
    if (turn !== heading && free(p.x, p.z, turn)) heading = turn;
    speed = 0;
    scraping = false;
    return undefined;
  };
  return {
    goTo(point, { reverse = false } = {}) {
      const next = reverse ? -1 : 1;
      if (gear !== next) speed = 0;
      gear = next;
      coasting = false;
      goal = { x: point.x, z: point.z };
    },
    stop() {
      goal = null;
    },
    // The thumbstick's push (S382): k times its top speed, up to 1.
    throttle(k) {
      throttle = k;
    },
    // Nobody at the wheel: it rolls on and slows to a stop by itself, gently, instead of braking (S164).
    coast() {
      goal = null;
      coasting = true;
    },
    // A boost (S362): faster for a while. Standing still, it sets off the way it faces.
    boost() {
      boosted = 0;
      if (goal) return;
      gear = 1;
      const far = num('speed') * num('boost') * (num('boostHold') + num('boostEase')) / 2000;
      goal = { x: jeep.position.x + Math.sin(heading) * far * gear, z: jeep.position.z + Math.cos(heading) * far * gear };
      coasting = false;
    },
    get boosting() {
      return boosted !== null;
    },
    // Stops it at once, where it is.
    halt() {
      goal = null;
      speed = 0;
    },
    get moving() {
      return !!goal || speed > 1;
    },
    get reversing() {
      return gear < 0 && (!!goal || speed > 1);
    },
    get speed() {
      return speed;
    },
    get heading() {
      return heading;
    },
    // Puts it somewhere facing a way (parking, the force): stops it.
    place(x, z, turn) {
      jeep.position.x = x;
      jeep.position.z = z;
      heading = turn;
      jeep.rotation.y = turn;
      goal = null;
      speed = 0;
      gear = 1;
    },
    update(dtMs) {
      const s = dtMs / 1000, p = jeep.position, lift = boostFactor(dtMs);
      let turn = heading;
      if (goal) {
        const dx = goal.x - p.x, dz = goal.z - p.z, dist = Math.hypot(dx, dz);
        if (dist > num('near')) {
          const error = Math.atan2(gear * dx, gear * dz) - heading;
          const diff = Math.atan2(Math.sin(error), Math.cos(error));
          turn += Math.max(-num('turn') * s, Math.min(num('turn') * s, diff));
          const want = Math.min(num('speed') * throttle * lift * (gear < 0 ? 0.64 : 1), dist * num('slowBy'));
          speed += Math.max(-num('brake') * s, Math.min(num('accel') * lift * s, want - speed));
        } else {
          goal = null;
        }
      }
      if (!goal) speed = Math.max(0, speed - num(coasting ? 'coast' : 'brake') * s);
      move(turn, speed * s * gear);
      jeep.rotation.y = heading;
      spun += speed * s * gear / 12;
      for (const w of jeep.wheels) w.rotation.x = spun; // (the wheels spin with speed)
    },
  };
}
