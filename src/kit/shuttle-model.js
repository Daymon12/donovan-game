// The blue small ship's model (S606, S608): the owner's Roaster Tilt-Jet Shuttle from his Blender file (tools/blender/export-shuttle.py),
// in metres at the size it is designed, nose ahead (+z), centred over its node, which is the ground it stands over (it hovers SHUTTLE.hover
// over it, as in the file, its ramp reaching down to it). makeShuttleModel(scene) gives
// { node, ramp, canopy, ready, door(k), lid(k) } at once; its model comes in when its file has loaded (ready), until then, and in tests, the
// node is empty. door(k) opens its back door, the ramp: 0 shut, standing up at its back; 1 down behind it to the floor, for driving in; lid(k) its canopy.
import { loadModel } from '../core/assets.js';

const MODEL = 'assets/vehicles/shuttle.glb';
// Its size, shut, in metres (export-shuttle.py prints it), and its hold, made for the full-size UTV (the owner's clearance box there is
// 4.65 by 2.86 by 1.85 m): from its forward bulkhead to its ramp, between its side walls, floor to roof.
export const SHUTTLE = Object.freeze({ wide: 7.841, long: 11.081, tall: 3.88, hover: 0.44, hold: { long: 5.79, wide: 3.56, high: 2.27 },
  opens: { ramp: 1.9199, canopy: 0.9774 } });

export function makeShuttleModel(scene) {
  const node = new BABYLON.TransformNode('shuttle-ship', scene);
  const api = { node, ramp: null, canopy: null, error: null };
  const hinges = {};
  // A hinge turned k of the way open: about the file's y, which is its glTF -z (the file's root turns the rest the game's way).
  const turn = (name, k) => {
    const h = hinges[name];
    if (h) h.node.rotationQuaternion = h.shut.multiply(BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Z, -SHUTTLE.opens[name] * k));
  };
  // How far open each is, kept for when its model has come in.
  const at = { ramp: 0, canopy: 0 }, set = name => k => turn(name, at[name] = Math.max(0, Math.min(1, k)));
  api.door = set('ramp');
  api.lid = set('canopy');
  let gone = false, container = null;
  node.onDisposeObservable.add(() => { gone = true; container?.dispose(); });
  api.ready = loadModel(MODEL, scene).then(loaded => {
    if (!loaded) return false;
    if (gone) { loaded.dispose(); return false; }
    container = loaded;
    loaded.addAllToScene();
    for (const part of [...loaded.transformNodes, ...loaded.meshes]) if (!part.parent) part.parent = node;
    const find = name => [...loaded.transformNodes, ...loaded.meshes].find(n => n.name === name);
    for (const [name, file] of [['ramp', 'Ramp'], ['canopy', 'Canopy']]) {
      const hinge = find(`Shuttle_${file}Hinge`);
      if (!hinge) continue;
      hinge.rotationQuaternion ??= BABYLON.Quaternion.FromEulerVector(hinge.rotation);
      hinges[name] = { node: hinge, shut: hinge.rotationQuaternion.clone() };
      api[name] = hinge;
      turn(name, at[name]);
    }
    return true;
  }).catch(error => { api.error = String(error.message ?? error); return false; });
  return api;
}
