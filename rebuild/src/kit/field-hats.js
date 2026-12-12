// Faceted headgear for the rigged explorer and military chickens.
import { modelRoot, place } from './paint.js';

function shell(scene, name, rings, material, parent) {
  const sides = 12, positions = [], indices = [], normals = [];
  for (const [y, rx, rz, curl = 0, dip = 0] of rings) {
    for (let i = 0; i < sides; i++) {
      const angle = i * 2 * Math.PI / sides, x = Math.cos(angle), z = Math.sin(angle);
      positions.push(rx * x, y + curl * x * x - dip * Math.max(0, z), rz * z);
    }
  }
  for (let row = 0; row < rings.length - 1; row++) {
    for (let i = 0; i < sides; i++) {
      const a = row * sides + i, b = row * sides + (i + 1) % sides;
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  BABYLON.VertexData.ComputeNormals(positions, indices, normals);
  const data = new BABYLON.VertexData();
  Object.assign(data, { positions, indices, normals });
  const mesh = new BABYLON.Mesh(name, scene);
  data.applyToMesh(mesh);
  mesh.convertToFlatShadedMesh?.();
  return place(mesh, material, parent);
}

export function makeCowboyHat(scene, head) {
  const hat = modelRoot('explorer-cowboy-hat', scene);
  hat.parent = head;
  const leather = hat.material('#98613e'), band = hat.material('#493225');
  leather.backFaceCulling = band.backFaceCulling = false;
  shell(scene, 'cowboy-curled-brim', [[0.29, 0.255, 0.238, 0.023], [0.308, 0.255, 0.238, 0.023],
    [0.317, 0.165, 0.155]], leather, hat);
  shell(scene, 'cowboy-crown', [[0.30, 0.171, 0.159], [0.397, 0.143, 0.135], [0.435, 0.109, 0.103],
    [0.422, 0, 0]], leather, hat);
  shell(scene, 'cowboy-leather-band', [[0.316, 0.17, 0.157], [0.338, 0.164, 0.152]], band, hat);
  for (const mesh of hat.getChildMeshes?.() ?? scene.meshes.filter(mesh => mesh.parent === hat)) mesh.isPickable = false;
  return hat;
}

export function makeMilitaryHelmet(scene, hen, body) {
  const olive = hen.material('#6a713d'), trim = hen.material('#3f4829');
  olive.backFaceCulling = trim.backFaceCulling = false;
  const crown = shell(scene, 'army-helmet', [[0, 6.6, 6.65, 0, 0.2], [2.4, 6.05, 5.75],
    [5, 4.05, 4.1], [5.5, 0, 0]], olive, body);
  const rim = shell(scene, 'army-helmet-rim', [[-0.61, 6.68, 6.78, 0, 0.2], [0.15, 6.7, 6.8, 0, 0.2]], trim, body);
  crown.position.set(0, 26.6, 6);
  rim.position.set(0, 26.6, 6);
  const badge = BABYLON.MeshBuilder.CreateCylinder('army-helmet-badge', { diameter: 1.6, height: 0.3, tessellation: 5 }, scene);
  place(badge, hen.material('#e7d6a4'), body, 0, 28, 12.23).rotation.x = Math.PI / 2;
}
