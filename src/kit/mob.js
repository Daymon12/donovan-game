// The zombies' one mind (kit/horde.js moves each body, this says what for). The main boss calls it, the second boss when there is none, and what
// he does the others do a moment later, the nearest first. Their life goes round: they sleep where he lies, get up when he does, follow him
// from place to place looking for something to smash, and hang about where he stops. When they see him (target): the first one stares and
// turns to another, heads turn from one to the next, the boss roars and they all run at him. When he is gone they search where he was last,
// worked up (seen again, they go straight for him), until the boss turns away as if nothing had been there, and they follow. With the boss
// knocked out they stand lost for a while; with no boss at all each strolls about by itself.
// createMob({ tuning, area, free(x, z), rand }) gives { mode, leader, update(dtMs, { zombies, target, buildings }), order(z) }: what a zombie
// is to do now: { do: 'go', to, hurry, face } (face: what it looks at once it is there), { do: 'stand', face, act }, { do: 'lie' },
// { do: 'hit', what } or { do: 'stroll' }.
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const nearest = (list, at) => list.reduce((best, one) => (!best || far(one, at) < far(best, at) ? one : best), null);
const BOSS = 'zombie-boss', SECOND = 'zombie-medium', RUNNER = 'zombie-fast', FARMER = 'zombie-farmer';
// Where they walk in the boss's company (sideways, ahead), each kind's in turn, in a zombie's room (Z.mob.room).
const PLACES = {
  [BOSS]: [[0, 0]], [SECOND]: [[1.6, -0.6]], [RUNNER]: [[-2.2, 2.4], [2.6, 2]], [FARMER]: [[-1.2, -3.8], [1.6, -4.2]],
  'zombie-normal': [[-1.7, -1.4], [0.3, -2.2], [-2.6, -2.6], [2.3, -2.6]],
};
// The places the boss goes to on his round (shares of the land), and what they do there: hang about, and at the last one sleep.
const ROUND = [[0.22, 0.35], [0.5, 0.7], [0.8, 0.6], [0.66, 0.28]];
const FIRST = { [RUNNER]: 0.5, [FARMER]: 1.8 }; // (who sees him first: the runners are the scouts, the farmers the last)

