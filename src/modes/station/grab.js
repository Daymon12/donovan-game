// His favourites picked up where they stand in their circles on the deck, with the controls he has for what stands on a board. Up in build mode
// the crosshair goes onto one and a click lifts it, at its full size with its squares under it (a ring, if it lives). Each further click on a
// favourite, the same or another, adds one more, any mix, up to TUNING.favorites.most; with no more room it shakes and the circles flash. A
// click over a board sets it down where it fits: all the animals he holds together, a little apart, as one step to undo; all else one a
// click, in the order he took them, the next one then in the air. What waits floats beside the held one. Undo puts back the last he took.
// With the capture circle a chicken or a chick goes into his mini-capsules, one of each while the button is held. The circle stays full: what
// he takes is one more. What is thrown onto a board lives there from then on.
// createGrab(s (the station's parts)) gives { holding (a name, or null), names (all he holds, the next to go first), update() }. It puts on the
// site: floaters.favorite (kit/site/lift.js), adds, aloftToo and letGoLast (kit/site/loft-aim.js, squad.js, hands.js), offers and lives
// (kit/site/army-throw.js).
import { TUNING } from './tuning.js';
import { THINGS } from './stock.js';

const F = TUNING.favorites, APART = 40, MINI = 30, HEN = 30; // (between two animals set down; how big one that waits is; an animal's ring)
const quarters = turn => ((Math.round(turn / (Math.PI / 2)) % 4) + 4) % 4;
const ROUND = [[0, 0], ...[45, 90].flatMap(r => Array.from({ length: 8 }, (_, i) => [Math.sin(i * Math.PI / 4) * r, Math.cos(i * Math.PI / 4) * r]))];
const lives = name => THINGS[name].how === 'hen';

