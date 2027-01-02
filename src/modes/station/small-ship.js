// The small ship flown from the big one's helipad, on either deck. A tap on it or its helipad and he walks to its ramp and gets in, or he walks
// up the ramp; it lifts off, the shield on its roof closing over the screen, and the thumbstick flies it as the big ship flies
// (kit/world-flight.js): the world turns round it, and the big ship stays over the ground where it was, carried off with the planet. Flown back
// near the helipad, or with a tap on the big ship, it goes back and parks by itself; the shield opens and he gets out at the ramp. What is in it
// goes along. In the air its ramp is up and its canopy down.
// Its roof's screen shows what the top big screen does: a tap on it and the view goes up over it, where it is used just the
// same; a tap beside it, or walking, and the view comes back.
// createSmallShip(scene, s (the station's parts), K, sound()) gives { state ('parked', 'boarding', 'lifting', 'flying' or 'docking'), away (is it off
// its helipad), open (the shield, 0 shut to 1), looking (is the view over its screen), look(on), holder(part's name) (the node it
// hangs on, when it opens and shuts), pad() (where its helipad is now, metres), tap(point), gesture(g) (true: taken), update(dtMs) }.
import { TUNING } from './tuning.js';
import { createView } from './views.js';

const T = TUNING.small;
const smooth = t => t * t * (3 - 2 * t), within = t => Math.max(0, Math.min(1, t));

// v turned by the quaternion q.
function turned({ x: qx, y: qy, z: qz, w: qw }, [x, y, z]) {
  const c = [qy * z - qz * y, qz * x - qx * z, qx * y - qy * x], cc = [qy * c[2] - qz * c[1], qz * c[0] - qx * c[2], qx * c[1] - qy * c[0]];
  return [x + 2 * (qw * c[0] + cc[0]), y + 2 * (qw * c[1] + cc[1]), z + 2 * (qw * c[2] + cc[2])];
}

// What opens and shuts on it: its ramp and canopy turn on their hinges, and the two halves of its roof's shield:
// shut they lie over the screen; open they slide out and tip down its sides.
function createShield(scene, parent, foot, shapes, hinges) {
  const turning = Object.entries(hinges).map(([name, { at, shut }]) => {
    const node = new BABYLON.TransformNode(`hinge-${name}`, scene);
    node.parent = parent;
    node.position.set(...at.map((v, i) => v - foot[i]));
    return { name, node, shut };
  });
  const halves = Object.entries(shapes).map(([side, shape]) => {
    const node = new BABYLON.TransformNode(`shield-${side}`, scene);
    node.parent = parent;
    return { side, node, ...shape };
  });
  let t = 1;
  const show = () => {
    const slid = smooth(within(t / 0.7)), tipped = smooth(within((t - 0.45) / 0.55));
    for (const { node, shut, open, tip } of halves) {
      node.position.set(...shut.map((v, i) => v + (open[i] - v) * slid - foot[i]));
      node.rotation.x = tip * tipped;
    }
    for (const { node, shut } of turning) node.rotation.z = shut * (1 - smooth(t));
  };
  show();
  const nodes = Object.fromEntries([...halves.map(h => [`shield-${h.side}`, h.node]), ...turning.map(h => [`hinge-${h.name}`, h.node])]);
  return { get open() { return t; }, nodes,
    update(dtMs, want) {
      if (want ? t >= 1 : t <= 0) return;
      t = within(t + (want ? dtMs : -dtMs) / T.shieldMs);
      show();
    } };
}

