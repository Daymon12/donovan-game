// What the game draws by code, for the scale scene in Blender (S611, build-scale-scene.py): run in the game's own page, in the console of
// http://localhost:8080/, with the game loaded:
//   await (await import('/tools/blender/scale-things.js')).save()
// It makes one of everything on the asset shelf (src/kit/shelf.js), the farm's crops, chickens with their hats, a pine as it stands on
// the farm, and the station's rooms, bench and door, measures each as the game draws it, measures the person, the vehicles and the ships
// the same way, and downloads scale-things.glb and, for the station, scale-rooms.glb (the models, in game units, each under a node
// 'scale|row|name') and scale-things.json (every size, across, tall and deep, in metres). Put all three in
// blender/. save(url) sends them to url + the file's name instead.
// The game is left as it was, but for the place that is open.
import { SHELF } from '../../src/kit/shelf.js';
import { makeHen } from '../../src/kit/hen.js';
import { makePerson, HEIGHT } from '../../src/kit/person.js';
import { makeJeep } from '../../src/kit/jeep.js';
import { makeCruiser } from '../../src/kit/cruiser.js';
import { buildBlueShip } from '../../src/kit/ship/blue-ship.js';
import { TUNING as SITE } from '../../src/kit/site/tuning.js';
import { TUNING as FARM } from '../../src/modes/farm/tuning.js';
import { createFields } from '../../src/modes/farm/fields.js';

export const UNITS = HEIGHT / 1.65; // (game units in a metre: the person is 1.65 m)
const B = globalThis.BABYLON;
const until = async (ready, ms = 30000) => {
  const end = Date.now() + ms;
  while (!ready()) {
    if (Date.now() > end) throw new Error('scale-things: the game took too long');
    await new Promise(next => setTimeout(next, 50));
  }
};

// The meshes of a node that are really seen (never the unseen boxes for a finger, nor what is switched off).
const seen = node => [node, ...node.getDescendants(false)]
  .filter(m => m.getTotalVertices?.() > 0 && m.isEnabled() && m.isVisible && m.visibility > 0);

// How big it is as drawn, corner by corner (posed, when it has bones), in metres: [across, tall, deep].
export function sizeOf(meshes) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], p = new B.Vector3();
  for (const mesh of meshes) {
    mesh.skeleton?.prepare(true);
    const at = mesh.skeleton ? mesh.getPositionData(true, true) : mesh.getVerticesData('position'), world = mesh.computeWorldMatrix(true);
    const used = new Set(mesh.getIndices() ?? []);
    for (const i of used) {
      B.Vector3.TransformCoordinatesFromFloatsToRef(at[i * 3], at[i * 3 + 1], at[i * 3 + 2], world, p);
      [p.x, p.y, p.z].forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
    }
  }
  return hi.map((v, k) => Math.round((v - lo[k]) / UNITS * 10000) / 10000);
}

const measure = node => {
  node.computeWorldMatrix(true);
  node.getDescendants(false).forEach(n => n.computeWorldMatrix?.(true));
  return sizeOf(seen(node));
};

// One pine, of the middle size on the farm, its trunk and tiers out of the shapes that draw the whole forest.
function pine(scene) {
  const trunk = scene.meshes.find(m => m.name === 'trunk' && m.thinInstanceCount > 0);
  const all = trunk.thinInstanceGetWorldMatrices().filter(m => Math.abs(m.determinant()) > 1e-9);
  const tall = m => Math.hypot(m.m[4], m.m[5], m.m[6]), one = [...all].sort((a, b) => tall(a) - tall(b))[all.length >> 1];
  const node = new B.TransformNode('pine', scene), at = one.getTranslation();
  for (const shape of scene.meshes.filter(m => (m === trunk || m.name === 'pine') && m.thinInstanceCount > 0)) {
    const mine = shape.thinInstanceGetWorldMatrices().find(m => m.getTranslation().subtract(at).length() < 0.01 && tall(m) > 0);
    if (!mine) continue;
    const copy = new B.Mesh(shape.name, scene), data = B.VertexData.ExtractFromMesh(shape, true, true);
    data.transform(mine.multiply(B.Matrix.Translation(-at.x, -at.y, -at.z)));
    data.applyToMesh(copy);
    copy.material = shape.material;
    copy.parent = node;
  }
  return node;
}

// The four looks of a square of chicken hay, drawn by the farm's own fields.
function crops(scene) {
  const hay = { sown: { wet: false, ms: 0 }, young: { wet: true, ms: 1 }, tall: { wet: true, ms: 16000 }, ripe: { wet: true, ms: 30000 } };
  const station = { crops: Object.fromEntries(Object.values(hay).map((c, i) => [`${i},0`, { kind: 'chicken-hay', ...c }])) };
  const before = new Set(scene.rootNodes), grid = { size: FARM.tile, middle: i => ({ x: i * 100, z: 0 }) };
  createFields(scene, { save: {}, station, plan: { grid }, ground: { nearWater: () => false }, actions: { on() {} } }, {}, {});
  const root = scene.rootNodes.find(n => n.name === 'fields' && !before.has(n));
  return { root, made: root.getChildMeshes().map(m => [`hay-${m.stage}`, m]) };
}

