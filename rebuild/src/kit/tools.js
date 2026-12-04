// His tools (S237): an axe, a shovel and a pickaxe, each a wooden handle with its metal head, about as long as his arm. makeTool(scene,
// id) gives the model, standing upright with its handle's end at its origin, so it sits in his hand, on the bench or on the ground.
// useTool(person, t) is the swing he makes with the one in his hand (S241): up over his shoulder and down, again and again.
import { modelRoot, place } from './paint.js';

const HANDLE = 26;
const HEADS = {
  axe: (box, metal) => { box('tool-head', 3, 8, 9, metal, 0, HANDLE - 4, 4); box('tool-edge', 2, 10, 2, metal, 0, HANDLE - 4, 8.5); },
  shovel: (box, metal) => { box('tool-head', 10, 12, 1.5, metal, 0, -5, 0); box('tool-grip', 7, 2, 2, null, 0, HANDLE, 0); },
  pickaxe: (box, metal) => { box('tool-head', 2.5, 3, 22, metal, 0, HANDLE - 2, 0); },
};

export function makeTool(scene, id) {
  const node = modelRoot(`tool-${id}`, scene), M = BABYLON.MeshBuilder;
  const wood = node.material('#9a6a3a'), metal = node.material('#b8bec8', { shine: 0.6 });
  const box = (name, w, h, d, mat, x, y, z) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), mat ?? wood, node, x, y, z);
  box('tool-handle', 2.5, HANDLE, 2.5, wood, 0, HANDLE / 2, 0);
  HEADS[id]?.(box, metal);
  node.item = id;
  node.tool = id;
  return node;
}

// The arm's swing with a tool at time t (ms): its angle for person.using (kit/person.js reads it in place of the walk's).
export const useTool = t => -1.7 + Math.sin(t * 0.011) * 1.1;
