// The soldiers' squad: a leader and three followers who patrol the edge of the land that came out of a capsule (s.edge(), the place's own:
// the big ship's board), never a fence. The leader marches just inside it, round what stands there, halts at each corner and looks out;
// where it cannot get on it turns about. The followers walk in its footsteps, but now and then one stays behind to peck and runs to catch
// up. A pen with chickens enough gives a squad by itself. In the save each of the four has crew: the leader's id (the leader its own).
// createPatrol(s, game, coop) gives { update(dtMs), has(c) (is it on patrol, so nothing else guides it?), leaderOf(node) }.
import { inFrame } from './placed.js';
import { SHAPES } from '../farm-buildings.js';
import { pennedIn, insidePen, roundPen } from './coop.js';
import { createRounds } from './rounds.js';
import { TUNING } from './tuning.js';

const T = TUNING.patrol, P = SHAPES.pen;
export const CREW = 4;
const ASIDE = [[0, 0], [T.wide, 0], [-T.wide, 0], [0, T.wide], [0, -T.wide]]; // (what must be clear round a chicken)
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const within = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The spot this far back along a trail of footsteps (the newest last), or its oldest.
export function backAlong(trail, back) {
  for (let i = trail.length - 1; i > 0; i--) {
    const d = far(trail[i], trail[i - 1]);
    if (d >= back) return { x: trail[i].x + (trail[i - 1].x - trail[i].x) * back / d, z: trail[i].z + (trail[i - 1].z - trail[i].z) * back / d };
    back -= d;
  }
  return trail[0] ?? null;
}

// The leader's march from spot to spot of the way round; far from it (just out of the pen, or set down elsewhere) it finds its way there.
function createMarch(s, go) {
  const { followers } = s;
  const turnTo = (node, way, dtMs) => {
    node.rotation.y += Math.atan2(Math.sin(way - node.rotation.y), Math.cos(way - node.rotation.y)) * Math.min(1, dtMs * 0.006);
    node.heading = node.rotation.y;
  };
  const next = (crew, ring) => Object.assign(crew, { i: (crew.i + crew.dir + ring.length) % ring.length, best: Infinity, since: 0 });
  return (crew, ring, rounds, dtMs) => {
    const node = followers.node(crew.id), at = node.position;
    if (crew.halt > 0) {
      crew.halt -= dtMs;
      followers.guide(crew.id, null);
      return turnTo(node, crew.look, dtMs);
    }
    if (crew.i === null) crew.i = ring.reduce((best, spot, i) => (far(spot, at) < far(ring[best], at) ? i : best), 0);
    const goal = ring[crew.i];
    if (!crew.way && far(goal, at) > T.size * 3) crew.way = rounds.way(at, goal);
    while (crew.way?.length && far(crew.way[0], at) < T.near) Object.assign(crew, { best: Infinity, since: 0 }).way.shift();
    if (!crew.way?.length) crew.way = null;
    const to = crew.way?.[0] ?? goal, left = far(to, at);
    if (to === goal && left < (goal.corner ? T.there : T.near)) {
      if (goal.corner) Object.assign(crew, { halt: T.haltMs, look: goal.out });
      return next(crew, ring);
    }
    if (left < crew.best - 2) Object.assign(crew, { best: left, since: 0 });
    else if ((crew.since += dtMs) > T.stuckMs) return next(Object.assign(crew, { dir: -crew.dir, way: null }), ring); // (about turn)
    if (!go(crew.id, to, T.march)) return;
    if (!crew.trail.length || far(at, crew.trail.at(-1)) > 5) crew.trail.push({ x: at.x, z: at.z, n: (crew.trail.at(-1)?.n ?? 0) + 1 });
    if (crew.trail.length > 150) crew.trail.shift();
  };
}

// Far behind, one goes by the leader's own footsteps, one after another and never back (the trail may double back on itself): the next of
// them, or its place once that is near. steps: which footstep each is at ({ who: n }).
function alongTrail({ trail, steps }, who, at, place) {
  const first = trail[0].n, last = trail.at(-1).n;
  if (!(steps[who] >= first)) steps[who] = trail.reduce((best, p) => (far(p, at) <= far(best, at) ? p : best)).n;
  while (steps[who] < last && far(trail[steps[who] - first], at) < T.near) steps[who]++;
  const next = trail[steps[who] - first];
  return far(next, place) < T.gap ? place : next;
}

const newCrew = (id, fidget) => ({
  id, i: null, dir: 1, halt: 0, look: 0, best: Infinity, since: 0, way: null, trail: [], steps: {}, away: null, fidget,
});