// The farm's land, how tall its tallest pine is (a pine is 0.92 of its size tall, as export-things.py has it) and how many there are.
function farmLand(scene) {
  const trunk = scene.meshes.find(m => m.name === 'trunk' && m.thinInstanceCount > 0);
  const pines = trunk.thinInstanceGetWorldMatrices().map(m => Math.hypot(m.m[4], m.m[5], m.m[6]));
  return { 'farm-land': measure(scene.rootNodes.find(n => n.name === 'map-ground')), 'farm-tallest-pine': [Math.max(...pines) * 0.92 / UNITS],
    'farm-pines': [pines.length] };
}

const lift = node => { node.parent = null; node.setEnabled?.(true); return node; };

async function open(place, ready) {
  globalThis.rebuild.places.go(place);
  await until(() => globalThis.rebuild.places.current === place && ready(globalThis.rebuild.places.scene));
  return globalThis.rebuild.places.scene;
}

// The things of the place that is open, to [row, name, node]; the farm's: the shelf, the hats, the crops and the pine.
function farmThings(scene) {
  const out = [];
  for (const { row, things } of SHELF) {
    for (const { name, make } of things) if (name !== 'jeep') out.push([row, name, make(scene)]); // (the UTV comes from its own Blender scene)
  }
  out.push(['chickens', 'hen-military', makeHen(scene, { soldier: true })], ['chickens', 'hen-farmer', makeHen(scene, { farmer: true })]);
  out.push(...crops(scene).made.map(([name, node]) => ['items', name, node]), ['trees', 'pine', pine(scene)]);
  return out;
}

const ROOMS = { pen: 'station-pen', changing: 'changing-room', dock: 'coop-dock', lab: 'lab', workbench: 'workbench', door: 'door' };

function stationThings(scene) {
  const out = Object.entries(ROOMS).map(([node, name]) => ['station', name, scene.rootNodes.find(n => n.name === node)]);
  const room = scene.rootNodes.find(n => n.name === 'station');
  room.getChildMeshes().filter(m => m.name === 'space' || m.name === 'star').forEach(m => m.dispose()); // (the sky is the world's)
  return [...out, ['station', 'station-room', room]];
}

// The person, the vehicles and the ships, measured as the game draws them; their models are in Blender already.
async function drawnFromFiles(scene, sizes) {
  const person = makePerson(scene);
  await until(() => seen(person).length > 0);
  const stand = person.explorer.state.groups.find(g => g.name === 'Kid_Stand'); // (standing, as he does when he is not moving)
  stand.start(false, 1, stand.from, stand.from);
  stand.goToFrame(stand.from);
  sizes.person = measure(person);
  const utv = makeJeep(scene, { hen: false }), bike = makeCruiser(scene), ship = buildBlueShip(scene, { cell: SITE.ship.cell });
  await Promise.all([utv.ready, bike.ready, ship.ready]);
  sizes.utv = measure(utv);
  sizes['hover-bike'] = measure(bike);
  sizes['small-ship-shut'] = measure(ship);
  for (const door of [ship.bay, ship.canopy]) door.set(true, true);
  sizes['small-ship-open'] = measure(ship);
  [person, utv, bike, ship].forEach(n => n.dispose());
}

async function bigShip(sizes) {
  const mine = s => s.meshes.filter(m => /^(ship|engines)$/.test(m.name) && m.getTotalVertices() > 0);
  const scene = await open('orbit', s => s && mine(s).length >= 4);
  sizes['big-ship'] = sizeOf(mine(scene));
}

async function pack(scene, list, sizes) {
  const roots = new Set();
  for (const [row, name, thing] of list) {
    const node = lift(thing), top = new B.TransformNode(`scale|${row}|${name}`, scene);
    sizes[name] = measure(node);
    node.parent = top;
    for (const m of node.getDescendants(false)) if (m.getTotalVertices?.() > 0 && !(m.visibility > 0 && m.isEnabled())) m.setEnabled(false);
    roots.add(top);
  }
  const mine = node => { for (let n = node; n; n = n.parent) if (roots.has(n)) return true; return false; };
  const data = await B.GLTF2Export.GLBAsync(scene, 'things', { shouldExportNode: node => mine(node) && node.isEnabled() });
  roots.forEach(n => n.dispose());
  return data.glTFFiles['things.glb'];
}

export async function save(to = null) {
  const sizes = {}, files = {};
  const farm = await open('farm', s => s?.meshes.some(m => m.name === 'trunk' && m.thinInstanceCount > 0));
  Object.assign(sizes, farmLand(farm));
  await drawnFromFiles(farm, sizes);
  files['scale-things.glb'] = await pack(farm, farmThings(farm), sizes);
  const station = await open('station', s => s?.rootNodes.some(n => n.name === 'workbench'));
  files['scale-rooms.glb'] = await pack(station, stationThings(station), sizes);
  await bigShip(sizes);
  files['scale-things.json'] = new Blob([JSON.stringify({ units: UNITS, crop: FARM.fields.tall, sizes }, null, 1)]);
  for (const [name, file] of Object.entries(files)) {
    if (to) await fetch(to + name, { method: 'POST', body: file });
    else Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name }).click();
  }
  return sizes;
}
