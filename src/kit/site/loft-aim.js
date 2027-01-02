// Up in build mode (the zoom button) his crosshair picks by itself: it goes onto a thing he can move when it comes close to it, the way he
// flies counting for more, and a click of the main button lifts that thing at once (squad.js). What he holds floats over the crosshair as
// he flies, and another click sets it down there, or nothing happens where it cannot go (landing.js). With the button held all the
// crosshair runs into is selected, and so is what a finger runs over: let go, it is all lifted. createLoftAim(s) gives { selected (the
// thing it is on, or null), spot (where what he holds would go, or null), landing (landing.js, there), landings (that, for each of
// several), sizeOf(node), stick (the main button), tap(gesture, thing), finger(gesture, thing()), setDown(), turn() (the rotate button),
// update(dtMs) }. pickNearest is the choice itself.
import { membersOf } from '../../core/groups.js';
import { trailerOf } from '../../core/trailer.js';
import { toolOf } from '../controls/areas.js';
import { TUNING } from './tuning.js';

const T = TUNING.loft.pick, NOWHERE = Object.freeze({ x: 0, z: 0 });
const spotOf = node => node.getAbsolutePosition?.() ?? node.position;

// The closest of things to from ({ x, z }): one the way he goes (way: { x, z }, up to 1 long at full speed) counts as closer, one behind him as
// farther. reach: how far from its edge it may be at most, whichever way. now: what he has, kept a little farther out,
// and until another is clearly better. size(thing): how far its edge is from its middle
// (inside that, how near the middle still counts a little: over a jeep beside a barn it is the jeep).
export function pickNearest(things, { from, way = NOWHERE, now = null, reach, spot = spotOf, size = () => 0 }) {
  let best = null, least = Infinity;
  for (const thing of things) {
    const p = spot(thing), x = p.x - from.x, z = p.z - from.z, d = Math.hypot(x, z), off = Math.max(0, d - size(thing));
    if (off > reach * (thing === now ? T.leash : 1)) continue;
    const score = (off + (d - off) * T.inside) * (1 - (d ? T.ahead * (x * way.x + z * way.z) / d : 0)) * (thing === now ? T.keep : 1);
    if (score < least) [best, least] = [thing, score];
  }
  return best;
}

