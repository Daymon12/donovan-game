// The jeep (S139), the same one in the station and on every planet: the owner's UTV (S597, tools/blender/export-utv.py), and how it
// drives. It faces +z, its middle on the floor. makeJeep() gives the node at once, with its turret (jeep.turret: the UTV's own, which
// swings its modelled gun, S602), a seat for a driver (jeep.setDriver), jeep.kind 'jeep' and no wheels (it floats on four lift pods);
// its model comes in when its file has loaded (jeep.ready), until then, and in tests, only its touch box is there. createDrive() drives
// it: it turns toward where you point and speeds up, slowing as it gets there, and stops when you let go (speeds in units per second).
import { modelRoot } from './paint.js';
import { seatedPerson, HEIGHT } from './person.js';
import { makeHen } from './hen.js';
import { loadModel } from '../core/assets.js';

// boost (S362): a double tap on the vehicle being driven lifts its top speed to `boost` times over boostUp ms, holds it boostHold
// ms and eases back over boostEase ms. slide (S361): run into something and it slides along it, losing only the part of its speed
// that went into it; it tries turning its way by up to `slide` (radians) before it stops head on.
export const TUNING = Object.freeze({ speed: 300, turn: 5, brake: 1400, coast: 260, accel: 900, radius: 34, near: 6, slowBy: 4,
  boost: 1.45, boostUp: 250, boostHold: 1300, boostEase: 1500, slide: 1.2 });
const SLIDES = [0.2, 0.4, 0.6, 0.8, 1, 1.2]; // (the turns it tries, in radians, each way, nearest first)
const MODEL = 'assets/vehicles/utv.glb';
const LONG = 4.66; // (metres, from its nose to its turret's gun at rest)
// Its size comes from the person and nothing else (S612): BESIDE times as long as he is tall, as the owner's own UTV stood beside him in
// the big ship (S606, S610). A bay, a door or a parking place is made to fit it, never the other way.
const BESIDE = 2.53;
const K = (BESIDE * HEIGHT) / LONG;
// Where things are on it (world units, its own frame), as export-utv.py prints them: the seats' cushions (the wheel on the left),
// the gunner's mat on the open deck behind them, and the turret's swivel at the back, its gun reaching `reach` from it at `high`.
const SEAT = [-0.479 * K, 0.95 * K, 0.337 * K];
const GUNNER = [0, 0.75 * K, -0.91 * K];
const TURRET = [0, 0.752 * K, -1.548 * K];
const SITS = 10.7; // (how far over the cushion his hips are, seated)
// The floor it takes: as wide as its lift pods, from its nose to its turret's gun at rest.
export const SIZE = Object.freeze({ w: 2.84 * K, h: 1.733 * K, l: LONG * K, front: 2.32 * K, rear: 2.34 * K });
// Which side he climbs out on, from each seat (S182): -1 left, 1 right, and how far along the jeep (its own frame, world units).
export const DOORS = Object.freeze({
  driver: { side: Math.sign(SEAT[0]), along: SEAT[2] },
  passenger: { side: -Math.sign(SEAT[0]), along: SEAT[2] },
  gunner: { side: 1, along: GUNNER[2] }, // (he climbs down off the deck on the right)
});

// Where a chicken riding in it sits on a seat's cushion, or standing on the open deck at the turret ('gunner', a military one, S618).
export function placeJeepChicken(jeep, hen, seat) {
  const at = { driver: SEAT, passenger: [-SEAT[0], SEAT[1], SEAT[2]], gunner: GUNNER }[seat];
  hen.parent = jeep;
  hen.position.set(...at);
  hen.scaling.setAll(0.95);
}

// The turret on its swivel: jeep.turret turns about y (0 aims ahead) and carries the UTV's gun once it has loaded; it rests as
// modelled, pointing back. Its rounds leave from jeep.gunReach ahead of the swivel, jeep.gunHigh over the floor (jeep-gun.js).
function addTurret(scene, jeep) {
  const turret = new BABYLON.TransformNode('turret', scene);
  turret.parent = jeep;
  turret.position.set(...TURRET);
  turret.rotation.y = Math.PI;
  jeep.turret = turret;
  jeep.gunReach = 0.8 * K;
  jeep.gunHigh = 1.53 * K;
}

