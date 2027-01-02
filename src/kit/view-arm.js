// The view stays before walls: it stands on an arm from him, and where a wall, a big screen or a building is in its way the arm gets shorter, so
// the view comes in front of it, nearer to him, and goes back out softly when there is room. It is never inside a thing and never looks through
// one. It does not turn for it: he stays where he is on the screen, only bigger; very near, he comes to the middle of it, so that all of him
// fits, and where even that has no room the view goes up and looks down at him. Thin things (a post, a railing) that hide only a little of him are
// let be. From far off it only keeps out of things, and where the place says so (seeks) comes in to him once
// he has been hidden a moment.
// createViewArm(scene, { camera (the follow camera), who() ({ x, y (his feet), z }, or null: let it be), leaves(node) (never in the way: himself,
// what he sits in), close() (is it the view from close behind), seeks() }) gives { before(), after(dtMs) (around the camera's own update: between them the
// camera is where it would be in the open), reset(), share (1: all the way out) }.
import { createHiders } from './hiders.js';
import { HEIGHT } from './person.js';

const M = HEIGHT / 1.65, V = (x, y, z) => ({ x, y, z });
// (metres and ms. from: the arm's foot, at his middle; room: kept before a wall; side: how wide the view is; whole: the nearest all of him fits,
// centred from there on till loose; least: never nearer; up: the steepest it looks down; posts: of five lines to him, shut ones that count.
// inMs, outMs: how fast; waitMs: before it goes out; near: a wall this near a view from far off is one it is in; hidMs, farMs: how long he is
// hidden before that one comes in, and how fast. look: how often what is round is looked for, round: how far; ask: how often the arm is measured.)
export const ARM = Object.freeze({ from: 1, room: 0.25, side: 0.22, whole: 2.3, loose: 4.6, least: 1, up: 0.5, steps: 4, posts: 2,
  inMs: 70, outMs: 420, waitMs: 250, near: 2.4, hidMs: 350, farMs: 160, lookMs: 350, round: 8, askMs: 32 });

