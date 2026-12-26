// What he has selected up in build mode, one thing or many, and the groups he keeps (core/squads.js). A click of the main button (loft-aim.js)
// selects the thing under the crosshair or lets it go, and held, the button draws a lasso on the ground as he flies: all it goes round or
// over is selected too. Selecting one of a kept group selects them all. The buttons (hands.js) act on all that is selected: move lifts it
// the board's buttons' way (board-tray.js), one held and the rest floating beside it, rotate turns it round its middle, and the count keeps
// it as a group or splits it. What cannot go with others (a chicken, a crop, a capsule, a thing in a box) is selected alone.
// createSquad(s, game) gives { size, together (may it go in a group, and turn on the ground?), line (the lasso's points while he draws it,
// or null), marked() (the nodes to mark: squad-mark.js), look(things), begin(), draw(dtMs), end() (true when it was a lasso), toggle(node),
// middle(), take(near) (lifts all of it), spin() (turns what is in the air a quarter), holding, lands(spot, land) (landing.js, for each),
// setDown(spot), count() (the count button), clear(), update(), among(nodes, run) }.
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

// What is selected is marked on its own record, so it stays selected when the record is copied, lifted, set down or put back by undo;
// a symbol is never written in the save.
const KEY = Symbol('selected');
let keys = 0;
const keyOf = part => (typeof part === 'string' ? part : part[KEY] ??= ++keys);

