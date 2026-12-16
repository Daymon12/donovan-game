// The cruiser (S494), his hover bike: where it is in the save. It stands on his station's floor (station.cruiser: { at }, at null for
// its own parking space). Nothing carries it yet, so it stays at the station.
import { mayAct } from './members.js';

// Moves the cruiser standing here to { x, z, turn }, or onto its own space (null).
export function placeCruiser(save, station, at) {
  if (!mayAct(station, save.player) || save.trip || !station.cruiser) return false;
  station.cruiser.at = at;
  return true;
}

// The save's cruiser, first time (save version 13): it stands in his own station.
export function withCruiser(save) {
  const station = save.stations?.find(s => s.members?.includes(save.player));
  if (!station || save.stations.some(s => s.cruiser)) return save;
  return { ...save, stations: save.stations.map(s => (s === station ? { ...s, cruiser: { at: null } } : s)) };
}
