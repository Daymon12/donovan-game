// The shadow fence (S711): pointing the fence tool shows a see-through fence the whole time. On the edge where the next fence will be
// laid it is blue and stands just as that one will; with no log to pay for it, or no edge between two layers in reach, it is red and
// nothing is laid: then it stands a little ahead of him, across the way he points, and turns with him. A finger that slides drags it over
// the land 1:1, as far as he likes, as the Force does a thing (never off the land's edge); at the screen's edge it glides on that way.
// Only something to see: never solid, picked or saved. createFenceShadow(scene, s) gives { show(target, aim, unseen), hide(), dispose(), spot (where
// it was dragged to, or null), glide(finger, dtMs, aim, find, along), rest() }: target: the edge { x, z, turn }, or null; aim: where he
// points; finger: createGunStick's (controls/stick.js), or null; find(): the edge it starts on, if not shown yet; along(spot, way): told as it moves, every
// part of a square, with the way it goes ({ x, z }, 1 long); rest(): that way is found afresh from here. show gives where it stands (unseen: it
// is not drawn, on a fence he has just laid).
import { glow, modelRoot } from '../paint.js';
import { canBuild } from '../../core/storage.js';
import { slideOnGround, viewOf } from '../controls/ground-drag.js';
import { edgePush } from '../controls/scanner-stick.js';
import { cameraAxes } from '../controls/stick.js';
import { makeFence } from './fences.js';
import { TUNING } from './tuning.js';

const T = TUNING.fenceShadow;
export const FENCE_LOOK = Object.freeze({ can: '#65e8ff', cannot: '#ff3b3b' });

export function createFenceShadow(scene, s) {
  const root = modelRoot('fence-shadow', scene);
  let model = null, parts = [], len = 0;
  // (dragged: where it is, where the finger has it, which may be off the land, where the finger was last, and where it last told its way)
  let spot = null, want = null, last = null, trail = null, stood = null; // (stood: where it was last shown)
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
  const heightAt = at => (s.ground?.heightAt ?? s.heightAt)?.(at.x, at.z) ?? s.player.position.y;
  // A finger at the screen's edge cannot slide on: it pushes that way over the ground instead, as the Force's does.
  const atEdge = (at, view) => {
    const p = edgePush(at.x, at.y, view);
    if (!p) return null;
    const { forward, right } = cameraAxes(scene.activeCamera), n = Math.min(1, Math.hypot(p.x, p.y)) / Math.hypot(p.x, p.y);
    return { x: (right.x * p.x - forward.x * p.y) * n, z: (right.z * p.x - forward.z * p.y) * n };
  };
  // It goes to where the finger has it, a part of a square at a time, so a fast finger misses nothing on its way; each way by itself, so
  // along the land's edge it slides.
  const follow = along => {
    const S = s.ground.size, dx = want.x - spot.x, dz = want.z - spot.z, n = Math.min(400, Math.ceil(Math.hypot(dx, dz) / (S / 5)));
    for (let k = 0; k < n; k++) {
      for (const [way, step] of [['x', dx / n], ['z', dz / n]]) {
        const to = { ...spot, [way]: spot[way] + step };
        if (may(to)) spot = to;
      }
      const x = spot.x - trail.x, z = spot.z - trail.z, d = Math.hypot(x, z);
      if (d < S / 6) continue;
      trail = spot;
      along(spot, { x: x / d, z: z / d });
    }
  };
  return {
    get spot() { return spot; },
    glide(finger, dtMs, aim, find, along) {
      if (!finger || !s.ground) return;
      if (!spot) {
        const { x, z } = stood ?? find() ?? ahead(aim);
        spot = want = trail = { x, z };
        last = finger.from;
      }
      const view = finger.at && viewOf(scene);
      if (view) {
        const to = slideOnGround(view, { ...want, y: heightAt(spot) }, finger.at.x - last.x, finger.at.y - last.y);
        if (to) [want, last] = [to, finger.at]; // (over the horizon: it waits for the finger to come back)
      }
      const push = finger.at ? view && atEdge(finger.at, view) : finger.push;
      if (push) want = { x: spot.x + push.x * T.push * dtMs, z: spot.z + push.z * T.push * dtMs };
      follow(along);
    },
    rest() { trail = spot; },
    show(target, aim, unseen = false) {
      build(s.ground?.size ?? TUNING.fence.w);
      const at = target ?? ahead(aim), look = glow(scene, target && canBuild(s.station, 'fence') ? FENCE_LOOK.can : FENCE_LOOK.cannot);
      for (const mesh of parts) mesh.material = look;
      root.position.set(at.x, heightAt(at), at.z);
      root.rotation.y = at.turn;
      root.setEnabled(!unseen);
      stood = at;
      return at;
    },
    hide() {
      spot = stood = null;
      root.setEnabled(false);
    },
    dispose() {
      model?.dispose();
      root.dispose();
    },
  };
}
