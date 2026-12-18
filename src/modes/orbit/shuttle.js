// The small ship on the big ship's helipad (S580 to S582): it needs no dock. A tap on it or on the helipad and he walks over and gets
// in, as on the hover bike; it lifts off the pad, turns its nose ahead, and the stick flies it as the big ship flies (flight.js): the
// world turns round it, and the big ship stays where it was over the ground, carried off with the planet. It is its own file
// (kit/shuttle-model.js, S606), its back door a part that opens; it sits on the pad in the game (in the owner's file it hovers).
// It flies as the big ship does, straight on ahead
// (S589). Flown back near the helipad it parks itself, as at the old dock; a tap on the helipad parks it from anywhere it can be seen
// (S587): the world swings back until the big ship is where it was, the small ship settles on its pad, and he gets out beside it.
// createShuttle(scene, header, parts) gives { node, inner, model, pad, width, long, state (parked, boarding, lifting, flying, docking), claims(point),
// tap(point), board(), place(), padNow(), bottom(), spot(), update(dtMs) };
// header: the ship file's { helipad }; parts: { fleet (what the big ship is), flight, aboard, metres (what holds what is in metres) }.
import { TUNING } from './tuning.js';
import { makeShuttleModel, SHUTTLE } from '../../kit/shuttle-model.js';

// v turned by the quaternion q: v + 2w(q x v) + 2 q x (q x v).
function turned({ x: qx, y: qy, z: qz, w: qw }, { x, y, z }) {
  const c = [qy * z - qz * y, qz * x - qx * z, qx * y - qy * x], cc = [qy * c[2] - qz * c[1], qz * c[0] - qx * c[2], qx * c[1] - qy * c[0]];
  return { x: x + 2 * (qw * c[0] + cc[0]), y: y + 2 * (qw * c[1] + cc[1]), z: z + 2 * (qw * c[2] + cc[2]) };
}

export function createShuttle(scene, { helipad }, { fleet, flight, aboard, metres = null }) {
  const T = TUNING.shuttle, drawn = SHUTTLE.wide, drawnLong = SHUTTLE.long;
  const grow = T.designed.wide / drawn, w = drawn * grow, d = drawnLong * grow; // (drawn at about its designed size, S606)
  const node = new BABYLON.TransformNode('shuttle', scene), model = makeShuttleModel(scene), inner = model.node;
  inner.parent = node; // (node is the pad's top under its middle: its belly sits on it)
  inner.position.y = -SHUTTLE.hover;
  model.ready.then(ok => ok && inner.getChildMeshes(false).forEach(m => { m.isPickable = m.isGround = true; }));
  node.parent = fleet;
  node.scaling.setAll(grow);
  const pad = { x: helipad[0], y: helipad[1], z: helipad[2] }, rest = { x: pad.x + T.at, y: pad.y, z: pad.z }; // (rest: where it parks)
  const park = () => {
    node.parent = fleet;
    node.position.set(rest.x, rest.y, rest.z);
    node.rotationQuaternion = null;
    node.rotation.set(0, T.parked, 0); // (its back door toward the big ship's front, S588)
  };
  park();
  let state = 'parked', t = 0, armed = false, from = null; // (armed: it has been far enough off to park by coming near; from: where docking began)
  // The helipad where it is now: the big ship goes round with the planet while the small one flies.
  const padNow = () => {
    const q = fleet.rotationQuaternion, p = q ? turned(q, rest) : rest;
    return { x: p.x + fleet.position.x, y: p.y + fleet.position.y, z: p.z + fleet.position.z };
  };
  const far = () => { const p = padNow(), h = node.position; return Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z); };
  const dock = () => {
    state = 'docking';
    t = 0;
    from = { x: node.position.x, y: node.position.y, z: node.position.z, yaw: node.rotation.y };
    flight.home(T.dockMs, () => {
      park();
      state = 'parked';
      armed = false;
      aboard.player.setEnabled(true);
      aboard.put(spot());
    });
  };
  const settle = dtMs => { // (it goes to where its pad will be once the world has swung back)
    t += dtMs;
    const k = Math.min(1, t / T.dockMs), e = k * k * (3 - 2 * k), up = Math.sin(Math.PI * k) * T.up * 0.5;
    node.position.set(from.x + (rest.x - from.x) * e, from.y + (rest.y - from.y) * e + up, from.z + (rest.z - from.z) * e);
    node.rotation.y = from.yaw + Math.atan2(Math.sin(T.parked - from.yaw), Math.cos(T.parked - from.yaw)) * e;
  };
  const getIn = () => {
    aboard.player.setEnabled(false);
    aboard.walker.stop();
    state = 'lifting';
    t = 0;
  };
  // (beside it on the pad, where he gets in and out)
  const spot = () => ({ x: rest.x + d / 2 + T.aside, y: pad.y, z: pad.z }); // (turned on its pad, its long side lies along x: he stands at its back door)
  return {
    node, inner, model, pad, spot, padNow,
    width: w, long: d, drawn, drawnLong, at: T.at, // (its size now and in the file, in metres; at: its middle from the pad's, S606)
    get state() {
      return state;
    },
    place: () => ({ x: node.position.x, y: node.position.y, z: node.position.z }), // (in the scene: while it is the big ship's, that one has not moved)
    bottom: () => node.position.y,
    // Is a tap here the small ship's: on it, or on its helipad?
    claims({ x, y, z }) {
      const p = node.position, on = Math.abs(x - p.x) < d / 2 + T.near && Math.abs(z - p.z) < w / 2 + T.near && y > p.y - T.near;
      return state === 'parked' && (on || (Math.hypot(x - pad.x, z - pad.z) < T.pad && Math.abs(y - pad.y) < T.near));
    },
    // A tap (point: in the scene): parked, on it or its helipad, he goes to get in; flying, on the helipad, it parks (S587).
    tap(point) {
      if (this.claims(point)) return this.board() ?? true;
      if (state !== 'flying') return false;
      const p = padNow();
      if (Math.hypot(point.x - p.x, point.z - p.z) < T.pad && Math.abs(point.y - p.y) < T.pad) dock();
      return true; // (flying, a tap anywhere else does nothing)
    },
    board() {
      if (state !== 'parked') return;
      state = 'boarding';
      aboard.walkTo(spot(), getIn);
    },
    update(dtMs) {
      if (state === 'boarding' && !aboard.walker.walking && !aboard.walker.climbing) { // (he stopped: close by, he hops in)
        const at = aboard.place(), to = spot();
        if (Math.hypot(at.x - to.x, at.z - to.z) < T.reach && Math.abs(at.y - to.y) < T.reach) getIn();
        else state = 'parked'; // (he could not get there, or went elsewhere)
      }
      if (state === 'docking') return settle(dtMs);
      if (state === 'flying') {
        if (far() > T.dock * 2) armed = true;
        if (armed && far() < T.dock) dock(); // (flown back near the helipad, S587)
        return;
      }
      if (state !== 'lifting') return;
      t += dtMs;
      const k = Math.min(1, t / T.liftMs), ease = k * k * (3 - 2 * k);
      node.position.y = pad.y + T.up * ease;
      node.rotation.y = T.parked + (T.nose - T.parked) * ease; // (its nose round to ahead, the way the stick flies it)
      if (k < 1) return;
      node.parent = metres; // (from now it stays where it is, and the big ship goes with the planet; till now that one had not moved)
      flight.carry(fleet);
      state = 'flying';
    },
  };
}
