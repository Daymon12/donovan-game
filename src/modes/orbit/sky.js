// What is round the ship in orbit: the sun's light, the stars, and the planet's thin blue air, brightest along its edge.
import { modelRoot } from '../../kit/paint.js';
import * as space from '../../kit/space-sky.js';
import { TUNING } from './tuning.js';

export const { addLight } = space;
export const addStars = scene => space.addStars(scene, TUNING);

const VERTEX = `precision highp float; attribute vec3 position; uniform mat4 world; uniform mat4 worldViewProjection; varying vec3 at;
void main() { at = (world * vec4(position, 1.0)).xyz; gl_Position = worldViewProjection * vec4(position, 1.0); }`;
// How near each line of sight passes to the planet's middle says how much air it goes through.
const FRAGMENT = `precision highp float; varying vec3 at; uniform vec3 eye; uniform vec3 middle; uniform float land; uniform float air;
void main() {
  vec3 to = middle - eye; vec3 way = normalize(at - eye);
  float near = length(to - way * dot(to, way));
  float out1 = clamp((near - land) / air, 0.0, 1.0);
  float haze = near < land ? 0.04 + 0.5 * pow(near / land, 26.0) : 0.54 * pow(1.0 - out1, 2.2);
  gl_FragColor = vec4(0.30, 0.66, 1.0, haze);
}`;

// The air, round a planet of this radius in the middle given (in metres; the card sees it in the site's units: toWorld, k).
// (Nothing where there is no card to draw it, as in the tests.)
export function addAir(scene, middle, radius, camera, toWorld = ([x, y, z]) => ({ x, y, z }), k = 1) {
  if (!BABYLON.ShaderMaterial) return null;
  const root = modelRoot('orbit-air', scene);
  root.position.set(...middle);
  const ball = BABYLON.MeshBuilder.CreateSphere('orbit-air', { diameter: (radius + TUNING.air) * 2.004, segments: 48 }, scene);
  const paint = new BABYLON.ShaderMaterial('orbit-air', scene, { vertexSource: VERTEX, fragmentSource: FRAGMENT },
    { attributes: ['position'], uniforms: ['world', 'worldViewProjection', 'eye', 'middle', 'land', 'air'], needAlphaBlending: true });
  const mid = toWorld(middle);
  paint.setVector3('middle', new BABYLON.Vector3(mid.x, mid.y, mid.z));
  paint.setFloat('land', radius / k);
  paint.setFloat('air', TUNING.air / k);
  paint.onBindObservable.add(() => paint.setVector3('eye', camera.globalPosition));
  paint.disableDepthWrite = true;
  Object.assign(ball, { material: paint, parent: root, isPickable: false });
  return root;
}
