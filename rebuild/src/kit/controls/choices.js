// The choices next to what the force holds (S117): while it holds something, an emblem for each thing you can do with it
// floats just below that thing, following it on screen: a rotate emblem when it can be turned (a building, a ship part), an X to
// delete it when it can be deleted (cargo, never a chicken) and a check mark to set a building or the ship down where it
// floats. This is the owner-approved place for buttons beside Launch. An emblem is only its icon, never words (pillar P1).
import { button } from '../../core/ui.js';

export const ICONS = Object.freeze({ rotate: '🔄', delete: '✖️', confirm: '✔️' });
const SPACE = 50; // (pixels between two emblems)
const BELOW = 24; // (how far in front of what is held, past its near edge, the emblems sit on the floor, in world units)

// ui: the overlay the buttons go in; canvas: the 3D view (for its size on screen); target: the node they float by unless show()
// is given the held thing.
export function createChoices({ ui, scene, canvas, target }) {
  let shown = [], anchor = target, reach = 0;
  // Where the held thing is on screen, in the overlay's pixels, or null when there is no camera to ask (tests).
  const headOnScreen = () => {
    const engine = scene.getEngine?.(), camera = scene.activeCamera;
    if (!engine || !camera || !BABYLON.Vector3.Project) return null;
    const w = engine.getRenderWidth(), h = engine.getRenderHeight();
    // On the floor just below the held thing as you look at it (toward the camera, -z), past its near edge.
    const at = new BABYLON.Vector3(anchor.position.x, 2, anchor.position.z - reach - BELOW);
    const v = BABYLON.Vector3.Project(at, BABYLON.Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(w, h));
    return { x: v.x * (canvas.clientWidth / w), y: v.y * (canvas.clientHeight / h) };
  };
  const place = () => {
    const head = headOnScreen();
    if (!head) return;
    shown.forEach((node, i) => {
      node.style.left = `${head.x + (i - (shown.length - 1) / 2) * SPACE}px`;
      node.style.top = `${head.y}px`;
    });
  };
  return {
    // list: [{ id: 'rotate' | 'delete', press }].
    show(list, node = target, edge = 0) {
      this.hide();
      anchor = node;
      reach = edge;
      shown = list.map(({ id, press }) => {
        // A press counts the moment the finger lands (the emblem follows the thing on screen, and a click is lost when it moves
        // between the finger going down and coming up); the click that follows that is the same press, not another.
        let counted = false;
        const node = button(ICONS[id], () => (counted ? (counted = false) : press()), { class: `choice ${id}` });
        node.addEventListener('pointerdown', e => {
          e.stopPropagation?.();
          counted = true;
          press();
        });
        ui.append(node);
        return node;
      });
      place();
    },
    hide() {
      shown.forEach(node => node.remove());
      shown = [];
    },
    update: place,
    get ids() {
      return shown.map(node => node.className.split(' ').pop());
    },
  };
}
