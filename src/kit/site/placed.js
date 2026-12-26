// Buildings placed on a landing site's land (chicken planet's barn, pen, school and military, S309-S325): each is kept in the place's
// save (core/storage.js placedOf: { kind, x, z, turn, ... }), drawn from its model (kit/farm-buildings.js), solid on its footprint (a
// pen only on its fence, with a gap at its gate), and is a building (core/groups.js): the Force lifts it, the rotate emblem turns it
// and it is set down on clear dirt (lift.js asks lift, place, settle, like a storage's). A place gives the kinds it has: { [kind]:
// { seeds: true for one that opens onto seed bags (building-taps.js, S312) } }. createPlaced(scene, s, game, kinds) gives its parts;
// nothing when the place has none (the big ship).
import { makeFarmBuilding, SHAPES } from '../farm-buildings.js';
import { placedOf, movePlaced } from '../../core/storage.js';
import { footCells } from './ground.js';
import { TUNING } from './tuning.js';

const P = TUNING.placed;
// x, z in the frame of a building standing at `at` (its middle at 0, 0, its front towards -z).
export function inFrame(at, x, z) {
  const c = Math.cos(at.turn ?? 0), t = Math.sin(at.turn ?? 0), dx = x - at.x, dz = z - at.z;
  return { x: dx * c - dz * t, z: dx * t + dz * c };
}
// A point in a building's own frame, out on the land.
export function outOfFrame(at, x, z) {
  const c = Math.cos(at.turn ?? 0), t = Math.sin(at.turn ?? 0);
  return { x: at.x + x * c + z * t, z: at.z - x * t + z * c };
}

// Whether a point in a building's own frame is solid: inside its walls, or on a pen's fence away from the gate's gap.
function solidAt(kind, p) {
  const S = SHAPES[kind], t = P.fence;
  if (Math.abs(p.x) > S.w / 2 + t || Math.abs(p.z) > S.d / 2 + t) return false;
  if (kind !== 'pen') return true;
  const onSide = Math.abs(Math.abs(p.x) - S.w / 2) <= t, onBack = Math.abs(p.z - S.d / 2) <= t, onFront = Math.abs(p.z + S.d / 2) <= t;
  return onSide || onBack || (onFront && Math.abs(p.x) > S.gate / 2) || inCoop(p);
}
const inCoop = p => {
  const C = SHAPES.pen.coop;
  return Math.abs(p.x - C.x) <= C.w / 2 && Math.abs(p.z - C.z) <= C.d / 2;
};

export function createPlaced(scene, s, game, kinds = {}) {
  const { save, station } = s, mine = () => placedOf(station).filter(b => kinds[b.kind]);
  let shown = [], lifted = null;
  const listeners = [], taps = {};
  for (const pens of [false, true]) { // (walls are tall; a pen's fence is low, so he jets over it)
    s.blockers.add({ h: pens ? P.fenceH : P.h,
      contains: (x, z) => mine().some(b => b !== lifted && (b.kind === 'pen') === pens && solidAt(b.kind, inFrame(b, x, z))) });
  }
  const refresh = () => {
    shown.forEach(n => n.dispose());
    shown = mine().map(entry => {
      const node = makeFarmBuilding(entry.kind, scene);
      node.parent = s.root ?? null;
      node.position.set(entry.x, 0, entry.z);
      node.rotation.y = entry.turn ?? 0;
      Object.assign(node, { entry, wide: SHAPES[entry.kind] });
      return node;
    });
    listeners.forEach(f => f(shown));
  };
  const api = {
    kinds: Object.keys(kinds),
    has: kind => !!kinds[kind],
    refresh,
    nodes: () => shown,
    // Called with the nodes each time they are drawn again (a place's own parts hang off them: a pen's chickens).
    onRefresh: f => listeners.push(f),
    // A tap on a placed building on the land: what the place says it does (onTap(kind, f): a pen takes a chicken).
    onTap: (kind, f) => { taps[kind] = f; },
    tap: target => taps[target.node.entry?.kind]?.(target) ?? false,
    // Whether a building of this kind gives what (the barn: seeds).
    gives: (kind, what) => !!kinds[kind]?.[what],
    model: (kind, opts) => makeFarmBuilding(kind, scene, opts),
    shape: kind => SHAPES[kind],
    // The Force takes building node up (S265): what the force needs.
    lift(node) {
      lifted = node.entry;
      return { node, from: { x: node.position.x, z: node.position.z }, scale: node.scaling.x, reach: SHAPES[node.entry.kind].d / 2 };
    },
    // The squares it would take with its middle at `at`, turned by turn (a quarter turn swaps its sides).
    foot(kind, at, turn = 0) {
      const S = SHAPES[kind], across = Math.abs(Math.sin(turn)) > 0.5;
      return footCells(s, at, across ? S.d : S.w, across ? S.w : S.d);
    },
    // Would it stand there (every square of it clear)?
    fits: (node, at, turn) => !api.foot(node.entry.kind, at, turn).some(c => c.bad),
    // Sets the lifted building down with its middle at pt, turned as it is, on clear dirt inside the land: true when it did.
    place(node, pt, turn) {
      const at = { x: Math.round(pt.x), z: Math.round(pt.z), turn }, i = placedOf(station).indexOf(node.entry);
      if (!api.fits(node, at, turn) || !movePlaced(save, station, i, at)) return false;
      lifted = null;
      node.position.set(at.x, 0, at.z);
      node.rotation.y = turn;
      game.keep();
      return true;
    },
    // What f gives while entry is not solid, as if it were not there; and entry stood somewhere else at once, turned as it is.
    without(entry, f) {
      const was = lifted;
      lifted = entry;
      const found = f();
      lifted = was;
      return found;
    },
    holds: entry => lifted === entry,
    stand(entry, at) {
      Object.assign(entry, { x: at.x, z: at.z });
      shown.find(n => n.entry === entry)?.position.set(at.x, 0, at.z);
    },
    // Back where it stood, turned as it was.
    settle(node) {
      lifted = null;
      node.position.set(node.entry.x, 0, node.entry.z);
      node.rotation.y = node.entry.turn ?? 0;
      return true;
    },
  };
  refresh();
  return api;
}
