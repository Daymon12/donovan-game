// His tools (S237, S248): an axe, a shovel, a pickaxe and the fence tool, each a wooden handle with its head, about as long as his
// arm. makeTool(scene, id, { tip }) gives the model, standing upright with its handle's end at its origin, so it sits in his hand, on
// the bench or on the ground; a shovel's blade is the colour of its tip (S243, PAINT: the ground's four colours). useTool(t) is the
// swing he makes with the one in his hand (S241): up over his shoulder and down, again and again.
import { modelRoot, place } from './paint.js';

export const PAINT = Object.freeze({ tan: '#c9a46b', brown: '#6b4a2b', grey: '#8d939c', green: '#7cb850' });
const HANDLE = 26;
const HEADS = {
  axe: (box, metal) => { box('tool-head', 3, 8, 9, metal, 0, HANDLE - 4, 4); box('tool-edge', 2, 10, 2, metal, 0, HANDLE - 4, 8.5); },
  shovel: (box, metal, tip) => { box('tool-head', 10, 12, 1.5, tip, 0, -5, 0); box('tool-grip', 7, 2, 2, null, 0, HANDLE, 0); },
  pickaxe: (box, metal) => { box('tool-head', 2.5, 3, 22, metal, 0, HANDLE - 2, 0); },
  'fence-tool': box => { // (a little fence section on the end: two posts and a rail)
    for (const x of [-6, 6]) box('tool-post', 2, 10, 2, null, x, -3, 0);
    box('tool-rail', 16, 2, 1.5, null, 0, -1, 0);
  },
};
export const TOOL_IDS = Object.keys(HEADS);

export function makeTool(scene, id, { tip = 'tan' } = {}) {
  const node = modelRoot(`tool-${id}`, scene), M = BABYLON.MeshBuilder;
  const wood = node.material('#9a6a3a'), metal = node.material('#b8bec8', { shine: 0.6 });
  const box = (name, w, h, d, mat, x, y, z) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), mat ?? wood, node, x, y, z);
  box('tool-handle', 2.5, HANDLE, 2.5, wood, 0, HANDLE / 2, 0);
  HEADS[id]?.(box, metal, id === 'shovel' ? node.material(PAINT[tip] ?? PAINT.tan, { shine: 0.3 }) : null);
  Object.assign(node, { item: id, tool: id, tip: id === 'shovel' ? tip : undefined });
  return node;
}

// The arm's swing with a tool at time t (ms): its angle for person.using (kit/person.js reads it in place of the walk's).
export const useTool = t => -1.7 + Math.sin(t * 0.011) * 1.1;
