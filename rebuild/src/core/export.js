// Scene export (S375): a developer command saves what a place shows as one .glb file at real scale (one game unit is one
// metre, as in Blender), to open in Blender as a map to build from. Cameras, lights and anything switched off are left out;
// the on-screen controls are page elements, never in the scene. Uses Babylon's glTF serializer (lib/babylonjs.serializers.min.js).

// The file each place saves as; a place not named here saves under its own name.
export const FILE_NAMES = { farm: 'chicken-planet' };

export function fileNameFor(place) {
  return `${FILE_NAMES[place] ?? place ?? 'scene'}.glb`;
}

// Kept in the file: a node that is on, and is not a camera or a light.
export function keeps(node) {
  if (!node || (node.isEnabled && !node.isEnabled())) return false;
  const cls = node.getClassName?.() ?? '';
  return !/Camera|Light/.test(cls);
}

// Saves the scene as <name>.glb (the browser downloads it). Resolves to the file name, or rejects when the serializer is missing.
export async function exportScene(scene, place) {
  const gltf = globalThis.BABYLON?.GLTF2Export;
  if (!scene) throw new Error('export: no place is open');
  if (!gltf) throw new Error('export: lib/babylonjs.serializers.min.js is not loaded');
  const file = fileNameFor(place);
  const data = await gltf.GLBAsync(scene, file.replace(/\.glb$/, ''), { shouldExportNode: keeps });
  data.downloadFiles();
  return file;
}
