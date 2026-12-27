// What he picks up in build mode, one thing or many: a click of the main button (loft-aim.js) lifts the thing under the crosshair at once,
// and held, the button draws a lasso on the ground as he flies: let go, all it goes round or over is lifted, the board's buttons' way
// (board-tray.js), one held and the rest floating beside it. Nothing stays selected once it is set down. All that stands there goes
// together, chickens and planted squares too (those keep them all on the squares); only what is in or on something, and a capsule that
// opens where it is set down, goes alone, by a click.
// createSquad(s) gives { snap(spot) (that, on the squares), line (the lasso's points while he draws it, or null), tip (where it is drawn
// to), marked() (the nodes the lasso has: squad-mark.js), look(things), begin(spot), draw(dtMs, spot) (a finger's spot on the ground;
// none: the crosshair's), end() (lifts what it has; true when it was a lasso), lift(nodes), spin() (turns what is in the air a quarter),
// holding (several are in the air), lands(spot, land) (landing.js, for each), setDown(spot), drop(), update(), among(nodes, run) }.
import { partOf } from '../../core/squads.js';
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

// What he lifts is marked on its own record, so it is known again when the record is copied, lifted, set down or put back by undo;
// a symbol is never written in the save.
const KEY = Symbol('selected');
let keys = 0;
const keyOf = part => (typeof part === 'string' ? part : part[KEY] ??= ++keys);

