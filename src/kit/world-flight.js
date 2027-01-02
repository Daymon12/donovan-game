// Flying a big ship, the old one and the new station (S535): it stays where it is
// and the world turns round it. Pushed ahead it goes on, the planet sliding back under
// it; pushed to a side it swings round that way, slowly, as a ship this big does; let go, it eases back to a drift. The small ship flies
// the same way (S580): the world turns round it, and the big ship is carried off with the planet, left where it was over the ground;
// coming home, the world swings back until the big ship is where it was. createFlight(world, tuning) gives { face(1 or -1 along x),
// steer(way, pace) (way: { x, z }
// on the ship's own floor, pace 0 to 1), stop(), power, heading, flown, carry(node), home(ms, done), bring(spot), over(spot),
// update(dtMs) }; the small ship flies the same way, straight on ahead (S589).
// world: { planet: { land, clouds }, middle (the planet's middle), turned: what turns with it far off (the stars, the sun),
// nose: 1 when the ship points to +x, -1 to -x }; tuning: { flight, start, clouds, drift, lap }, the place's own.

// Quaternions as [x, y, z, w]: about an axis by an angle, one after another (b first, then a), and as Babylon's.
const about = ([x, y, z], a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const then = ([ax, ay, az, aw], [bx, by, bz, bw]) => [
  aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
  aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
const unit = v => { const n = Math.hypot(...v); return v.map(q => q / n); };
const back = ([x, y, z, w]) => [-x, -y, -z, w];
const turnOf = (q, v) => { const [x, y, z] = then(then(q, [...v, 0]), back(q)); return [x, y, z]; }; // (v turned by q)
// The way part-way (k, 0 to 1) from one turn to another.
function slerp(a, b, k) {
  let dot = a.reduce((sum, q, i) => sum + q * b[i], 0);
  const to = dot < 0 ? b.map(q => -q) : b;
  dot = Math.abs(dot);
  if (dot > 0.9995) return unit(a.map((q, i) => q + (to[i] - q) * k));
  const angle = Math.acos(dot), s = Math.sin(angle);
  return a.map((q, i) => (q * Math.sin((1 - k) * angle) + to[i] * Math.sin(k * angle)) / s);
}
const set = (node, [x, y, z, w]) => { node.rotationQuaternion = new BABYLON.Quaternion(x, y, z, w); };

export function createFlight({ planet, middle, turned = [], nose = 1 }, TUNING) {
  const F = () => TUNING.flight;
  // Up is from the planet's middle to the ship; ahead is the ship's nose; it goes on by turning the planet about the line
  // through its middle square to both.
  const up = unit(middle.map(q => -q)), side = unit([0, 0, nose].map((q, i) => q - nose * up[2] * up[i]));
  let turn = [0, 0, 0, 1], want = 0, wantTurn = 0, carried = null, homing = null; // (what goes with the planet, from which turn)
  let way = 1; // (1: on ahead along the big ship's nose; -1: the other way)
  const f = { power: 0, heading: 0, flown: TUNING.start, swing: 0 };
  const show = () => {
    set(planet.land, turn);
    set(planet.clouds, then(turn, about([0, 0, nose], f.flown * (TUNING.clouds - 1)))); // (the clouds drift a little on their own)
    for (const node of turned) set(node, turn);
    if (carried) place(carried.node, then(turn, back(carried.from)));
  };
  // A node turned by q about the planet's middle (not its own): it goes round with the ground under it.
  const place = (node, q) => {
    set(node, q);
    const [x, y, z] = turnOf(q, middle);
    node.position.set(middle[0] - x, middle[1] - y, middle[2] - z);
  };
  turn = about(side, f.flown);
  show();
  return Object.assign(f, {
    // Which way is ahead from now: along x, 1 or -1 (the small ship may point another way than the big one).
    face(to) { way = to * nose; },
    steer({ x, z }, pace) {
      const angle = Math.atan2(z * nose * way, x * nose * way); // (from straight ahead; to the left is more)
      want = pace * Math.max(0, Math.cos(angle));
      wantTurn = Math.max(-1, Math.min(1, angle / F().fullTurn)) * Math.max(pace, F().least);
    },
    stop() {
      want = 0;
      wantTurn = 0;
    },
    // From now this node goes with the planet (the big ship, while the small one flies off).
    carry(node) {
      carried = { node, from: turn };
    },
    // The world swings back, over ms, to where it was when carry() began; then done().
    home(ms, done) {
      if (!carried) return done?.();
      homing = { from: turn, ms, t: 0, done };
      this.stop();
    },
    // Turns the planet so that a spot of it (from its middle) is straight under the ships.
    bring(spot) {
      const from = unit(turnOf(turn, spot)), axis = [from[1] * up[2] - from[2] * up[1], from[2] * up[0] - from[0] * up[2], from[0] * up[1] - from[1] * up[0]];
      const angle = Math.acos(Math.max(-1, Math.min(1, from.reduce((sum, q, i) => sum + q * up[i], 0))));
      if (angle > 1e-6) turn = then(about(unit(axis), angle), turn);
      show();
    },
    // How far (in radians round the planet's middle) a spot of it is from straight under the ships.
    over(spot, from = up) {
      const at = unit(turnOf(turn, spot)), to = unit(from);
      return Math.acos(Math.max(-1, Math.min(1, at.reduce((sum, q, i) => sum + q * to[i], 0))));
    },
    update(dtMs) {
      if (homing) {
        homing.t += dtMs;
        const k = Math.min(1, homing.t / homing.ms);
        turn = slerp(homing.from, carried.from, k * k * (3 - 2 * k));
        show();
        if (k < 1) return;
        place(carried.node, [0, 0, 0, 1]);
        const { done } = homing;
        homing = null;
        carried = null;
        done?.();
        return;
      }
      const ease = (from, to, ms) => from + (to - from) * Math.min(1, dtMs / ms);
      f.power = ease(f.power, want, want > f.power ? F().speedUpMs : F().slowMs);
      f.swing = ease(f.swing, wantTurn, F().swingMs);
      const go = Math.PI * 2 * dtMs * (1 / TUNING.drift + (1 / TUNING.lap - 1 / TUNING.drift) * f.power);
      const yaw = f.swing * F().turn * dtMs;
      f.flown += go * way;
      f.heading += yaw;
      turn = then(about(up, yaw), then(about(side, go * way), turn));
      show();
    },
  });
}
