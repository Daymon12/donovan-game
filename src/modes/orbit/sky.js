// What is round the ship in orbit: the sun's light, the stars, and the planet's thin blue air, brightest along its edge.
import { glow, modelRoot } from '../../kit/paint.js';
import { TUNING } from './tuning.js';

const seeded = n => { const x = Math.sin(n * 91.7) * 15605.19; return x - Math.floor(x); };

// Two soft lights: the sun from the upper left behind the view, and the blue light the planet sends back up.
export function addLight(scene) {
  const light = (name, way, power, above, below) => {
    const l = new BABYLON.HemisphericLight(name, new BABYLON.Vector3(...way), scene);
    l.intensity = power;
    l.diffuse = new BABYLON.Color3(...above);
    l.groundColor = new BABYLON.Color3(...below);
  };
  light('orbit-sun', [-0.62, 0.66, -0.42], 1.05, [1, 0.96, 0.9], [0.1, 0.13, 0.2]);
  light('orbit-bounce', [0.3, -1, 0.1], 0.25, [0.42, 0.64, 1], [0.1, 0.1, 0.12]);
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