export function createPatrol(s, game, coop, { rand = Math.random } = {}) {
  const { save, station, followers } = s, crews = new Map();
  let ring = [], rounds = null, looked = Infinity;
  const between = ([a, b]) => a + rand() * (b - a), edge = () => s.edge?.() ?? null;
  const here = c => c.at === 'station' && c.roam?.station === station.id && !c.roam.inside;
  const has = c => !!c?.crew && !!c.soldier && here(c) && !!edge();
  const inPen = at => coop.pens().find(pen => insidePen(pen, at)) ?? null;
  const byPen = ({ x, z }) => coop.pens().some(pen => {
    const p = inFrame(pen, x, z);
    return Math.abs(p.x) < P.w / 2 + T.pen && Math.abs(p.z) < P.d / 2 + T.pen;
  });
  const dry = ({ x, z }) => !s.turf?.ground || s.turf.top(x, z) !== null; // (not where the land is dug away)
  const free = at => s.hasFloor?.(at) !== false && dry(at) && !byPen(at)
    && !ASIDE.some(([a, b]) => s.blockers.blocked(at.x + a, at.z + b, s.heightAt(at.x, at.z)));
  // There, round the pens (true); out of one by its gate first.
  const go = (who, to, pace) => {
    const at = followers.node(who).position, pen = inPen(at);
    if (pen) return void coop.leave(save.chickens.find(c => c.id === who), pen);
    followers.guide(who, coop.pens().flatMap(one => roundPen(one, at, to))[0] ?? to, { pace });
    return true;
  };
  const march = createMarch(s, go);

  // One squad for each pen with chickens to spare: a soldier first, then the oldest hands.
  const muster = () => {
    for (const pen of coop.pens()) {
      const grown = pennedIn(save, pen).filter(c => here(c) && (c.age ?? 1) >= 1);
      if (grown.length < T.spare || grown.some(c => c.crew)) continue;
      const fit = grown.filter(c => !c.farmer).sort((a, b) => !!b.soldier - !!a.soldier || (b.xp ?? 0) - (a.xp ?? 0)).slice(0, CREW);
      if (fit.length < CREW) continue;
      for (const c of fit) Object.assign(c, { soldier: true, crew: fit[0].id });
      game.keep();
    }
  };

  // Follower n (1 to 3) of a squad: in its place behind, or off pecking, or running after them.
  const follow = (crew, who, n) => {
    const node = followers.node(who), at = node.position, lead = followers.node(crew.id)?.position;
    if (inPen(at)) return go(who, at, T.march);
    if (!lead || !crew.trail.length) return followers.guide(who, null);
    if (crew.away?.who === who) {
      if (crew.away.ms > 0 && far(at, lead) < T.stray) {
        if (far(at, crew.away) > T.near / 2 && !crew.away.there) return followers.guide(who, crew.away, { pace: TUNING.life.walkPace });
        if (!crew.away.there) { crew.away.there = true; node.peck?.(); }
        return followers.guide(who, null);
      }
      crew.away = null;
      crew.fidget = between(T.fidgetMs);
    }
    const place = backAlong(crew.trail, T.gap * n), late = far(at, place);
    if (crew.halt > 0 && late < T.there) return followers.guide(who, null);
    const next = alongTrail(crew, who, at, place);
    go(who, late < T.gap ? place : next, late > T.late ? TUNING.life.trotPace : T.march * within(late / T.near, 0.4, 1.3));
  };
  const fidget = (crew, others, dtMs) => {
    if (crew.away) return void (crew.away.ms -= dtMs);
    if (crew.halt > 0 || (crew.fidget -= dtMs) > 0 || !others.length) return;
    crew.fidget = between(T.fidgetMs);
    const who = others[Math.floor(rand() * others.length)].id, at = followers.node(who).position, way = rand() * 2 * Math.PI;
    const to = { x: at.x + Math.sin(way) * T.off, z: at.z + Math.cos(way) * T.off }, box = edge();
    const safe = to.x > box.x0 + T.there && to.x < box.x1 - T.there && to.z > box.z0 + T.there && to.z < box.z1 - T.there;
    crew.away = { ...(safe && free(to) ? to : { x: at.x, z: at.z }), who, ms: between(T.peckMs) };
  };

  return {
    has,
    leaderOf(node) {
      const c = save.chickens.find(h => h.id === node?.who);
      return (c?.crew && followers.node(c.crew)) || node;
    },
    update(dtMs) {
      const box = edge();
      if (!box) {
        crews.clear();
        return void ([rounds, ring] = [null, []]);
      }
      if ((looked += dtMs) >= T.lookMs) {
        looked = 0;
        muster();
      }
      rounds ??= createRounds(box, T);
      if (rounds.look(T.looks, free)) {
        ring = rounds.ring();
        for (const crew of crews.values()) Object.assign(crew, { i: null, way: null });
      }
      const out = save.chickens.filter(has);
      for (const c of out) if (!followers.has(c.id)) followers.add(c.id, c.roam);
      for (const id of new Set(out.map(c => c.crew))) {
        if (!crews.has(id)) crews.set(id, newCrew(id, between(T.fidgetMs)));
        const crew = crews.get(id), others = out.filter(c => c.crew === id && c.id !== id);
        if (!followers.has(id)) Object.assign(crew, { i: null, way: null, trail: [], steps: {}, away: null }); // (lifted: they wait for it)
        else if (ring.length > 1 && !followers.sent(id)) march(crew, ring, rounds, dtMs);
        fidget(crew, crew.trail.length ? others : [], dtMs);
        others.forEach((c, n) => followers.sent(c.id) || follow(crew, c.id, n + 1));
      }
    },
  };
}
