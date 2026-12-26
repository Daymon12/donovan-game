// Scene export (S375): a developer command saves what a place shows as one .glb file at real scale (one game unit is one
// metre, as in Blender), to open in Blender as a map to build from. Cameras, lights and anything switched off are left out;
// the on-screen controls are page elements, never in the scene. Uses Babylon's glTF serializer (lib/babylonjs.serializers.min.js).
// Things drawn many times from one shape (trees, rocks, ground squares, the trail: thin instances) are baked into one plain mesh
// each, since Blender's importer before 4.x drops glTF instancing. extras() adds things for the file only (the asset shelf), at once or when they are ready.

// The file each place saves as; a place not named here saves under its own name.
export const FILE_NAMES = { farm: 'chicken-planet' };

export function fileNameFor(place) {
  return `${FILE_NAMES[place] ?? place ?? 'scene'}.glb`;
}

// Kept in the file: a node that is on, is not a camera or a light, is not a box only a finger finds
// (never drawn), and is not drawn by thin instances (its baked copy is kept).
export function keeps(node) {
  if (!node || (node.isEnabled && !node.isEnabled())) return false;
  if (node.thinInstanceCount > 0 || node.visibility === 0) return false;
  const cls = node.getClassName?.() ?? '';
  return !/Camera|Light/.test(cls);
}

const SHAPES = ['positions', 'normals', 'uvs', 'colors'];

// One shape copied once per matrix (16 numbers, row-major, Babylon's layout), moved and sized by it, as one set of arrays.
// A matrix that shrinks to nothing (a removed tree) is skipped.
export function bakeArrays(shape, matrices) {
  const out = { indices: [] };
  for (const key of SHAPES) if (shape[key]) out[key] = [];
  const count = shape.positions.length / 3;
  let base = 0;
  for (const m of matrices) {
    if (Math.abs(m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8])) < 1e-12) continue;
    for (let i = 0; i < count; i++) {
      const [x, y, z] = shape.positions.slice(i * 3, i * 3 + 3);
      out.positions.push(x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]);
      if (out.normals) out.normals.push(...turnNormal(shape.normals.slice(i * 3, i * 3 + 3), m));
    }
    if (out.uvs) out.uvs.push(...shape.uvs);
    if (out.colors) out.colors.push(...shape.colors);
    for (const i of shape.indices) out.indices.push(i + base);
    base += count;
  }
  return out;
}

function turnNormal([x, y, z], m) {
  const n = [x * m[0] + y * m[4] + z * m[8], x * m[1] + y * m[5] + z * m[9], x * m[2] + y * m[6] + z * m[10]];
  const len = Math.hypot(...n) || 1;
  return n.map(v => v / len);
}

// A plain mesh in world space for every switched-on mesh drawn by thin instances, named after it, with its material.
function bakeInstances(scene) {
  const B = globalThis.BABYLON, made = [];
  for (const mesh of scene.meshes ?? []) {
    if (!(mesh.thinInstanceCount > 0) || !mesh.isEnabled()) continue;
    const shape = { indices: mesh.getIndices() ?? [] };
    for (const [key, kind] of [['positions', 'PositionKind'], ['normals', 'NormalKind'], ['uvs', 'UVKind'], ['colors', 'ColorKind']]) {
      const data = mesh.getVerticesData(B.VertexBuffer[kind]);
      if (data) shape[key] = Array.from(data);
    }
    const arrays = bakeArrays(shape, mesh.thinInstanceGetWorldMatrices().map(m => Array.from(m.m)));
    if (!arrays.indices.length) continue;
    const copy = new B.Mesh(mesh.name, scene);
    Object.assign(new B.VertexData(), arrays).applyToMesh(copy);
    copy.material = mesh.material;
    made.push(copy);
  }
  return made;
}

// Saves the scene as <name>.glb (the browser downloads it). Resolves to the file name, or rejects when the serializer is missing.
export async function exportScene(scene, place, { extras = () => [] } = {}) {
  const gltf = globalThis.BABYLON?.GLTF2Export;
  if (!scene) throw new Error('export: no place is open');
  if (!gltf) throw new Error('export: lib/babylonjs.serializers.min.js is not loaded');
  const file = fileNameFor(place);
  const added = [...await extras(scene), ...bakeInstances(scene)];
  try {
    const data = await gltf.GLBAsync(scene, file.replace(/\.glb$/, ''), { shouldExportNode: keeps });
    data.downloadFiles();
  } finally {
    added.forEach(node => node.dispose());
  }
  return file;
}
