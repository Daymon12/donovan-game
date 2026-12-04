// The zombies of a place as plain data (S272-S292, guardrail G30): each zombie lives on the land and travels, never made at
// random. It is a position, a heading and a state: 'walking' (on top, drawn only where the land is open, a position in the trees,
// S288, S292), 'under' (going underground to where it will dig up) or 'digging' (a hole opens and it climbs out, S276). With
// nothing to chase they wander like particles on a slow flow, mostly to spots in the place's open areas and into the trees round
// them (S284); one that the camera sees follows the flying ship and crowds under it, and loses it out of view (S286). A hit takes
// hp and flashes it; knocked out it bursts and is gone, and after a while another comes, from the ground or out of the trees.
// The big boss rests deep in the trees and comes out every few minutes (S273). A building near one (within smash.sight) draws it
// before anything else: it walks up to it and hits it with its hands, one hit every smash.hitMs (S307). Ported from the old src/zombie.js (spawnZombie,
// updateDiggers, walkZombie, spreadZombies), reshaped for a place's land. A place gives its numbers (tuning), its open areas
// (rectangles, the first is home: the zombie area, each with a draw: how often wanderers head there) and the land's bounds.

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

const inside = (area, x, z, pad = 0) => x > area.left - pad && x < area.right + pad && z > area.front - pad && z < area.back + pad;
const turnTo = (from, to, k) => from + Math.max(-k, Math.min(k, Math.atan2(Math.sin(to - from), Math.cos(to - from))));

function landOf({ areas, bounds, tuning: Z, rand }) {
  const clamp = p => ({ x: Math.max(bounds.minX, Math.min(bounds.maxX, p.x)), z: Math.max(bounds.minZ, Math.min(bounds.maxZ, p.z)) });
  const spotIn = area => ({ x: area.left + 40 + rand() * (area.right - area.left - 80), z: area.front + 40 + rand() * (area.back - area.front - 80) });
  // A spot in the trees round an area: out past its edge (and every open area's), up to far into the forest.
  const spotRound = (area, far = Z.roam) => {
    const cx = (area.left + area.right) / 2, cz = (area.front + area.back) / 2, edge = Math.min(area.right - area.left, area.back - area.front) / 2;
    for (let tries = 0; ; tries++) {
      const a = rand() * Math.PI * 2, r = edge + 60 + rand() * far, p = clamp({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r });
      if (tries > 30 || !areas.some(other => inside(other, p.x, p.z, 60))) return p;
    }
  };
  const pickArea = () => {
    const total = areas.reduce((sum, area) => sum + (area.draw ?? 0), 0);
    let r = rand() * total;
    return areas.find(area => (r -= area.draw ?? 0) < 0) ?? areas[0];
  };
  return { clamp, spotIn, spotRound, pickArea, open: (x, z) => areas.some(area => inside(area, x, z)) };
}

