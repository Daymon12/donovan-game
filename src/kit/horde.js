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

// Smaller zombies ahead of the big boss flinch and skitter sideways out of his lane.
function partForBoss(up, push) {
  const boss = up.find(z => z.kind === 'zombie-boss');
  if (!boss || boss.pace < 0.015) return;
  const fx = Math.sin(boss.heading), fz = Math.cos(boss.heading);
  for (const z of up) {
    if (z === boss) continue;
    const dx = z.x - boss.x, dz = z.z - boss.z, ahead = dx * fx + dz * fz, side = dx * fz - dz * fx;
    const lane = boss.r + z.r + 28;
    if (ahead < -boss.r * 0.2 || ahead > boss.r * 2.8 || Math.abs(side) > lane) continue;
    const dir = side >= 0 ? 1 : -1, step = (1 - Math.abs(side) / lane) * 2.2 + 0.4;
    push(z, fz * dir * step, -fx * dir * step);
    z.pace += step * 0.35;
  }
}

// Non-boss zombies prowl sideways along the invisible forcefield like caged wolves, eyes locked on the player.
function prowlAt(z, dtMs, at, free) {
  if (z.kind === 'zombie-boss' || z.hunch > 0 || z.pound > 0 || z.sniffWall > 0) return;
  const dx = z.x - at.x, dz = z.z - at.z, d = Math.hypot(dx, dz) || 1;
  const dir = z.prowlDir ?? (z.id % 2 ? 1 : -1);
  const speed = z.kind === 'zombie-fast' ? z.wander * 0.58 : z.wander * 0.26;
  const step = speed * dtMs, a = Math.atan2(dx, dz) + (step / d) * dir;
  const nx = at.x + Math.sin(a) * d, nz = at.z + Math.cos(a) * d;
  if (free(nx, nz)) {
    [z.x, z.z] = [nx, nz];
    z.pace += step;
  } else z.prowlDir = -dir;
}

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
    const id = nextId++;
    const z = { id, kind, x: at.x, z: at.z, heading: rand() * Math.PI * 2, state: 'walking', age: 0, hp: type.hp, size: type.size,
      wander: type.wander * brisk / 1000, chase: type.chase * brisk / 1000, turn: type.turn / 1000, r: type.r, goal: null, rest: between(Z.restMs),
      flash: 0, pace: 0, hurry: false, act: null, sway: id * 2.39996, pound: 0, poundCd: 300 + (id * 277) % 700, hunch: 0,
      pounds: 0, sniffWall: 0, roarWall: 0, twitch: 0, tilt: 0, prowlDir: id % 2 ? 1 : -1, ...extra };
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
    face(z, what, dtMs * 2.2);
    const want = Math.atan2(what.x - z.x, what.z - z.z);
    const off = Math.abs(Math.atan2(Math.sin(want - z.heading), Math.cos(want - z.heading)));
    if (gap > Z.smash.reach && off < 1.1 && go(z, Math.min(gap - Z.smash.reach, (gap > 60 ? z.chase : z.wander) * dtMs))) {
      z.hurry = gap > 60;
      z.hitting = 0;
      return;
    }
    if (gap > Z.smash.reach) return;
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
  // First-time shock-collar discovery: slams into the invisible glass, recoils & flashes, looks both ways, roars, then beats wildly.
  const shockWall = (z, dtMs, at, phase) => {
    face(z, at, dtMs * Z.alert * 1.6);
    const emit = scale => {
      const reach = z.r + 12 * z.size;
      let sx = z.x + Math.sin(z.heading) * reach, sz = z.z + Math.cos(z.heading) * reach, hdg = z.heading;
      const pad = Z.edge + 38;
      if (area.back - z.z < pad) { sz = area.back - 1; hdg = 0; }
      else if (z.z - area.front < pad) { sz = area.front + 1; hdg = Math.PI; }
      else if (z.x - area.left < pad) { sx = area.left + 1; hdg = -Math.PI / 2; }
      else if (area.right - z.x < pad) { sx = area.right - 1; hdg = Math.PI / 2; }
      events.push({ type: 'shield', x: sx, z: sz, heading: hdg, size: z.size * scale, boss: z.kind === 'zombie-boss', id: z.id });
    };
    if (phase === 'zap') {
      if (!z.zapped) {
        z.zapped = true;
        z.flash = 240;
        emit(1.25);
        const bx = z.x - Math.sin(z.heading) * 18, bz = z.z - Math.cos(z.heading) * 18;
        if (free(bx, bz)) [z.x, z.z] = [bx, bz];
      }
      return;
    }
    if (phase === 'look') { z.act = 'Look'; z.twitch = Math.sin(t * 0.0085) * 0.65; return; }
    if (phase === 'roar') { z.act = 'Roar'; return; }
    z.act = 'Shove';
    z.frenzy = true;
    z.frenzyCd = (z.frenzyCd ?? 240) - dtMs;
    if (z.frenzyCd <= 0) { z.frenzyCd = 380; emit(z.kind === 'zombie-medium' ? 1.2 : 1.05); }
  };
  // Feral forcefield behavior: plant feet, play the FULL punch/swipe clip (4-punch combo for secondary bosses!), and hit flush on the glass.
  const poundWall = (z, dtMs, at) => {
    face(z, at, dtMs * Z.alert * 1.6);
    const med = z.kind === 'zombie-medium', big = z.kind === 'zombie-boss', fast = z.kind === 'zombie-fast';
    const emit = scale => {
      const reach = z.r + 14 * z.size;
      let sx = z.x + Math.sin(z.heading) * reach, sz = z.z + Math.cos(z.heading) * reach, hdg = z.heading;
      // Snap impact flush onto the glass containment wall when punching near any perimeter edge.
      const pad = Z.edge + 36;
      if (area.back - z.z < pad) { sz = area.back - 1; hdg = 0; }
      else if (z.z - area.front < pad) { sz = area.front + 1; hdg = Math.PI; }
      else if (z.x - area.left < pad) { sx = area.left + 1; hdg = -Math.PI / 2; }
      else if (area.right - z.x < pad) { sx = area.right - 1; hdg = Math.PI / 2; }
      events.push({ type: 'shield', x: sx, z: sz, heading: hdg, size: z.size * scale, boss: z.kind === 'zombie-boss', id: z.id });
    };
    if (z.roarWall > 0) return void (z.act = 'Roar');
    if (z.pound > 0) {
      z.act = 'Shove';
      if (med) {
        z.frenzy = true;
        if ((z.hitAt -= dtMs) <= 0) { z.hitAt = 380; emit(1.2); }
      } else if (z.hitAt > 0 && (z.hitAt -= dtMs) <= 0) emit(big ? 1.25 : 1);
      return;
    }
    z.poundCd -= dtMs;
    z.hunch = z.poundCd > 0 && z.poundCd < 240 ? 1 - z.poundCd / 240 : 0;
    z.tilt = (z.id % 2 ? 1 : -1) * (big ? 0.05 : 0.12);
    z.twitch = z.hunch > 0 ? Math.sin(t * 0.048 + z.id) * 0.14 * z.hunch : 0;
    if (z.poundCd > 0) {
      if (z.sniffWall > 0) z.act = 'Sniff';
      else if (!med && !big) prowlAt(z, dtMs, at, free);
      return;
    }
    const base = big ? 900 : med ? 650 : fast ? 450 : 700;
    z.poundCd = base + (rand() * rand()) * (med ? 450 : 950);
    z.pounds = (z.pounds ?? 0) + 1;
    if (z.pounds % 2 === 0) z.prowlDir = -(z.prowlDir ?? 1);
    if ((big && z.pounds % 3 === 0) || (med && z.pounds % 3 === 0)) {
      [z.roarWall, z.act] = [1400, 'Roar'];
      return void emit(1.25);
    }
    z.pound = big ? 1450 : med ? 1580 : fast ? 980 : 340; // (med always throws a quick 4-punch mutant-punch combo)
    z.hitAt = big ? 520 : med ? 260 : fast ? 280 : 140;
    [z.act, z.sniffWall] = ['Shove', !big && !med && rand() < 0.3 ? 650 : 0];
  };
  // To a spot; once there it stays till it is well off again (slack; near, round: in the crowd round him
  // any place will do), and looks at what it is told to.
  const goTo = (z, dtMs, { to, hurry = false, face: at = null, near = null, round = 0, slack = 0 }) => {
    const d = far(to, z);
    z.stuck = false;
    if (d < (z.arrived ? Math.max(12, slack) : 8) || (near && far(near, z) < round + (z.arrived ? Z.stays : Z.near))) {
      z.arrived = true;
      if (near && at) return poundWall(z, dtMs, at);
      if (at) face(z, at, dtMs * Z.alert);
      return;
    }
    z.arrived = false;
    const weave = Math.sin(t * 0.0024 + z.sway) * (hurry ? 0.1 : 0.18);
    const want = Math.atan2(to.x - z.x, to.z - z.z) + weave;
    z.heading = turnTo(z.heading, want, z.turn * dtMs * (hurry ? 2 : 1));
    const off = Math.abs(Math.atan2(Math.sin(want - z.heading), Math.cos(want - z.heading)));
    const arc = Math.max(0.28, Math.cos(Math.min(off, Math.PI * 0.5))); // (curves smoothly instead of stopping to pivot)
    // Asymmetric zombie limp/hitch-step: drags one leg slowly, then lurches forward on the next stride.
    const rate = z.kind === 'zombie-fast' ? 0.009 : z.kind === 'zombie-boss' ? 0.004 : 0.0052;
    const amp = z.kind === 'zombie-boss' ? 0.34 : z.kind === 'zombie-fast' ? 0.42 : 0.64;
    const lurch = (1 - amp * 0.52) + amp * (Math.sin(t * rate + z.sway) ** 2);
    z.hurry = hurry;
    z.stuck = !go(z, Math.min(d, (hurry ? z.chase : z.wander) * arc * lurch * dtMs));
    if (z.stuck && near && at) { z.pace = 0; z.hurry = false; poundWall(z, dtMs, at); }
  };
  const obey = (z, dtMs) => {
    const order = mob.order(z);
    z.act = order.act ?? null;
    if (order.do === 'lie') return void ([z.state, z.age] = ['lying', 0]);
    if (order.do === 'go') return goTo(z, dtMs, order);
    if (order.do === 'hit') return smash(z, dtMs, order.what);
    if (order.do === 'stroll') return stroll(z, dtMs);
    if (order.shock && order.face) return shockWall(z, dtMs, order.face, order.shock);
    if (order.testWall && order.face) return poundWall(z, dtMs, order.face);
    if (order.face) face(z, order.face, dtMs * Z.alert);
  };
  const rests = { digging: true, down: true, rising: true, lying: true };
  const step = (z, dtMs) => {
    z.flash = Math.max(0, z.flash - dtMs);
    z.pound = Math.max(0, (z.pound ?? 0) - dtMs);
    z.sniffWall = Math.max(0, (z.sniffWall ?? 0) - dtMs);
    z.roarWall = Math.max(0, (z.roarWall ?? 0) - dtMs);
    z.hunch = 0;
    z.twitch = 0;
    z.tilt = 0;
    z.frenzy = false;
    z.pace = 0;
    z.hurry = false;
    z.act = null;
    if (z.hold) return;
    if (z.swingMs > 0) {
      z.swingMs = Math.max(0, z.swingMs - dtMs);
      if (z.swingAt) face(z, z.swingAt, dtMs * Z.alert * 1.8);
      z.act = z.swingAct ?? 'Shove';
      return;
    }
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

  // Mass-weighted separation + alpha lane-parting: smaller zombies skitter out of the boss's path or get shoved aside.
  const spread = target => {
    const up = zombies.filter(z => z.state === 'walking'), push = (z, dx, dz) => { if (free(z.x + dx, z.z + dz)) { z.x += dx; z.z += dz; } };
    partForBoss(up, push);
    for (let i = 0; i < up.length; i++) {
      for (let j = i + 1; j < up.length; j++) {
        const a = up[i], b = up[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, gap = a.r + b.r - d;
        if (gap <= 0) continue;
        const ma = a.size ** 3, mb = b.size ** 3, heavy = Math.max(ma, mb) / Math.min(ma, mb) > 2;
        const shove = Math.min(gap, heavy ? 5.2 : 1.5) / d, shareA = mb / (ma + mb), shareB = ma / (ma + mb);
        push(a, -dx * shove * shareA, -dz * shove * shareA);
        push(b, dx * shove * shareB, dz * shove * shareB);
      }
    }
    // (and nobody is pushed onto him; prey chickens can be caught directly)
    for (const z of target && !target.prey ? up : []) {
      const d = far(z, target) || 0.01, gap = Math.min(6, z.r + Z.apart - d);
      if (gap > 0) push(z, (z.x - target.x) / d * gap, (z.z - target.z) / d * gap);
    }
  };

  return {
    zombies,
    events,
    mob,
    get clock() { return t; },
    // Drawn, and there to be hit: not while it is still under the ground.
    shown: z => !z.hold && z.state !== 'digging',
    // target: him ({ x, z }) while they can see him, else null; away: where no hole may open near; buildings: what they walk up to and hit
    // ({ x, z, r, hit(n) }, S307).
    update(dtMs, { target = null, watch = null, shrine = null, away = [], buildings = [], mines = [] } = {}) {
      t += dtMs;
      for (const w of waiting.filter(one => t >= one.at)) {
        waiting.splice(waiting.indexOf(w), 1);
        digUp(w.kind, away);
      }
      mob.update(dtMs, { zombies, target, shrine, buildings, mines });
      for (const z of zombies) step(z, dtMs);
      // Unsettling edge-stare: even when you stand on the ship outside their board, nearby idle zombies turn and dead-stare at you.
      if (watch && !target && mob.mode === 'hang') {
        for (const z of zombies) {
          if (z.state !== 'walking' || z.pace > 0.01 || far(z, watch) > 360) continue;
          if (z.kind === 'zombie-medium') { poundWall(z, dtMs, watch); continue; }
          face(z, watch, dtMs * 0.65);
          z.tilt = (z.id % 2 ? 1 : -1) * 0.14;
          if (Math.sin(t * 0.0045 + z.id * 2.3) > 0.95) z.twitch = (z.id % 2 ? 1 : -1) * 0.15;
        }
      }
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