export function createSquad(s) {
  const { save, station } = s;
  // (picked: the keys of what he lifts; press: the button's hold; held: the several in the air)
  let things = [], picked = [], press = null, held = null;
  const part = node => partOf(save, station, node), crops = () => s.floaters?.crop;
  const isPicked = part => picked.includes(typeof part === 'string' ? part : part[KEY]);
  // (the chickens of a pen that is selected are not: they go home to it by themselves)
  const all = () => {
    const each = things.map(node => ({ node, part: part(node) })).filter(e => e.part), pens = each.filter(e => e.node.kind === 'pen' && isPicked(e.part));
    return pens.length ? each.filter(e => !pens.some(p => p.part.id === e.part.roam?.pen)) : each;
  };
  const selected = () => all().filter(e => isPicked(e.part));
  const caught = () => (press?.on
    ? all().filter(e => inLasso(press.line, spotOf(e.node), Math.max(T.margin, s.aim.sizeOf(e.node) * T.touch))).map(e => e.part) : []);
  // None of these things, nor what stands just where they stand, is a hindrance to them: they go together.
  const over = nodes => {
    const feet = nodes.map(n => s.landing.of(n, spotOf(n)));
    return (x, z, solid) => nodes.includes(solid.node) || feet.some(f => onSquares(f, x, z));
  };
  const release = () => { [held, picked] = [null, []]; s.blockers.overlook(null); crops()?.along([]); };
  const isCrop = e => e.node.kind === 'crop';
  // All in the air, the held one first, and where each goes with that one at spot.
  const flying = spot => [{ node: held.lead, key: held.key, x: 0, z: 0 }, ...held.rest].map(e => ({ ...e, at: { x: spot.x + e.x, z: spot.z + e.z } }));
  // Lifts all these parts, the one nearest the crosshair held and the rest beside it: true when it did.
  const lift = parts => {
    picked = parts.map(keyOf);
    const near = s.pointer();
    things = s.scannerStick.things();
    const nodes = selected().map(e => e.node).sort((a, b) => far(spotOf(a), near) - far(spotOf(b), near)), [lead] = nodes;
    if (!lead) return release(), false;
    const { x, z } = spotOf(lead), from = { x, z }, free = over(nodes), key = keyOf(part(lead));
    if (nodes.length > 1) s.tray.toggle(lead);
    else s.scannerStick.take(lead);
    if (!s.force.active || nodes.length < 2) return picked = [], s.force.active; // (not in the air: it cannot be lifted now, and shook)
    things = s.scannerStick.things(); // (the loose ones were drawn again)
    const rest = selected().filter(e => keyOf(e.part) !== key);
    held = { lead, from, key, turned: 0, rest: rest.map(e => ({ node: e.node, key: keyOf(e.part), x: spotOf(e.node).x - x, z: spotOf(e.node).z - z })) };
    rest.forEach(e => s.tray.toggle(e.node));
    s.blockers.overlook(free);
    crops()?.along(flying(from).filter(isCrop).map(e => e.node));
    return true;
  };
  return {
    get holding() { return !!held; },
    get line() { return press?.on ? press.line : null; },
    get tip() { return press?.tip ?? null; },
    marked() {
      if (s.force.active) return [];
      const now = caught();
      return all().filter(e => now.includes(e.part)).map(e => e.node);
    },
    look(now) { things = now; },
    // (from the thing the crosshair is on, if any)
    begin(spot = null) {
      const start = spot ?? s.pointer(), { x, z } = !spot && s.aim.selected ? spotOf(s.aim.selected) : start;
      press = { line: [{ x, z }], start: { x: start.x, z: start.z }, tip: start, ms: 0, on: false };
    },
    // It begins once the button is held and he has flown a little: held still, it is only a slow click.
    draw(dtMs, spot = null) {
      if (!press) return;
      const { x, z } = spot ?? s.pointer(), { line } = press;
      press.ms += dtMs;
      press.tip = { x, z };
      if (!press.on && (press.ms < T.holdMs || far(press.start, { x, z }) < T.begins)) return;
      press.on = true;
      if (far(line.at(-1), { x, z }) >= T.step) line.push({ x, z });
    },
    end() {
      const was = !!press?.on, parts = caught();
      press = null;
      if (parts.length) lift(parts);
      return was;
    },
    // Lifts this one thing: true when it did.
    take(node) {
      const mine = part(node);
      if (mine) return lift([mine]);
      s.scannerStick.take(node);
      return s.force.active;
    },
    // The spot nearest to this one where every planted square among them stands on a square.
    snap(spot) {
      const crop = held && flying(spot).find(isCrop), to = crop && crops().middle(crop.at);
      return to ? { x: spot.x + to.x - crop.at.x, z: spot.z + to.z - crop.at.z } : spot;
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
      const strict = (l, { node, at }) => {
        const home = l.into && node.kind === 'chicken' && s.pens?.at(at); // (a chicken may go into a pen)
        const ok = l.ok && (!l.into || !!home) && far(l.at, at) < 2 && far(s.keepOnBoard?.(at, at) ?? at, at) < 1;
        return ok || !l.ok ? l : { ...l, ok, cells: l.cells.map(c => ({ ...c, bad: true })) };
      };
      return flying(spot).map((e, i) => strict(i ? s.landing.of(e.node, e.at) : land, e));
    },
    // Sets them all down where they float; when one of them did not go, they all go back where they stood.
    setDown(spot) {
      const { from, turned } = held, all = flying(spot), planted = all.filter(isCrop);
      if (far(spot, from) < 2 && !turned) return s.force.cancel(), release(), true;
      s.blockers.overlook(() => true); // (each was just found free to stand there: now none hinders another)
      const undo = planted.length ? crops().shift(planted) : null; // (all at once: one may go where another was)
      s.tray.gone = undo && { nodes: planted.map(e => e.node), undo };
      const down = s.force.setDown();
      s.tray.gone = null;
      if (!down) return undo?.(), false;
      things = s.scannerStick.things();
      const there = new Map(selected().map(e => { e.node.computeWorldMatrix?.(true); return [keyOf(e.part), e]; }));
      const went = all.every(({ key, node, at }) => {
        const e = there.get(key), pen = node.kind === 'chicken' && s.pens?.at(at);
        return !!e && (pen ? e.part.roam?.pen === pen.id : far(spotOf(e.node), at) < T.slack);
      });
      if (!went) { s.history?.undo(); s.player.explorer?.shakeHead?.(); }
      release();
      return went;
    },
    drop() { press = null; }, // (the lasso is let go with nothing caught)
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
