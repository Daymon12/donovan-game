// The board a capsule opens (S697, S705, S706): a capsule set on the pod (station.pod) opens, and everything in it stands out on the board;
// taken off, everything on the board goes back into it, like a briefcase. It does not choose. A capsule that held a whole board holds
// { kind: 'board', vehicles: { jeep, cruiser, tractor, trailer }, loose: [things], hens: [{ who, x, z }], fences: [fences], land (its grass and
// what was dug of it, core/ground.js, when it has any), size }, each vehicle its own
// record with its place, all measured from the middle of the board's back edge (origin, in the station's own units). One that holds a
// single chicken or thing (core/capsule.js) opens the same way, and what is left single goes back that way. While it is open the pod's
// capsule holds nothing: each thing is in one place only, so nothing is ever lost or there twice (a test follows each vehicle about).
import { mayAct } from './members.js';
import { looseOf } from './home.js';
import { can } from './groups.js';
import { fencesOf } from './storage.js';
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
  const { kind, ...was } = holds ?? {}, none = { vehicles: {}, loose: [], hens: [], fences: [], land: null }, middle = { x: 0, z: -230 };
  if (kind === 'board') return { ...none, ...was };
  if (kind === 'chicken') return { ...none, hens: [{ ...middle, ...was }] };
  if (kind === 'item') return { ...none, loose: [{ ...middle, ...was }] };
  return none;
}

// The picture on a capsule's front: a wheel when most of what is in it is vehicles, a globe when nothing stands out.
export function emblemOf(capsule) {
  const { vehicles, loose, hens } = contentsOf(capsule);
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
  const { vehicles, loose, hens, fences, land, size } = contentsOf(capsule);
  for (const [kind, record] of Object.entries(vehicles)) station[kind] = out(kind, record, origin);
  looseOf(station).push(...loose.map(thing => moved(thing, origin, 1)));
  if (fences.length) fencesOf(station).push(...fences.map(fence => moved(fence, origin, 1)));
  if (land) station.land = land;
  const free = hens.map(hen => moved(hen, origin, 1));
  for (const { who, x, z } of free) {
    const hen = save.chickens.find(c => c.id === who);
    if (hen) Object.assign(hen, { at: 'station', roam: { station: station.id, x, z } });
  }
  capsule.emblem ??= emblemOf(capsule);
  delete capsule.holds;
  if (size) capsule.size = size;
  return free;
}

const out = (kind, record, origin) => (kind === 'jeep' ? moved(record, origin, 1) : { ...record, at: record.at && moved(record.at, origin, 1) });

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
    hens.push(moved({ who: hen.id, x: hen.roam.x, z: hen.roam.z }, origin, -1));
    hen.at = 'capsule';
    delete hen.roam;
  }
  const standsHere = station.fences?.filter(f => inside(f.x, f.z)) ?? [], fences = standsHere.map(f => moved(f, origin, -1));
  if (fences.length) station.fences = station.fences.filter(f => !standsHere.includes(f));
  const { land } = station;
  delete station.land;
  if (!land && !fences.length && !Object.keys(vehicles).length && loose.length + hens.length === 1) {
    if (hens.length) return { kind: 'chicken', ...hens[0] };
    if (loose[0].item !== 'capsule') return { kind: 'item', ...loose[0] };
  }
  return { kind: 'board', vehicles, loose, hens, ...(fences.length ? { fences } : {}), ...(land ? { land } : {}), ...(size ? { size } : {}) };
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
