// Materials for the kit's models: a plain coloured material, a glowing one (shared per colour within a scene, since
// glow colours repeat), and a darker shade. Every model that makes plain materials disposes them with itself.
// Ported from the old src/world.js (hex, glowMaterial).

export const hex = color => BABYLON.Color3.FromHexString(color);

export function plain(scene, color, { shine = 0.1, emissive = null } = {}) {
  const m = new BABYLON.StandardMaterial(`mat-${color}`, scene);
  m.diffuseColor = hex(color);
  m.specularColor = new BABYLON.Color3(shine, shine, shine);
  if (emissive) m.emissiveColor = hex(emissive);
  return m;
}

// One glowing material per colour per scene; it goes when the scene goes.
export function glow(scene, color) {
  scene.glowMaterials ??= new Map();
  if (!scene.glowMaterials.has(color)) {
    const m = new BABYLON.StandardMaterial(`glow-${color}`, scene);
    m.emissiveColor = hex(color);
    m.diffuseColor = new BABYLON.Color3(0, 0, 0);
    m.disableLighting = true;
    m.isGlow = true;
    scene.glowMaterials.set(color, m);
  }
  return scene.glowMaterials.get(color);
}

export function darker(color, k) {
  return '#' + hex(color).scale(k).toHexString().slice(1, 7);
}

// A model root that disposes the plain materials it made when it is disposed itself.
export function modelRoot(name, scene) {
  const node = new BABYLON.TransformNode(name, scene), own = [];
  node.onDisposeObservable.add(() => own.forEach(m => m.dispose()));
  node.material = (color, opts) => {
    const m = plain(scene, color, opts);
    own.push(m);
    return m;
  };
  return node;
}

// Puts a mesh in a model: its material, its parent, where it sits.
export function place(mesh, material, parent, x = 0, y = 0, z = 0) {
  mesh.material = material;
  mesh.parent = parent;
  mesh.position.set(x, y, z);
  return mesh;
}
