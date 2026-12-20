// The shadow fence (S711): pointing the fence tool shows a see-through fence the whole time. On the edge where the next fence will be
// laid it is blue and stands just as that one will; with no log to pay for it, or no edge between two layers in reach, it is red and
// nothing is laid: then it stands a little ahead of him, across the way he points, and turns with him. A push
// glides it over the land, as far as he likes, as the Force moves a thing (never off the land's edge), and it stays there. Only something to see: never
// solid, picked or saved. createFenceShadow(scene, s) gives { show(target, aim), hide(), dispose(), spot (where it was
// glided to, or null), glide(push, dtMs, aim, find) }: target: the edge { x, z, turn }, or null; aim: where he points; push: { x, z }, up to
// 1 long, or null; find(): the edge it starts on. show gives where it stands; glide whether it moves.
import { glow, modelRoot } from '../paint.js';
import { canBuild } from '../../core/storage.js';
import { makeFence } from './fences.js';
import { TUNING } from './tuning.js';

const T = TUNING.fenceShadow;
export const FENCE_LOOK = Object.freeze({ can: '#65e8ff', cannot: '#ff3b3b' });

export function createFenceShadow(scene, s) {
  const root = modelRoot('fence-shadow', scene);
  let model = null, parts = [], len = 0, spot = null;
  root.setEnabled(false);
  // The model, as long as a fence is on this ground (made again when he goes to ground with other squares).
  const build = size => {
    if (size === len) return;
    model?.dispose();
    model = makeFence(scene, { len: size });
    len = size;
    Object.assign(model, { parent: root, kind: null }); // (not a fence to anything that looks for one)
    parts = scene.meshes.filter(mesh => mesh.parent === model);
    for (const mesh of parts) Object.assign(mesh, { isPickable: false, visibility: T.see });
  };
  const ahead = aim => {
    const p = s.player.position, to = spot ?? aim, dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz) || 1;
    return { ...(spot ?? { x: p.x + dx / d * T.ahead, z: p.z + dz / d * T.ahead }), turn: Math.atan2(dx, dz) };
  };
  const land = at => s.ground.colourAt(at) !== null;
  // May it go from spot to there? Over the land; from the ship's floor, near him, till it is over it.
  const may = to => land(to) || (!land(spot) && Math.hypot(to.x - s.player.position.x, to.z - s.player.position.z) < T.off);
  return {
    get spot() { return spot; },
    glide(push, dtMs, aim, find) {
      if (!push || !s.ground) return false;
      const { x, z } = spot ?? find() ?? ahead(aim), step = T.push * dtMs;
      spot = { x, z };
      for (const way of ['x', 'z']) { // (each way by itself: along the land's edge it slides)
        const to = { ...spot, [way]: spot[way] + push[way] * step };
        if (may(to)) spot = to;
      }
      return true;
    },
    show(target, aim) {
      build(s.ground?.size ?? TUNING.fence.w);
      const at = target ?? ahead(aim), look = glow(scene, target && canBuild(s.station, 'fence') ? FENCE_LOOK.can : FENCE_LOOK.cannot);
      for (const mesh of parts) mesh.material = look;
      root.position.set(at.x, (s.ground?.heightAt ?? s.heightAt)?.(at.x, at.z) ?? s.player.position.y, at.z);
      root.rotation.y = at.turn;
      root.setEnabled(true);
      return at;
    },
    hide() {
      spot = null;
      root.setEnabled(false);
    },
    dispose() {
      model?.dispose();
      root.dispose();
    },
  };
}
