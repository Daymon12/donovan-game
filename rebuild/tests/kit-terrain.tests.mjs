// Tests a map's land as points (S397, S405, G31, G33): reading the Blender export (src/kit/site/terrain.js), heights, cutting one
// layer at a time, no-cut points, building on tan only and planting on brown only, saving cuts; drawing the ground model
// exactly as modelled (src/kit/site/ground-mesh.js), the map's ground (src/kit/site/terrain-ground.js); and the real exported
// map and ground model (assets/maps/chicken-planet.bin, chicken-planet-ground.bin).
import { readFileSync } from 'node:fs';
import fixture from './helpers/fixture.cjs';
import { install as installBabylon } from './helpers/fake-babylon.mjs';

const { run, assert } = fixture;
installBabylon();
const T = await import('../src/kit/site/terrain.js');
const { readGround, packGround, chunkArrays, createGroundMesh } = await import('../src/kit/site/ground-mesh.js');
// A made-up ground model: two squares (20 across, named by their middles 1,1 and 2,1), two triangles each, grass coloured.
const model = () => [[1, 1], [2, 1]].flatMap(([si, sj]) => {
  const x0 = si * 20 - 10, x1 = x0 + 20, z0 = sj * 20 - 10, z1 = z0 + 20;
  return [[x0, 10, z0, x1, 10, z0, x1, 10, z1], [x0, 10, z0, x1, 10, z1, x0, 10, z1]]
    .map(corners => ({ corners, colour: [10, 200, 30], never: 0, si, sj }));
});
const { TUNING } = await import('../src/kit/site/tuning.js');
const { createTerrainGround } = await import('../src/kit/site/terrain-ground.js');
const { TIPS, chooseTip } = await import('../src/core/ground.js');
const { KIND, NOCUT } = T;

// A made-up map 7 x 7 points every 10 (x and z from 0 to 60): grass at height 10, with a brown strip (x 40), a tan corner
// (x 0..10, z 0..10, height 0), a river point (x 60, z 30) and a no-cut grass point (x 30, z 60).
function makeMap() {
  const cols = 7, rows = 7, heights = [], kinds = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const tan = i <= 1 && j <= 1, brown = i === 4;
      kinds.push(tan ? KIND.tan : brown ? KIND.brown : KIND.green);
      heights.push(tan ? 0 : brown ? 6 : 10);
    }
  }
  kinds[3 * cols + 6] = KIND.water | NOCUT;
  kinds[6 * cols + 3] = KIND.green | NOCUT;
  return T.readMap(T.packMap({ cols, rows, x0: 0, z0: 0, step: 10, heights, kinds }));
}
const at = (map, x, z) => T.pointNear(map, x, z);
const square = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