export function createSmallShip(scene, s, K, station, sound = () => {}) {
  const { site, player, walker, garage, flight, floors } = s, { shuttle } = garage.moving, { node, foot } = shuttle, p = player.position;
  const shield = createShield(scene, node, foot, station.shield, station.hinges), { at: screen } = station.roof;
  const rest = () => shuttle.places[garage.level], moved = at => at.map((v, i) => v + node.position['xyz'[i]] - foot[i]);
  const behind = createView(scene, s, K, { ...T.view, at: () => ['x', 'y', 'z'].map((k, i) => node.position[k] + T.view.up * (i === 1)) });
  const over = createView(scene, s, K, { ...T.over, at: () => moved(screen) });
  let state = 'parked', t = 0, armed = false, from = null, inside = 0, looking = false;
  const spot = ([x, z]) => ({ x: (rest()[0] + x) / K, z: (rest()[2] + z) / K }); // (from its helipad's middle)
  const off = () => state !== 'parked' && state !== 'boarding';
  // The helipad where it is now: the big ship goes round with the planet while the small one flies.
  const padNow = () => {
    const { rotationQuaternion: q, position: f } = s.fleet, at = q ? turned(q, rest()) : rest();
    return [at[0] + f.x, at[1] + f.y, at[2] + f.z];
  };
  const far = at => Math.hypot(at[0] - node.position.x, at[1] - node.position.y, at[2] - node.position.z);
  const seat = on => {
    site.seated = on;
    player.setEnabled(!on);
  };
  const getIn = () => {
    walker.stop();
    flight.stop();
    seat(true);
    garage.load(true);
    [state, t, looking, inside] = ['lifting', 0, false, 0];
    sound();
  };
  const dock = () => {
    [state, t, armed] = ['docking', 0, false];
    from = { at: ['x', 'y', 'z'].map(k => node.position[k]) };
    flight.home(T.dockMs, () => {
      node.parent = s.ship;
      node.position.set(...rest());
      garage.load(false);
      flight.face(-1);
      const { x, z } = spot(T.ramp);
      p.set(x, floors.at(garage.level, x, z).y, z);
      player.rotation.y = -Math.PI / 2;
      seat(false);
      state = 'parked';
      sound();
    });
  };
  const aboard = () => {
    const { x, z } = spot([0, 0]), dx = (p.x - x) * K, dz = (p.z - z) * K;
    return s.level === garage.level && dx > T.hold.x[0] && dx < T.hold.x[1] && Math.abs(dz) < T.hold.z;
  };
  const free = () => !walker.lofty && !site.force?.active && !site.building?.() && !s.cockpit.on && !s.rides.driving && !s.rides.busy;
  const steps = {
    boarding() {
      if (walker.walking) return;
      const to = spot(T.ramp);
      if (Math.hypot(p.x - to.x, p.z - to.z) * K < T.reach && free()) getIn();
      else state = 'parked'; // (he could not get there, or went elsewhere)
    },
    parked(dtMs) {
      inside = free() && aboard() ? inside + dtMs : 0;
      if (inside >= T.waitMs) getIn();
    },
    lifting(dtMs) {
      t = within(t + dtMs / T.liftMs);
      node.position.y = rest()[1] + T.up * smooth(t);
      if (t < 1) return;
      node.parent = s.metres; // (from now it stays where it is, and the big ship goes with the planet)
      flight.face(1);
      flight.carry(s.fleet);
      state = 'flying';
    },
    flying() {
      const d = far(padNow());
      if (d > T.dock * 2) armed = true;
      if (armed && d < T.dock) dock();
    },
    docking(dtMs) {
      t = within(t + dtMs / T.dockMs);
      const k = smooth(t);
      node.position.set(...rest().map((v, i) => from.at[i] + (v - from.at[i]) * k));
    },
  };
  return {
    holder: name => shield.nodes[name],
    pad: padNow,
    get state() { return state; },
    get away() { return off(); },
    get open() { return shield.open; },
    get looking() { return looking; },
    look(on) { looking = on && state === 'parked' && shield.open === 1; },
    // A tap somewhere aboard (units): on it or its helipad he goes to get in.
    tap(point) {
      if (state !== 'parked' || !free() || s.level !== garage.level) return false;
      const { x, z } = spot([0, 0]);
      if (Math.hypot(point.x - x, point.z - z) * K > T.pad) return false;
      state = 'boarding';
      walker.goTo(spot(T.ramp), null, garage.level === 'upper' ? [spot(T.stairs)] : []);
      return true;
    },
    // In the air a tap on the big ship takes it back, and nothing aboard is touched; with the view over the screen, a tap beside that ends it.
    gesture({ type, x, y }) {
      if (off()) {
        if (type === 'tap' && state === 'flying' && scene.pick(x, y, m => s.pieces.includes(m) && m.isPickable && m.parent !== node)?.hit) dock();
        return true;
      }
      if (!looking || type !== 'tap' || scene.pick(x, y)?.pickedMesh?.sheet === 'ship') return false;
      looking = false;
      return true;
    },
    update(dtMs) {
      steps[state](dtMs);
      shield.update(dtMs, !off());
      behind.update(dtMs, off());
      over.update(dtMs, looking);
    },
  };
}