const mix = (a, b, k) => V(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
const far = (a, b) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
const smooth = t => t * t * (3 - 2 * t), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const towards = (alpha, beta) => V(Math.cos(alpha) * Math.sin(beta), Math.cos(beta), Math.sin(alpha) * Math.sin(beta));

// Where the view is on an arm this long (share of the open view's), for the open view { alpha, beta, radius, target } and the arm's foot:
// { target, radius, eye }. centred: 0 as it is, 1 he is in the middle.
export function onArm(foot, { alpha, beta, radius, target }, share, centred = 0) {
  const t = mix(foot, target, share * (1 - centred)), r = radius * share, d = towards(alpha, beta);
  return { target: t, radius: r, eye: V(t.x + d.x * r, t.y + d.y * r, t.z + d.z * r) };
}

// How long the arm can be to there, a share; between(a, b): the first thing on the way, a share or null. posts: thin things are let be.
export function roomTo(between, foot, eye, posts = true) {
  const long = far(foot, eye) || 1, f = Math.hypot(eye.x - foot.x, eye.z - foot.z) || 1, rx = (eye.z - foot.z) / f * M, rz = -(eye.x - foot.x) / f * M;
  const at = (side, up) => between(V(foot.x + rx * side * 0.6, foot.y + up * M * 0.6, foot.z + rz * side * 0.6),
    V(eye.x + rx * side, eye.y + up * M, eye.z + rz * side));
  const hits = [at(0, 0), at(-ARM.side, 0), at(ARM.side, 0), at(0, ARM.side), at(0, -ARM.side)].filter(hit => hit !== null);
  if (!hits.length || (posts && hits.length < ARM.posts && Math.max(...hits) * long < long - ARM.room * 2 * M)) return 1;
  return clamp(Math.min(...hits) - ARM.room * M / long);
}

// The best place for the view from close behind: { share, beta, centred }.
export function placeFor(between, foot, open) {
  const long = far(foot, onArm(foot, open, 1).eye), tries = [];
  for (let n = 0; n <= ARM.steps; n++) {
    const beta = open.beta + (Math.min(open.beta, ARM.up) - open.beta) * n / ARM.steps, view = { ...open, beta };
    let share = roomTo(between, foot, onArm(foot, view, 1).eye), centred = 0;
    if (share * long < ARM.loose * M) { // (he comes to the middle, by another way to the view)
      centred = smooth(clamp((ARM.loose * M - share * long) / ((ARM.loose - ARM.whole) * M)));
      const t = mix(foot, open.target, 1 - centred), d = towards(open.alpha, beta), r = open.radius;
      share = Math.min(share, roomTo(between, foot, V(t.x + d.x * r, t.y + d.y * r, t.z + d.z * r)));
    }
    tries.push({ share, beta, centred });
    if (share * long >= ARM.whole * M) break;
  }
  const best = tries.at(-1).share * long >= ARM.whole * M ? tries.at(-1) : tries.reduce((a, b) => (b.share > a.share * 1.15 ? b : a));
  return { ...best, share: Math.max(best.share, Math.min(1, ARM.least * M / long)) };
}

export function createViewArm(scene, { camera, who, leaves = () => false, close, seeks = () => false }) {
  const hiders = createHiders(scene), between = (a, b) => hiders.between(a, b), rest = { share: 1, centred: 0, down: 0 }, now = { ...rest };
  let want = { ...rest }, open = null, put = null, looked = Infinity, asked = Infinity, wait = 0, hid = 0, fresh = true;
  const copy = () => ({ alpha: camera.alpha, beta: camera.beta, radius: camera.radius, target: V(camera.target.x, camera.target.y, camera.target.z) });
  const reset = () => {
    Object.assign(now, rest);
    [want, looked, asked, wait, hid, fresh] = [{ ...rest }, Infinity, Infinity, 0, 0, true];
  };
  const ask = (foot, near, dtMs) => {
    const { share, beta, centred } = placeFor(between, foot, open), there = { share, centred, down: open.beta - beta };
    if (near || share === 1) { [want, hid] = [near ? there : { ...rest }, 0]; return; }
    const { eye } = onArm(foot, open, 1), back = between(eye, foot), inside = back !== null && back * far(eye, foot) < ARM.near * M;
    hid += dtMs;
    want = inside || (seeks() && hid >= ARM.hidMs) ? there : { ...rest };
  };
  // In at once (a wall is no place to be), out softly and after a while.
  const ease = (dtMs, near) => {
    const inward = want.share < now.share;
    wait = inward && want.share < now.share - 0.01 ? 0 : wait + dtMs;
    const k = 1 - Math.exp(-dtMs / (inward ? (near ? ARM.inMs : ARM.farMs) : ARM.outMs)), soft = inward ? k : 1 - Math.exp(-dtMs / ARM.outMs * 2);
    if (fresh) Object.assign(now, want); // (the view has just come here)
    fresh = false;
    if (inward || wait >= ARM.waitMs) now.share += (want.share - now.share) * k;
    if (want.share === 1 && now.share > 0.9995) now.share = 1;
    for (const key of ['centred', 'down']) {
      now[key] += (want[key] - now[key]) * soft;
      if (!want[key] && now[key] < 0.0005) now[key] = 0;
    }
  };
  return {
    hiders, reset,
    get share() { return now.share; },
    // (what something else has set since is left as it is)
    before() {
      if (!put) return;
      if (camera.radius === put.radius) camera.radius = open.radius;
      if (camera.beta === put.beta) camera.beta = open.beta;
      const t = camera.target;
      if (t.x === put.target.x && t.y === put.target.y && t.z === put.target.z) t.set(open.target.x, open.target.y, open.target.z);
      put = null;
    },
    after(dtMs) {
      const him = who();
      if (!him) { reset(); return; }
      open = copy();
      const near = close(), foot = V(him.x, him.y + ARM.from * M, him.z), { eye } = onArm(foot, open, 1);
      if ((looked += dtMs) >= ARM.lookMs) { looked = 0; hiders.look(foot, near ? foot : eye, leaves, near ? ARM.round * M : undefined); }
      if ((asked += dtMs) >= ARM.askMs) { ask(foot, near, fresh ? 0 : asked); asked = 0; }
      ease(dtMs, near);
      if (now.share === 1 && !now.centred && !now.down) return; // (in the open nothing is touched)
      const beta = open.beta - now.down, at = onArm(foot, { ...open, beta }, now.share, now.centred);
      camera.radius = at.radius;
      camera.beta = beta;
      camera.target.set(at.target.x, at.target.y, at.target.z);
      put = copy();
    },
  };
}
