// Up in build mode (the zoom button) his crosshair picks by itself: it goes to the closest thing he can move, the way he flies counting
// for more, and a click of the main button lifts that thing. What he holds floats over the crosshair as he flies, and another click sets
// it down there, or nothing happens where it cannot go (landing.js). createLoftAim(s) gives { selected (the thing it is on, or null), spot (where
// what he holds would go, or null), landing (landing.js, there), sizeOf(node), stick (the main button), tap(gesture, thing), setDown(),
// update(dtMs) }. pickNearest is the choice itself.
import { membersOf } from '../../core/groups.js';
import { trailerOf } from '../../core/trailer.js';
import { toolOf } from '../controls/areas.js';
import { TUNING } from './tuning.js';

const T = TUNING.loft.pick, NOWHERE = Object.freeze({ x: 0, z: 0 });
const spotOf = node => node.getAbsolutePosition?.() ?? node.position;

// The closest of things to from ({ x, z }): one the way he goes (way: { x, z }, up to 1 long at full speed) counts as closer, one behind him as
// farther. now: what he has, kept until another is clearly better. size(thing): how far its edge is from its middle
// (inside that, how near the middle still counts a little: over a jeep beside a barn it is the jeep).
export function pickNearest(things, { from, way = NOWHERE, now = null, reach, spot = spotOf, size = () => 0 }) {
  let best = null, least = Infinity;
  for (const thing of things) {
    const p = spot(thing), x = p.x - from.x, z = p.z - from.z, d = Math.hypot(x, z), off = Math.max(0, d - size(thing));
    const score = (off + (d - off) * T.inside) * (1 - (d ? T.ahead * (x * way.x + z * way.z) / d : 0)) * (thing === now ? T.keep : 1);
    if (score <= reach && score < least) [best, least] = [thing, score];
  }
  return best;
}

