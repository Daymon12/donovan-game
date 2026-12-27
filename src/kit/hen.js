// A chicken: every chicken of the game uses this one model, the owner's (kit/hen-model.js draws it): 0.6 m tall, facing +z. A chick is
// the chick, a farmer wears the straw hat, a soldier the helmet; its feathers are the colour nearest its own in the save.
import { HEIGHT } from './person.js';
import { dressHen } from './hen-model.js';

export const METRE = HEIGHT / 1.65; // (game units in a metre: he is 1.65 m)
// The feathers of each colour a chicken has in the save, and the colours a chick may hatch with (one of each kind of feathers).
export const FEATHERS = Object.freeze(['white', 'rust', 'white', 'gold', 'cocoa', 'white', 'rust']);
export const HATCHES = Object.freeze([0, 1, 3, 4]);
// What a finger finds (in metres: wide, tall, deep), more than the chicken so it is easy to touch; never drawn.
const TOUCH = Object.freeze({ hen: [0.72, 0.7, 0.62], chick: [0.45, 0.45, 0.45] });
// How much a chick has grown the moment before it is a hen, and how high a scared one hops as it runs.
const GROWS = 0.5, HOP = 5, SITS = 3.5; // (SITS: how far down in the nest it sits)
const LEADS = 1.2; // (how much bigger a squad's leader is)

const grown = ({ age = 1 }) => age >= 1;
// Which model and which feathers a chicken has: { model: 'hen' | 'chick' | 'farmer' | 'military', feathers }.
export function henLook(chicken = {}) {
  if (!grown(chicken)) return { model: 'chick', feathers: 'yellow' };
  const { color = 0, farmer, soldier } = chicken;
  return { model: farmer ? 'farmer' : soldier ? 'military' : 'hen', feathers: FEATHERS[color % FEATHERS.length] };
}

function touchBox(scene, pose, chick) {
  const [width, height, depth] = (chick ? TOUCH.chick : TOUCH.hen).map(v => v * METRE);
  const box = BABYLON.MeshBuilder.CreateBox('hen-touch', { width, height, depth }, scene);
  box.parent = pose;
  box.position.set(0, height / 2, 0);
  box.visibility = 0;
  return box;
}

// Gives the node at once; its model comes in when its file has loaded (node.ready). chicken: its record in the save, looked at again as
// it lives, so it grows and gets its hat without being made again. animateHen(dtMs, moving, scared): one frame of its life on foot;
// peck(): standing, it pecks now. marchHen(dtMs, cycles): one frame in a marching line instead (site/march.js), at attention when cycles
// is null; look(): at attention, it looks about once.
export function makeHen(scene, chicken = {}) {
  const node = new BABYLON.TransformNode('hen', scene), pose = new BABYLON.TransformNode('henPose', scene);
  pose.parent = node;
  node.kind = 'chicken';
  let look = null, body = null, box = null, step = 0, last = null;
  const dress = () => {
    const next = henLook(chicken);
    pose.scaling.setAll(grown(chicken) ? (chicken.crew && chicken.crew === chicken.id ? LEADS : 1) : 1 + GROWS * (chicken.age ?? 0));
    if (look && look.model === next.model && look.feathers === next.feathers) return;
    const was = body, now = dressHen(scene, pose, next, METRE);
    [look, body, node.ready] = [next, now, now.ready];
    now.ready.then(() => was?.dispose()); // (it changes in one moment, never gone while the new one loads)
    box?.dispose();
    box = touchBox(scene, pose, look.model === 'chick');
    box.light = level => now.light(level); // (touched, only this one lights up, though it shares its colours with the others)
  };
  dress();
  node.onDisposeObservable.add(() => body.dispose());
  Object.defineProperty(node, 'body', { get: () => body }); // (what is drawn: its clip and its meshes)
  node.peck = () => body.peck();
  node.sitting = false; // (down in the nest, while it stands still)
  node.look = () => body.look();
  node.marchHen = (dtMs, cycles) => {
    dress();
    last = null;
    body.march(cycles, dtMs);
    pose.position.y -= pose.position.y * Math.min(1, dtMs * 0.012);
  };
  node.animateHen = (dtMs, moving = false, scared = false) => {
    dress();
    const { x, z } = node.position, speed = last && dtMs > 0 ? Math.hypot(x - last.x, z - last.z) / dtMs : 0;
    last = { x, z };
    body.move(moving ? (scared ? 'run' : 'go') : 'stand', speed * 1000 / METRE / pose.scaling.x, dtMs);
    step += moving ? dtMs * 0.026 : 0;
    const height = moving && scared ? Math.abs(Math.sin(step)) * HOP : node.sitting && !moving ? -SITS : 0;
    pose.position.y += (height - pose.position.y) * Math.min(1, dtMs * 0.012);
  };
  return node;
}
