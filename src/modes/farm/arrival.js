// Going to chicken planet and coming home (S212, S217). He flies there in his own ship with what it carries: going there is a trip
// (core/trip.js, G11), so away, the ship, the chickens and the planet's dock are the trip's copies, and nothing is saved until he is
// home (S21); quitting away throws the trip away (S22). The dock is kept in the save (save.sites) and belongs to nobody (open): what
// he leaves in its storages, on its ground or wandering by it stays there for the next one who lands, and anyone may take it.
// Only what is in the ship travels (S343): the jeep, the trailer and the tractor stay where he left them, the big ship or this dock,
// until he drives them into the hold. The exit snapshots the farm into the trip and can either fly onward or return home.
import { startTrip, comeHome } from '../../core/trip.js';
import { placedOf, standFirst } from '../../core/storage.js';
import { PARKING_IDS } from '../../kit/site/layout.js';
import { TUNING } from './tuning.js';

export const DOCK_ID = TUNING.dockId;

// A dock nobody has landed on yet: open, nothing on its ground, the ship's spot and the parking squares where tuning puts them.
export function newDock(id = DOCK_ID) {
  const D = TUNING.dock;
  return { id, open: true, members: [], floor: { loose: [] },
    layout: { ship: { ...D.ship }, [PARKING_IDS[0]]: { ...D.jeep }, [PARKING_IDS[1]]: { ...D.trailer } } };
}

// A dock from when pens were smaller: its parking squares, where he never moved them, go where a new dock has them, so the pen has room.
export function clearParking(site) {
  ['jeep', 'trailer'].forEach((kind, i) => {
    const at = site.layout?.[PARKING_IDS[i]], was = TUNING.dockBefore[kind];
    if (at?.x === was.x && at.z === was.z) site.layout[PARKING_IDS[i]] = { ...TUNING.dock[kind] };
  });
}

// What stands on the farm from the start (S617): each building TUNING.stands names, put up the first time anyone lands here (a dock from
// before then gets the kinds it has none of). One wrecked later stays wrecked.
export function raiseFarm(site) {
  if (site.raised) return;
  const { storage, ...buildings } = TUNING.stands;
  for (const [kind, at] of Object.entries(buildings)) if (!placedOf(site).some(b => b.kind === kind)) standFirst(site, kind, at);
  if (!site.storages?.length) standFirst(site, 'storage', storage);
  site.raised = true;
}

// The chickens that lived in the station's old pen (S617) live in the farm's: never lost, whatever became of the pen.
export function moveIn(site, chickens) {
  const pen = placedOf(site).find(b => b.kind === 'pen'), at = pen ?? site.layout.ship;
  for (const c of chickens.filter(hen => hen.at === 'pen')) {
    c.at = 'station';
    c.roam = { station: site.id, x: at.x, z: at.z, ...(pen ? { pen: pen.id } : {}) };
    if (pen) c.home = pen.id;
  }
}

export function arrive(game) {
  const { save } = game;
  const trip = save.trip ?? startTrip(save);
  trip.site ??= structuredClone(save.sites?.[DOCK_ID] ?? newDock());
  clearParking(trip.site);
  raiseFarm(trip.site);
  trip.chickens ??= structuredClone(save.chickens);
  moveIn(trip.site, trip.chickens);
  if (!Object.hasOwn(trip, 'hands')) trip.hands = structuredClone(save.hands);
  const away = { ...save, ship: trip.ship, chickens: trip.chickens, stations: [trip.site], hands: trip.hands, trip: null };
  const leave = ({ home = true } = {}) => {
    trip.ship = away.ship;
    trip.chickens = away.chickens;
    trip.hands = away.hands;
    if (home) {
      comeHome(save);
      game.keep?.();
    }
  };
  return { game: { ...game, save: away, keep: () => {} }, leave };
}
