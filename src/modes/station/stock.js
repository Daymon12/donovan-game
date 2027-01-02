// What the catalog has, and how each thing gets onto a board and off it again. Building from it costs nothing. CATALOG: its categories, each
// { id, name (shown), things: [names] }; NAMES: what each thing is called on the screen; THINGS: for each name what it is (how: the rule it goes by) and
// how much room it takes. createStock(scene, { boards, site, turf }, game) gives { model(name) (to look at: no kind, so no tap or scanner finds it),
// size(name), lands(name, at, turn (a building's or a storage's)) ({ at, turn, cells ({ x, z, w, d, bad }, on the board), ok }: where it would stand let
// go there), put(name, land, like (a chicken's own colour and job)) (the thing's record, or null), take(records) (off the board; gives what puts them
// back) }. A put and a take are each one step to undo (site.history).
import { looseCrates, looseOf } from '../../core/home.js';
import { cropsOf } from '../../core/crops.js';
import { RULES } from '../../core/rules.js';
import { fencesOf, GATES, gateTouches, placedOf, standFence, standFirst, storagesOf } from '../../core/storage.js';
import { makeFarmBuilding, SHAPES } from '../../kit/farm-buildings.js';
import { makeHen } from '../../kit/hen.js';
import { modelRoot, place } from '../../kit/paint.js';
import { thing as makeThing } from '../../kit/site/cargo.js';
import { insidePen, pennedIn, pensOf } from '../../kit/site/coop.js';
import { makeFence } from '../../kit/site/fences.js';
import { DIRT, footCells } from '../../kit/site/ground.js';
import { makeStorage } from '../../kit/site/storage.js';
import { TUNING as SITE } from '../../kit/site/tuning.js';
import { TUNING } from './tuning.js';

const building = kind => ({ how: 'building', w: SHAPES[kind].w, d: SHAPES[kind].d });
const hen = age => ({ how: 'hen', age, w: age ? 34 : 22, d: age ? 34 : 22 }), fence = () => ({ how: 'fence', w: SITE.fence.w, d: 8 });
const crate = slot => ({ how: 'loose', slot, w: 2 * SITE.crate.r, d: 2 * SITE.crate.r });
const single = item => ({ how: 'loose', slot: { item, count: 1, single: true }, w: 26, d: 26 });
export const THINGS = Object.freeze({
  barn: building('barn'), pen: building('pen'), school: building('school'), military: building('military'),
  storage: { how: 'storage', w: 2 * SITE.storage.solid, d: 2 * SITE.storage.solid },
  chicken: hen(1), chick: hen(0),
  fence: fence(), 'metal-fence': fence(), gate: fence(), 'double-gate': { ...fence(), w: 2 * SITE.fence.w },
  'chicken-hay': { how: 'crop', w: 44, d: 44 }, 'seed-bag': single('seed-bag'), hay: single('hay'),
  crate: crate({ item: null, count: 0, made: true }), logs: crate({ item: 'log', count: 5 }), rocks: crate({ item: 'rock', count: 5 }),
  log: single('log'), rock: single('rock'), egg: single('egg'),
});
export const CATALOG = Object.freeze([
  { id: 'buildings', name: 'Buildings', things: ['barn', 'pen', 'school', 'military', 'storage'] },
  { id: 'animals', name: 'Animals', things: ['chicken', 'chick'] },
  { id: 'fences', name: 'Fences', things: ['fence', 'metal-fence', 'gate', 'double-gate'] },
  { id: 'plants', name: 'Plants', things: ['chicken-hay', 'seed-bag', 'hay'] },
  { id: 'supplies', name: 'Supplies', things: ['logs', 'rocks', 'crate', 'log', 'rock', 'egg'] },
]);

export const NAMES = Object.freeze({
  barn: 'Barn', pen: 'Chicken pen', school: 'School', military: 'Military', storage: 'Storage', chicken: 'Chicken', chick: 'Chick',
  fence: 'Wood fence', 'metal-fence': 'Metal fence', gate: 'Gate', 'double-gate': 'Double gate', 'chicken-hay': 'Planted hay', 'seed-bag': 'Seed bag',
  hay: 'Hay', crate: 'Empty crate', logs: 'Crate of logs', rocks: 'Crate of rocks', log: 'Log', rock: 'Rock', egg: 'Egg',
});

