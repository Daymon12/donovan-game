// The board a capsule opens (S697, S705, S706): a capsule set on the pod (station.pod) opens, and everything in it stands out on the board;
// taken off, everything on the board goes back into it, like a briefcase. It does not choose. A capsule that held a whole board holds
// { kind: 'board', vehicles: { jeep, cruiser, tractor, trailer }, loose: [things], hens: [{ who, x, z }], fences: [fences], land (its grass and
// what was dug of it, core/ground.js, when it has any), zombies: [{ kind, x, z, hp }], size }, each vehicle its own
// record with its place, all measured from the middle of the board's back edge (origin, in the station's own units). One that holds a
// single chicken or thing (core/capsule.js) opens the same way, and what is left single goes back that way. While it is open the pod's
// capsule holds nothing: each thing is in one place only, so nothing is ever lost or there twice (a test follows each vehicle about).
import { mayAct } from './members.js';
import { looseOf } from './home.js';
import { can } from './groups.js';
import { fencesOf, placedOf, storagesOf } from './storage.js';
import { cropsOf, CROPS } from './crops.js';
import { makeContainer } from './inventory.js';
import { RULES } from './rules.js';

export const VEHICLES = Object.freeze(['jeep', 'cruiser', 'tractor', 'trailer']);
// Where the garage's vehicles stand on the board at first, side by side, noses to the front (from the middle of its back edge).
const GARAGE = Object.freeze({ jeep: { x: -205, z: -230, turn: Math.PI }, cruiser: { x: -80, z: -230, turn: Math.PI },
  tractor: { x: 35, z: -230, turn: Math.PI }, trailer: { x: 160, z: -230, turn: Math.PI } });

const canAct = (save, station) => mayAct(station, save.player) && !save.trip;
const moved = (at, by, way) => ({ ...at, x: at.x + by.x * way, z: at.z + by.z * way });
export const podOf = station => station.pod ?? null;
export const isBoard = capsule => capsule?.holds?.kind === 'board';

// What a capsule holds, as things on a board, whatever kind it is.
export function contentsOf({ holds } = {}) {
  const { kind, ...was } = holds ?? {}, middle = { x: 0, z: -230 };
  const none = { vehicles: {}, loose: [], hens: [], fences: [], buildings: [], storages: [], crops: {}, land: null, zombies: [] };
  if (kind === 'board') return { ...none, ...was };
  if (kind === 'chicken') return { ...none, hens: [{ ...middle, ...was }] };
  if (kind === 'item') return { ...none, loose: [{ ...middle, ...was }] };
  return none;
}

const FARM_BUILDINGS = new Set(['pen', 'barn', 'school', 'military']);
// The picture on a capsule's front: a zombie for one with zombies in it, a chicken for chicken farm/hen capsules, a wheel for vehicles, else a globe.
export function emblemOf(capsule) {
  const { vehicles, loose, hens, buildings, zombies } = contentsOf(capsule);
  if (zombies.length) return 'zombie';
  if (buildings.some(b => FARM_BUILDINGS.has(b.kind))) return 'chicken';
  if (hens.length > 0 && !Object.keys(vehicles).length && !loose.length) return 'chicken';
  return Object.keys(vehicles).length > loose.length + hens.length ? 'wheel' : 'globe';
}

// The capsule in his hands (the Force's) onto the empty pod, still shut.
export function ontoPod(save, station) {
  const held = save.hands;
  if (!canAct(save, station) || podOf(station) || !can(held?.item, 'opens')) return false;
  station.pod = held;
  save.hands = null;
  return true;
}

// The capsule on the pod opens: all in it stands on the board. Gives the chickens that came out, [{ who, x, z }], or null when there is none
// to open. A capsule already open has nothing more to give.
export function openBoard(save, station, origin) {
  const capsule = podOf(station);
  if (!canAct(save, station) || !capsule?.holds) return null;
  const { vehicles, loose, hens, fences, buildings, storages, crops, land, size, zombies } = contentsOf(capsule);
  for (const [kind, record] of Object.entries(vehicles)) station[kind] = out(kind, record, origin);
  looseOf(station).push(...loose.map(thing => moved(thing, origin, 1)));
  if (fences.length) fencesOf(station).push(...fences.map(fence => moved(fence, origin, 1)));
  if (buildings.length) placedOf(station).push(...buildings.map(b => moved(b, origin, 1)));
  if (storages.length) storagesOf(station).push(...storages.map(st => moved(st, origin, 1)));
  if (Object.keys(crops).length) Object.assign(cropsOf(station), structuredClone(crops));
  if (land) station.land = land;
  if (zombies.length) station.zombies = zombies.map(z => moved(z, origin, 1));
  const free = hens.map(hen => moved(hen, origin, 1));
  for (const { who, x, z, pen } of free) {
    const hen = save.chickens.find(c => c.id === who);
    if (hen) Object.assign(hen, { at: 'station', roam: { station: station.id, x, z, ...(pen ? { pen } : {}) } });
  }
  capsule.emblem ??= emblemOf(capsule);
  delete capsule.holds;
  if (size) capsule.size = size;
  return free;
}

