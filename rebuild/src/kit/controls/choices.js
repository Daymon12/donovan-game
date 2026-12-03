// The choices beside the player (S117): while the force holds something, an emblem button for each thing you can do with
// it pops up next to him, so he is where the buttons are: a rotate emblem when it can be turned (a building, a ship
// part), an X to delete it when it can be deleted (cargo, never a chicken) and a check mark that lights up when it is in
// a good spot and sets it down there when pressed (S130). This is the owner-approved
// place for buttons beside Launch. They follow the player on screen; a button shows an icon, never words (pillar P1).
import { button } from '../../core/ui.js';

export const ICONS = Object.freeze({ rotate: '🔄', delete: '✖️', confirm: '✔️' });
const SPACE = 92; // (pixels between two emblems)
const ABOVE = 110; // (how high above the player's feet the emblems float, in world units)

// ui: the overlay the buttons go in; canvas: the 3D view (for its size on screen); target: the player node.
export function createChoices({ ui, scene, canvas, target }) {
  let shown = [], list = [];
  // Where the player's head is on screen, in the overlay's pixels, or null when there is no camera to ask (tests).
  const headOnScreen = () => {
    const engine = scene.getEngine?.(), camera = scene.activeCamera;
    if (!engine || !camera || !BABYLON.Vector3.Project) return null;
    const w = engine.getRenderWidth(), h = engine.getRenderHeight();
    const at = new BABYLON.Vector3(target.position.x, target.position.y + ABOVE, target.position.z);
    const v = BABYLON.Vector3.Project(at, BABYLON.Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(w, h));
    return { x: v.x * (canvas.clientWidth / w), y: v.y * (canvas.clientHeight / h) };
  };
  // A check mark is bright when it can be pressed and dim when not.
  const lights = () => shown.forEach((node, i) => {
    if (!list[i].lit) return;
    node.lit = !!list[i].lit();
    node.style.opacity = node.lit ? '1' : '0.35';
    node.style.boxShadow = node.lit ? '0 0 18px 6px #7dffb0' : 'none';
  });
  const place = () => {
    lights();
    const head = headOnScreen();
    if (!head) return;
    shown.forEach((node, i) => {
      node.style.left = `${head.x + (i - (shown.length - 1) / 2) * SPACE}px`;
      node.style.top = `${head.y}px`;
    });
  };
  return {
    // choices: [{ id: 'rotate' | 'delete' | 'confirm', press, lit? }]; lit() says whether a check mark is lit.
    show(choices) {
      this.hide();
      list = choices;
      shown = choices.map(({ id, press }) => {
        const node = button(ICONS[id], press, { class: `choice ${id}` });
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
    get lit() {
      return shown.map(node => !!node.lit);
    },
  };
}
