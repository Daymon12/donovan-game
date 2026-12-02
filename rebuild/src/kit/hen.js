// A hen: the station's chickens, the crew, and later every planet's chickens use this one model (about 30 tall,
// facing +z). color: the feathers, from the chicken's own colour in the save. Ported from the old src/zombie.js makeHen.
import { modelRoot, place } from './paint.js';

export const HEN_COLORS = ['#f6f2ea', '#c9752e', '#3b2f2a', '#e8d9a8', '#9a9a9a'];

export function makeHen(scene, { color = 0 } = {}) {
  const node = modelRoot('hen', scene), M = BABYLON.MeshBuilder;
  const feathers = node.material(HEN_COLORS[color % HEN_COLORS.length]);
  const red = node.material('#e0322a'), yellow = node.material('#f2a524'), black = node.material('#1a1a1a');
  place(M.CreateSphere('henBody', { diameter: 18, segments: 10 }, scene), feathers, node, 0, 13, 0).scaling.set(0.85, 0.9, 1.15);
  place(M.CreateSphere('henTail', { diameter: 10, segments: 6 }, scene), feathers, node, 0, 18, -9).scaling.set(0.5, 1.1, 0.6);
  place(M.CreateSphere('henHead', { diameter: 10, segments: 8 }, scene), feathers, node, 0, 24, 6);
  place(M.CreateBox('comb', { width: 1.5, height: 4, depth: 5 }, scene), red, node, 0, 29.5, 6);
  place(M.CreateSphere('wattle', { diameter: 2.6, segments: 4 }, scene), red, node, 0, 20.5, 10);
  const beak = place(M.CreateCylinder('beak', { diameterTop: 0, diameterBottom: 3.2, height: 4.5, tessellation: 6 }, scene), yellow, node, 0, 23.5, 12);
  beak.rotation.x = Math.PI / 2;
  for (const x of [-3, 3]) place(M.CreateSphere('eye', { diameter: 1.6, segments: 4 }, scene), black, node, x, 25.5, 10);
  for (const x of [-2.5, 2.5]) place(M.CreateBox('leg', { width: 1.6, height: 6, depth: 1.6 }, scene), yellow, node, x, 3, 0);
  node.kind = 'chicken';
  return node;
}