export function createGrab(s) {
  const { site, favorites, stock, boards } = s;
  let held = null, rest = [], next = null, last = null; // (held, and each of rest: { name, from (its circle), model }; last: where the last one went)
  const turn = () => quarters(held.model.rotation.y) * Math.PI / 2;
  const circleAt = ({ x, z }) => (boards.spotAt(x, z) < 0 ? favorites.near(x, z) : -1);
  const make = name => Object.assign(stock.model(name), { parent: s.root });
  const clear = () => { rest.forEach(one => one.model.dispose()); rest = []; };
  const flock = () => (lives(held.name) ? [held, ...rest.filter(one => lives(one.name))] : [held]);
  // A free spot for an animal about pt, clear of those in used (which it joins).
  const spotFor = (name, pt, used) => {
    for (const [dx, dz] of ROUND) {
      const land = stock.lands(name, { x: pt.x + dx, z: pt.z + dz });
      if (!land?.ok || used.some(u => Math.hypot(u.x - land.at.x, u.z - land.at.z) < APART)) continue;
      used.push(land.at);
      return land;
    }
    return null;
  };
  // Where it would go, as kit/site/landing.js says it: the squares lie round at.
  const landing = pt => {
    const n = circleAt(pt), { w, d } = THINGS[held.name], round = lives(held.name);
    if (n >= 0) return { at: favorites.at(n), turn: 0, ok: true, cells: [{ x: 0, z: 0, w: HEN, d: HEN, bad: false, round }], circle: n };
    const land = stock.lands(held.name, pt, turn());
    if (!land) return { at: { x: pt.x, z: pt.z }, turn: 0, ok: false, cells: [{ x: 0, z: 0, w, d, bad: true, round }] };
    const about = list => list.map(c => ({ ...c, x: c.x - land.at.x, z: c.z - land.at.z }));
    if (!round || !rest.some(one => lives(one.name))) return { ...land, turn: 0, cells: about(land.cells) };
    const used = [], all = flock().map(one => spotFor(one.name, pt, used)), ok = all.every(Boolean) && all.length <= stock.hensLeft();
    return { at: land.at, turn: 0, ok, cells: about(ok ? all.flatMap(l => l.cells) : land.cells.map(c => ({ ...c, bad: true }))) };
  };
  const setDown = pt => {
    last = { x: pt.x, z: pt.z };
    if (!lives(held.name)) return !!stock.put(held.name, stock.lands(held.name, pt, turn()));
    const all = flock(), used = [];
    if (!stock.putHens(all.map(({ name }) => ({ name, find: () => spotFor(name, pt, used) })))) return false;
    all.slice(1).forEach(one => one.model.dispose());
    rest = rest.filter(one => !all.includes(one));
    return true;
  };
  site.floaters.favorite = {
    lift(node) {
      const one = next ?? { name: favorites.has(node.circle), from: node.circle, at: node.position }, { name, at } = one;
      if (!name) return null;
      const model = next?.model ?? make(name);
      model.position.set(at.x, node.position.y, at.z);
      model.scaling.setAll(one.own ?? model.scaling.x);
      held = { name, from: one.from, model };
      return { node: model, from: { x: at.x, z: at.z }, scale: model.scaling.x, reach: stock.size(name) / 2, weight: 'small' };
    },
    lives: node => !!favorites.has(node.circle) && lives(favorites.has(node.circle)),
    over: () => {},
    landing,
    turn() { if (['building', 'storage'].includes(THINGS[held.name].how)) held.model.rotation.y = turn() + Math.PI / 2; },
    put(pt) {
      const to = landing(pt);
      if (to.circle >= 0) { last = favorites.at(to.circle); if (to.circle !== held.from) favorites.swap(held.from, to.circle); return true; }
      return to.ok && setDown(pt);
    },
    settle() { clear(); return true; }, // (let go of: all are gone, their circles still full)
    done() { held?.model.dispose(); held = null; },
  };
  // A click on a favourite while he holds some: one more of it. True when it was that.
  site.adds = node => {
    const n = node ? node.circle ?? -1 : held && site.aim.spot ? circleAt(site.aim.spot) : -1, name = held && favorites.has(n);
    if (!name || (node && node.kind !== 'favorite')) return false;
    if (rest.length + 1 >= F.most) { site.feel.shake(held.model); favorites.flash(); return true; }
    const model = make(name), { x, z } = favorites.at(n);
    model.position.set(x, favorites.y, z);
    rest.push({ name, from: n, model, own: model.scaling.x });
    return true;
  };
  site.aloftToo = () => (held ? rest.length : 0);
  site.letGoLast = () => { const one = held && rest.pop(); one?.model.dispose(); return !!one; };
  // What waits: animals at their full size round an animal held, all else small in a row on his side of it.
  const float = dtMs => {
    const c = held.model.position, p = s.player.position, far = Math.hypot(p.x - c.x, p.z - c.z) || 1, [ux, uz] = [(p.x - c.x) / far, (p.z - c.z) / far];
    const k = Math.min(1, dtMs * 0.012), herd = lives(held.name) ? rest.filter(one => lives(one.name)) : [], row = rest.filter(one => !herd.includes(one));
    const off = stock.size(held.name) / 2 + MINI * 1.5;
    rest.forEach(one => {
      const a = herd.indexOf(one), b = row.indexOf(one) - (row.length - 1) / 2;
      const [dx, dz] = a >= 0 ? ROUND[1 + a * 2] : [ux * off - uz * b * MINI * 1.3, uz * off + ux * b * MINI * 1.3];
      const q = one.model.position, size = a >= 0 ? one.own : one.own * Math.min(1, MINI / stock.size(one.name));
      q.set(q.x + (c.x + dx - q.x) * k, q.y + (c.y - q.y) * k, q.z + (c.z + dz - q.z) * k);
      one.model.scaling.setAll(size);
    });
  };
  // (one went down: the next comes up where it was)
  const follow = () => {
    next = { ...rest.shift(), at: last ?? s.player.position };
    const up = s.walker.lofty && site.force.begin({ kind: 'favorite', node: favorites.nodes[next.from] });
    if (!up) { next.model.dispose(); clear(); }
    next = null;
  };
  // What the capture circle is over: { key, x, y, z, spec (what goes in, or null: that one cannot), node }.
  site.offers = ({ x, z }, r) => (s.level !== 'upper' || s.sets.off ? [] : favorites.nodes.flatMap(node => {
    const name = favorites.has(node.circle), p = node.position;
    if (!name || Math.hypot(p.x - x, p.z - z) > r) return [];
    const { how, age } = THINGS[name];
    return [{ key: node.circle, x: p.x, y: p.y, z: p.z, node, spec: how === 'hen' ? { color: 0, soldier: false, farmer: false, age } : null }];
  }));
  // One thrown onto a board: it is the board's own, as all there. False when there is no room, or no board.
  site.lives = (x, z, { color = 0, soldier = false, farmer = false, age = 1 }) => {
    if (s.level !== 'upper') return false;
    const name = age < 1 ? 'chick' : 'chicken';
    for (const [dx, dz] of ROUND) {
      const land = stock.lands(name, { x: x + dx, z: z + dz });
      if (land?.ok) return !!stock.put(name, land, { color, soldier, farmer });
    }
    return false;
  };
  return {
    get holding() { return held?.name ?? null; },
    get names() { return held ? [held, ...rest].map(one => one.name) : []; },
    update(dtMs) {
      if (!held && rest.length) follow();
      if (held && rest.length) float(dtMs);
    },
  };
}