run({
  'a map file reads back as its points: size, heights and what each point is': () => {
    const map = makeMap();
    assert.deepStrictEqual([map.cols, map.rows, map.x0, map.z0, map.step], [7, 7, 0, 0, 10]);
    assert.strictEqual(T.surfaceAt(map, at(map, 0, 0)), 'tan');
    assert.strictEqual(T.surfaceAt(map, at(map, 40, 20)), 'brown');
    assert.strictEqual(T.surfaceAt(map, at(map, 30, 30)), 'green');
    assert.strictEqual(T.surfaceAt(map, at(map, 60, 30)), 'water');
    assert.strictEqual(T.heightAt(map, 30, 30), 10);
    assert.strictEqual(T.heightAt(map, 5, 0), 0);
    assert.strictEqual(T.heightAt(map, 15, 0), 5, 'between a tan and a grass point the ground is half way');
    assert.throws(() => T.readMap(new ArrayBuffer(24)), /not a map/);
  },
  'cutting grass with a tan tip sinks it to brown, then to tan, and no further (S402)': () => {
    const map = makeMap(), shape = square(20, 20, 30, 30), p = at(map, 20, 20);
    assert.strictEqual(T.cutShape(map, shape, 'tan').length, 4, 'the four points of the shape, edges included');
    assert.strictEqual(T.surfaceAt(map, p), 'brown');
    assert.strictEqual(T.pointHeight(map, p), TUNING.ground.layers.brown);
    T.cutShape(map, shape, 'tan');
    assert.strictEqual(T.surfaceAt(map, p), 'tan');
    assert.strictEqual(T.pointHeight(map, p), TUNING.ground.layers.tan);
    assert.deepStrictEqual(T.cutShape(map, shape, 'tan'), [], 'tan is the bottom');
  },
  'a brown tip cuts grass to brown but never past it; grass is never laid by a cut': () => {
    const map = makeMap(), shape = square(20, 20, 20, 20);
    T.cutShape(map, shape, 'brown');
    assert.deepStrictEqual(T.cutShape(map, shape, 'brown'), []);
    assert.deepStrictEqual(T.cutShape(map, shape, 'green'), []);
    assert.strictEqual(T.surfaceAt(map, at(map, 20, 20)), 'brown');
  },
  'rivers, rock, no-cut ground and points with no ground never change (S399, S404)': () => {
    const map = makeMap();
    assert.deepStrictEqual(T.cutShape(map, square(60, 30, 60, 30), 'tan'), []);
    assert.deepStrictEqual(T.cutShape(map, square(30, 60, 30, 60), 'tan'), []);
    assert.ok(T.noCut(map, at(map, 60, 30)) && T.noCut(map, at(map, 30, 60)) && !T.noCut(map, at(map, 30, 30)));
  },
  'a 45 degree shape takes the points on its side of the diagonal and on it': () => {
    const map = makeMap(), half = [[0, 20], [20, 20], [0, 40]];
    const got = T.pointsIn(map, half).map(p => [map.x0 + (p % map.cols) * 10, Math.floor(p / map.cols) * 10]);
    assert.deepStrictEqual(got.sort(), [[0, 20], [0, 30], [0, 40], [10, 20], [10, 30], [20, 20]].sort());
  },
  'buildings only on flat tan that is not no-cut (G31, S401, S404)': () => {
    const map = makeMap();
    assert.ok(T.canBuild(map, square(0, 0, 10, 10)), 'the tan corner');
    assert.ok(!T.canBuild(map, square(0, 0, 20, 10)), 'reaching onto grass');
    assert.ok(!T.canBuild(map, square(40, 0, 40, 20)), 'brown is for planting');
    const cut = square(20, 20, 30, 30);
    T.cutShape(map, cut, 'tan');
    T.cutShape(map, cut, 'tan');
    assert.ok(T.canBuild(map, cut), 'grass cut down to tan');
    assert.ok(!T.canBuild(map, square(200, 200, 210, 210)), 'off the map');
  },
  'seeds only on brown that is not no-cut (G33, S401)': () => {
    const map = makeMap();
    assert.ok(T.canPlant(map, 40, 30));
    assert.ok(!T.canPlant(map, 0, 0), 'tan');
    assert.ok(!T.canPlant(map, 30, 30), 'grass');
    assert.ok(!T.canPlant(map, 60, 30), 'water');
    assert.ok(!T.canPlant(map, -50, 0), 'off the map');
    T.cutShape(map, square(20, 20, 20, 20), 'brown');
    assert.ok(T.canPlant(map, 20, 20), 'grass cut to brown');
  },
  'only cuts are saved, and they come back on a fresh map; a saved cut on a no-cut point is ignored': () => {
    const map = makeMap();
    T.cutShape(map, square(20, 20, 20, 20), 'tan');
    T.cutShape(map, square(20, 20, 20, 20), 'tan');
    const saved = T.cutsOf(map);
    assert.deepStrictEqual(saved, { [at(map, 20, 20)]: 2 });
    const again = makeMap();
    T.applyCuts(again, { ...saved, [at(again, 60, 30)]: 1, 99999: 1 });
    assert.strictEqual(T.surfaceAt(again, at(again, 20, 20)), 'tan');
    assert.strictEqual(T.surfaceAt(again, at(again, 60, 30)), 'water');
  },
  'a ground model reads back, draws its triangles as modelled, and a cut square is drawn sunk in place of its piece (ground-mesh.js)': () => {
    const ground = readGround(packGround(model())), scene = new BABYLON.Scene(new BABYLON.Engine());
    assert.strictEqual(ground.count, 4);
    assert.deepStrictEqual([...ground.colours.slice(0, 3)], [10, 200, 30]);
    const arrays = chunkArrays(ground, [0, 1, 2, 3], new Map(), 20);
    assert.strictEqual(arrays.positions.length, 4 * 9, 'every triangle as modelled');
    const dug = { top: 0, rim: 10, colour: '#c9a46b' }, cutAt = (si, sj) => (si === 1 && sj === 1 ? dug : null);
    const sunk = chunkArrays(ground, [0, 1, 2, 3], new Map([['1,1', dug]]), 20, cutAt);
    assert.strictEqual(sunk.positions.length, 2 * 9 + 5 * 6 * 3, 'its square\'s two triangles out; its floor and four dirt walls in');
    const both = { top: 0, rim: 10, colour: '#c9a46b' }, two = new Map([['1,1', both], ['2,1', both]]);
    const side = chunkArrays(ground, [0, 1, 2, 3], two, 20, (si, sj) => two.get(`${si},${sj}`) ?? null);
    assert.strictEqual(side.positions.length, 2 * (1 + 3) * 6 * 3, 'no wall between two squares cut as deep');
    let cut = null;
    const view = createGroundMesh(scene, ground, { size: 20, cutOf: (si, sj) => (si === 1 && sj === 1 ? cut : null) });
    const before = [...view.meshes.values()][0];
    assert.ok(before.isGround, 'a tap on it walks him there');
    cut = { top: 0, colour: '#c9a46b' };
    view.refresh([[1, 1]]);
    assert.ok(before.disposed && [...view.meshes.values()][0] !== before, 'its chunk drawn again');
    view.dispose();
    assert.throws(() => readGround(new ArrayBuffer(8)), /not a ground/);
  },
  'the map\'s ground cuts the square under the shovel one layer, keeps it in the place, and builds only on tan (terrain-ground.js)': () => {
    const map = makeMap(), station = { open: true }, save = { player: 'p', shovelTip: 'tan' };
    const grid = { size: 20, square: (x, z) => ({ i: Math.round(x / 20), j: Math.round(z / 20) }),
      middle: (i, j) => ({ x: i * 20, z: j * 20 }), paintable: () => true };
    const scene = new BABYLON.Scene(new BABYLON.Engine()), model$ = () => readGround(packGround(model()));
    const ground = createTerrainGround(scene, { save, station }, grid, map, model$());
    assert.strictEqual(ground.colourAt({ x: 20, z: 20 }), 'green');
    assert.ok(ground.brush({ x: 20, z: 20 }), 'grass cut to brown');
    assert.strictEqual(ground.colourAt({ x: 20, z: 20 }), 'brown');
    assert.ok(Object.keys(station.cuts).length >= 4, 'kept in the place');
    assert.ok(ground.plantable({ x: 20, z: 20 }));
    assert.ok(!ground.dirt({ x: 20, z: 20, w: 18, d: 18 }), 'not yet tan');
    ground.brush({ x: 20, z: 20 });
    assert.ok(ground.dirt({ x: 20, z: 20, w: 18, d: 18 }), 'cut to tan: a building fits');
    assert.ok(ground.heightAt(20, 20) < 1);
    ground.brush({ x: 60, z: 30 });
    assert.strictEqual(ground.colourAt({ x: 60, z: 30 }), 'water', 'the river never changes, even in a square that is cut');
    assert.deepStrictEqual(TIPS, ['tan', 'brown'], 'the shovel only cuts: no grass or grey to lay (S407)');
    assert.ok(!chooseTip(save, 'green') && !chooseTip(save, 'grey'));
    const again = createTerrainGround(scene, { save, station }, grid, makeMap(), model$());
    assert.strictEqual(again.colourAt({ x: 20, z: 20 }), 'tan', 'the cuts come back on the next visit');
    const stroke = again.stroke('brown');
    stroke.over({ x: 10, z: 10 });
    stroke.end();
    again.dispose();
    ground.dispose();
  },
  'the exported map: the tan yard at height 0 round the middle, a river, and grass, brown and tan all present': () => {
    const bytes = readFileSync(new URL('../assets/maps/chicken-planet.bin', import.meta.url));
    const map = T.readMap(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
    assert.strictEqual(map.step, 20);
    assert.ok(Math.abs((map.x0 - 30) % 20) === 0 && Math.abs((map.z0 - 30) % 20) === 0,'its points line up with the farm\'s 60 squares');
    assert.strictEqual(T.surfaceAt(map, T.pointNear(map, 0, 0)), 'tan');
    assert.strictEqual(T.heightAt(map, 0, 0), 0);
    const seen = new Set();
    for (let p = 0; p < map.cols * map.rows; p++) seen.add(T.surfaceAt(map, p));
    for (const kind of ['tan', 'brown', 'green', 'water']) assert.ok(seen.has(kind), kind);
    const model = readFileSync(new URL('../assets/maps/chicken-planet-ground.bin', import.meta.url));
    const ground = readGround(model.buffer.slice(model.byteOffset, model.byteOffset + model.length));
    assert.ok(ground.count > 1000, 'the ground model is there, split on the squares');
    for (let t = 0; t < ground.count; t += 997) { // (each triangle lies in the square it names)
      const xs = [0, 3, 6].map(k => ground.corners[9 * t + k]), zs = [2, 5, 8].map(k => ground.corners[9 * t + k]);
      assert.ok(xs.every(x => Math.abs(x - ground.si[t] * 60) <= 30.01) && zs.every(z => Math.abs(z - ground.sj[t] * 60) <= 30.01), `triangle ${t}`);
    }
  },
});
