// Chopping trees on a landing site (S222): a place with trees gives its site trees: { at(point): the standing tree there or null,
// fell(tree) }. Tap a tree and he walks up to it and chops it down with his axe, when he has it in his hands or backpack (S237;
// without it he shakes): the axe comes into his hand and he swings it (S241), and after a moment the tree falls, its 2 logs lie on
// the ground between it and him, and its square is grass. The planet keeps it (core/storage.js). Logs are loose pieces he carries one
// at a time (a tap picks one up) or moves with the Force. A place with rocks works the same with the pickaxe (S242): he breaks a rock
// and 2 rocks lie there.
import { chopTree } from '../../core/storage.js';
import { breakRock } from '../../core/ground.js';
import { hasTool } from '../../core/tools.js';
import { makeTool, useTool } from '../tools.js';
import { TUNING } from './tuning.js';
import { ridden } from './ridden.js';

const C = TUNING.chop;

// trees and rocks: { at(point), fell(thing) } each, or null.
export function addChopping({ scene, s, game, walker, on, trees, rocks = null }) {
  let working = null;
  const busy = () => s.jeepKit.driving || !!ridden(s) || s.aboard;
  const JOBS = [
    { kind: 'tree', place: trees, tool: 'axe', done: chopTree },
    { kind: 'rock', place: rocks, tool: 'pickaxe', done: breakRock },
  ];
  for (const job of JOBS) if (job.place) on(job.kind, { tap: ({ point }) => begin(job, point && job.place.at(point)) });
  function begin(job, thing) {
    if (!thing || busy()) return;
    const held = game.save.hands; // (without the tool, or his hands full of something else: he shakes)
    if (!hasTool(game.save, job.tool) || (held && held.item !== job.tool)) return s.feel.shake(s.player);
    const p = s.player.position, d = Math.hypot(p.x - thing.x, p.z - thing.z) || 1;
    const way = { x: (p.x - thing.x) / d, z: (p.z - thing.z) / d };
    const stand = { x: thing.x + way.x * C.reach, z: thing.z + way.z * C.reach };
    walker.goTo(stand, () => start(job, thing, way));
  }
  // The tool in his right hand while he works (the one he carries is drawn in front of him already).
  function start(job, thing, way) {
    s.player.rotation.y = Math.atan2(-way.x, -way.z);
    const tool = game.save.hands ? null : makeTool(scene, job.tool);
    if (tool) Object.assign(tool, { parent: s.player.arms[1] }).position.set(0, -15, 0);
    if (tool) tool.rotation.x = Math.PI / 2;
    working = { job, thing, way, ms: C.ms, tool, t: 0 };
  }
  const stop = () => {
    working.tool?.dispose();
    s.player.using = null;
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
    get chopping() { return !!working; },
    get working() { return !!working; },
    update(dtMs) {
      if (!working) return;
      working.ms -= dtMs;
      working.t += dtMs;
      s.player.using = useTool(working.t);
      s.player.arms[1].rotation.x = s.player.using;
      if (working.ms <= 0) {
        finish(working);
        stop();
      }
    },
  };
}
