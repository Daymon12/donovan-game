// The cruiser (S494): the owner's hover bike, from his Blender file (tools/blender/export-cruiser.py), the kid's size. makeCruiser(scene)
// gives its node (facing +z, its middle at the floor) at once, with node.bank, what leans: lean(k, lift, nose) leans it k
// (-1 left, 1 right), lifts it, and tips its nose up. Its model comes in when its file has loaded (node.ready); until then, and in
// tests, only its touch box is there.
import { modelRoot } from './paint.js';
import { loadModel } from '../core/assets.js';
import { HEIGHT } from './person.js';
import { KID } from './explorer.js';

const MODEL = 'assets/vehicles/cruiser.glb';
const K = HEIGHT / KID.height; // (the file's units are the kid's)
// half, front, rear: the floor it takes; tall: its handlebars; pivot: how high the point is it leans about; lean: how far over it goes
// (radians) and up: how far that lifts it, both as in the owner's lean; back: how far back its rear pad is, which stays down when the nose lifts.
export const CRUISER = Object.freeze({ half: 18, front: 45, rear: 42, tall: 33, pivot: 0.2792 * K, lean: 0.3316, up: 0.0827 * K, back: 1.44 * K });

// Where something on the bike goes when it leans k and lifts its nose (radians): first the lean, about the pivot, then the nose, about
// the rear pad. { turn (about its own z), pitch (about its own x), x, y, z }, for the bike and for who rides it.
export function leanOf(k, nose = 0) {
  const turn = -k * CRUISER.lean, p = CRUISER.pivot, c = Math.cos(nose), s = Math.sin(nose), b = CRUISER.back;
  const y = p * (1 - Math.cos(turn)) + CRUISER.up * Math.abs(k);
  return { turn, pitch: -nose, x: Math.sin(turn) * p, y: y * c + b * s, z: -y * s - b * (1 - c) };
}

export function makeCruiser(scene) {
  const node = modelRoot('cruiser', scene), bank = new BABYLON.TransformNode('cruiser-bank', scene);
  node.kind = 'cruiser';
  node.wheels = []; // (it has none: kit/jeep.js's drive turns a vehicle's wheels)
  node.bank = bank;
  bank.parent = node;
  // What a finger finds: a little more than the bike, and never drawn.
  const touch = BABYLON.MeshBuilder.CreateBox('cruiser-touch',
    { width: CRUISER.half * 1.6, height: CRUISER.tall * 0.8, depth: CRUISER.front + CRUISER.rear }, scene);
  touch.parent = bank;
  touch.position.set(0, CRUISER.tall * 0.45, (CRUISER.front - CRUISER.rear) / 2);
  touch.visibility = 0;
  node.lean = (k, lift = 0, nose = 0) => {
    const to = leanOf(k, nose);
    bank.position.set(to.x, to.y + lift, to.z);
    bank.rotation.set(to.pitch, 0, to.turn);
  };
  let gone = false, container = null;
  node.onDisposeObservable.add(() => { gone = true; container?.dispose(); });
  node.ready = loadModel(MODEL, scene).then(loaded => {
    if (!loaded) return false;
    if (gone) { loaded.dispose(); return false; }
    container = loaded;
    const model = new BABYLON.TransformNode('cruiser-model', scene);
    model.parent = bank;
    model.scaling.setAll(K);
    loaded.addAllToScene();
    for (const m of loaded.materials ?? []) if (m.emissiveIntensity > 1) m.emissiveIntensity = 1; // (brighter, its amber lights wash out to yellow)
    for (const part of [...loaded.transformNodes, ...loaded.meshes]) if (!part.parent) part.parent = model;
    return true;
  }).catch(error => { node.error = String(error.message ?? error); return false; });
  return node;
}