const out = (kind, record, origin) => {
  if (kind === 'jeep') return { at: 'floor', ...moved(record, origin, 1) };
  const at = record.at ?? (Number.isFinite(record.x) ? { x: record.x, z: record.z, turn: record.turn ?? 0 } : null);
  return { ...record, at: at && moved(at, origin, 1) };
};

// The capsule comes off the pod into his empty hands, with all that stands on the board in it. on: { vehicles: { kind: { x, z, turn } },
// those standing there now, inside(x, z): is a spot the board's }. True when he has it.
export function closeBoard(save, station, origin, on) {
  const capsule = podOf(station);
  if (!canAct(save, station) || save.hands || !capsule) return false;
  if (!capsule.holds) capsule.holds = gathered(save, station, origin, on, capsule.size);
  delete capsule.size;
  capsule.emblem = emblemOf(capsule); // (picked as it comes off the board)
  save.hands = capsule;
  delete station.pod;
  return true;
}

function gathered(save, station, origin, { vehicles: standing = {}, inside }, size) {
  const vehicles = {}, loose = [], hens = [];
  for (const kind of VEHICLES) {
    if (!standing[kind]) continue;
    const at = moved(standing[kind], origin, -1), { parking, returnToShipParking, ...record } = station[kind] ?? {};
    vehicles[kind] = kind === 'jeep' ? { at: 'floor', ...at } : { ...record, at };
    delete station[kind];
  }
  const floor = looseOf(station), kept = floor.filter(thing => !inside(thing.x, thing.z));
  loose.push(...floor.filter(thing => !kept.includes(thing)).map(thing => moved(thing, origin, -1)));
  station.floor.loose = kept;
  for (const hen of save.chickens) {
    if (hen.at !== 'station' || hen.roam?.station !== station.id || !inside(hen.roam.x, hen.roam.z)) continue;
    hens.push(moved({ who: hen.id, x: hen.roam.x, z: hen.roam.z, ...(hen.roam.pen ? { pen: hen.roam.pen } : {}) }, origin, -1));
    hen.at = 'capsule';
    delete hen.roam;
  }
  const standsHere = station.fences?.filter(f => inside(f.x, f.z)) ?? [], fences = standsHere.map(f => moved(f, origin, -1));
  if (fences.length) station.fences = station.fences.filter(f => !standsHere.includes(f));
  const bHere = station.buildings?.filter(b => inside(b.x, b.z)) ?? [], buildings = bHere.map(b => moved(b, origin, -1));
  if (buildings.length) station.buildings = station.buildings.filter(b => !bHere.includes(b));
  const stHere = station.storages?.filter(st => inside(st.x, st.z)) ?? [], storages = stHere.map(st => moved(st, origin, -1));
  if (storages.length) station.storages = station.storages.filter(st => !stHere.includes(st));
  const crops = station.crops && Object.keys(station.crops).length ? structuredClone(station.crops) : null;
  delete station.crops;
  const { land } = station;
  delete station.land;
  const zombies = (station.zombies ?? []).map(z => moved(z, origin, -1)); // (they never leave the board)
  delete station.zombies;
  if (!land && !zombies.length && !fences.length && !buildings.length
    && !storages.length && !crops && !Object.keys(vehicles).length && loose.length + hens.length === 1) {
    if (hens.length) return { kind: 'chicken', ...hens[0] };
    if (loose[0].item !== 'capsule') return { kind: 'item', ...loose[0] };
  }
  return { kind: 'board', vehicles, loose, hens, ...(fences.length ? { fences } : {}), ...(buildings.length ? { buildings } : {}),
    ...(storages.length ? { storages } : {}), ...(crops ? { crops } : {}), ...(land ? { land } : {}),
    ...(zombies.length ? { zombies } : {}), ...(size ? { size } : {}) };
}

// The save's garage capsule, first time (save version 17): the vehicles at home, those in the small ship there too, are in it, and it is
// on the pod, so the board opens with them. One left on a planet stays there.
export function withGarage(save) {
  const station = save.stations?.find(s => s.members?.includes(save.player));
  if (!station || !save.ship || station.pod) return save;
  const away = kind => Object.values(save.sites ?? {}).some(site => (kind === 'jeep' ? site.jeep && site.jeep.at !== 'ship' : site[kind]));
  const { jeep, cruiser, tractor, trailer, ...kept } = station, { jeep: hold, trailer: packed, ...ship } = save.ship;
  const { parking, returnToShipParking, ...box } = packed ?? trailer ?? makeContainer(RULES.trailerBoxes);
  const vehicles = { ...(hold || !away('jeep') ? { jeep: { at: 'floor', ...GARAGE.jeep } } : {}),
    ...(cruiser ? { cruiser: { ...cruiser, at: { ...GARAGE.cruiser } } } : {}),
    ...(tractor ? { tractor: { ...tractor, at: { ...GARAGE.tractor } } } : {}),
    ...(packed || trailer || !away('trailer') ? { trailer: { ...box, hitched: false, at: { ...GARAGE.trailer } } } : {}) };
  const crew = new Set(hold?.crew ?? []), chickens = save.chickens?.map(c => (!crew.has(c.id) ? c
    : c.id === 'jeep' ? { ...c, at: 'jeep' } : { ...c, at: 'station', roam: { station: station.id, x: 0, z: 0 } }));
  const pod = { item: 'capsule', count: 1, single: true, emblem: 'wheel', holds: { kind: 'board', vehicles, loose: [], hens: [] } };
  return { ...save, ...(chickens ? { chickens } : {}), ship, stations: save.stations.map(s => (s === station ? { ...kept, pod } : s)) };
}

