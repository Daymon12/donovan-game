// Gliding between two views as one motion: the follow camera's own (kit/camera.js) and another one, such as the one behind him up on his
// jetpack. The distance, tilt, turn and what it looks at all go over together on one gentle spring, from standing still to standing
// still, and it can turn back halfway without a jolt. Under it the camera's own view goes on as ever, so there is always one to go back to.
// createGlide(camera, { on(), goal(), rate, follow }) gives { part, before(), after(dtMs) }. on(): how far over it is to go, 0 (not) to 1 (all the
// way); goal(alpha): that view, given which way
// the camera's own looks { alpha, beta, radius, x, y, z } (what it looks at); rate: how quick the spring is; follow: how closely the other view keeps up
// (its share of the way each ms). before() puts the camera's own view back for it to work on, after() lays the glide over it.
const DONE = 0.0005;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createGlide(camera, { on, goal, rate, follow }) {
  let part = 0, speed = 0, own = null, other = null;
  const read = () => ({ alpha: camera.alpha, beta: camera.beta, radius: camera.radius, x: camera.target.x, y: camera.target.y, z: camera.target.z });
  const put = v => {
    Object.assign(camera, { alpha: v.alpha, beta: v.beta, radius: v.radius });
    Object.assign(camera.target, { x: v.x, y: v.y, z: v.z });
  };
  const spring = (to, dtMs) => {
    const off = part - to, push = (speed + rate * off) * dtMs, left = Math.exp(-rate * dtMs);
    part = to + (off + push) * left;
    speed = (speed - rate * push) * left;
    if (Math.abs(part - to) < DONE && Math.abs(speed) < DONE * rate) [part, speed] = [to, 0];
  };
  return {
    get part() { return part; }, // (0: its own view, 1: the other one)
    before() {
      if (own) put(own);
      own = null;
    },
    after(dtMs) {
      const to = Number(on());
      if (!to && !part) return void (other = null);
      own = read();
      const want = goal(own.alpha), k = Math.min(1, follow * dtMs);
      if (!other) other = want;
      else {
        for (const key of ['beta', 'radius', 'x', 'y', 'z']) other[key] += (want[key] - other[key]) * k;
        other.alpha += wrap(want.alpha - other.alpha) * k;
      }
      spring(to, dtMs);
      if (part === 1) own.alpha = other.alpha; // (coming back, it is turned the way he was last seen)
      const mix = { alpha: own.alpha + wrap(other.alpha - own.alpha) * part };
      for (const key of ['beta', 'radius', 'x', 'y', 'z']) mix[key] = own[key] + (other[key] - own[key]) * part;
      put(mix);
    },
  };
}