export function createMob({ tuning: Z, area, free, rand }) {
  const M = Z.mob, between = ([lo, hi]) => lo + rand() * (hi - lo), mind = new WeakMap(); // (zombie -> what it is doing its share of)
  let t = 0, stop = 0, all = [], buildings = [], mines = [], target = null, shrine = null, last = null, now = null, boss = null, shoved = 0, lastProbe = null;
  const up = () => all.filter(z => z.state !== 'digging');
  const inside = at => ({ x: Math.max(area.left + Z.edge, Math.min(area.right - Z.edge, at.x)),
    z: Math.max(area.front + Z.edge, Math.min(area.back - Z.edge, at.z)) });
  const head = () => up().find(z => z.kind === BOSS) ?? up().find(z => z.kind === SECOND) ?? null;

  // A new thing for them all to do: each hears of it a moment after the boss, the nearer to him the sooner.
  const begin = (mode, more = {}, quick = 1) => {
    now = { mode, at: t, ...more };
    for (const z of all) {
      const late = z === boss ? 0 : ((boss ? far(z, boss) : 200) * M.wave + (z.kind === FARMER ? M.slow : 0) + rand() * 150) * quick;
      const m = mind.get(z);
      if (m) Object.assign(m, { next: now, hears: t + late });
      else mind.set(z, { is: now, own: {} });
    }
  };
  const of = z => {
    if (!mind.has(z)) mind.set(z, { is: now, own: {} });
    const m = mind.get(z);
    if (m.next && t >= m.hears) Object.assign(m, { is: m.next, next: null, own: {} });
    return m;
  };

  const roam = to => {
    const share = ([x, z]) => inside({ x: area.left + (area.right - area.left) * x, z: area.front + (area.back - area.front) * z });
    begin('roam', { to: to ?? share(ROUND[stop % ROUND.length]), ends: t + M.roamMs, way: null });
  };
  const hang = () => begin('hang', { ends: t + between(M.hangMs) });
  const sleep = ms => begin('sleep', { ends: t + ms });
  const charge = (roars = false) => begin('charge', { roars }, 0.35);
  const search = () => begin('search', { ends: t + between(M.searchMs), at_: { ...last } }, 0.35);
  // The first to see him, whom it turns to, and in what order the others' heads turn.
  const look = () => {
    const seers = up().filter(z => z !== boss), first = seers.reduce((best, z) => {
      const n = far(z, target) * (FIRST[z.kind] ?? 1);
      return !best || n < best.n ? { z, n } : best;
    }, null)?.z ?? boss;
    const mate = nearest(up().filter(z => z !== first && z !== boss), first) ?? boss;
    const turns = up().filter(z => z !== first && z !== mate && z !== boss).sort((a, b) => far(a, first) - far(b, first));
    begin('look', { clock: 0, first, mate, turns }, 0);
  };

  // What there is to smash: only what the boss (or, with none, anyone) comes near.
  const prey = () => (boss ? nearest(buildings.filter(b => far(b, boss) - b.r - boss.r < Z.smash.sight), boss) : null);
  const lead = dtMs => {
    const { mode } = now, over = t >= now.ends;
    if (target) {
      last = { x: target.x, z: target.z };
      if (mode === 'look') {
        const ready = [now.first, boss].every(z => !z || !all.includes(z) || z.state === 'walking');
        if (ready) now.clock += dtMs;
        if (now.clock >= (boss ? M.roarAt + M.slamMs : M.roarAt)) charge(!!boss);
      } else if (mode === 'search') charge();
      else if (mode !== 'charge') look();
      return;
    }
    if (mode === 'charge' || mode === 'look') return search();
    if (mode === 'search') {
      if (!over) return;
      // (he turns away from the spot and goes off to the place on his round that is the farthest from it)
      stop = ROUND.map((_, i) => i).sort((a, b) => far(place(b), now.at_) - far(place(a), now.at_))[0];
      return roam();
    }
    if (!boss) return mode === 'lost' ? undefined : begin('lost', { ends: t + M.lostMs }, 0);
    if (mode === 'lost') return over ? roam() : undefined;
    const b = mode === 'sleep' ? null : prey();
    if (b) return mode === 'smash' && now.what.x === b.x && now.what.z === b.z ? Object.assign(now.what, b) : begin('smash', { what: { ...b } });
    if (mode === 'smash') return hang();
    if (mode === 'roam' && (over || far(boss, now.to) < boss.r + 8)) {
      stop++;
      return hang();
    }
    if (over) roam();
  };
  const place = i => inside({ x: area.left + (area.right - area.left) * ROUND[i][0], z: area.front + (area.back - area.front) * ROUND[i][1] });

  // Its own place in the boss's company, when he is at `at` and goes the way `way`.
  const beside = (z, at, way) => {
    const same = all.filter(one => one.kind === z.kind), places = PLACES[z.kind] ?? PLACES['zombie-normal'], n = same.indexOf(z);
    const [side, ahead] = places[n % places.length], more = 1 + Math.floor(n / places.length) * 0.6, R = M.room * more;
    const to = { x: at.x + (Math.cos(way) * side + Math.sin(way) * ahead) * R, z: at.z + (-Math.sin(way) * side + Math.cos(way) * ahead) * R };
    return inside(to);
  };
  const straggler = () => all.filter(z => z.state === 'walking' && z !== boss && z.kind !== SECOND && z.kind !== RUNNER)
    .map(z => ({ z, off: far(z, boss) })).sort((a, b) => b.off - a.off)[0];

  // The second boss gives the slowest a shove, now and then, and that one runs to catch up.
  const shove = (z, own) => {
    if (own.slow === undefined && t - shoved > M.shoveEveryMs && t - now.at > 2500) {
      const s = straggler();
      if (s && s.off > M.behind) [own.slow, shoved] = [s.z, t];
    }
    const s = own.slow;
    if (!s) return null;
    if (!all.includes(s) || t - shoved > 9000) return void (own.slow = null);
    if (own.push === undefined) {
      if (far(z, s) > z.r + s.r + 14) return { do: 'go', to: s, hurry: far(z, s) > 150 };
      own.push = t;
    }
    if (t - own.push > 550) s.hurried = Math.max(s.hurried ?? 0, own.push + 550 + M.hurriedMs);
    if (t - own.push > 1000) own.slow = null;
    return { do: 'stand', face: s, act: 'Shove' };
  };
  // Runners scout the board's perimeter & ship-facing exit right up against the glass so their fists physically touch it.
  const exitSpot = () => {
    const pick = rand(), pad = Z.edge;
    if (pick < 0.6) {
      const x = area.left + pad + rand() * (area.right - area.left - pad * 2);
      return { to: { x, z: area.back - pad }, out: { x, z: area.back + 120 } };
    }
    if (pick < 0.8) {
      const z = area.front + pad + rand() * (area.back - area.front - pad * 2);
      return { to: { x: area.left + pad, z }, out: { x: area.left - 120, z } };
    }
    const z = area.front + pad + rand() * (area.back - area.front - pad * 2);
    return { to: { x: area.right - pad, z }, out: { x: area.right + 120, z } };
  };
  const probeExit = (z, own) => {
    if (!own.exit || (own.discovered && t >= (own.exitTill ?? 0))) {
      own.exit = exitSpot();
      own.exitTill = t + 3600 + rand() * 3800;
      own.testing = false;
    }
    if (!own.testing && far(z, own.exit.to) > 12) {
      return { do: 'go', to: own.exit.to, hurry: true, face: own.exit.out };
    }
    if (!own.testing) [own.testing, own.hitWallAt] = [true, t];
    lastProbe = { to: own.exit.to, out: own.exit.out, at: t };
    if (!own.discovered) {
      const el = t - own.hitWallAt;
      if (el < 450) return { do: 'stand', face: own.exit.out, act: 'Idle', shock: 'zap' };
      if (el < 1950) return { do: 'stand', face: own.exit.out, act: 'Look', shock: 'look' };
      if (el < 3100) return { do: 'stand', face: own.exit.out, act: 'Roar', shock: 'roar' };
      if (el < 5800) return { do: 'stand', face: own.exit.out, act: 'Shove', shock: 'frenzy' };
      own.discovered = true;
      own.exitTill = t + 1200;
    }
    return { do: 'stand', face: own.exit.out, act: 'Sniff', testWall: true };
  };
  // Secondary bosses watch the runners test the glass, run right up to the glass, unleash a quick 4-punch combo, shrug it off, and observe.
  const checkRunner = (z, own) => {
    if (z.kind !== SECOND || target) return null;
    if (!own.chk && lastProbe && t - lastProbe.at < 7000 && t > (own.chkCd ?? 3000 + (z.id % 2) * 3500)) {
      own.chk = { spot: { ...lastProbe.to }, out: { ...lastProbe.out }, phase: 'run', at: t };
    }
    const c = own.chk;
    if (!c) return null;
    if (c.phase === 'run') {
      if (t - c.at > 8000) { own.chk = null; own.chkCd = t + 8000; return null; }
      if (far(z, c.spot) > 14) return { do: 'go', to: c.spot, hurry: true, face: c.out };
      [c.phase, c.at] = ['pound', t];
    }
    if (c.phase === 'pound') {
      if (t - c.at < 1750) return { do: 'stand', face: c.out, act: 'Shove', shock: 'frenzy' };
      [c.phase, c.at] = ['shrug', t];
    }
    if (t - c.at < 1500) return { do: 'stand', face: boss ?? c.out, act: 'Look' };
    [own.chk, own.chkCd] = [null, t + 7500 + rand() * 5000];
    return null;
  };
  // One smaller zombie (normal or farmer) at a time is drawn straight into the active Boss Boil to be consumed and grow it.
  const tendBoil = z => {
    const small = o => (o.kind === 'zombie-normal' || o.kind === 'zombie-farmer') && o.state === 'walking';
    if (!shrine || target || !small(z)) return null;
    const feeder = nearest(all.filter(small), shrine);
    if (z !== feeder) return null;
    return { do: 'go', to: shrine, face: shrine };
  };
  // Periodically the Main Big Boss stalks right up to the ship-facing glass and slams it hard, cracking the forcefield.
  const bossSmashGlass = (z, own) => {
    if (z !== boss || z.kind !== BOSS || target) return null;
    if (!own.glass && t > (own.glassCd ?? 9000)) {
      const gx = area.left + (area.right - area.left) * (0.28 + rand() * 0.44), gz = area.back - Z.edge - 4;
      own.glass = { to: { x: gx, z: gz }, out: { x: gx, z: area.back + 140 }, phase: 'walk', at: t };
    }
    const g = own.glass;
    if (!g) return null;
    if (g.phase === 'walk') {
      if (t - g.at > 11000) { own.glass = null; own.glassCd = t + 12000; return null; }
      if (far(z, g.to) > 22) return { do: 'go', to: g.to, face: g.out };
      [g.phase, g.at] = ['hit', t];
    }
    if (t - g.at < 2600) return { do: 'stand', face: g.out, act: 'Shove', testWall: true };
    [own.glass, own.glassCd] = [null, t + 13000 + rand() * 6000];
    return null;
  };
  // Each zombie keeps its own staggered independent routine; the boss pulls stragglers toward his territory without cloning them.
  const follow = (z, is, own) => {
    if (z === boss) {
      const smashing = bossSmashGlass(z, own);
      if (smashing) return smashing;
      is.way ??= Math.atan2(is.to.x - z.x, is.to.z - z.z);
      const s = straggler(), off = s?.off ?? 0;
      if (own.waits ? off < M.near || t > own.waits : off > M.behind && t > (own.again ?? is.at + 1500)) {
        [own.waits, own.again] = own.waits ? [0, t + 4000] : [t + M.waitMs, 0];
      }
      return own.waits && s ? { do: 'stand', face: s.z, act: 'Idle' } : { do: 'go', to: is.to };
    }
    if (z.kind === RUNNER) return probeExit(z, own);
    const tending = tendBoil(z);
    if (tending) return tending;
    if (!boss) return { do: 'stroll' };
    const pushing = z.kind === SECOND ? shove(z, own) : null;
    if (pushing) return pushing;
    const checking = checkRunner(z, own);
    if (checking) return checking;
    if ((z.hurried ?? 0) > t || far(z, boss) > M.behind * 0.95) {
      return { do: 'go', to: beside(z, boss, is.way ?? boss.heading), hurry: (z.hurried ?? 0) > t, slack: 34 };
    }
    return idle(z, own);
  };
  // Standing about: each zombie runs on its own staggered clock so no two act in sync; runners keep probing exits.
  const idle = (z, own) => {
    if (z === boss) { const smashing = bossSmashGlass(z, own); if (smashing) return smashing; }
    if (z.kind === RUNNER) return probeExit(z, own);
    const tending = tendBoil(z);
    if (tending) return tending;
    const checking = checkRunner(z, own);
    if (checking) return checking;
    if (own.till === undefined || t >= own.till) {
      const turn = own.turn = (own.turn ?? z.id * 3) + 1;
      own.what = z === boss ? ['Look', 'Sniff', 'Roar'][turn % 3]
        : z.kind === SECOND ? ['Look', 'pace', 'Roar', 'pace'][turn % 4]
        : ['pace', 'Sniff', 'Look', 'pace', 'mate'][turn % 5];
      own.till = t + between(M.eachMs) * (0.65 + (z.id % 4) * 0.22);
      if (own.what === 'pace') own.to = pacing(z, own.from ??= { x: z.x, z: z.z }, 110);
      own.mate = nearest(all.filter(o => o !== z && o.state === 'walking'), z);
    }
    if (own.what === 'pace') return { do: 'go', to: own.to };
    return own.what === 'mate' ? { do: 'stand', face: own.mate, act: 'Look' } : { do: 'stand', act: own.what };
  };
  const pacing = (z, round, wide) => {
    for (let tries = 0; tries < 8; tries++) {
      const a = rand() * Math.PI * 2, at = inside({ x: round.x + Math.sin(a) * wide, z: round.z + Math.cos(a) * wide });
      if (free(at.x, at.z)) return at;
    }
    return { x: z.x, z: z.z };
  };
  // "Are you seeing what I see?": each turns to another, then to him; the boss roars.
  const stare = (z, is, own) => {
    const { clock, first, mate, turns } = is, L = M.glance, him = { do: 'stand', face: target ?? last, act: 'Idle' };
    const at = other => (other ? { do: 'stand', face: other, act: 'Idle' } : him);
    if (z === boss) return clock > M.roarAt ? { ...him, act: 'Roar' } : clock > M.roarAt * 0.55 ? him : { do: 'stand', act: 'Idle' };
    if (z === first) return clock > L && clock < L * 2.6 ? at(mate) : him;
    if (z === mate) return clock < L * 1.3 ? { do: 'stand', act: 'Idle' } : clock < L * 2.8 ? at(first) : him;
    const from = L * 1.6 + turns.indexOf(z) * M.nextMs;
    if (clock < from) return { do: 'stand', act: 'Idle' };
    own.mate ??= nearest(all.filter(o => o !== z && o !== boss), z);
    return clock < from + L ? at(own.mate) : him;
  };
  // Where he was last: they run there, sniff, look round, turn to each other and pace; the boss in the middle, the runners farther out.
  const seek = (z, is, own) => {
    const c = is.at_, wide = z === boss ? 20 : z.kind === RUNNER ? M.searchWide * 2 : M.searchWide;
    own.a ??= Math.atan2(z.x - c.x, z.z - c.z);
    if (own.step === undefined) {
      const to = inside({ x: c.x + Math.sin(own.a) * wide, z: c.z + Math.cos(own.a) * wide });
      Object.assign(own, { step: z.id % 4, to, run: true });
    }
    if (own.to) {
      if (far(z, own.to) > z.r + 10 && t < (own.gives ??= t + 6000)) return { do: 'go', to: own.to, hurry: own.run };
      Object.assign(own, { to: null, gives: undefined, run: false, till: t + between(M.sniffMs) });
    }
    if (t >= own.till) {
      own.step++;
      own.till = t + between(M.sniffMs);
      if (own.step % 4 === 2 && z !== boss) own.to = pacing(z, c, wide * (0.5 + rand() * 0.7));
      own.mate = nearest(all.filter(o => o !== z && o.state === 'walking'), z);
    }
    const act = z === boss ? (own.step % 2 ? 'Look' : 'Sniff') : ['Sniff', 'Look', 'Sniff', 'mate'][own.step % 4];
    return act === 'mate' ? { do: 'stand', face: own.mate, act: 'Look' } : { do: 'stand', act, face: own.step % 2 ? c : null };
  };
  // Runners try to swerve around blinking land-mine eggs instead of stepping straight onto them.
  const avoidMines = (z, to) => {
    if (z.kind !== RUNNER || !mines.length) return to;
    let ax = 0, az = 0;
    for (const m of mines) {
      const dx = z.x - m.x, dz = z.z - m.z, d = Math.hypot(dx, dz) || 1;
      if (d > 105) continue;
      const push = (105 - d) * 1.45, side = z.id % 2 ? 1 : -1;
      ax += (dx / d) * push - (dz / d) * push * 0.65 * side;
      az += (dz / d) * push + (dx / d) * push * 0.65 * side;
    }
    return ax || az ? inside({ x: to.x + ax, z: to.z + az }) : to;
  };
  // Strategic pack-cornering when chasing an Army Chicken: chasers press from the center while left/right flankers cut off open escape lanes.
  // Once close or once the chicken is near any wall/corner, everyone collapses straight onto it so it can never hide in a corner.
  const herdPrey = (z, at) => {
    const d = far(z, at), cx = (area.left + area.right) / 2, cz = (area.front + area.back) / 2;
    const cornered = at.x - area.left < 100 || area.right - at.x < 100 || at.z - area.front < 100 || area.back - at.z < 100;
    if (d < 135 || cornered || z.id % 3 === 0 || z.kind === BOSS) {
      const lead = d < 85 || cornered ? 0 : 160;
      return { do: 'go', to: avoidMines(z, inside({ x: at.x + (at.vx ?? 0) * lead, z: at.z + (at.vz ?? 0) * lead })), hurry: true, face: at };
    }
    // Direction from prey toward board center (its escape lane); flankers cut off left/right of that lane to box it into a corner.
    const ex = cx - at.x, ez = cz - at.z, el = Math.hypot(ex, ez) || 1;
    const ux = ex / el, uz = ez / el, side = z.id % 3 === 1 ? 1 : -1;
    const cut = z.kind === RUNNER ? 135 : 105, wing = z.kind === RUNNER ? 110 : 85;
    const to = avoidMines(z, inside({ x: at.x + ux * cut - uz * side * wing, z: at.z + uz * cut + ux * side * wing }));
    return { do: 'go', to, hurry: true, face: at };
  };
  const rush = (z, is, own) => {
    const at = target ?? last;
    if (at?.prey) return herdPrey(z, at);
    own.a ??= Math.atan2(z.x - at.x, z.z - at.z) + (z.kind === RUNNER ? (z.id % 2 ? 1.35 : -1.35) : 0);
    if (z === boss && is.roars && t - is.at < M.roarMs - M.slamMs) return { do: 'stand', face: at, act: 'Roar' };
    const round = Math.max(Z.apart + (z.kind === SECOND ? 6 : 10), Z.crowd - (z.kind === SECOND ? 18 : 14)) + z.r;
    if (z.stuck) own.a += 0.05; // (something is in the way: round to another side of him)
    return { do: 'go', to: inside({ x: at.x + Math.sin(own.a) * round, z: at.z + Math.cos(own.a) * round }), hurry: true, face: at, near: at, round };
  };

  return {
    get mode() { return now?.mode ?? null; },
    get leader() { return boss; },
    update(dtMs, { zombies, target: seen = null, shrine: boil = null, buildings: near = [], mines: m = [] }) {
      t += dtMs;
      [all, target, shrine, buildings, mines] = [zombies, seen, boil, near, m];
      const was = boss;
      boss = head();
      if (!now) roam();
      else if (was && was !== boss && !all.includes(was) && !target) begin('lost', { ends: t + M.lostMs }, 0);
      lead(dtMs);
    },
    order(z) {
      const { is, own } = of(z);
      if (is.mode === 'sleep') return { do: 'lie' };
      if (is.mode === 'roam') return follow(z, is, own);
      if (is.mode === 'hang') return idle(z, own);
      if (is.mode === 'look') return stare(z, is, own);
      if (is.mode === 'charge') return rush(z, is, own);
      if (is.mode === 'search') return seek(z, is, own);
      if (is.mode === 'smash') return { do: 'hit', what: is.what };
      if (t < is.ends) return { do: 'stand', act: 'Look', face: (own.mate ??= nearest(all.filter(o => o !== z), z)) };
      return z.kind === RUNNER ? probeExit(z, own) : tendBoil(z) ?? { do: 'stroll' };
    },
  };
}
