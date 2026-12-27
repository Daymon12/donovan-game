// The soldiers' squad: a leader and three followers who patrol the edge of the land that came out of a capsule (s.edge(), the place's own:
// the big ship's board), never a fence. They march in single file just inside it, in step and evenly apart (march.js), round what stands
// there, and halt together at each corner, where the leader looks about. One that is not in its place yet runs there, and they wait for it.
// A pen with chickens enough gives a squad by itself. In the save each of the four has crew: the leader's id (the leader its own).
// createPatrol(s, game, coop) gives { update(dtMs), has(c) (is it on patrol, so nothing else guides it?), leaderOf(node), way(from, to) (the turns of the
// way there on this land, round what stands on it; [] where there is no such land) }.
import { inFrame } from './placed.js';
import { SHAPES } from '../farm-buildings.js';
import { pennedIn, insidePen, roundPen } from './coop.js';
import { createRounds } from './rounds.js';
import { createColumn, LAST } from './march.js';
import { TUNING } from './tuning.js';

const T = TUNING.patrol, P = SHAPES.pen;
export const CREW = LAST + 1;
const ASIDE = [[0, 0], [T.wide, 0], [-T.wide, 0], [0, T.wide], [0, -T.wide]]; // (what must be clear round a chicken)
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Far behind, one goes by the footsteps, one after another and never back (they may double back): the next of them, or its place once
// that is near or it is past it. steps: which footstep each is after ({ who: the footstep }).
function alongTrail(trail, steps, who, at, place) {
  let k = trail.indexOf(steps[who]);
  if (k < 0) k = trail.reduce((best, p, n) => (far(p, at) <= far(trail[best], at) ? n : best), 0);
  let last = trail.length - 1;
  while (last > 0 && far(trail[last], place) >= T.near) last--;
  while (k < last && far(trail[k], at) < T.near) k++;
  steps[who] = trail[k];
  return k >= last || far(at, place) < T.gap ? place : trail[k];
}

export function createPatrol(s, game, coop) {
  const { save, station, followers } = s, crews = new Map();
  let ring = [], rounds = null, looked = Infinity;
  const edge = () => s.edge?.() ?? null;
  const here = c => c.at === 'station' && c.roam?.station === station.id && !c.roam.inside;
  const has = c => !!c?.crew && !!c.soldier && here(c) && !!edge();
  const inPen = at => coop.pens().find(pen => insidePen(pen, at)) ?? null;
  const byPen = ({ x, z }) => coop.pens().some(pen => {
    const p = inFrame(pen, x, z);
    return Math.abs(p.x) < P.w / 2 + T.pen && Math.abs(p.z) < P.d / 2 + T.pen;
  });
  const dry = ({ x, z }) => !s.turf?.ground || s.turf.top(x, z) !== null; // (not where the land is dug away)
  const planted = (x, z) => { const q = s.turf?.squareOf?.({ x, z }); return !!q && !!station.crops?.[`${q.i},${q.j}`]; };
  const free = at => s.hasFloor?.(at) !== false && dry(at) && !byPen(at)
    && !ASIDE.some(([a, b]) => planted(at.x + a, at.z + b) || s.blockers.blocked(at.x + a, at.z + b, s.heightAt(at.x, at.z)));
  // There, round the pens; out of one by its gate first.
  const go = (who, to, pace) => {
    const at = followers.node(who).position, pen = inPen(at);
    if (pen) return coop.leave(save.chickens.find(c => c.id === who), pen);
    followers.guide(who, coop.pens().flatMap(one => roundPen(one, at, to))[0] ?? to, { pace });
  };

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

  const newCrew = id => ({ id, column: null, order: [], joined: new Map(), steps: {}, halt: 0, waits: 0 });
  // One in its place marches there; what it was off by as it got there is gone in a moment.
  const step = ({ column, joined }, who, place, dtMs) => {
    const off = joined.get(who), left = Math.exp(-dtMs * T.settle), { x, z, yaw } = place;
    Object.assign(off, { x: off.x * left, z: off.z * left });
    followers.march(who, { x: x + off.x, z: z + off.z, yaw }, column.halted ? null : column.cycles);
  };
  // One that is not in its place: there as soon as they have come far enough for it to have one; true once it is in it.
  const join = (crew, who, place) => {
    const at = followers.node(who).position;
    if (!place || followers.sent(who)) return false;
    if (inPen(at)) return go(who, at, T.march), false;
    if (far(at, place) > (crew.column.halted ? 1 : T.there)) {
      return go(who, alongTrail(crew.column.trail, crew.steps, who, at, place), TUNING.life.trotPace), false;
    }
    delete crew.steps[who];
    crew.joined.set(who, { x: at.x - place.x, z: at.z - place.z });
    return true;
  };
  // The four of a squad; here: those that are out. The first in line at first is the leader.
  const lead = (crew, here, dtMs) => {
    const { id } = crew, node = followers.node(id);
    if (!crew.column) {
      if (followers.sent(id)) return;
      if (inPen(node.position)) return go(id, node.position, T.march);
      crew.order = [id, ...save.chickens.filter(c => c.crew === id && c.id !== id).map(c => c.id)];
      const line = crew.order.slice(1).filter(who => here.includes(who)).map(who => followers.node(who).position);
      crew.column = createColumn(node.position, node.rotation.y, line);
    }
    const { column, joined, order } = crew, missing = here.filter(who => !joined.has(who));
    // (they wait for one that has a place to go to, but not for ever)
    const waits = missing.some(who => column.place(order.indexOf(who))) && crew.waits < T.waitMs;
    crew.waits = missing.length ? crew.waits + (waits ? dtMs : 0) : 0;
    crew.halt -= dtMs;
    const what = ring.length > 1 ? column.march(dtMs, { ring, find: rounds.way, free, hold: waits || crew.halt > 0 }) : null;
    if (what === 'about') order.reverse();
    if (what === 'corner') { crew.halt = T.haltMs; node.look?.(); }
    for (const who of here) {
      const place = column.place(order.indexOf(who));
      if (joined.has(who) || join(crew, who, place)) step(crew, who, place, dtMs);
      else if (!place && !followers.sent(who)) followers.guide(who, null);
    }
  };

  return {
    has,
    way(from, to) {
      const spots = edge() && rounds && ring.length ? rounds.way(from, to) : [];
      const bend = (a, b, c) => Math.abs((b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)) > 1;
      return spots.filter((p, i) => !i || i === spots.length - 1 || bend(spots[i - 1], p, spots[i + 1]));
    },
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
        for (const crew of crews.values()) crew.column?.rethink();
      }
      const out = save.chickens.filter(has);
      for (const c of out) if (!followers.has(c.id)) followers.add(c.id, c.roam);
      for (const id of new Set(out.map(c => c.crew))) {
        if (!crews.has(id)) crews.set(id, newCrew(id));
        const crew = crews.get(id), here = out.filter(c => c.crew === id).map(c => c.id);
        for (const who of crew.joined.keys()) if (!here.includes(who)) crew.joined.delete(who); // (lifted: put down again it runs to its place)
        if (here.includes(id)) lead(crew, here, dtMs);
        else { // (the leader lifted: they wait for it)
          crews.set(id, newCrew(id));
          here.forEach(who => followers.guide(who, null));
        }
      }
    },
  };
}
