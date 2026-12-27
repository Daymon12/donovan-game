// The zombies of a place as plain data (S272-S292, guardrail G30): never made at random, each lives there: a position, a heading and a state:
// 'walking' (up and about), 'lying' (lying down), 'down' (on the ground), 'rising' (getting up) or 'digging' (a hole opens and it comes out,
// S276). What each does is the mob's to say (kit/mob.js: the boss leads); this moves its body: it walks round what is in the way, turns, hits
// a building with its hands, one hit every smash.hitMs (S307). They see only what the place shows them (target: him, once he is on their
// land). A hit takes hp and flashes it; knocked out it bursts and is gone, and after a while another digs itself up. A place gives its numbers
// (tuning), its land (area: { left, right, front, back }, looked at anew each frame) and free(x, z): may one stand there.
import { createMob } from './mob.js';

// The same numbers every run for the same seed (a test can follow one zombie).
export function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const turnTo = (from, to, k) => from + Math.max(-k, Math.min(k, Math.atan2(Math.sin(to - from), Math.cos(to - from))));
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// kept: a saved list; counts: how many of each kind there are with nothing saved ({ [kind]: n }). They all lie
// there at first, and get up when their boss does.
export function createHorde({ tuning: Z, area, counts = {}, kept = null, seed = 7, free = () => true }) {
  const rand = seeded(seed), between = ([lo, hi]) => lo + rand() * (hi - lo), zombies = [], waiting = [], events = [];
  let t = 0, nextId = 1;
  const spot = () => {
    let at = null;
    for (let tries = 0; tries < 30 && !(at && free(at.x, at.z)); tries++) {
      at = { x: between([area.left + Z.edge, area.right - Z.edge]), z: between([area.front + Z.edge, area.back - Z.edge]) };
    }
    return at;
  };
  // A little way off from where it stands.
  const nearby = z => {
    for (let tries = 0; tries < 12; tries++) {
      const a = rand() * Math.PI * 2, way = between(Z.stroll), at = { x: z.x + Math.sin(a) * way, z: z.z + Math.cos(a) * way };
      const on = at.x > area.left + Z.edge && at.x < area.right - Z.edge && at.z > area.front + Z.edge && at.z < area.back - Z.edge;
      if (on && free(at.x, at.z)) return at;
    }
    return spot();
  };
  const make = (kind, at, extra = {}) => {
    const type = Z.types[kind], brisk = 0.85 + rand() * 0.3;
    const z = { id: nextId++, kind, x: at.x, z: at.z, heading: rand() * Math.PI * 2, state: 'walking', age: 0, hp: type.hp, size: type.size,
      wander: type.wander * brisk / 1000, chase: type.chase * brisk / 1000, turn: type.turn / 1000, r: type.r, goal: null, rest: between(Z.restMs),
      flash: 0, pace: 0, hurry: false, act: null, ...extra };
    zombies.push(z);
    return z;
  };
  const digUp = (kind, away) => {
    let at = spot();
    for (let tries = 0; tries < 20 && away.some(a => far(a, at) < Z.dig.away); tries++) at = spot();
    const z = make(kind, at, { state: 'digging', dug: true });
    events.push({ type: 'hole', x: at.x, z: at.z, size: z.size, id: z.id });
  };

  for (const k of kept ?? []) {
    if (!Z.types[k.kind]) continue;
    if (k.gone) waiting.push({ kind: k.kind, at: k.gone });
    else make(k.kind, k, { hp: k.hp ?? Z.types[k.kind].hp, heading: k.heading ?? rand() * Math.PI * 2 });
  }
  if (!kept) for (const [kind, n] of Object.entries(counts)) for (let i = 0; i < n; i++) make(kind, spot());

  for (const z of zombies) z.state = 'down';
  const mob = createMob({ tuning: Z, area, free, rand });

  const knockOut = z => {
    zombies.splice(zombies.indexOf(z), 1);
    events.push({ type: 'burst', x: z.x, z: z.z, size: z.size, kind: z.kind, id: z.id });
    waiting.push({ kind: z.kind, at: t + Z.replaceMs });
  };

  // A step the way it faces; along a wall it slides, and false when it cannot get on.
  const go = (z, move) => {
    const nx = z.x + Math.sin(z.heading) * move, nz = z.z + Math.cos(z.heading) * move, was = { x: z.x, z: z.z };
    if (free(nx, nz) || !free(z.x, z.z)) [z.x, z.z] = [nx, nz];
    else if (free(nx, z.z)) z.x = nx;
    else if (free(z.x, nz)) z.z = nz;
    const went = far(was, z);
    z.pace += went;
    return went > move * 0.3;
  };
  const face = (z, to, dtMs) => { z.heading = turnTo(z.heading, Math.atan2(to.x - z.x, to.z - z.z), z.turn * dtMs); };

  // Hits a building with its hands, once it has walked up to it.
  const smash = (z, dtMs, what) => {
    const gap = far(what, z) - what.r - z.r;
    face(z, what, dtMs);
    if (gap > Z.smash.reach && go(z, Math.min(gap - Z.smash.reach, (gap > 60 ? z.chase : z.wander) * dtMs))) {
      z.hurry = gap > 60;
      z.hitting = 0;
      return;
    }
    z.hitting = (z.hitting ?? 0) + dtMs;
    if (z.hitting < Z.smash.hitMs) return;
    z.hitting -= Z.smash.hitMs;
    what.hit(1);
  };
  const stroll = (z, dtMs) => {
    if ((z.rest -= dtMs) > 0) return;
    z.goal ??= nearby(z);
    face(z, z.goal, dtMs);
    if (far(z.goal, z) > z.r && go(z, z.wander * dtMs)) return;
    [z.goal, z.rest] = [null, between(Z.restMs)];
  };
  // To a spot; once there it stays till it is well off again (slack; near, round: in the crowd round him
  // any place will do), and looks at what it is told to.
  const goTo = (z, dtMs, { to, hurry = false, face: at = null, near = null, round = 0, slack = 0 }) => {
    const d = far(to, z);
    z.stuck = false;
    if (d < (z.arrived ? Math.max(12, slack) : 8) || (near && far(near, z) < round + (z.arrived ? Z.stays : Z.near))) {
      z.arrived = true;
      if (at) face(z, at, dtMs * Z.alert);
      return;
    }
    z.arrived = false;
    face(z, to, dtMs * (hurry ? 2 : 1));
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(to.x - z.x, to.z - z.z) - z.heading), Math.cos(Math.atan2(to.x - z.x, to.z - z.z) - z.heading)));
    if (off > 1.2) return; // (it turns round first)
    z.hurry = hurry;
    z.stuck = !go(z, Math.min(d, (hurry ? z.chase : z.wander) * dtMs));
  };
  const obey = (z, dtMs) => {
    const order = mob.order(z);
    z.act = order.act ?? null;
    if (order.do === 'lie') return void ([z.state, z.age] = ['lying', 0]);
    if (order.do === 'go') return goTo(z, dtMs, order);
    if (order.do === 'hit') return smash(z, dtMs, order.what);
    if (order.do === 'stroll') return stroll(z, dtMs);
    if (order.face) face(z, order.face, dtMs * Z.alert);
  };
  const rests = { digging: true, down: true, rising: true, lying: true };
  const step = (z, dtMs) => {
    z.flash = Math.max(0, z.flash - dtMs);
    z.pace = 0;
    z.hurry = false;
    z.act = null;
    const { rise } = Z.types[z.kind], sleeps = rests[z.state] && z.state !== 'digging' && mob.order(z).do === 'lie';
    if (z.state === 'digging') {
      if ((z.age += dtMs) >= Z.dig.holeMs) [z.state, z.age] = ['rising', 0];
    } else if (z.state === 'down') {
      if (!sleeps) [z.state, z.age] = ['rising', 0];
    } else if (z.state === 'lying') {
      if (!sleeps) [z.state, z.age] = ['rising', Math.max(0, rise - z.age)];
      else if ((z.age += dtMs) >= rise) z.state = 'down';
    } else if (z.state === 'rising') {
      if ((z.age += dtMs * (mob.mode === 'look' ? Z.startled : 1)) >= rise) z.state = 'walking';
    } else obey(z, dtMs);
    z.pace /= dtMs; // (how fast it went, for its legs)
  };

  // They push each other apart so they never pile into one blob.
  const spread = target => {
    const up = zombies.filter(z => z.state === 'walking'), push = (z, dx, dz) => { if (free(z.x + dx, z.z + dz)) { z.x += dx; z.z += dz; } };
    for (let i = 0; i < up.length; i++) {
      for (let j = i + 1; j < up.length; j++) {
        const a = up[i], b = up[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, gap = a.r + b.r - d;
        if (gap <= 0) continue;
        const k = Math.min(gap, 1) / d / 2;
        push(a, -dx * k, -dz * k);
        push(b, dx * k, dz * k);
      }
    }
    // (and nobody is pushed onto him)
    for (const z of target ? up : []) {
      const d = far(z, target) || 0.01, gap = Math.min(3, z.r + Z.apart - d);
      if (gap > 0) push(z, (z.x - target.x) / d * gap, (z.z - target.z) / d * gap);
    }
  };

  return {
    zombies,
    events,
    mob,
    get clock() { return t; },
    // Drawn, and there to be hit: not while it is still under the ground.
    shown: z => z.state !== 'digging',
    // target: him ({ x, z }) while they can see him, else null; away: where no hole may open near; buildings: what they walk up to and hit
    // ({ x, z, r, hit(n) }, S307).
    update(dtMs, { target = null, away = [], buildings = [] } = {}) {
      t += dtMs;
      for (const w of waiting.filter(one => t >= one.at)) {
        waiting.splice(waiting.indexOf(w), 1);
        digUp(w.kind, away);
      }
      mob.update(dtMs, { zombies, target, buildings });
      for (const z of zombies) step(z, dtMs);
      spread(target);
      for (const z of zombies) {
        z.x = Math.max(area.left + Z.edge, Math.min(area.right - Z.edge, z.x));
        z.z = Math.max(area.front + Z.edge, Math.min(area.back - Z.edge, z.z));
      }
    },
    // A hit (S272): it flashes and loses hp; at none it bursts and is gone (no stars, no drop, S281). Under the ground it can't be hit.
    hit(z, hits = 1) {
      if (z.state === 'digging' || !zombies.includes(z)) return false;
      z.hp -= hits;
      z.flash = Z.flashMs;
      if (z.hp <= 0) knockOut(z);
      return z.hp <= 0;
    },
    // Each one for the save: where it stands, or, knocked out, how long till another comes (gone).
    keep: () => [...zombies.map(z => ({ kind: z.kind, x: Math.round(z.x), z: Math.round(z.z), hp: z.hp, heading: +z.heading.toFixed(2) })),
      ...waiting.map(w => ({ kind: w.kind, x: 0, z: 0, gone: Math.max(1, Math.round(w.at - t)) }))],
  };
}
