// Several things picked at once, up in build mode, and the groups he keeps (core/squads.js). The main button held (loft-aim.js) stretches
// a box over the ground from the crosshair, as he flies; let go, all it touches stay picked. A click then adds the thing under the crosshair or
// takes it out, and the count button (hands.js) keeps them as a group, or splits the group the crosshair is on. A click on one of a group lifts
// them all: the board's buttons' way (board-tray.js), one held and the rest floating beside it. createSquad(s, game) gives { size, box (or null),
// marked() (the nodes to mark: squad-mark.js), look(things), begin(), stretch(dtMs), end() (true when it was a box), toggle(node), lift(node),
// lands(spot, land) (landing.js, for each of them), setDown(spot), count(node) (the count button), clear(), update(), among(nodes, run) }.
import { keepTogether, partOf, setSquads, squadOf } from '../../core/squads.js';
import { TUNING } from './tuning.js';

const T = TUNING.loft.box;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const spotOf = node => node.getAbsolutePosition?.() ?? node.position;

// Is a thing at p, size from its middle to its edge, touched by the box from one corner to the other, laid the way he faces?
export function inBox({ from, to, way }, p, size = 0) {
  const c = Math.cos(way), t = Math.sin(way), across = (x, z) => x * c - z * t, along = (x, z) => x * t + z * c;
  const w = across(to.x - from.x, to.z - from.z), d = along(to.x - from.x, to.z - from.z);
  const x = across(p.x - from.x, p.z - from.z), z = along(p.x - from.x, p.z - from.z);
  return Math.abs(x - w / 2) <= Math.abs(w) / 2 + size && Math.abs(z - d / 2) <= Math.abs(d) / 2 + size;
}

// Is (x, z) in one of a landing's squares, or just beside it?
function onSquares({ at, turn, cells }, x, z) {
  const c = Math.cos(turn), t = Math.sin(turn), dx = x - at.x, dz = z - at.z, u = dx * c - dz * t, v = dx * t + dz * c;
  return cells.some(q => Math.abs(u - q.x) <= q.w / 2 + T.margin && Math.abs(v - q.z) <= q.d / 2 + T.margin);
}

