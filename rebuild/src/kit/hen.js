// A hen: the station's chickens, the crew, and later every planet's chickens use this one model (about 30 tall,
// facing +z). color: the feathers, from the chicken's own colour in the save. Ported from the old src/zombie.js makeHen.
import { glow, modelRoot, place } from './paint.js';
import { chickenRank, LEADER_RANK } from '../core/chickens.js';

export const HEN_COLORS = ['#f6f2ea', '#c97b3d', '#fff4dc', '#e8a33a', '#63554f', '#d9d2c4', '#a8582a'];

export function makeHen(scene, chicken = {}) {
  const { color = 0, age = 1 } = chicken;
  const node = modelRoot('hen', scene), M = BABYLON.MeshBuilder;
  const body = new BABYLON.TransformNode('henPose', scene);
  body.parent = node;
  const feathers = node.material(age < 1 ? '#ffe27a' : HEN_COLORS[color % HEN_COLORS.length]);
  const red = node.material('#e0322a'), yellow = node.material('#f2a524'), black = node.material('#1a1a1a');
  place(M.CreateSphere('henBody', { diameter: 18, segments: 10 }, scene), feathers, body, 0, 13, 0).scaling.set(0.85, 0.9, 1.15);
  place(M.CreateSphere('henTail', { diameter: 10, segments: 6 }, scene), feathers, body, 0, 18, -9).scaling.set(0.5, 1.1, 0.6);
  place(M.CreateSphere('henHead', { diameter: 10, segments: 8 }, scene), feathers, body, 0, 24, 6);
  place(M.CreateBox('comb', { width: 1.5, height: 4, depth: 5 }, scene), red, body, 0, 29.5, 6);
  place(M.CreateSphere('wattle', { diameter: 2.6, segments: 4 }, scene), red, body, 0, 20.5, 10);
  const beak = place(M.CreateCylinder('beak', { diameterTop: 0, diameterBottom: 3.2, height: 4.5, tessellation: 6 }, scene), yellow, body, 0, 23.5, 12);
  beak.rotation.x = Math.PI / 2;
  for (const x of [-3, 3]) place(M.CreateSphere('eye', { diameter: 1.6, segments: 4 }, scene), black, body, x, 25.5, 10);
  for (const x of [-2.5, 2.5]) place(M.CreateBox('leg', { width: 1.6, height: 6, depth: 1.6 }, scene), yellow, body, x, 3, 0);
  node.kind = 'chicken';
  if (age < 1) body.scaling.setAll(0.47 + age * 0.32);
  const flame = gear(scene, node, body, chicken);
  let step = 0, idle = color * 170;
  node.animateHen = (dt, moving = false, scared = false) => {
    idle += dt;
    step += moving ? dt * (scared ? 0.026 : 0.014) : 0;
    const lift = !!flame && moving && !scared;
    const stride = Math.sin(step);
    body.rotation.x = scared ? 0.15 : !moving && Math.sin(idle / 300) > 0.89 ? 0.4 : 0;
    body.rotation.z = moving && !lift ? stride * 0.15 : 0;
    const height = lift ? 24 + Math.sin(idle / 400) * 6 : moving ? Math.abs(stride) * (scared ? 6 : 3) : 0;
    body.position.y += (height - body.position.y) * Math.min(1, dt * 0.012);
    if (flame) { flame.setEnabled(lift); flame.scaling.y = 0.9 + Math.sin(idle / 40) * 0.2; }
  };
  return node;
}

function gear(scene, node, body, chicken) {
  const rank = chickenRank(chicken), M = BABYLON.MeshBuilder;
  const box = (name, width, height, depth, mat, x, y, z) => place(M.CreateBox(name, { width, height, depth }, scene), mat, body, x, y, z);
  const { soldier, farmer } = chicken;
  if (rank >= 2) {
    const dark = node.material('#222222');
    for (const x of [-3, 3]) {
      const lens = M.CreateTorus('glasses', { diameter: 4.2, thickness: 0.9, tessellation: 12 }, scene);
      place(lens, dark, body, x, 25.5, 10.6).rotation.x = Math.PI / 2;
    }
    box('glasses-bridge', 2, 0.7, 0.7, dark, 0, 25.6, 11);
  }
  if (farmer || soldier) {
    const hat = node.material(farmer ? '#d3ac57' : '#496232');
    place(M.CreateSphere(farmer ? 'straw-hat' : 'army-helmet', { diameter: 11, segments: 8 }, scene), hat, body, 0, 28, 6).scaling.y = 0.65;
    if (farmer) place(M.CreateCylinder('straw-brim', { diameter: 15, height: 1.2, tessellation: 12 }, scene), hat, body, 0, 27, 6);
  } else if (rank >= 3) {
    const cap = node.material('#1d1d2e');
    box('cap', 12, 1.4, 12, cap, 0, 30.5, 6).rotation.y = Math.PI / 4;
    place(M.CreateCylinder('cap-base', { diameter: 7, height: 3, tessellation: 10 }, scene), cap, body, 0, 29, 6);
    box('tassel', 0.8, 5, 0.8, node.material('#f0c64a'), 5, 28.5, 6);
  }
  if (rank >= 4) box('backpack', 10, 9, 5, node.material('#e0322a'), 0, 16, -9);
  if (rank < LEADER_RANK || farmer) return null;
  box('hen-jet', 9, 10, 4, node.material('#8a8f9c'), 0, 15, -12);
  const flame = M.CreateCylinder('hen-flame', { diameterTop: 4, diameterBottom: 0, height: 9, tessellation: 8 }, scene);
  place(flame, glow(scene, '#ff9a2e'), body, 0, 7, -12).setEnabled(false);
  return flame;
}