// tuning: the zombies' numbers (types with speed, turn, hp, size, count; radius, openShare, roam, wanderPace, flow, dig, startDigging,
// replaceMs, boss, crowd). areas: [{ left, right, front, back, draw }]. bounds: { minX, maxX, minZ, maxZ }. kept: a saved list.
export function createHorde({ tuning: Z, areas, bounds, kept = null, seed = 7 }) {
  const rand = seeded(seed), land = landOf({ areas, bounds, tuning: Z, rand }), home = areas[0];
  const zombies = [], waiting = [], events = [];
  let t = 0, nextId = 1, bossOutAt = Z.boss.firstMs, bossBackAt = 0;
  const make = (kind, at, state, extra = {}) => {
    const type = Z.types[kind], [lo, hi] = type.speed;
    const z = { id: nextId++, kind, x: at.x, z: at.z, heading: rand() * Math.PI * 2, state, age: 0, hp: type.hp, size: type.size,
      speed: (lo + rand() * (hi - lo)) * Z.scale / 1000, turn: type.turn / 1000, r: Z.radius * Z.scale * type.size,
      goal: null, chasing: false, flash: 0, walked: 0, open: land.open(at.x, at.z), resting: kind === 'zombie-boss', ...extra };
    z.slot = rand() * Math.PI * 2;
    zombies.push(z);
    return z;
  };
  const tooNear = (p, away, z) => away.some(a => Math.hypot(a.x - p.x, a.z - p.z) < Z.dig.away * Z.scale * (z?.kind === 'zombie-boss' ? Z.dig.bossAway : 1));
  // Where a wandering zombie heads next: the boss deep in the trees while it rests; the rest mostly into the open.
  const wander = z => {
    if (z.resting) return land.spotRound(home, Z.roam * 3);
    return rand() < Z.openShare ? land.spotIn(land.pickArea()) : land.spotRound(home);
  };
  const digAt = (z, at) => {
    Object.assign(z, { state: 'digging', age: 0, x: at.x, z: at.z, goal: null });
    events.push({ type: 'hole', x: at.x, z: at.z, size: z.size, id: z.id });
  };

  if (kept?.length) kept.forEach(k => make(k.kind, k, k.state === 'under' ? 'under' : 'walking', { hp: k.hp, heading: k.heading ?? 0 }));
  else {
    for (const [kind, type] of Object.entries(Z.types)) {
      for (let n = 0; n < type.count; n++) {
        const boss = kind === 'zombie-boss', inOpen = !boss && n < Math.round(type.count * Z.openShare);
        make(kind, boss ? land.spotRound(home, Z.roam * 3) : inOpen ? land.spotIn(home) : land.spotRound(home), 'walking');
      }
    }
    // A few in the open are still coming up out of the ground, one after another.
    zombies.filter(z => z.open).slice(0, Z.startDigging).forEach((z, n) => Object.assign(z, { state: 'under', goal: { x: z.x, z: z.z }, wait: n * 2500 }));
  }

  const knockOut = z => {
    zombies.splice(zombies.indexOf(z), 1);
    events.push({ type: 'burst', x: z.x, z: z.z, size: z.size, kind: z.kind, id: z.id });
    waiting.push({ kind: z.kind, at: t + Z.replaceMs });
  };
  // The one that bursts comes back after a while: every other one digs up in the open, the rest walk out of the trees.
  const replace = away => {
    for (const w of waiting.filter(w => t >= w.at)) {
      waiting.splice(waiting.indexOf(w), 1);
      const fromGround = (nextId % 2) === 0, z = make(w.kind, land.spotRound(home), 'walking');
      if (!fromGround) continue;
      let at = land.spotIn(home);
      for (let tries = 0; tries < 20 && tooNear(at, away, z); tries++) at = land.spotIn(home);
      digAt(z, at);
    }
  };

  // The big boss: out every few minutes for a while, then back into the trees.
  const boss = () => {
    if (t >= bossOutAt) [bossOutAt, bossBackAt] = [t + Z.boss.everyMs, t + Z.boss.outMs];
    const out = t < bossBackAt;
    for (const z of zombies.filter(z => z.kind === 'zombie-boss')) {
      if (z.resting === !out) continue;
      z.resting = !out;
      z.goal = out ? land.spotIn(home) : land.spotRound(home, Z.roam * 3);
    }
  };

  // Walks up to the nearest building in sight and hits it with its hands; false when none is in sight.
  const smash = (z, dtMs, buildings) => {
    const gap = b => Math.hypot(b.x - z.x, b.z - z.z) - b.r - z.r;
    const prey = buildings.filter(b => gap(b) < Z.smash.sight).sort((a, b) => gap(a) - gap(b))[0];
    if (!prey) return false;
    z.chasing = false;
    z.heading = turnTo(z.heading, Math.atan2(prey.x - z.x, prey.z - z.z), z.turn * dtMs);
    const d = gap(prey);
    if (d > Z.smash.reach) {
      const move = Math.min(d - Z.smash.reach, z.speed * dtMs);
      z.x += Math.sin(z.heading) * move;
      z.z += Math.cos(z.heading) * move;
      z.hitting = 0;
      return true;
    }
    z.hitting = (z.hitting ?? 0) + dtMs;
    if (z.hitting >= Z.smash.hitMs) {
      z.hitting -= Z.smash.hitMs;
      prey.hit(1);
    }
    return true;
  };

  // One zombie's step: a digger climbs out; the others turn towards where they are going (the ship's spot if they see it) and walk.
  const step = (z, dtMs, { ship, sees, away, buildings }) => {
    if (z.flash > 0) z.flash = Math.max(0, z.flash - dtMs);
    if (z.state === 'digging') {
      z.age += dtMs;
      if (z.age >= Z.dig.holeMs + Z.dig.climbMs) Object.assign(z, { state: 'walking', goal: wander(z) });
      return;
    }
    if (z.wait > 0) return void (z.wait -= dtMs);
    if (z.state === 'walking' && !z.resting && smash(z, dtMs, buildings)) return;
    const seen = !!ship && z.state === 'walking' && sees(z.x, z.z);
    if (z.chasing && !seen) z.goal = wander(z); // (out of view: it loses the ship)
    z.chasing = seen;
    const crowd = Z.crowd * (0.3 + (z.id % 5) / 6);
    const goal = seen ? { x: ship.x + Math.cos(z.slot) * crowd, z: ship.z + Math.sin(z.slot) * crowd } : (z.goal ??= wander(z));
    const d = Math.hypot(goal.x - z.x, goal.z - z.z);
    if (!seen && d < 30) {
      if (z.state === 'under') return tooNear(z, away, z) ? void (z.goal = land.spotIn(land.pickArea())) : digAt(z, z);
      z.goal = null;
      return;
    }
    const flow = seen ? 0 : (Math.sin(z.x * Z.flow + t * 0.0004 + z.id) * 0.5 + Math.cos(z.z * Z.flow - t * 0.0003) * 0.4) * Math.min(1, d / 200);
    z.heading = turnTo(z.heading, Math.atan2(goal.x - z.x, goal.z - z.z) + flow, z.turn * dtMs);
    const move = Math.min(d, z.speed * dtMs * (seen ? 1 : Z.wanderPace));
    z.x += Math.sin(z.heading) * move;
    z.z += Math.cos(z.heading) * move;
    z.walked += move;
    // A zombie in the trees heading into the open sometimes goes underground there and digs up instead of walking out.
    if (z.state === 'walking' && !z.open && !seen && land.open(goal.x, goal.z) && z.goalPicked !== goal) {
      z.goalPicked = goal;
      if (rand() < Z.dig.burrow) z.state = 'under';
    }
  };

  // Zombies on top push each other apart so they never pile into one blob.
  const spread = () => {
    const up = zombies.filter(z => z.state === 'walking');
    for (let i = 0; i < up.length; i++) {
      for (let j = i + 1; j < up.length; j++) {
        const a = up[i], b = up[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, gap = a.r + b.r - d;
        if (gap <= 0) continue;
        const k = gap / d / 2;
        [a.x, a.z, b.x, b.z] = [a.x - dx * k, a.z - dz * k, b.x + dx * k, b.z + dz * k];
      }
    }
  };

  return {
    zombies,
    events,
    get clock() {
      return t;
    },
    // Drawn: on top in the open, or climbing out of its hole (in the trees it is only a position, S288).
    shown: z => (z.state === 'walking' && z.open) || (z.state === 'digging' && z.age >= Z.dig.holeMs),
    // ship: where the flying ship is ({ x, z }, or null); sees(x, z): the camera sees there; away: where no hole may open;
    // buildings: what they walk up to and hit ({ x, z, r, hit(n) }, S307).
    update(dtMs, { ship = null, sees = () => false, away = [], buildings = [] } = {}) {
      t += dtMs;
      boss();
      replace(away);
      for (const z of zombies) step(z, dtMs, { ship, sees, away, buildings });
      spread();
      for (const z of zombies) Object.assign(z, land.clamp(z), { open: land.open(z.x, z.z) });
    },
    // A hit (S272): it flashes and loses hp; at none it bursts and is gone (no stars, no drop, S281). Under ground it can't be hit.
    hit(z, hits = 1) {
      if (z.state !== 'walking' || !zombies.includes(z)) return false;
      z.hp -= hits;
      z.flash = Z.flashMs;
      if (z.hp <= 0) knockOut(z);
      return z.hp <= 0;
    },
    // Where each one stands, for the save (a digger is kept on top where its hole is).
    keep: () => zombies.map(z => ({ kind: z.kind, x: Math.round(z.x), z: Math.round(z.z), hp: z.hp, heading: +z.heading.toFixed(2),
      state: z.state === 'under' ? 'under' : 'walking' })),
  };
}