export function createSquad(s, game) {
  const { save, station } = s;
  let things = [], picked = [], press = null, held = null; // (picked: parts; press: the button's hold; held: the group in the air)
  const part = node => partOf(station, node);
  const all = () => things.map(node => ({ node, part: part(node) })).filter(e => e.part);
  const nodesOf = parts => all().filter(e => parts.includes(e.part)).map(e => e.node);
  // All that go with this one: its group here, or only itself.
  const mates = mine => {
    const id = mine && squadOf(station, mine), others = id ? all().filter(e => squadOf(station, e.part) === id).map(e => e.part) : [];
    return others.length > 1 ? others : mine ? [mine] : [];
  };
  const add = parts => { for (const one of parts) for (const p of mates(one)) if (!picked.includes(p)) picked.push(p); };
  // (from the thing the crosshair was on, its other corner going just as the pointer goes)
  const boxNow = () => {
    if (!press?.box) return null;
    const { from, start, way } = press, now = s.pointer();
    return { from, to: { x: from.x + now.x - start.x, z: from.z + now.z - start.z }, way };
  };
  const boxed = () => {
    const box = boxNow();
    return box ? all().filter(e => inBox(box, spotOf(e.node), Math.max(T.margin, s.aim.sizeOf(e.node) * T.touch))).map(e => e.part) : [];
  };
  const withBox = () => new Set([...picked, ...boxed().flatMap(mates)]);
  // None of these things, nor what stands just where they stand, is a hindrance to them: they go together.
  const over = nodes => {
    const feet = nodes.map(n => s.landing.of(n, spotOf(n)));
    return (x, z, solid) => nodes.includes(solid.node) || feet.some(f => onSquares(f, x, z));
  };
  const record = was => s.history?.record({ undo: () => { picked = []; setSquads(station, was); game.keep(); } });
  const keep = () => {
    if (picked.length < 2) return void s.player.explorer?.shakeHead?.();
    record(keepTogether(save, station, picked));
    picked = [];
    s.sound?.drum?.(true, 0.2);
    game.keep();
  };
  const split = parts => {
    record(parts.map(p => [p, squadOf(station, p)]));
    setSquads(station, parts.map(p => [p, null]));
    picked = parts;
    game.keep();
  };
  const release = () => { held = null; s.blockers.overlook(null); };
  return {
    get size() { return picked.length; },
    get holding() { return !!held; },
    get box() { return boxNow(); },
    marked() {
      if (held) return [];
      if (press?.box || picked.length) return nodesOf([...withBox()]);
      const group = mates(part(s.aim.selected));
      return group.length > 1 ? nodesOf(group) : [];
    },
    look(now) { things = now; },
    begin() {
      const start = s.pointer(), { x, z } = s.aim.selected ? spotOf(s.aim.selected) : start;
      press = { from: { x, z }, start, way: s.loftWay.way, ms: 0, box: false };
    },
    stretch(dtMs) { if (press && (press.ms += dtMs) >= T.holdMs) press.box = true; },
    end() {
      const caught = press?.box ? boxed() : null;
      press = null;
      if (caught) add(caught);
      return !!caught;
    },
    // Adds a thing (and all its group) to what is picked, or takes that one out.
    toggle(node) {
      const mine = part(node);
      if (!mine) return s.feel.shake(node), false;
      if (picked.includes(mine)) picked = picked.filter(p => p !== mine);
      else add([mine]);
      return true;
    },
    // Lifts all of node's group: false when it is in none (it is lifted alone).
    lift(node) {
      const group = mates(part(node)), others = nodesOf(group).filter(n => n !== node), { x, z } = spotOf(node), from = { x, z };
      if (group.length < 2) return false;
      const free = over([node, ...others]), rest = group.filter(p => p !== part(node));
      s.tray.toggle(node);
      if (!s.force.active) return true; // (it cannot be lifted now: it shook)
      things = s.scannerStick.things(); // (the loose ones were drawn again)
      const now = nodesOf(rest);
      held = { from, id: squadOf(station, rest[0]), rest: now.map(n => ({ node: n, x: spotOf(n).x - from.x, z: spotOf(n).z - from.z })) };
      now.forEach(n => s.tray.toggle(n));
      s.blockers.overlook(free);
      return true;
    },
    // Where each would stand with the held one at spot: land is the held one's own. In a group each stands just where it is let go: one
    // that would go into something, onto its parking space or off the board cannot.
    lands(spot, land) {
      if (!held) return [land];
      const strict = (l, at) => {
        const ok = l.ok && !l.into && far(l.at, at) < 2 && far(s.keepOnBoard?.(at, at) ?? at, at) < 1;
        return ok || !l.ok ? l : { ...l, ok, cells: l.cells.map(c => ({ ...c, bad: true })) };
      };
      return [strict(land, spot), ...held.rest.map(({ node, x, z }) => {
        const at = { x: spot.x + x, z: spot.z + z };
        return strict(s.landing.of(node, at), at);
      })];
    },
    // Sets them all down where they float; when one of them did not go, they all go back where they stood.
    setDown(spot) {
      const { from, rest, id } = held;
      if (far(spot, from) < 2) return s.force.cancel(), release(), true;
      s.blockers.overlook(() => true); // (each was just found free to stand there: now none hinders another)
      if (!s.force.setDown()) return false;
      things = s.scannerStick.things();
      const there = all().filter(e => squadOf(station, e.part) === id).map(e => { e.node.computeWorldMatrix?.(true); return spotOf(e.node); });
      const went = [{ x: 0, z: 0 }, ...rest].every(d => there.some(p => far(p, { x: spot.x + d.x, z: spot.z + d.z }) < T.slack));
      if (!went) { s.history?.undo(); s.player.explorer?.shakeHead?.(); }
      release();
      return went;
    },
    // The count button: how many, and what a press does; '' when there is nothing to count.
    count(node) {
      if (press?.box) return { icon: `group:${withBox().size}`, lit: true, press: () => {} };
      if (picked.length) return { icon: `group:${picked.length}`, lit: true, press: keep };
      const group = mates(part(node));
      return group.length > 1 ? { icon: `group:${group.length}`, lit: false, press: () => split(group) } : { icon: '', lit: false, press: () => {} };
    },
    clear() {
      const had = picked.length > 0;
      [picked, press] = [[], null];
      return had;
    },
    update() {
      if (held && !s.force.active) release();
      if (picked.length) { // (one that is gone, cut or put away, is picked no more)
        const here = all().map(e => e.part);
        picked = picked.filter(p => here.includes(p));
      }
    },
    // Runs f while these things do not stand in each other's way.
    among(nodes, f) {
      const was = held;
      s.blockers.overlook(over(nodes));
      f();
      if (!was) s.blockers.overlook(null);
    },
  };
}
