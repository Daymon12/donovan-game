// His backpack (S236): a tap on him with empty hands (S364) opens RULES.backpackRings white rings round him, which go where he goes, each holding one of
// his tools, a capsule (his person slots, S479) or nothing. It has layers (S254): a tap on the shovel's ring swaps the tools for
// the ground's four colours, each ring filled with one; a tap on the fence tool's, for a fence, a gate and a double gate (S260); a
// tap on him brings the tools back; a tap on a tool with no layer (or a choice) shakes it, no. A long press on a ring's tool or
// capsule lifts it with the Force (lift.js), to set it down on the ground or in the trailer (S238), or to lay fences (S248); a long
// press on a colour lifts the shovel to paint with it (S255), on a fence choice the fence tool to lay that one. He never holds a
// tool (S252). Another tap on him shuts it, and it shuts while he drives or flies (S257). The backpack is the save's
// (core/tools.js), so it goes with him everywhere. createBackpack(scene, s, game) gives it.
import { modelRoot, place } from '../paint.js';
import { makePad } from '../pad.js';
import { makeTool, PAINT } from '../tools.js';
import { makeCrate } from '../crate.js';
import { isCapsule } from '../../core/capsule.js';
import { backpackOf, intoBackpack } from '../../core/tools.js';
import { shovelTip, TIPS } from '../../core/ground.js';
import { FENCES, makeFence } from './fences.js';
import { TUNING } from './tuning.js';
import { ridden } from './ridden.js';

const B = TUNING.backpack;
// The tools with a layer: what it shows, and which ring property names the choice (colour or fence).
const LAYERS = { shovel: { choices: TIPS, key: 'colour' }, 'fence-tool': { choices: FENCES, key: 'fence' } };

export function createBackpack(scene, s, game) {
  const { save, station } = s;
  let rings = [], layer = null;
  const close = () => { rings.forEach(r => r.dispose()); rings = []; };
  // A ring with a small fence or gate on it (the fence tool's layer).
  const fenceModel = (ring, kind) => {
    const model = makeFence(scene, { kind, len: kind === 'double-gate' ? 2 * B.fence : B.fence });
    Object.assign(model, { parent: ring, kind: null });
    model.scaling.setAll(B.fenceScale);
    return model;
  };
  // A ring filled with a colour (the colour layer).
  const disc = (ring, colour) => {
    const root = modelRoot('colour', scene), mesh = BABYLON.MeshBuilder.CreateCylinder('colour-disc', { diameter: B.disc, height: 1 }, scene);
    place(mesh, root.material(PAINT[colour], { shine: 0 }), root, 0, 1, 0);
    Object.assign(root, { parent: ring, kind: null });
    return root;
  };
  // Each ring's tool or capsule (a person slot, S479), drawn again whenever what it holds changes.
  const model = (id, tip) => (isCapsule(id) ? makeCrate(scene, { item: 'capsule' }) : makeTool(scene, id, { tip }));
  const sync = () => rings.forEach((ring, i) => {
    if (ring.choice) return;
    const id = backpackOf(save)[i], tip = shovelTip(save);
    if (ring.holding === id && (id !== 'shovel' || ring.tool?.tip === tip)) return;
    ring.tool?.dispose();
    ring.tool = id ? Object.assign(model(id, tip), { parent: ring, kind: null }) : null;
    ring.tool?.scaling.setAll(B.model);
    ring.holding = id;
    ring.occupied = !!id;
  });
  const follow = () => rings.forEach((ring, i) => {
    const a = ((i + 0.5) / rings.length) * Math.PI * 2, p = s.player.position; // (none hidden right behind him)
    ring.position.set(p.x + Math.sin(a) * B.r, 0, p.z + Math.cos(a) * B.r);
  });
  function open() {
    close();
    const L = LAYERS[layer], shown = L ? L.choices : backpackOf(save);
    rings = shown.map((choice, i) => {
      const ring = modelRoot('backpack-ring', scene);
      makePad(scene, ring, B.pad);
      Object.assign(ring, { kind: 'backpack-ring', ring: i, colour: null, fence: null, choice: L ? choice : null });
      if (L) ring[L.key] = choice;
      if (layer === 'shovel') disc(ring, choice);
      else if (L) fenceModel(ring, choice);
      return ring;
    });
    follow();
    sync();
  }
  const moved = ok => {
    if (!ok) return false;
    sync();
    s.cargo.refresh();
    game.keep();
    return true;
  };
  return {
    get open() { return rings.length > 0; },
    // True while a tool's layer (the colours) shows in place of the tools.
    get layered() { return rings.length > 0 && !!layer; },
    nodes: () => rings,
    // The ring the tool id is kept in, or -1.
    ringOf: id => backpackOf(save).indexOf(id),
    toggle() {
      layer = null;
      if (rings.length) close();
      else open();
      s.feel.shake(s.player);
      return true;
    },
    // A tap on ring node: the shovel opens its colours; a tool he still holds (an old save's) goes in; anything else shakes, no.
    tap(node) {
      const id = node.choice ? null : backpackOf(save)[node.ring];
      if (LAYERS[id]) {
        layer = id;
        open();
        return true;
      }
      const ok = !node.choice && !id && !!save.hands?.tool && moved(intoBackpack(save, station, node.ring));
      if (!ok) s.feel.shake(node);
      return ok;
    },
    // Back to the tools from a layer (a tap on him).
    back() {
      layer = null;
      open();
      s.feel.shake(s.player);
      return true;
    },
    refresh: sync,
    update() {
      if (rings.length && (s.jeepKit?.driving || ridden(s) || s.aboard)) close();
      follow();
      sync();
    },
  };
}
