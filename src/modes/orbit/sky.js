// What is round the ship in orbit: the sun's light, the stars, and the planet's thin blue air, brightest along its edge.
import { glow, modelRoot } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const seeded = n => { const x = Math.sin(n * 91.7) * 15605.19; return x - Math.floor(x); };

// Mobile-budget lighting (0 shadow maps, 0 extra passes): cool ambient hemisphere + warm directional sun + built-in ACES tone mapping.
export function addLight(scene) {
  const amb = new BABYLON.HemisphericLight('orbit-ambient', new BABYLON.Vector3(0.2, 1, 0.15), scene);
  amb.intensity = 0.56;
  amb.diffuse = new BABYLON.Color3(0.76, 0.86, 1.0);
  amb.groundColor = new BABYLON.Color3(0.16, 0.18, 0.28);
  if (BABYLON.DirectionalLight) {
    const sun = new BABYLON.DirectionalLight('orbit-sun', new BABYLON.Vector3(0.55, -0.78, 0.35), scene);
    sun.intensity = 1.08;
    sun.diffuse = new BABYLON.Color3(1.0, 0.94, 0.82);
    sun.specular = new BABYLON.Color3(0.4, 0.38, 0.32);
  } else amb.intensity = 1.05;
  const bounce = new BABYLON.HemisphericLight('orbit-bounce', new BABYLON.Vector3(0.3, -1, 0.1), scene);
  bounce.intensity = 0.22;
  bounce.diffuse = new BABYLON.Color3(0.42, 0.64, 1);
  bounce.groundColor = new BABYLON.Color3(0.1, 0.1, 0.12);
  const img = scene.imageProcessingConfiguration;
  if (img) {
    img.toneMappingEnabled = true;
    img.toneMappingType = 1; // (ACES Filmic, runs inside existing pass — zero mobile FPS cost)
    img.contrast = 1.16;
    img.exposure = 1.05;
    img.vignetteEnabled = true;
    img.vignetteWeight = 1.25;
    img.vignetteStretch = 0.35;
    img.vignetteColor = new BABYLON.Color4(0.03, 0.04, 0.09, 0);
  }
}

// Every star is a small triangle facing the ship, all of them one mesh.
export function addStars(scene) {
  const positions = [], indices = [], far = TUNING.starsAway;
  for (let i = 0; i < TUNING.stars; i++) {
    const up = seeded(i + 12) * 2 - 1, round = seeded(i + 903) * Math.PI * 2, flat = Math.sqrt(1 - up * up), size = 0.7 + seeded(i + 77) ** 4 * 2.2;
    const way = [flat * Math.cos(round), up, flat * Math.sin(round)], side = [-Math.sin(round), 0, Math.cos(round)];
    const over = [-up * Math.cos(round), flat, -up * Math.sin(round)];
    for (const a of [0, 2.094, 4.189]) {
      for (let k = 0; k < 3; k++) positions.push(way[k] * far + (side[k] * Math.cos(a) + over[k] * Math.sin(a)) * size);
    }
    indices.push(i * 3, i * 3 + 1, i * 3 + 2);
  }
  const mesh = new BABYLON.Mesh('orbit-stars', scene), data = new BABYLON.VertexData();
  Object.assign(data, { positions, indices });
  data.applyToMesh(mesh);
  mesh.material = glow(scene, '#e6ecff');
  mesh.material.backFaceCulling = false;
  mesh.isPickable = false;
  return mesh;
}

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
