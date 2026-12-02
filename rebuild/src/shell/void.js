// The yard: the place the rebuild opens into until the space station exists (R6). It is where the kit is seen working
// on the iPad: the player in their skin, their ship, a hen and a crate on a floor, the follow camera, and the controls every
// place will use: tap the floor to walk there, tap the ship to walk over and climb in (tap it again to climb out), tap
// the hen to pick it up (tap again to put it down), press and hold the player for the jetpack.
import { makePerson } from '../kit/person.js';
import { stockLists } from '../core/lists.js';
import { makeHen } from '../kit/hen.js';
import { makeCrate } from '../kit/crate.js';
import { buildShip } from '../kit/ship/model.js';
import { starterShip } from '../kit/ship/parts.js';
import { createWalker } from '../kit/walker.js';
import { makeFollowCamera } from '../kit/camera.js';
import { attachGestures } from '../kit/controls/gestures.js';
import { createActions, scenePicker } from '../kit/controls/actions.js';

const FLOOR = 1600;

function buildYard(scene) {
  const sky = new BABYLON.HemisphericLight('sky', new BABYLON.Vector3(0.2, 1, 0.3), scene);
  sky.intensity = 0.95;
  const floor = BABYLON.MeshBuilder.CreateGround('floor', { width: FLOOR, height: FLOOR }, scene);
  const mat = new BABYLON.StandardMaterial('floor', scene);
  mat.diffuseColor = BABYLON.Color3.FromHexString('#2a2f5a');
  floor.material = mat;
  const ship = buildShip(scene, starterShip(), { cell: 40 });
  ship.position.set(260, 30, 120);
  const hen = makeHen(scene, { color: 1 });
  hen.position.set(-220, 0, 60);
  const crate = makeCrate(scene);
  crate.position.set(-120, 0, -200);
  const player = makePerson(scene, { jacket: stockLists().get('skins', 'classic').jacket });
  return { ship, hen, crate, player };
}

// The yard's action map: the same gestures any place will give these kinds of thing.
function yardActions(scene, yard, walker) {
  const actions = createActions(scenePicker(scene), { nearby: () => [yard.hen, yard.crate, yard.ship].filter(n => !n.parent) });
  const { player, ship } = yard;
  let carrying = null, aboard = false;
  const climb = into => { aboard = into; player.setEnabled(!into); };
  actions.on('ground', { tap: ({ point }) => !aboard && walker.goTo(point) });
  actions.on('ship', { tap: () => (aboard ? climb(false) : walker.goTo(ship.position, () => climb(true))) });
  actions.on('chicken', {
    tap: ({ node }) => {
      if (carrying) { carrying.parent = null; carrying.position.set(player.position.x + 30, 0, player.position.z); carrying = null; return; }
      walker.goTo(node.position, () => { carrying = node; node.parent = player; node.position.set(0, 64, 0); });
    },
  });
  actions.on('person', { hold: () => walker.jetpack(true), holdEnd: () => walker.jetpack(false) });
  return actions;
}

export default {
  make() {
    let walker = null, follow = null;
    return {
      enter({ scene, canvas, cleanup }) {
        const yard = buildYard(scene);
        walker = createWalker(yard.player);
        follow = makeFollowCamera(scene, yard.player);
        const actions = yardActions(scene, yard, walker);
        if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, g => actions.handle(g)));
      },
      update(dtMs) {
        walker?.update(dtMs);
        follow?.update(dtMs);
      },
      exit() {
        walker = null;
        follow = null;
      },
    };
  },
};
