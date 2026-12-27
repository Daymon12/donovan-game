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
  let t = 0, stop = 0, all = [], buildings = [], target = null, last = null, now = null, boss = null, shoved = 0;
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
      return stop % ROUND.length ? hang() : sleep(between(M.sleepMs));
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
  const straggler = () => all.filter(z => z.state === 'walking' && z !== boss && z.kind !== SECOND)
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
  // They go where he goes, each to its own place in his company; he waits, looking back, for those who fall behind.
  const follow = (z, is, own) => {
    if (z === boss) {
      is.way ??= Math.atan2(is.to.x - z.x, is.to.z - z.z);
      const s = straggler(), off = s?.off ?? 0;
      if (own.waits ? off < M.near || t > own.waits : off > M.behind && t > (own.again ?? is.at + 1500)) {
        [own.waits, own.again] = own.waits ? [0, t + 4000] : [t + M.waitMs, 0];
      }
      return own.waits && s ? { do: 'stand', face: s.z, act: 'Idle' } : { do: 'go', to: is.to };
    }
    if (!boss) return { do: 'stroll' };
    const pushing = z.kind === SECOND ? shove(z, own) : null;
    return pushing ?? { do: 'go', to: beside(z, boss, is.way ?? boss.heading), hurry: (z.hurried ?? 0) > t, slack: 26 };
  };
  // Standing about near him: a while of one thing, then of another; the runners cannot keep still.
  const idle = (z, own) => {
    if (own.till === undefined || t >= own.till) {
      const restless = z.kind === RUNNER, turn = own.turn = (own.turn ?? z.id) + 1;
      own.what = z === boss ? ['Look', 'Sniff', 'Idle'][turn % 3] : (restless ? ['pace', 'Look', 'pace', 'Sniff'] : ['Idle', 'pace', 'Look', 'mate'])[turn % 4];
      own.till = t + between(M.eachMs);
      if (own.what === 'pace') own.to = pacing(z, own.from ??= { x: z.x, z: z.z }, restless ? 130 : 70);
      own.mate = nearest(all.filter(o => o !== z && o.state === 'walking'), z);
    }
    if (own.what === 'pace') return { do: 'go', to: own.to };
    return own.what === 'mate' ? { do: 'stand', face: own.mate, act: 'Idle' } : { do: 'stand', act: own.what };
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
  const rush = (z, is, own) => {
    const at = target ?? last;
    own.a ??= Math.atan2(z.x - at.x, z.z - at.z);
    if (z === boss && is.roars && t - is.at < M.roarMs - M.slamMs) return { do: 'stand', face: at, act: 'Roar' };
    const round = Z.crowd + z.r;
    if (z.stuck) own.a += 0.05; // (something is in the way: round to another side of him)
    return { do: 'go', to: inside({ x: at.x + Math.sin(own.a) * round, z: at.z + Math.cos(own.a) * round }), hurry: true, face: at, near: at, round };
  };

  return {
    get mode() { return now?.mode ?? null; },
    get leader() { return boss; },
    update(dtMs, { zombies, target: seen = null, buildings: near = [] }) {
      t += dtMs;
      [all, target, buildings] = [zombies, seen, near];
      const was = boss;
      boss = head();
      if (!now) sleep(M.wakeMs);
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
      return { do: 'stroll' };
    },
  };
}