export function createLoftAim(s) {
  const { player } = s, sizes = new WeakMap(), hidden = new WeakMap(); // (hidden: what he cannot see from here, and how long that holds)
  let things = [], looked = Infinity, selected = null, since = Infinity, clock = 0;
  let lands = []; // (land for each thing in the air, the held one first)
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
    if ((looked += dtMs) >= T.lookMs) {
      [things, looked] = [s.scannerStick.things().filter(pickable), 0];
      s.squad.look(things);
    }
    since += dtMs;
    if (selected && !pickable(selected)) selected = null;
    const moving = Math.hypot(way.x, way.z) > T.still, { reach } = TUNING.loft;
    // (hovering, he keeps the one he has, as long as it is not far off)
    if (selected && (since < T.stayMs || (!moving && pickNearest([selected], { from, now: selected, reach, size: sizeOf })))) return;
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
    spot = s.squad.snap(s.keepOnBoard?.(node, to) ?? to);
  };
  // (asked again only when it moved or turned, and now and then: what is round it may have moved)
  const landing = (fresh = false) => {
    const key = `${Math.round(spot.x * 2)},${Math.round(spot.z * 2)},${player.forceTarget.rotation?.y}`;
    if (fresh || key !== landed?.key || clock - landed.at > T.lookMs) {
      lands = s.squad.lands(spot, s.landing(spot));
      [land, landed] = [lands[0], { key, at: clock }];
    }
    return lands;
  };
  const drop = () => { [offset, over, spot, land, landed] = [null, null, null, null, null]; lands = []; };
  const setDown = () => {
    if (!up()) return s.force.setDown();
    if (!spot) carry(s.pointer());
    if (s.adds?.()) return true; // (a place's own: one more joins what he holds)
    if (!landing(true).every(l => l.ok)) return s.feel.shake(player.forceTarget), false;
    if (!(s.squad.holding ? s.squad.setDown(spot) : s.force.setDown())) return false;
    looked = Infinity;
    drop();
    return true;
  };
  // A click lifts what the crosshair was on at the press; with nothing there he shakes his head.
  const click = () => {
    const thing = aimed && there(aimed) ? aimed : selected;
    if (thing) s.squad.take(thing);
    else player.explorer?.shakeHead?.();
  };
  // What he holds, one thing or many, turned a quarter.
  const turn = () => {
    landed = null;
    if (holding()) s.squad.spin();
  };
  const tap = ({ type }, thing) => {
    if (!up() || !scanning() || (type !== 'tap' && type !== 'doubleTap')) return false;
    if (!holding()) {
      if (!thing || !things.includes(thing)) return false;
      s.squad.take(thing);
      return true;
    }
    if (thing && thing === player.forceTarget) setDown();
    else if (thing) s.adds?.(thing);
    return true;
  };
  let finger = null; // (the finger or mouse drawn over the ground: { x, y, still })
  // It runs over the ground under it, which goes on moving while he flies.
  const trace = () => {
    const at = s.screenSpot(finger.x, finger.y);
    if (at && !finger.still) s.squad.draw(Infinity, at);
  };
  let pressed = false, aimed = null, spent = false; // (aimed: what it was on at the press; spent: the press set something down)
  return {
    get selected() { return selected; },
    get spot() { return spot; },
    get landing() { return land; },
    get landings() { return lands; },
    sizeOf, setDown, turn,
    // A tap on the screen is a click there: it lifts a thing. While he holds one, on it, it is set down; anywhere else nothing happens.
    // True when the tap was his.
    tap,
    // A finger, or the mouse, drawn over the ground selects what it runs over, as the main button does; pressed and let go where it was it
    // is a tap. A second finger lets all go. thing(): what is under it. True when it was his.
    finger({ type, x, y }, thing) {
      if (type === 'release' && finger) { finger = null; s.squad.drop(); }
      if (type === 'dragStart' || type === 'hold') {
        const at = up() && scanning() && !holding() && !pressed ? s.screenSpot(x, y) : null;
        if (!at) return false;
        finger = { x, y, still: true };
        s.squad.begin(at);
        return true;
      }
      if (!finger) return false;
      if (type === 'drag' || type === 'holdMove') {
        finger = { x, y, still: false };
        trace();
        return true;
      }
      if (type !== 'dragEnd' && type !== 'holdEnd') return false;
      finger = null;
      if (!s.squad.end() && type === 'holdEnd') tap({ type: 'tap' }, thing());
      return true;
    },
    // The main button up there: held with nothing in the air while he flies it selects what he runs into, else it is a click. What he
    // holds is set down at the press, once. It is never idle.
    stick: {
      ready: () => scanning() && (holding() || !!selected),
      down() {
        [pressed, spent, aimed] = [true, holding(), selected];
        if (spent) setDown();
        else if (up() && scanning()) s.squad.begin();
      },
      move: () => ({ x: 0, y: 0 }),
      up() {
        const was = pressed && !spent;
        pressed = false;
        if (was && up() && !s.squad.end() && !holding()) click();
      },
      tap: turn,
      get active() { return pressed; },
    },
    update(dtMs) {
      clock += dtMs;
      player.noLaser = up();
      s.squad.update();
      if (!up()) { [selected, last, looked, pressed, finger] = [null, null, Infinity, false, null]; s.squad.drop(); return void drop(); }
      const from = s.pointer();
      heading(dtMs);
      if (holding()) {
        selected = null;
        carry(from);
        return void landing();
      }
      if (spot) looked = Infinity; // (just let go: the loose things were drawn again)
      drop();
      if (!scanning()) { selected = finger = null; return void s.squad.drop(); }
      if (pressed && !spent) s.squad.draw(dtMs);
      if (finger) trace();
      choose(from, dtMs);
      if (s.squad.sweeping) selected = null; // (what he runs into, not what is near)
    },
  };
}
