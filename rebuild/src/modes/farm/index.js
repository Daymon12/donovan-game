// Chicken planet (S211), the first of the old levels moved into the new game, through its door on the station's left wall (S210).
// Its first piece is its land (land.js): the empty dirt yard, the stream, the forest and its rocks. He walks and jets with the same taps
// as the station (a tap walks him there, a press and hold lights the jetpack, a pinch zooms), and Back takes him home. Replaces the
// land of the old src/chickenfarm.js; the rest of the farm comes in later pieces.
import { makePerson } from '../../kit/person.js';
import { createWalker } from '../../kit/walker.js';
import { makeFollowCamera, TUNING as CAMERA } from '../../kit/camera.js';
import { attachGestures } from '../../kit/controls/gestures.js';
import { createActions, scenePicker, addJetpack } from '../../kit/controls/actions.js';
import { landPlan, buildLand, landBlockers } from './land.js';
import { TUNING } from './tuning.js';

const jacketOf = ({ lists, save }) => (lists.has('skins', save.skin) ? lists.get('skins', save.skin) : lists.all('skins')[0]).jacket;

export default {
  make() {
    let s = null;
    return {
      enter({ scene, canvas, game, cleanup }) {
        const plan = landPlan(), land = buildLand(scene, plan), blockers = landBlockers(plan);
        const player = makePerson(scene, { jacket: jacketOf(game) });
        player.position.set(plan.yard.right - 120, 0, plan.yard.front + 90); // (where the old farm's ship pad was)
        const walker = createWalker(player, { blockers });
        const camera = makeFollowCamera(scene, player, { tuning: { ...CAMERA, ...TUNING.camera } });
        const actions = addJetpack(createActions(scenePicker(scene)), walker);
        actions.on('ground', { tap: ({ point }) => walker.goTo(point) });
        actions.pinch(g => camera.zoom(g.scale));
        if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, g => actions.handle(g)));
        s = { plan, land, blockers, player, walker, camera, actions };
      },
      update(dtMs) {
        if (!s) return;
        s.walker.update(dtMs);
        s.land.update(dtMs);
        s.camera.update(dtMs);
      },
      exit() {
        s = null;
      },
      get parts() {
        return s;
      },
    };
  },
};
