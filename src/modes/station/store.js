// What stands on the new station is its own, apart from the old big ship's, in the save's places (save.sites), so nothing built on one
// touches the other. Like a planet's dock it is open. At first the board on the left by the cabin has grass, a barn, a pen, a storage and
// logs to try building with; the other three are empty. gameOn(game, boards, K) gives the game as the site there sees it: the same save, with
// the station as his home and its own vehicles; stationOf(save, boards) the station's own record.
import { LAYERS } from '../../core/ground.js';
import { standFirst } from '../../core/storage.js';
import { newTrailer } from '../../core/trailer.js';
import { TUNING } from './tuning.js';

export const STATION_ID = 'new-station';
export const KINDS = Object.freeze(['jeep', 'cruiser', 'tractor', 'trailer']);

function newStation({ list, grid, squares }) {
  const station = { id: STATION_ID, open: true, boards: true, members: [], floor: { loose: [] }, lines: {}, land: { cuts: {}, sparse: true } };
  const first = list.filter(b => b.side === 'left').sort((a, b) => a.x0 - b.x0)[0], x = (first.x0 + first.x1) / 2, z = (first.z0 + first.z1) / 2;
  const { across, deep } = squares();
  for (let i = -across / 2; i < across / 2; i++) for (let j = 0; j < deep; j++) {
    const m = grid.middle(i, j);
    if (grid.on(i, j) && m.x > first.x0 && m.x < first.x1 && m.z > first.z0 && m.z < first.z1) station.land.cuts[`${i},${j}`] = LAYERS.indexOf('green');
  }
  const { logs, ...buildings } = TUNING.stood;
  for (const [kind, at] of Object.entries(buildings)) standFirst(station, kind, { x: Math.round(x + at.x), z: Math.round(z + at.z), turn: at.turn });
  for (const at of logs) station.floor.loose.push({ item: 'log', count: 5, x: Math.round(x + at.x), z: Math.round(z + at.z) });
  return station;
}

export const stationOf = (save, boards) => ((save.sites ??= {})[STATION_ID] ??= newStation(boards));

// Its garage: its own four vehicles, each at first in its place on the bottom deck (parked), the deck each is on, its own small ship's hold,
// and which one is in that (aboard). They are kept under garage, so that the old big ship's own are never looked for here, nor these there.
export function garageOf(station, K) {
  const garage = station.garage ??= { aboard: null }, at = kind => {
    const { x, z, turn } = TUNING.garage.spots[kind];
    return { x: x / K, z: z / K, turn };
  };
  garage.parked ??= { jeep: { at: 'floor', ...at('jeep') }, cruiser: { at: at('cruiser') }, tractor: { at: at('tractor') },
    trailer: { ...newTrailer(), at: at('trailer') } };
  garage.decks ??= Object.fromEntries(KINDS.map(kind => [kind, 'lower']));
  return garage;
}
const parkedOn = (station, garage) => {
  const held = (all, key) => (KINDS.includes(key) ? garage.parked : all);
  return new Proxy(station, { get: (all, key) => held(all, key)[key], has: (all, key) => key in held(all, key),
    set(all, key, value) { held(all, key)[key] = value; return true; }, deleteProperty: (all, key) => delete held(all, key)[key] });
};

// (kept(): told each time something there is saved, for what shows it)
export function gameOn(game, boards, K, kept = () => {}) {
  const station = stationOf(game.save, boards), garage = garageOf(station, K);
  const own = { stations: [parkedOn(station, garage)], ship: garage.ship ??= { slots: game.save.ship.slots.map(() => null) } };
  const mine = { keep: () => { kept(); return game.keep?.(); }, save: new Proxy(game.save, { get: (save, key) => own[key] ?? save[key] }) };
  // (still the one game: what the controls put on it, the settings' zoom, works here too)
  return new Proxy(game, { get: (all, key) => mine[key] ?? all[key] });
}
