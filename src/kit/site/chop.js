// Chopping trees on a landing site (S222): a place with trees gives its site trees: { at(point): the standing tree there or null,
// fell(tree) }. Tap a tree and he walks up to it and chops it down, with empty hands (full ones: he shakes): after a moment the
// tree falls, its 2 logs lie on the ground between it and him, and its square is grass. He can do it from the start, with no tool
// (S616). The planet keeps it (core/storage.js). Logs are loose pieces he carries one at a time (a tap picks one up) or moves with
// the Force. A place with rocks works the same (S242): he breaks a rock and 2 rocks lie there.
import { chopTree } from '../../core/storage.js';
import { breakRock } from '../../core/ground.js';
import { TUNING } from './tuning.js';
import { ridden } from './ridden.js';

const C = TUNING.chop;

// trees and rocks: { at(point), fell(thing) } each, or null.
export function addChopping({ scene, s, game, walker, on, trees, rocks = null }) {
  let working = null;
  const busy = () => s.jeepKit.driving || !!ridden(s) || s.aboard;
  const JOBS = [
    { kind: 'tree', place: trees, done: chopTree },
    { kind: 'rock', place: rocks, done: breakRock },
  ];
  for (const job of JOBS) if (job.place) on(job.kind, { tap: ({ point }) => begin(job, point && job.place.at(point)) });
  function begin(job, thing) {
    if (!thing || busy()) return;
    if (game.save.hands) return s.feel.shake(s.player); // (his hands are full)
    const p = s.player.position, d = Math.hypot(p.x - thing.x, p.z - thing.z) || 1;
    const way = { x: (p.x - thing.x) / d, z: (p.z - thing.z) / d };
    const stand = { x: thing.x + way.x * C.reach, z: thing.z + way.z * C.reach };
    walker.goTo(stand, () => start(job, thing, way));
  }
  // He faces it and works for C.ms (the owner's animation forms what he cuts with from the device on his arm, S616).
  function start(job, thing, way) {
    s.player.rotation.y = Math.atan2(-way.x, -way.z);
    working = { job, thing, way, ms: C.ms };
  }
  const stop = () => {
    working = null;
  };
  // Done: what it leaves (2 logs or 2 rocks) lies between it and him.
  function finish({ job, thing, way }) {
    const mid = { x: thing.x + way.x * C.reach * 0.5, z: thing.z + way.z * C.reach * 0.5 }, side = C.logGap / 2;
    const spots = [1, -1].map(k => ({ x: mid.x - way.z * side * k, z: mid.z + way.x * side * k }));
    if (!job.done(game.save, s.station, thing.key, spots)) return;
    job.place.fell(thing);
    s.cargo.refresh();
    game.sound?.drum?.(true, 0.3);
    game.keep();
  }
  return {
    // What he is working on now ('tree' or 'rock'), or null: what an animation shows.
    get working() { return working?.job.kind ?? null; },
    update(dtMs) {
      if (!working) return;
      working.ms -= dtMs;
      if (working.ms <= 0) {
        finish(working);
        stop();
      }
    },
  };
}