function makeHay(scene) {
  const node = modelRoot('hay-patch', scene), soil = node.material('#6b4526', { shine: 0 }), stalk = node.material('#e3c159', { shine: 0 });
  place(BABYLON.MeshBuilder.CreateBox('soil', { width: 44, height: 4, depth: 44 }, scene), soil, node, 0, 2, 0);
  for (const x of [-13, 0, 13]) for (const z of [-13, 0, 13]) {
    place(BABYLON.MeshBuilder.CreateBox('stalk', { width: 8, height: 22, depth: 8 }, scene), stalk, node, x, 14, z);
  }
  return node;
}

function modelOf(scene, game, name) {
  const { how, slot, age } = THINGS[name];
  const node = how === 'building' ? makeFarmBuilding(name, scene) : how === 'storage' ? makeStorage(scene) : how === 'hen' ? makeHen(scene, { color: 0, age })
    : how === 'fence' ? makeFence(scene, { kind: name, len: THINGS[name].w }) : how === 'crop' ? makeHay(scene) : makeThing(scene, game.lists, game.save, slot);
  if (slot && !slot.single) { // (open, so he sees which crate it is)
    node.setOpen(true);
    for (const k of slot.item ? [-1, 0, 1] : []) {
      const piece = makeThing(scene, game.lists, game.save, { item: slot.item, count: 1, single: true });
      piece.parent = node;
      piece.position.set(k * 3, 17 + (k ? 0 : 7), k * 8);
    }
  }
  for (const part of [node, ...node.getDescendants?.() ?? []]) Object.assign(part, { kind: null, isPickable: false });
  return node;
}

// Where each would stand on a board.
function createLands({ boards, site, turf }) {
  const { station } = site, pad = 6;
  const keep = (at, w, d) => { // (all of it on the board it is over)
    const b = boards.at(at.x, at.z), hold = (v, lo, hi, size) => Math.max(lo + size / 2 + pad, Math.min(hi - size / 2 - pad, v));
    return { x: Math.round(hold(at.x, b.x0, b.x1, w)), z: Math.round(hold(at.z, b.z0, b.z1, d)) };
  };
  const judged = (at, turn, cells, ok = true) => {
    const fine = ok && !cells.some(c => c.bad);
    return { at, turn, ok: fine, cells: fine || cells.some(c => c.bad) ? cells : cells.map(c => ({ ...c, bad: true })) };
  };
  const inCell = (c, p) => Math.abs(p.x - c.x) <= c.w / 2 && Math.abs(p.z - c.z) <= c.d / 2;
  const solid = (size, want, name, turn = 0) => {
    const [w, d] = Math.round(turn / (Math.PI / 2)) % 2 ? [size.d, size.w] : [size.w, size.d];
    const at = keep(want, w, d), lying = looseOf(station), pens = pensOf(station);
    return judged(at, turn, footCells(site, at, w, d).map(c => ({ ...c, bad: c.bad || !boards.at(c.x, c.z) || pens.some(p => insidePen(p, c))
      || lying.some(p => inCell(c, p)) })));
  };
  const small = ({ w, d }, want, ok) => {
    const at = keep(want, w, d);
    return judged(at, 0, [{ ...at, w, d, bad: site.blockers.blocked(at.x, at.z) }], ok);
  };
  return {
    building: solid, storage: solid,
    hen(thing, at) {
      const pen = site.pens?.at(at), many = site.save.chickens.filter(c => c.roam?.station === station.id).length;
      const land = small(thing, at, (!pen || site.farmyard.coop.room(pen)) && many < TUNING.catalog.hens);
      return { ...land, cells: land.cells.map(c => ({ ...c, round: true })) }; // (what lives has a ring)
    },
    loose: (thing, at) => small(thing, at, !!thing.slot.single || looseCrates(station) < RULES.looseAtFirst),
    crop(thing, want) {
      const { i, j } = boards.grid.square(want.x, want.z), at = boards.grid.middle(i, j), key = `${i},${j}`;
      const clear = boards.grid.on(i, j) && !cropsOf(station)[key] && !site.blockers.blocked(at.x, at.z);
      return { ...judged(at, 0, [{ ...at, w: turf.size, d: turf.size }], clear), key };
    },
    fence(thing, want, name) { // (only between two layers of the land, or a layer and the bare board)
      const to = site.fences.goes(want, name), ok = !!to && !(GATES.includes(name) && gateTouches(station, to)), at = to ?? want;
      return { ...judged({ x: at.x, z: at.z }, to?.turn ?? 0, [to?.turn ? { ...at, w: 14, d: to.len } : { ...at, w: to?.len ?? thing.w, d: 14 }], ok), to };
    },
  };
}

