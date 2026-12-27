// A squad in single file (patrol.js): its head goes from spot to spot of the way round at one steady pace, and each of them has a place
// behind it, exactly in the head's footsteps, all in step. At a corner they all halt together; where the head cannot get on, all turn
// about where they stand and the last goes first. Nobody walks after anybody: a place is worked out, so they never bunch, stop or lag.
// backAlong(trail, back, head): the spot this far back along a trail of footsteps (the newest last), or its oldest.
// createColumn(at, yaw, line) (line: where the ones behind it stand already, the nearest first) gives { head, went (how far), cycles (how
// many double steps), halted, place(n) ({ x, z, yaw } of the nth, 0 the first, or null: they have not come that far yet), trail (the
// footsteps, the newest last), rethink() (the way round is new), march(dtMs, { ring, find, free, hold }) (ring and find: rounds.js; free:
// can one stand there; hold: they halt) }; march gives 'corner' as they halt at one, 'about' as they turn about, or null.
import { STRIDE } from '../hen-model.js';
import { METRE } from '../hen.js';
import { TUNING } from './tuning.js';

const T = TUNING.patrol, FOOT = STRIDE * METRE / 2; // (how far one step of one foot goes)
// The footsteps kept: how far apart, and how many; TURN: how far before and behind it one looks to see which way they go.
const EVERY = 3, KEPT = 150, TURN = 8;
export const LAST = 3; // (four of them: 0 to 3)
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const wayTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);

export function backAlong(trail, back, head = trail.at(-1)) {
  let from = head;
  for (let i = trail.length - 1; i >= 0; i--) {
    const d = far(from, trail[i]);
    if (d > 0 && d >= back) return { x: from.x + (trail[i].x - from.x) * back / d, z: from.z + (trail[i].z - from.z) * back / d };
    back -= d;
    from = trail[i];
  }
  return from ? { x: from.x, z: from.z } : null;
}

// Do they stand in line already, each about its place behind the one before it?
const inLine = spots => spots.length === LAST + 1 && spots.every((p, i) => !i || Math.abs(far(p, spots[i - 1]) - T.gap) < T.gap * 0.4);

export function createColumn(at, yaw, line = []) {
  const spots = [at, ...line].map(({ x, z }) => ({ x, z })), lined = inLine(spots);
  let head = spots[0], trail = lined ? spots.slice(1).reverse() : [head], turned = yaw;
  let long = lined ? spots.reduce((sum, p, k) => sum + (k ? far(p, spots[k - 1]) : 0), 0) : 0; // (how long the line can be by now)
  let went = 0, feet = 0, foot = 0, halted = true, shut = 0, i = null, dir = 1, way = null; // (foot: how far into this step)

  const after = (n, ring) => (n + dir + ring.length) % ring.length;
  const behind = p => Math.abs(wrap(wayTo(head, p) - turned)) > Math.PI / 2;
  // The spot of the way round to go to first: the nearest, or one after it when that is behind.
  const first = ring => {
    let n = ring.reduce((best, p, k) => (far(p, head) < far(ring[best], head) ? k : best), 0);
    for (let k = 0; k < 3 && far(ring[n], head) < T.size * 2 && behind(ring[n]); k++) n = after(n, ring);
    return n;
  };
  // Where it goes next ({ x, z, corner }): from far off it finds its way there, round what stands in between.
  const next = (ring, find) => {
    i ??= first(ring);
    if (!way && far(ring[i], head) > T.size * 3) way = find(head, ring[i]);
    while (way?.length && far(way[0], head) < T.near) way.shift();
    if (!way?.length) way = null;
    if (!way && !ring[i].corner && far(ring[i], head) < T.near) i = after(i, ring);
    return way?.[0] ?? ring[i];
  };
  // All turn where they stand: the last is the first now, and they go the other way round.
  const about = () => {
    const back = Math.min(long, T.gap * LAST), end = backAlong(trail, back, head), walked = [head];
    for (let k = trail.length - 1, sum = 0; k >= 0 && (sum += far(walked.at(-1), trail[k])) < back; k--) walked.push(trail[k]);
    turned = wayTo(walked.at(-1), end);
    [head, trail, dir, i, way, long, shut] = [end, walked, -dir, null, null, back, 0];
  };
  const go = d => {
    head = { x: head.x + Math.sin(turned) * d, z: head.z + Math.cos(turned) * d };
    [went, long, foot] = [went + d, long + d, foot + d];
    if (foot > FOOT - 1e-6) [feet, foot] = [feet + 1, 0];
    if (far(head, trail.at(-1)) >= EVERY) trail.push(head);
    if (trail.length > KEPT) trail.shift();
  };
  return {
    get head() { return head; },
    get went() { return went; },
    get halted() { return halted; },
    get cycles() { return (feet + foot / FOOT) / 2; },
    get trail() { return trail; },
    place(n) {
      const back = n * T.gap;
      if (!n) return { ...head, yaw: turned };
      if (long < back - 0.01) return null;
      const from = backAlong(trail, back + TURN, head), to = backAlong(trail, back - TURN, head);
      return { ...backAlong(trail, back, head), yaw: wayTo(from, to) };
    },
    rethink() { [i, way] = [null, null]; },
    march(dtMs, { ring, find, free, hold }) {
      const aim = next(ring, find), corner = !hold && !way && aim.corner && far(aim, head) < T.there;
      const stop = hold || corner || !free(aim.at ?? aim), d = T.march * dtMs, left = FOOT - foot;
      if (!stop || halted) shut = stop && !hold && !corner ? shut + dtMs : 0;
      if (stop && !halted) { // (they halt with both feet down, a step further at most)
        go(Math.min(d, left));
        halted = foot === 0;
      } else if (!stop) {
        halted = false;
        turned = wayTo(head, aim);
        go(Math.min(d, left)); // (never past a footfall in one go, so a halt is always at one)
      }
      if (corner && halted) return (i = after(i, ring)), 'corner';
      if (shut > T.stuckMs) return about(), 'about';
      return null;
    },
  };
}
