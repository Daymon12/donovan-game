// The places visible in local space and the landing pads each place has on this save.
import { homeOf } from '../core/home.js';
import { dockWaypoint } from '../core/docks.js';
import { TUNING } from '../kit/site/tuning.js';
import { DOCK_ID, newDock } from '../modes/farm/index.js';

const PLACES = [
  { id: 'station', name: 'My Space Station', x: 0, z: 0, color: '#63d5ff' },
  { id: 'farm', name: 'Chicken Planet', x: 1450, z: 1880, color: '#77bd53' },
];

export function departureHeading(origin) {
  const from = PLACES.find(place => place.id === origin);
  const to = PLACES.find(place => place !== from);
  if (from && to) return Math.atan2(to.x - from.x, to.z - from.z);
}

function pins(site, defaultPad) {
  const pads = [site?.layout?.ship ?? defaultPad, ...(site?.docks ?? [])];
  return pads.sort((a, b) => a.x - b.x || a.z - b.z).map((pad, index) => ({
    ...pad, id: dockWaypoint(pad), name: `Dock ${index + 1}`,
  }));
}

export function destinations(save) {
  const home = homeOf(save);
  const farm = save.trip?.site ?? save.sites?.[DOCK_ID];
  const fallback = newDock().layout.ship;
  return PLACES.map(place => {
    const station = place.id === 'station', site = station ? home : farm;
    const docks = pins(site, station ? { x: TUNING.ship.x, z: TUNING.ship.z, turn: 0 } : fallback);
    const status = station ? 'Home station' : farm ? 'Visited' : 'First visit';
    return { ...place, docks, status, detail: `${docks.length} landing ${docks.length === 1 ? 'dock' : 'docks'}` };
  });
}