export function createStock(scene, parts, game) {
  const { boards, site, turf } = parts, { station, followers } = site, { save } = game, lands = createLands(parts);
  const redraw = () => {
    for (const part of [turf, site.placed, site.storages, site.fences, site.cargo, site.farmyard.fields]) part.refresh();
    game.keep();
  };
  const out = (list, one) => { const i = list.indexOf(one); if (i >= 0) list.splice(i, 1); return i >= 0; };
  // One record off the board; gives what puts it back, or null when it is not there.
  const off = one => {
    for (const list of [placedOf(station), storagesOf(station), fencesOf(station), looseOf(station)]) {
      if (!list.includes(one)) continue;
      const hens = list === placedOf(station) && one.kind === 'pen' ? pennedIn(save, one) : []; // (a pen's chickens stay, loose)
      for (const c of hens) { const { x, z } = followers.node(c.id)?.position ?? c.roam; c.roam = { station: station.id, x, z }; }
      out(list, one);
      return () => {
        const now = [[placedOf, 'id'], [storagesOf, 'slots']].find(([, key]) => key in one)?.[0];
        (now ? now(station) : one.item !== undefined ? looseOf(station) : fencesOf(station)).push(one);
        for (const c of hens) if (save.chickens.includes(c) && c.roam) c.roam.pen = one.id;
      };
    }
    const key = Object.keys(cropsOf(station)).find(k => cropsOf(station)[k] === one);
    if (key) { delete cropsOf(station)[key]; return () => { cropsOf(station)[key] = one; }; }
    if (!save.chickens.includes(one)) return null;
    const { x, z } = followers.node(one.id)?.position ?? one.roam;
    followers.remove(one.id);
    out(save.chickens, one);
    return () => { Object.assign(one.roam, { x, z }); save.chickens.push(one); followers.add(one.id, one.roam); };
  };
  const take = (records, undoable = true) => {
    const back = records.map(off).filter(Boolean);
    if (!back.length) return false;
    redraw();
    if (undoable) site.history?.record({ undo() { back.reverse().forEach(f => f()); redraw(); } });
    return true;
  };
  const stand = {
    building: (name, { at, turn }) => { standFirst(station, name, { ...at, turn }); return placedOf(station).at(-1); },
    storage: (name, { at, turn }) => { standFirst(station, 'storage', { ...at, turn }); return storagesOf(station).at(-1); },
    fence: (name, { to }) => standFence(station, to),
    loose(name, { at }) { looseOf(station).push({ ...THINGS[name].slot, ...at }); return looseOf(station).at(-1); },
    crop: (name, { key }) => (cropsOf(station)[key] = { kind: name, wet: false, ms: 0 }),
    hen(name, { at }, like) {
      station.bought = (station.bought ?? 0) + 1;
      const one = { id: `${station.id}-hen-${station.bought}`, color: station.bought % 7, xp: 0, age: THINGS[name].age, soldier: false, farmer: false,
        ...like, at: 'station', roam: { station: station.id, ...at } }, pen = site.pens?.at(at);
      save.chickens.push(one);
      followers.add(one.id, one.roam);
      if (pen) site.pens.enter(one.id, pen);
      return one;
    },
  };
  return {
    model: name => modelOf(scene, game, name),
    size: name => Math.max(THINGS[name].w, THINGS[name].d),
    lands: (name, at, turn) => (boards.at(at.x, at.z) ? lands[THINGS[name].how](THINGS[name], at, name, turn) : null),
    put(name, land, like) {
      if (!land?.ok) return null;
      // (hay needs dirt: the square is dug for it, and is as it was again when it is undone)
      const was = THINGS[name].how === 'crop' ? turf.ground?.colourAt(land.at) ?? 'blank' : null, digs = was && !DIRT.includes(was);
      if (digs) turf.paint(land.at, 'brown');
      const one = stand[THINGS[name].how](name, land, like);
      redraw();
      site.history?.record({ undo() { take([one], false); if (digs) turf.paint(land.at, was); } });
      return one;
    },
    hensLeft: () => TUNING.catalog.hens - save.chickens.filter(c => c.roam?.station === station.id).length,
    // Animals set down together, one step to undo: [{ name, find() (where it would stand, or null) }]. All of them, or none (false).
    putHens(list) {
      const all = [];
      for (const { name, find } of list) {
        const land = find();
        if (!land?.ok) { if (all.length) take(all, false); return false; }
        all.push(stand.hen(name, land));
      }
      redraw();
      site.history?.record({ undo() { take(all, false); } });
      return true;
    },
    take,
  };
}
