// The new station with its real file, for its tests (mode-station.tests.mjs, mode-station-flying.tests.mjs): ready() gives it all built, and what a
// finger and his feet do there.
import { readFileSync } from 'node:fs';
import { assert, lists, newSave } from './site-world.mjs';
import { K, makeStation } from '../../src/modes/station/index.js';

export const fromDisk = async url => {
  const b = readFileSync(new URL(`../../${url}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
};
// (places here are Blender's x and y, in metres, as the exporter's MIDDLE has them)
export const X = 11, Y = 0.5;
export async function ready(save = newSave()) {
  const scene = new BABYLON.Scene({}), place = makeStation(fromDisk), kept = [];
  const game = { save, lists, keep: () => kept.push(1) };
  place.enter({ scene, ui: document.createElement('div'), game, args: {}, cleanup() {} });
  const s = place.parts;
  assert.equal(await s.loading, true, s.error);
  for (let i = 0; i < 60; i++) place.update(16);
  assert.ok(s.ready);
  const p = s.player.position, at = () => ({ x: p.x * K + X, y: p.z * K + Y, high: p.y * K + 37.7 - 10.87 });
  const put = (x, y, level) => { const [a, b] = [(x - X) / K, (y - Y) / K]; p.set(a, s.floors.at(level, a, b).y, b); s.level = level; };
  const to = (x, y) => ({ x: (x - X) / K, z: (y - Y) / K }), frames = n => { for (let i = 0; i < n; i++) place.update(16); };
  const walk = (x, y, ms = 30000) => {
    s.walker.goTo({ x: (x - X) / K, z: (y - Y) / K });
    for (let t = 0; t < ms && s.walker.walking; t += 16) place.update(16);
    return at();
  };
  // (the top screen: a tap on a spot of its sheet, in shares from its top left)
  const onSheet = (u, v) => {
    const { at: m, up, wide, high } = s.sheets.boards, a = (0.5 - v) * high;
    const point = { x: (m[0] + up[0] * a) / K, y: (m[1] + up[1] * a - s.floors.base) / K, z: (m[2] + (u - 0.5) * wide) / K };
    scene.pickResult = { hit: true, pickedMesh: s.screens.nodes.boards, pickedPoint: point };
  };
  const tapAt = (u, v, type = 'tap') => {
    onSheet(u, v);
    s.site.actions.handle({ type, x: 1, y: 1 });
  };
  const tapTop = (what, type) => tapAt(...what, type), pick = n => tapAt(0.2 + 0.3 * (n % 3), n < 3 ? 0.25 : 0.75);
  // (a finger on a thing of the top deck or its screen, drawn to a spot of the file seen from straight above, or back to one of the circles)
  const over = ({ x, z }) => { scene.pickResult = null; s.rayAt = () => ({ origin: { x, y: 2000, z }, direction: { x: 0, y: -1, z: 0 } }); };
  const finger = type => s.gesture({ type, x: 1, y: 1 });
  const drag = (from, goal) => {
    if (typeof from === 'number') scene.pickResult = { hit: true, pickedMesh: s.favorites.nodes[from], pickedPoint: {} };
    else onSheet(...from);
    s.rayAt = () => ({ origin: { x: 0, y: 2000, z: 0 }, direction: { x: 0, y: -1, z: 0 } });
    const took = finger('hold');
    over(goal);
    finger('holdMove');
    const land = s.placing.land;
    finger('holdEnd');
    finger('release');
    return took && { land };
  };
  return { scene, place, s, at, drag, finger, over, put, walk, to, frames, save, kept, game, tapTop, pick };
}
// Where each spot is on the top screen: the ship's front up, its right side (the file's left boards) right.
export const SPOT = [[0.8, 0.25], [0.8, 0.75], [0.2, 0.25], [0.2, 0.75]];
// The six squares of a view with an arrow back.
export const TILE = n => [0.3 + 0.28 * (n % 3), n < 3 ? 0.28 : 0.72];
export const TOP = 38.59 - 10.87, BOARD = 37.7 - 10.87;
export const near = (got, x, y, high) => assert.ok(Math.hypot(got.x - x, got.y - y) < 0.5 && Math.abs(got.high - high) < 0.15, JSON.stringify(got));

export const tapPick = s => s.garage.pick('jeep');