// Its chicken (S183, S186): jeep.hen, and jeep.henAt(seat) puts it in a seat ('driver', 'passenger', or standing on the deck) or
// takes it out (null); jeep.henWorld() is where it is, for the hop in and out.
function addHen(scene, jeep, chicken) {
  const hen = makeHen(scene, chicken);
  jeep.hen = hen;
  jeep.henWorld = () => {
    hen.computeWorldMatrix(true);
    return hen.getAbsolutePosition().clone();
  };
  jeep.henAt = seat => {
    hen.setEnabled(!!seat);
    if (seat) placeJeepChicken(jeep, hen, seat);
    jeep.henSeat = seat;
  };
  jeep.henAt('passenger');
}

// Loads the UTV's file under the node, its gun onto the turret. The gun is baked in the swivel's own frame, its projector along
// the file's +x: flipped the way the file's root flips the rest (z mirrored) and turned so that +x is ahead, the turret at 0 aims it
// ahead.
function loadUtv(scene, jeep) {
  let gone = false, container = null;
  jeep.onDisposeObservable.add(() => { gone = true; container?.dispose(); });
  return loadModel(MODEL, scene).then(loaded => {
    if (!loaded) return false;
    if (gone) { loaded.dispose(); return false; }
    container = loaded;
    const model = new BABYLON.TransformNode('utv-model', scene), aim = new BABYLON.TransformNode('utv-gun-frame', scene);
    model.parent = jeep;
    model.scaling.setAll(K);
    aim.parent = jeep.turret;
    aim.rotation.y = -Math.PI / 2;
    aim.scaling.set(K, K, -K);
    loaded.addAllToScene();
    for (const part of [...loaded.transformNodes, ...loaded.meshes]) if (!part.parent) part.parent = model;
    const gun = [...loaded.meshes, ...loaded.transformNodes].find(m => m.name === 'UTV_Gun');
    if (gun) {
      gun.parent = aim;
      gun.rotationQuaternion = null;
      gun.position.setAll(0);
      gun.rotation.setAll(0);
      gun.scaling.setAll(1);
    }
    return true;
  }).catch(error => { jeep.error = String(error.message ?? error); return false; });
}

// hen: its own chicken rides in it (the station's and the planets' jeep; the shelf's has none).
export function makeJeep(scene, { hen = true, chicken } = {}) {
  const jeep = modelRoot('jeep', scene);
  const touch = BABYLON.MeshBuilder.CreateBox('jeep-touch', { width: SIZE.w * 0.9, height: SIZE.h * 0.8, depth: SIZE.l * 0.95 }, scene);
  touch.parent = jeep;
  touch.position.set(0, SIZE.h * 0.4, (SIZE.front - SIZE.rear) / 2);
  touch.visibility = 0; // (what a finger finds, never drawn)
  addTurret(scene, jeep);
  if (hen) addHen(scene, jeep, chicken);
  jeep.wheels = []; // (it has none: it floats)
  // The driver: a person sitting at the wheel, shown only while someone drives.
  const driver = seatedPerson(scene, { jacket: '#2ec4ff' });
  driver.parent = jeep;
  const hips = driver.legs[0].position.y;
  driver.setEnabled(false);
  driver.rider = true; // (a tap on him is a tap on the jeep, kit/controls/actions.js, B75)
  jeep.driver = driver;
  jeep.setDriver = jacket => {
    driver.setEnabled(!!jacket);
    if (jacket) driver.jacket.diffuseColor = BABYLON.Color3.FromHexString(jacket);
  };
  // Which seat he is in (S164): 'driver', sitting at the wheel, or 'gunner', standing on the deck at the turret, facing it.
  jeep.seatAt = seat => {
    const gun = seat === 'gunner', spot = gun ? GUNNER : SEAT;
    driver.position.set(spot[0], gun ? spot[1] : spot[1] + SITS - hips, spot[2]);
    driver.rotation.y = gun ? Math.PI : 0;
    driver.legs.forEach(leg => { leg.rotation.x = gun ? 0 : -1.3; });
    driver.arms.forEach(arm => { arm.rotation.x = gun ? -1.4 : -1.0; });
    jeep.seat = seat;
  };
  jeep.seatAt('driver');
  jeep.kind = 'jeep';
  jeep.radius = TUNING.radius;
  jeep.ready = loadUtv(scene, jeep);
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
