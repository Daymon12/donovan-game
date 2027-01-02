// Clean grass -> zombie infestation sequence on the ship board: sculpted toxic bile-amber boils swell out of healthy grass, wither the turf
// into desolate scorched earth, and rupture into craters releasing zombies. The giant Boss Mega-Boil starts dormant in the center and must
// be tended/fed by zombies over ~30-40s before it reaches full size and violently erupts with the Big Boss last.
import { BOIL_FILES, attachGlb, makeBoil, makeEruption } from '../boil.js';
import { modelRoot, glow } from '../paint.js';

// Subtle glowing cyan containment emitter strip around the bottom edge of the board (the forcefield itself stays invisible until hit).
function makeGlassBox(scene, area, parent, y = 0) {
  const root = modelRoot('zombie-glass-box', scene), M = BABYLON.MeshBuilder;
  Object.assign(root, { parent });
  root.position.y = y;
  const w = area.right - area.left, d = area.back - area.front, cx = (area.left + area.right) / 2, cz = (area.front + area.back) / 2;
  const trim = glow(scene, '#45dcff');
  trim.alpha = 0.58;
  const bar = (sx, sz, x, z) => {
    const b = M.CreateBox('glass-rail', { width: sx, height: 2.5, depth: sz }, scene);
    Object.assign(b, { material: trim, parent: root, isPickable: false });
    b.position.set(x, 3, z);
  };
  bar(w, 2.5, cx, area.back);
  bar(w, 2.5, cx, area.front);
  bar(2.5, d, area.left, cz);
  bar(2.5, d, area.right, cz);
  return { dispose() { trim.dispose(); root.dispose(); } };
}

// 3-stage clean grass -> wasteland infestation:
// Stage 1: regular boils erupt with smaller zombies (normal, farmer, fast).
// Stage 2: two Secondary Boss boils sprout and consume smaller zombies (2 each) to grow & hatch both Secondary Bosses.
// Stage 3: only once both Secondary Bosses are out, the giant Main Boss Mega-Boil sprouts and consumes 3 smaller zombies to hatch the Big Boss last.
const WAVES = Object.freeze([
  { stage: 1, dx: -0.08, dz: -0.05, start: 1800, pop: 5000, maxR: 155, boss: false, feedStep: 0,
    kinds: ['zombie-normal', 'zombie-normal', 'zombie-farmer', 'zombie-fast'] },
  { stage: 1, dx: 0.24, dz: 0.14, start: 5600, pop: 8800, maxR: 205, boss: false, feedStep: 0,
    kinds: ['zombie-normal', 'zombie-normal', 'zombie-farmer', 'zombie-fast'] },
  { stage: 2, dx: -0.25, dz: 0.12, start: 0, pop: 0, maxR: 215, boss: false, feedStep: 0.5, kinds: ['zombie-medium'] },
  { stage: 2, dx: 0.20, dz: -0.14, start: 0, pop: 0, maxR: 215, boss: false, feedStep: 0.5, kinds: ['zombie-medium'] },
  { stage: 3, dx: 0.02, dz: -0.02, start: 0, pop: 0, maxR: 285, boss: true, feedStep: 0.34, kinds: ['zombie-boss'] },
]);
const PROPS = Object.freeze([
  { file: 'deadTree', dx: -0.36, dz: -0.26, scale: 52, turn: 0.4 },
  { file: 'deadTree', dx: 0.37, dz: -0.20, scale: 48, turn: 2.3 },
  { file: 'deadTree', dx: -0.34, dz: 0.30, scale: 44, turn: 4.1 },
  { file: 'boulder', dx: -0.20, dz: -0.28, scale: 54, turn: 0.8 },
  { file: 'boulder', dx: 0.30, dz: 0.24, scale: 62, turn: 2.9 },
  { file: 'boulder', dx: 0.14, dz: -0.30, scale: 42, turn: 1.5 },
]);

function spreadBlight(station, turf, cx, cz, r) {
  if (!station.land || !turf) return;
  const cuts = (station.land.cuts ??= {}), step = turf.size, sq = turf.squareOf({ x: cx, z: cz }), span = Math.ceil(r / step);
  let dirty = false;
  for (let di = -span; di <= span; di++) {
    for (let dj = -span; dj <= span; dj++) {
      const i = sq.i + di, j = sq.j + dj;
      if (!turf.canDig(i, j)) continue;
      const m = turf.middle(i, j), d = Math.hypot(m.x - cx, m.z - cz), jitter = Math.sin(i * 19.3 + j * 37.1) * step * 0.35;
      const key = `${i},${j}`;
      if (d + jitter <= r && (cuts[key] ?? 0) === 0) { cuts[key] = 1; dirty = true; }
    }
  }
  if (dirty) turf.refresh();
}