export function createLoftAim(s) {
  const { player } = s, sizes = new WeakMap(), hidden = new WeakMap(); // (hidden: what he cannot see from here, and how long that holds)
  let things = [], looked = Infinity, selected = null, since = Infinity, clock = 0;
  let way = { ...NOWHERE }, last = null, over = null, offset = null, spot = null, land = null, landed = null;
  const up = () => !!s.walker.lofty, holding = () => !!s.force?.active;
  const scanning = () => holding() || toolOf(s.save) === 'scanner';
  const sizeOf = node => {
    if (!sizes.has(node)) {
      const box = node.getHierarchyBoundingVectors?.();
      sizes.set(node, box ? Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 : 0);
    }
    return sizes.get(node);
  };
  const empty = node => (node.kind === 'slot' ? !s.save.ship.slots[node.slot]
    : node.kind === 'trailer-box' ? !trailerOf(s.save, s.station)?.slots[node.boxIndex] : node.kind === 'crate-item' && !node.occupied);
  const there = node => !node.isDisposed?.() && !node.disposed && node.isEnabled?.() !== false && !node.away;
  const pickable = node => there(node) && !membersOf('enemy').includes(node.kind) && !empty(node);
  // Where the pointer is on its way to, as he flies or turns: the way he goes, up to 1 long.
  const heading = dtMs => {
    const a = s.pointerAhead(), p = player.position, at = { x: p.x + a.x, z: p.z + a.z }, k = Math.min(1, dtMs / T.easeMs);
    const x = last ? (at.x - last.x) / dtMs / T.speed : 0, z = last ? (at.z - last.z) / dtMs / T.speed : 0, d = Math.max(1, Math.hypot(x, z));
    way = { x: way.x + (x / d - way.x) * k, z: way.z + (z / d - way.z) * k };
    last = at;
  };
  const choose = (from, dtMs) => {
    if ((looked += dtMs) >= T.lookMs) [things, looked] = [s.scannerStick.things().filter(pickable), 0];
    since += dtMs;
    if (selected && !pickable(selected)) selected = null;
    const { x, z } = player.position, moving = Math.hypot(way.x, way.z) > T.still;
    const reach = Math.max(TUNING.loft.reach, T.share * Math.hypot(from.x - x, from.z - z));
    // (hovering, he keeps the one he has, as long as it is not far off)
    if (selected && (since < T.stayMs || (!moving && pickNearest([selected], { from, reach: reach * T.leash, size: sizeOf })))) return;
    for (let tries = 0; tries < 4; tries++) { // (one he cannot see, under a roof, is passed over for a while)
      const seen = things.filter(n => there(n) && !(hidden.get(n) > clock));
      const next = pickNearest(seen, { from, way: moving ? way : NOWHERE, now: selected, reach, size: sizeOf });
      if (next !== selected && next && s.scannerStick.visible?.(next) === false) { hidden.set(next, clock + T.hideMs); continue; }
      if (next !== selected) [selected, since] = [next, 0];
      return;
    }
  };
  // What he holds stays over where it stood, and comes to the middle of the view as he flies.
  const carry = from => {
    const node = player.forceTarget.position;
    if (!offset) offset = { x: node.x - from.x, z: node.z - from.z };
    else {
      const off = Math.hypot(offset.x, offset.z), k = off ? Math.max(0, 1 - Math.hypot(from.x - over.x, from.z - over.z) * T.centre / off) : 0;
      offset = { x: offset.x * k, z: offset.z * k };
    }
    over = { x: from.x, z: from.z };
    const to = { x: from.x + offset.x, z: from.z + offset.z };
    spot = s.keepOnBoard?.(node, to) ?? to;
  };
  // (asked again only when it moved or turned, and now and then: what is round it may have moved)
  const landing = (fresh = false) => {
    const key = `${Math.round(spot.x * 2)},${Math.round(spot.z * 2)},${player.forceTarget.rotation?.y}`;
    if (fresh || key !== landed?.key || clock - landed.at > T.lookMs) [land, landed] = [s.landing(spot), { key, at: clock }];
    return land;
  };
  const drop = () => { [offset, over, spot, land, landed] = [null, null, null, null, null]; };
  const setDown = () => {
    if (!up()) return s.force.setDown();
    if (!spot) carry(s.pointer());
    if (!landing(true).ok) return s.feel.shake(player.forceTarget), false;
    if (!s.force.setDown()) return false;
    looked = Infinity;
    drop();
    return true;
  };
  const press = () => {
    if (holding()) return setDown();
    if (selected && there(selected) && s.scannerStick.take(selected)) return holding();
    player.explorer?.shakeHead?.();
    return false;
  };
  let pressed = false;
  return {
    get selected() { return selected; },
    get spot() { return spot; },
    get landing() { return land; },
    sizeOf, setDown,
    // A tap on the screen while he holds a thing: on it, it is set down; anywhere else nothing happens. True when the tap was his.
    tap({ type }, thing) {
      if (!up() || !holding() || (type !== 'tap' && type !== 'doubleTap')) return false;
      if (thing && thing === player.forceTarget) setDown();
      return true;
    },
    // The main button up there: a click does it once, however long it is held. idle: there is nothing to pick up.
    stick: {
      ready: () => scanning() && (holding() || !!selected),
      get idle() { return !holding() && !selected; },
      down() { pressed = true; press(); },
      move: () => ({ x: 0, y: 0 }),
      up() { pressed = false; },
      tap() { if (holding()) s.force.rotate(1); },
      get active() { return pressed; },
    },
    update(dtMs) {
      clock += dtMs;
      player.noLaser = up();
      if (!up()) { [selected, last, looked] = [null, null, Infinity]; return void drop(); }
      const from = s.pointer();
      heading(dtMs);
      if (holding()) {
        selected = null;
        carry(from);
        return void landing();
      }
      drop();
      if (scanning()) choose(from, dtMs); else selected = null;
    },
  };
}
