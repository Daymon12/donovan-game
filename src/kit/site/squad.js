// Several things picked at once, up in build mode, and the groups he keeps (core/squads.js). The main button held (loft-aim.js) draws
// a lasso on the ground with the crosshair, as he flies; let go, all it goes round or over stay picked. A click then adds the thing under the crosshair or
// takes it out, and the count button (hands.js) keeps them as a group, or splits the group the crosshair is on. A click on one of a group lifts
// them all: the board's buttons' way (board-tray.js), one held and the rest floating beside it. createSquad(s, game) gives { size,
// line (the lasso's points while he draws it, or null),
// marked() (the nodes to mark: squad-mark.js), look(things), begin(), draw(dtMs), end() (true when it was a lasso), toggle(node), lift(node),
// lands(spot, land) (landing.js, for each of them), setDown(spot), count(node) (the count button), clear(), update(), among(nodes, run) }.
import { keepTogether, partOf, setSquads, squadOf } from '../../core/squads.js';
import { TUNING } from './tuning.js';

const T = TUNING.loft.lasso;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const spotOf = node => node.getAbsolutePosition?.() ?? node.position;

// How far p is from the line between a and b.
function toLine(p, a, b) {
  const x = b.x - a.x, z = b.z - a.z, k = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1)));
  return Math.hypot(p.x - a.x - x * k, p.z - a.z - z * k);
}

// Is a thing at p, size from its middle to its edge, caught by the lasso drawn along points: does it go round it (closed straight from
// where it is now to where it began, and however often round), or over it?
export function inLasso(points, p, size = 0) {
  let turns = 0;
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length], side = (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
    if (i < points.length - 1 && toLine(p, a, b) <= size) return true;
    if (a.z <= p.z && b.z > p.z && side > 0) turns++;
    if (a.z > p.z && b.z <= p.z && side < 0) turns--;
  }
  return turns !== 0;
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
  const caught = () => (press?.on
    ? all().filter(e => inLasso(press.line, spotOf(e.node), Math.max(T.margin, s.aim.sizeOf(e.node) * T.touch))).map(e => e.part) : []);
  const withLasso = () => new Set([...picked, ...caught().flatMap(mates)]);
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
    get line() { return press?.on ? press.line : null; },
    marked() {
      if (held) return [];
      if (press?.on || picked.length) return nodesOf([...withLasso()]);
      const group = mates(part(s.aim.selected));
      return group.length > 1 ? nodesOf(group) : [];
    },
    look(now) { things = now; },
    // (from the thing the crosshair is on, if any)
    begin() {
      const start = s.pointer(), { x, z } = s.aim.selected ? spotOf(s.aim.selected) : start;
      press = { line: [{ x, z }], start: { x: start.x, z: start.z }, ms: 0, on: false };
    },
    // It begins once the button is held and he has flown a little: held still, it is only a slow click.
    draw(dtMs) {
      if (!press) return;
      const { x, z } = s.pointer(), { line } = press;
      press.ms += dtMs;
      if (!press.on && (press.ms < T.holdMs || far(press.start, { x, z }) < T.begins)) return;
      press.on = true;
      if (far(line.at(-1), { x, z }) >= T.step) line.push({ x, z });
    },
    end() {
      const was = !!press?.on, parts = caught();
      press = null;
      add(parts);
      return was;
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
      if (press?.on) return { icon: `group:${withLasso().size}`, lit: true, press: () => {} };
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