export function createSquad(s, game) {
  const { save, station } = s;
  // (picked: the keys of what is selected; loner: a thing's node, selected alone; press: the button's hold; held: the group in the air)
  let things = [], picked = [], loner = null, press = null, held = null;
  const part = node => partOf(station, node);
  const all = () => things.map(node => ({ node, part: part(node) })).filter(e => e.part);
  const isPicked = part => picked.includes(typeof part === 'string' ? part : part[KEY]);
  const selected = () => all().filter(e => isPicked(e.part));
  const same = (one, other) => one.length === other.length && one.every(p => other.includes(p));
  // All that go with this one: its group here, or only itself.
  const mates = mine => {
    const id = mine && squadOf(station, mine), others = id ? all().filter(e => squadOf(station, e.part) === id).map(e => e.part) : [];
    return others.length > 1 ? others : mine ? [mine] : [];
  };
  const add = parts => { for (const p of parts.flatMap(mates)) if (!isPicked(p)) picked.push(keyOf(p)); };
  const caught = () => (press?.on
    ? all().filter(e => inLasso(press.line, spotOf(e.node), Math.max(T.margin, s.aim.sizeOf(e.node) * T.touch))).map(e => e.part) : []);
  // None of these things, nor what stands just where they stand, is a hindrance to them: they go together.
  const over = nodes => {
    const feet = nodes.map(n => s.landing.of(n, spotOf(n)));
    return (x, z, solid) => nodes.includes(solid.node) || feet.some(f => onSquares(f, x, z));
  };
  const record = was => s.history?.record({ undo: () => { setSquads(station, was); game.keep(); } });
  // Is all that is selected one kept group, and nothing else?
  const kept = parts => parts.length > 1 && same(mates(parts[0]), parts);
  const keep = parts => {
    record(keepTogether(save, station, parts));
    s.sound?.drum?.(true, 0.2);
    game.keep();
  };
  const split = parts => {
    record(parts.map(p => [p, squadOf(station, p)]));
    setSquads(station, parts.map(p => [p, null]));
    game.keep();
  };
  const release = () => { held = null; s.blockers.overlook(null); };
  return {
    get size() { return picked.length + (loner ? 1 : 0); },
    get together() { return picked.length > 0; },
    get holding() { return !!held; },
    get line() { return press?.on ? press.line : null; },
    marked() {
      if (s.force.active) return [];
      const now = caught().flatMap(mates);
      return [...all().filter(e => isPicked(e.part) || now.includes(e.part)).map(e => e.node), ...(loner ? [loner] : [])];
    },
    // (one that is gone, cut or put away, is selected no more)
    look(now) {
      things = now;
      if (loner && !things.includes(loner)) loner = null;
      const here = selected().map(e => keyOf(e.part));
      picked = picked.filter(key => here.includes(key));
    },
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
      if (parts.length) loner = null;
      add(parts);
      return was;
    },
    // Selects a thing (and all its group) with the others, or lets that one go.
    toggle(node) {
      const mine = part(node);
      if (!mine) [loner, picked] = [loner === node ? null : node, []];
      else if (isPicked(mine)) picked = picked.filter(key => key !== keyOf(mine));
      else { loner = null; add([mine]); }
    },
    // The middle of all that is selected.
    middle() {
      things = s.scannerStick.things();
      const at = selected().map(e => spotOf(e.node)), mean = f => at.reduce((sum, p) => sum + f(p), 0) / at.length;
      return { x: mean(p => p.x), z: mean(p => p.z) };
    },
    // Lifts all that is selected, the one nearest near held and the rest beside it: true when it did.
    take(near) {
      if (loner) {
        const node = loner;
        loner = null;
        return s.scannerStick.take(node), s.force.active;
      }
      things = s.scannerStick.things();
      const nodes = selected().map(e => e.node).sort((a, b) => far(spotOf(a), near) - far(spotOf(b), near)), [lead] = nodes;
      if (!lead) return false;
      const { x, z } = spotOf(lead), from = { x, z }, free = over(nodes), key = keyOf(part(lead));
      if (nodes.length > 1) s.tray.toggle(lead);
      else s.scannerStick.take(lead);
      if (!s.force.active || nodes.length < 2) return s.force.active; // (it cannot be lifted now: it shook)
      things = s.scannerStick.things(); // (the loose ones were drawn again)
      const rest = selected().filter(e => keyOf(e.part) !== key);
      held = { from, key, turned: 0, rest: rest.map(e => ({ node: e.node, key: keyOf(e.part), x: spotOf(e.node).x - x, z: spotOf(e.node).z - z })) };
      rest.forEach(e => s.tray.toggle(e.node));
      s.blockers.overlook(free);
      return true;
    },
    // Turns all in the air a quarter-turn round the held one.
    spin() {
      s.force.rotate(1);
      if (!held) return;
      held.turned = (held.turned + 1) % 4;
      held.rest = held.rest.map(e => ({ ...e, x: e.z, z: -e.x }));
      s.tray.spin();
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
      const { from, rest, key, turned } = held;
      if (far(spot, from) < 2 && !turned) return s.force.cancel(), release(), true;
      s.blockers.overlook(() => true); // (each was just found free to stand there: now none hinders another)
      if (!s.force.setDown()) return false;
      things = s.scannerStick.things();
      const there = new Map(selected().map(e => { e.node.computeWorldMatrix?.(true); return [keyOf(e.part), spotOf(e.node)]; }));
      const went = [{ x: 0, z: 0, key }, ...rest].every(d => there.has(d.key) && far(there.get(d.key), { x: spot.x + d.x, z: spot.z + d.z }) < T.slack);
      if (!went) { s.history?.undo(); s.player.explorer?.shakeHead?.(); }
      release();
      return went;
    },
    // The count button: how many, lit while they are not one kept group; a press keeps them, or splits the group. Null for fewer than two.
    count() {
      const parts = [...new Set([...selected().map(e => e.part), ...caught().flatMap(mates)])], n = held ? held.rest.length + 1 : parts.length;
      if (n < 2) return null;
      const one = !held && kept(parts), onPress = held || press?.on ? () => {} : () => (one ? split(parts) : keep(parts));
      return { icon: `group:${n}`, lit: !one, press: onPress };
    },
    clear() { [picked, loner, press] = [[], null, null]; },
    update() { if (held && !s.force.active) release(); },
    // Runs f while these things do not stand in each other's way.
    among(nodes, f) {
      const was = held;
      s.blockers.overlook(over(nodes));
      f();
      if (!was) s.blockers.overlook(null);
    },
  };
}
