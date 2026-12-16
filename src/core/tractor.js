// The tractor (S218): where it is in the save. It stands on a station's or planet dock's floor (station.tractor: { at }, at null
// for its own spot), or rides in the trailer (trailer.tractor: { turn }, 0 facing the drawbar, PI backed in), and so goes wherever
// the trailer goes, into the ship too. The trailer carries its four boxes or the tractor, never both (S220).
import { mayAct } from './members.js';
import { trailerOf } from './trailer.js';

export const tractorIn = trailer => trailer?.tractor ?? null;
const empty = trailer => trailer.slots.every(box => !box);
// The trailer standing here (not one packed in the ship), when he may change what is in it.
const trailerHere = (save, station) => (mayAct(station, save.player) && !save.trip && !save.ship.trailer ? trailerOf(save, station) : null);

// Drives (or sets) the tractor standing here into the trailer here: only into an empty trailer.
export function parkInTrailer(save, station, turn = 0) {
  const trailer = trailerHere(save, station);
  if (!trailer || !station.tractor || tractorIn(trailer) || !empty(trailer)) return false;
  trailer.tractor = { turn };
  delete station.tractor;
  return true;
}

// Takes it out of the trailer onto the floor at { x, z, turn }.
export function outOfTrailer(save, station, at) {
  const trailer = trailerHere(save, station);
  if (!trailer || !tractorIn(trailer)) return false;
  delete trailer.tractor;
  station.tractor = { at };
  return true;
}

// Moves the tractor standing here to { x, z, turn }.
export function placeTractor(save, station, at) {
  if (!mayAct(station, save.player) || save.trip || !station.tractor) return false;
  station.tractor.at = at;
  return true;
}

// The save's tractor, first time (save version 10): it stands in his own station, unless it is somewhere already.
export function withTractor(save) {
  const station = save.stations?.find(s => s.members?.includes(save.player));
  const places = [...(save.stations ?? []), ...Object.values(save.sites ?? {})];
  const somewhere = tractorIn(save.ship?.trailer) || places.some(p => p.tractor || tractorIn(p.trailer));
  if (!station || somewhere) return save;
  return { ...save, stations: save.stations.map(s => (s === station ? { ...s, tractor: { at: null } } : s)) };
}