// The save's grass capsule, first time (save version 18, S707): it lies by the pod, its board all grass, with logs to build fences with.
const BY_POD = Object.freeze({ x: -400, z: -120 });
export function withGrass(save) {
  const station = save.stations?.find(s => s.members?.includes(save.player));
  if (!station?.floor || !save.ship) return save;
  const loose = [-1, 1].map(k => ({ item: 'log', count: 5, x: 420 + k * 25, z: -110 }));
  const capsule = { item: 'capsule', count: 1, single: true, emblem: 'globe', ...BY_POD,
    holds: { kind: 'board', vehicles: {}, loose, hens: [], land: { cuts: {} } } };
  const floor = { ...station.floor, loose: [...(station.floor.loose ?? []), capsule] };
  return { ...save, stations: save.stations.map(s => (s === station ? { ...s, floor } : s)) };
}

// A complete chicken farm capsule (emblem: 'chicken'): barn, pen, school, military, storage, grain field, supplies, starter hens,
// and tractor/trailer when passed in vehicles.
export function chickenCapsule(save, at, { vehicles = {} } = {}) {
  const cuts = {};
  for (let i = -14; i <= 13; i++) for (let j = 2; j <= 16; j++) cuts[`${i},${j}`] = 'tan';
  const buildings = [
    { id: 'board-barn', kind: 'barn', x: -240, z: -125, turn: 0 },
    { id: 'board-pen', kind: 'pen', x: 145, z: -295, turn: 0, food: 12, water: 12, eggs: [] },
    { id: 'board-school', kind: 'school', x: -260, z: -315, turn: 0 },
    { id: 'board-military', kind: 'military', x: -115, z: -315, turn: 0 },
  ];
  const storages = [{ x: 435, z: -125, turn: 0, slots: [{ item: 'log', count: 10 }] }];
  const loose = [
    { item: 'hay', count: 5, x: 395, z: -260 },
    { item: 'seed-bag', count: 5, x: 395, z: -315 },
    { item: 'egg', count: 5, x: 455, z: -260 },
    { item: 'log', count: 5, x: 455, z: -315 },
    { item: 'rock', count: 5, x: 455, z: -365 },
  ];
  const growMs = CROPS['chicken-hay'].growMs;
  const crops = { '-6,8': { kind: 'chicken-hay', wet: true, ms: growMs }, '-5,8': { kind: 'chicken-hay', wet: true, ms: growMs },
    '-6,9': { kind: 'chicken-hay', wet: true, ms: growMs * 0.6 }, '-5,9': { kind: 'chicken-hay', wet: true, ms: growMs * 0.3 } };
  const starter = [['coop-hen-1', 1, 115, -260], ['coop-hen-2', 2, 165, -275], ['coop-hen-3', 3, 140, -235]];
  const hens = starter.map(([id, color, x, z]) => {
    if (!save.chickens.some(c => c.id === id)) {
      save.chickens.push({ id, color, xp: 0, age: 1, soldier: false, farmer: false, home: 'board-pen', at: 'capsule' });
    }
    return { who: id, x, z, pen: 'board-pen' };
  });
  return { item: 'capsule', count: 1, single: true, emblem: 'chicken', ...at,
    holds: { kind: 'board', size: { across: 18, deep: 10 }, vehicles, buildings, storages, loose, hens, crops, land: { cuts } } };
}

// The zombies' capsule (emblem: 'zombie'): bare dark dirt with chicken planet's zombies on it (kinds as in core/groups.js).
export const ZOMBIES = Object.freeze({ 'zombie-normal': 4, 'zombie-farmer': 2, 'zombie-fast': 2, 'zombie-medium': 1, 'zombie-boss': 1 });
export function zombieCapsule(at) {
  const cuts = {}, across = 14, deep = 8; // (the board's squares, four of the land's to each)
  for (let i = -across; i < across; i++) for (let j = 0; j < deep * 2; j++) cuts[`${i},${j}`] = 1;
  const kinds = Object.entries(ZOMBIES).flatMap(([kind, n]) => Array(n).fill(kind));
  const zombies = kinds.map((kind, n) => ({ kind, x: -260 + (n % 5) * 130, z: n < 5 ? -170 : -330 }));
  return { item: 'capsule', count: 1, single: true, emblem: 'zombie', ...at, holds: { kind: 'board', vehicles: {}, loose: [], hens: [], land: { cuts },
    zombies, size: { across, deep } } };
}