export function createInfestation(scene, s, horde, area) {
  const { station, turf } = s, cx = (area.left + area.right) / 2, cz = (area.front + area.back) / 2;
  const w = area.right - area.left, d = area.back - area.front, done = !!station.land?.infestDone;
  let t = done ? 99999 : 0, clock = 0, feedFx = 0;
  const pool = [...horde.zombies], boils = WAVES.map((cfg, idx) => {
    const x = cx + cfg.dx * w, z = cz + cfg.dz * d, group = [];
    for (const kind of cfg.kinds) { const i = pool.findIndex(one => one.kind === kind); if (i >= 0) group.push(...pool.splice(i, 1)); }
    return { ...cfg, x, z, turn: idx * 1.9, group, mesh: null, popped: done, popAt: 0, released: done ? group.length : 0, lastR: 0, growth: done ? 1 : 0 };
  });
  const stageReady = stage => stage === 1 || boils.filter(b => b.stage < stage).every(b => b.popped);
  const activeShrine = () => {
    const b = boils.find(one => one.feedStep > 0 && !one.popped && stageReady(one.stage));
    return b ? { x: b.x, z: b.z } : null;
  };
  if (!done) {
    if (station.land) station.land.cuts = {};
    turf?.refresh?.();
    for (const b of boils) for (const z of b.group) Object.assign(z, { hold: true, dug: true, state: 'digging', age: 0, x: b.x, z: b.z });
  } else {
    for (const b of boils) {
      b.mesh = makeBoil(scene, b.x, b.z, { boss: b.boss, parent: s.root ?? null, y: turf?.top?.(b.x, b.z) ?? 0, turn: b.turn });
      b.mesh.rupture();
    }
  }
  const props = PROPS.map(p => {
    const holder = new BABYLON.TransformNode(`infest-${p.file}`, scene), px = cx + p.dx * w, pz = cz + p.dz * d;
    holder.parent = s.root ?? null;
    holder.position.set(px, turf?.top?.(px, pz) ?? 0, pz);
    holder.rotation.y = p.turn;
    const inst = attachGlb(scene, BOIL_FILES[p.file], holder, null, p.scale);
    return { dispose() { inst.dispose(); holder.dispose(); } };
  });
  const glassBox = makeGlassBox(scene, area, s.root ?? null, turf?.top?.(cx, cz) ?? 0);
  const erupts = [];
  const stepBoil = (b, dtMs) => {
    if (!stageReady(b.stage) || t < b.start) return false;
    if (!b.mesh) b.mesh = makeBoil(scene, b.x, b.z, { boss: b.boss, parent: s.root ?? null, y: turf?.top?.(b.x, b.z) ?? 0, turn: b.turn });
    if (!b.popped) {
      if (b.feedStep > 0) {
        b.growth = Math.min(1, b.growth + dtMs * (b.boss ? 0.00001 : 0.000018));
        const meal = feedFx <= 0 && horde.zombies.find(z => (z.kind === 'zombie-normal' || z.kind === 'zombie-farmer')
          && z.state === 'walking' && Math.hypot(z.x - b.x, z.z - b.z) < 46);
        if (meal) {
          horde.hit(meal, 99); // (consumed to grow this boss boil -> replaced later by a new boil elsewhere)
          b.growth = Math.min(1, b.growth + b.feedStep);
          feedFx = 1500;
          erupts.push(makeEruption(scene, b.x, b.z, { boss: b.boss, mini: true, parent: s.root ?? null, y: turf?.top?.(b.x, b.z) ?? 0 }));
        }
      } else b.growth = Math.min(1, (t - b.start) / (b.pop - b.start));
      b.mesh.setGrowth(b.growth, t);
      const r = b.maxR * (0.15 + b.growth * 0.85);
      if (r - b.lastR > 16) { b.lastR = r; spreadBlight(station, turf, b.x, b.z, r); }
      if (b.growth < 1) return false;
      [b.popped, b.popAt] = [true, t];
      spreadBlight(station, turf, b.x, b.z, b.maxR);
      const by = turf?.top?.(b.x, b.z) ?? 0;
      b.mesh.rupture();
      b.mesh.root.position.y = by;
      erupts.push(makeEruption(scene, b.x, b.z, { boss: b.boss, parent: s.root ?? null, y: by }));
    }
    while (b.released < b.group.length && t >= b.popAt + b.released * 650) {
      const z = b.group[b.released++], a = b.released * 2.1, zx = b.x + Math.sin(a) * 10, zz = b.z + Math.cos(a) * 10;
      Object.assign(z, { hold: false, dug: true, state: 'rising', age: 0, x: zx, z: zz });
      erupts.push(makeEruption(scene, zx, zz, { boss: b.boss, mini: true, parent: s.root ?? null, y: turf?.top?.(zx, zz) ?? 0 }));
    }
    return b.released >= b.group.length;
  };
  return {
    shrine: activeShrine,
    boils: () => boils.filter(b => b.mesh).map(b => ({ x: b.x, z: b.z, r: b.boss ? 62 : 42 })),
    update(dtMs) {
      clock += dtMs;
      if (feedFx > 0) feedFx -= dtMs;
      for (const b of boils) b.mesh?.tick(clock);
      for (const e of [...erupts]) if (!e.update(dtMs)) erupts.splice(erupts.indexOf(e), 1);
      if (station.land?.infestDone) return;
      t += dtMs;
      if (boils.every(b => stepBoil(b, dtMs)) && station.land) station.land.infestDone = true;
    },
    dispose() { glassBox.dispose(); for (const b of boils) b.mesh?.dispose(); for (const p of props) p.dispose(); for (const e of erupts) e.dispose(); },
  };
}
