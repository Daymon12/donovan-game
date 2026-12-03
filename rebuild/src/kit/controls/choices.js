// The choices beside the player (S117): while the force holds something, an emblem button for each thing you can do with
// it pops up next to him, so he is where the buttons are: a rotate emblem when it can be turned (a building, a ship
// part) and an X to delete it when it can be deleted (cargo, never a chicken). This is the owner-approved
// place for buttons beside Launch. They follow the player on screen; a button shows an icon, never words (pillar P1).
import { button } from '../../core/ui.js';

export const ICONS = Object.freeze({ rotate: '🔄', delete: '✖️' });
const SPACE = 92; // (pixels between two emblems)
const ABOVE = 110; // (how high above the player's feet the emblems float, in world units)

// ui: the overlay the buttons go in; canvas: the 3D view (for its size on screen); target: the player node.
export function createChoices({ ui, scene, canvas, target }) {
  let shown = [];
  // Where the player's head is on screen, in the overlay's pixels, or null when there is no camera to ask (tests).
  const headOnScreen = () => {
    const engine = scene.getEngine?.(), camera = scene.activeCamera;
    if (!engine || !camera || !BABYLON.Vector3.Project) return null;
    const w = engine.getRenderWidth(), h = engine.getRenderHeight();
    const at = new BABYLON.Vector3(target.position.x, target.position.y + ABOVE, target.position.z);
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
    show(list) {
      this.hide();
      shown = list.map(({ id, press }) => {
        // A press counts the moment the finger lands (the emblem follows the player on screen, and a click is lost when it
        // moves between the finger going down and coming up); the click that follows it is the same press, not another.
        let last = -Infinity;
        const once = () => {
          if (Date.now() - last < 600) return;
          last = Date.now();
          press();
        };
        const node = button(ICONS[id], once, { class: `choice ${id}` });
        node.addEventListener('pointerdown', e => { e.stopPropagation?.(); once(); });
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
