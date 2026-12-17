// Tests src/kit/packed.js (S520): the ship and planet files as the exporter wrote them read whole: every corner is a real place, the ship
// is its size, the engines are added light, and facets keep their own colours.
import { readFileSync } from 'node:fs';
import { run, assert } from './helpers/station-world.mjs';
import { arraysOf, createPainter, readPack } from '../src/kit/packed.js';
import { BIG } from '../src/modes/orbit/tuning.js';

const read = name => {
  const b = readFileSync(new URL(`../assets/orbit/${name}.bin`, import.meta.url));
  return readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};
const ship = read('ship'), planet = read('planet'), farm = read('farm');

run({
  'every part of the files is whole: its corners point at its own places, and its kind is known': () => {
    for (const part of [...ship.parts, ...planet.parts, ...farm.parts]) {
      assert.ok(['lit', 'glow', 'glass', 'add'].includes(part.kind), part.name);
      assert.equal(part.count % 3, 0);
      assert.ok(part.corners.every(c => c < part.verts), part.name);
    }
  },
  'the ship has its hull, the nubs and grid of the projector, its engines, and is 18 metres long as first made, times BIG (S540, S542)': () => {
    const names = new Set(ship.parts.map(p => p.name));
    for (const name of ['ship', 'nub-left', 'nub-right', 'name-1', 'name-20', 'name-A', 'name-L', 'engines']) assert.ok(names.has(name), name);
    assert.equal(ship.parts.find(p => p.name === 'engines').kind, 'add');
    let from = Infinity, to = -Infinity;
    for (const p of ship.parts.filter(q => q.name === 'ship')) {
      for (let i = 0; i < p.places.length; i += 4) {
        const x = p.middle[0] + p.places[i] * p.scale;
        from = Math.min(from, x);
        to = Math.max(to, x);
      }
    }
    const long = to - from;
    assert.ok(long > 16 * BIG && long < 22 * BIG, `${long}`);
  },
  'the planet is a belt at its radius, and each facet comes out as three corners of one colour': () => {
    const part = planet.parts.find(p => p.name === 'land-18'), { positions, colors, indices, normals } = arraysOf(part);
    assert.equal(positions.length, part.count * 3);
    assert.equal(indices.length, part.count);
    assert.equal(normals, null, 'the card works out flat ones');
    for (let i = 0; i < part.count; i += 3) {
      const away = Math.hypot(...positions.slice(i * 3, i * 3 + 3));
      assert.ok(away > planet.radius * 0.98 && away < planet.radius * 1.06, `${away}`);
      assert.deepEqual(colors.slice(i * 4, i * 4 + 4), colors.slice(i * 4 + 8, i * 4 + 12));
    }
  },
  'parts of one kind share one material, and light that is added never hides what is behind it': () => {
    const scene = new BABYLON.Scene({}), painter = createPainter(scene);
    const [a, b] = ship.parts.filter(p => p.kind === 'lit').map(p => painter.mesh(p, null));
    assert.equal(a.material, b.material);
    const glow = painter.mesh(ship.parts.find(p => p.name === 'engines'), null);
    assert.ok(glow.material.disableDepthWrite && glow.material.disableLighting);
    scene.dispose();
  },
  'the land cut out of the farm lies on the blue grid, not past it; its mountains are faint blue light, the rest solid (S524, S525)': () => {
    const box = parts => {
      const least = [1e9, 1e9, 1e9], most = [-1e9, -1e9, -1e9];
      for (const p of parts) arraysOf(p).positions.forEach((q, i) => { least[i % 3] = Math.min(least[i % 3], q); most[i % 3] = Math.max(most[i % 3], q); });
      return { least, most };
    };
    const land = box(farm.parts), { cell, border, most } = ship.grid;
    assert.ok(land.most[2] < 0.1 && Math.abs(farm.middle[2] - (ship.edge[2] - border)) < 1e-3, 'its back along the squares, inside the border (S526)');
    assert.ok(Math.abs(farm.half[0] * 2 - most[0] * cell) < 0.1 && Math.abs(farm.half[1] * 2 - most[1] * cell) < 0.1, 'enough for the biggest grid (S528)');
    assert.ok(land.most[1] > 0.4 * BIG, `standing up, not flat (${land.most[1]})`);
    assert.ok(land.least[1] > -0.01 && land.most[1] < 2 * BIG, `${land.least[1]} ${land.most[1]}`);
    const clear = farm.parts.filter(p => p.kind === 'glass');
    assert.ok(clear.length && clear.every(p => p.colours.every((c, i) => i % 4 !== 3 || c < 50)), 'barely showing');
    assert.ok(farm.parts.some(p => p.kind === 'lit'));
  },
  'the ship is drawn as big as the owner\'s figure of the player in the file says, and the game numbers agree (S541)': () => {
    assert.ok(Math.abs(ship.big - BIG) < 1e-3, `export says ${ship.big}, src/modes/orbit/tuning.js says ${BIG.toFixed(4)}: set BIG there`);
  },
  'a file that is not one of these is refused': () => {
    assert.throws(() => readPack(new ArrayBuffer(16)), /not a packed model/);
  },
});
