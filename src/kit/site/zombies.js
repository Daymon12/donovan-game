// The zombies on the land a capsule opened (the big ship's board): kit/horde.js on that land, drawn by kit/horde-view.js. They live in the
// capsule (core/board.js: station.zombies while it is open, kept up to date as they walk) and go back into it with the rest. When it opens they
// lie there and get up one after the other; then they stand about, stroll a little and stand about again. They cannot see him until he goes onto
// their land himself, on foot or in a vehicle; in build mode they never see him. A building near them draws them first: they hit it until its
// life is gone and it explodes (S289, S307, core/damage.js). A hole never opens near him. createZombies(scene, s, game) gives { horde (null with
// none out), view, targets() (what a gun can hit, S295), facts(node) (the hologram panel's, S430), keep(), update(dtMs) }.
import { createHorde } from '../horde.js';
import { createHordeView } from '../horde-view.js';
import { makeBurst } from '../zombie.js';
import { createInfestation } from './infestation.js';
import { buildingsOf, hurt } from '../../core/damage.js';
import { zombieFacts } from './inspect.js';
import { ridden } from './ridden.js';
import { TUNING } from './tuning.js';

const Z = TUNING.zombies;

export function createZombies(scene, s) {
  const { station } = s, area = {}, booms = [];
  let horde = null, view = null, infest = null, mine = null, since = 0;
  const free = (x, z) => s.hasFloor?.({ x, z }) !== false && (!s.turf?.ground || s.turf.top(x, z) !== null)
    && !s.blockers.blocked(x, z, s.heightAt?.(x, z) ?? 0);
  const measure = box => Object.assign(area, { left: box.x0, right: box.x1, front: box.z0, back: box.z1 });
  const keep = () => { if (horde) mine = station.zombies = horde.keep(); };
  const stop = () => {
    view?.dispose();
    infest?.dispose();
    booms.splice(0).forEach(b => b.root.dispose());
    horde = view = infest = mine = null;
  };
  const start = () => {
    stop();
    if (station.zombies.filter(z => z.kind === 'zombie-medium').length < 2) {
      station.zombies.push({ kind: 'zombie-medium', x: 140, z: -260 }); // (top up older saves to 2 secondary bosses)
    }
    mine = station.zombies;
    horde = createHorde({ tuning: Z, area, kept: mine, free });
    view = createHordeView(scene, horde, Z, { parent: s.root ?? null, groundAt: (x, z) => (s.ground?.heightAt ?? s.heightAt)?.(x, z) ?? 0 });
    infest = createInfestation(scene, s, horde, area);
  };
  // Where he is on their land, or null when they cannot see him.
  const him = () => {
    const driving = s.jeepKit?.driving, kit = ridden(s), at = driving ? s.jeepKit.jeep.position : kit ? kit.node.position : s.player.position;
    if (!driving && !kit && s.building?.()) return null;
    return at.x > area.left && at.x < area.right && at.z > area.front && at.z < area.back ? { x: at.x, z: at.z } : null;
  };
  // A hit on a building: it shakes; wrecked, it explodes and its model goes.
  const hit = ({ kind, entry }) => () => {
    const node = [...(s.storages?.nodes?.() ?? []), ...(s.placed?.nodes() ?? [])].find(n => n.entry === entry
      || (n.position.x === entry.x && n.position.z === entry.z));
    if (!hurt(station, kind, entry)) return node && s.feel?.shake(node);
    const boom = makeBurst(scene, entry.x, entry.z, null, { ...Z.smash.boom, colours: ['#ff9a2e', '#ffd23f', '#5a5f6b'] });
    boom.root.parent = s.root ?? null;
    boom.root.position.y += s.heightAt?.(entry.x, entry.z) ?? 0;
    booms.push(boom);
    s.storages?.refresh();
    s.placed?.refresh();
    return true;
  };
  const buildings = () => buildingsOf(station).map(b => ({ x: b.entry.x, z: b.entry.z, r: Z.smash.r[b.kind] ?? 40, hit: hit(b) }));
  const targets = () => (horde ? horde.zombies.filter(horde.shown)
    .map(z => ({ x: z.x, z: z.z, r: z.r, kind: z.kind, node: view.models.get(z) ?? null, hit: () => horde.hit(z) })) : []);
  const facts = node => {
    const z = horde?.zombies.find(one => view.models.get(one) === node);
    return z ? zombieFacts({ kind: z.kind, hp: z.hp, maxHp: Z.types[z.kind].hp }) : null;
  };
  s.enemies = targets;
  s.inspectors?.push(facts);
  s.standing?.sources.push(() => (view ? [...view.models.values()] : []));
  const api = {
    get horde() { return horde; },
    get view() { return view; },
    boils: () => [...(infest?.boils?.() ?? []), ...(view?.holes ?? []).map(h => ({ x: h.x, z: h.z, r: 40 * (h.size ?? 1) }))],
    targets,
    facts,
    keep,
    update(dtMs) {
      const box = s.edge?.();
      if (!box || !station.zombies?.length) return void (horde && stop());
      measure(box);
      if (station.zombies !== mine) start();
      infest?.update(dtMs);
      const seen = him() ?? s.armyThrow?.prey?.(area) ?? null, p = s.player.position;
      const watch = !seen && !s.building?.() ? { x: p.x, z: p.z } : null;
      const mines = s.armyThrow?.mineSpots?.() ?? [];
      horde.update(dtMs, { target: seen, watch, shrine: infest?.shrine?.() ?? null, away: [p], buildings: buildings(), mines });
      view.update(dtMs);
      for (const b of [...booms]) if (!b.update(dtMs)) booms.splice(booms.indexOf(b), 1);
      if ((since += dtMs) < Z.keepMs) return;
      since = 0;
      keep();
    },
  };
  s.zombies = api;
  return api;
}
