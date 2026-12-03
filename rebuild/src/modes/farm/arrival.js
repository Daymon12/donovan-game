// Going to chicken planet and coming home (S212, S217). He flies there in his own ship with what it carries: going there is a trip
// (core/trip.js, G11), so away, the ship, the chickens and the planet's dock are the trip's copies, and nothing is saved until he is
// home (S21); quitting away throws the trip away (S22). The dock is kept in the save (save.sites) and belongs to nobody (open): what
// he leaves on its floor spots, on its ground or wandering by it stays there for the next one who lands, and anyone may take it.
// The jeep and the trailer always travel with the ship, packed in its hold. arrive(game) gives { game, leave(at) }: game is what the
// landing site runs on, and leave(at) brings him home (at: where he stands, for nothing to be dropped there).
import { homeOf } from '../../core/home.js';
import { startTrip, comeHome } from '../../core/trip.js';
import { RULES } from '../../core/rules.js';
import { PARKING_IDS } from '../../kit/site/layout.js';
import { TUNING } from './tuning.js';

export const DOCK_ID = TUNING.dockId;

// A dock nobody has landed on yet: open, its floor spots empty, the ship's spot and the parking squares where tuning puts them.
export function newDock(id = DOCK_ID) {
  const D = TUNING.dock;
  return { id, open: true, members: [], pen: [], floor: { slots: Array(RULES.stationSpotsAtFirst).fill(null), loose: [] },
    layout: { ship: { ...D.ship }, [PARKING_IDS[0]]: { ...D.jeep }, [PARKING_IDS[1]]: { ...D.trailer } } };
}

// The jeep and the trailer go into the ship's hold to travel (from wherever they stand at the place he leaves).
function packRig(save, place) {
  if (!save.ship.jeep) save.ship.jeep = { facingOut: false };
  place.jeep = { at: 'ship' };
  if (place.trailer && !save.ship.trailer) {
    save.ship.trailer = { ...place.trailer, hitched: true };
    delete save.ship.trailer.parking;
  }
  delete place.trailer;
}

export function arrive(game) {
  const { save } = game;
  if (save.trip) comeHome(save); // (a trip left open: it ends at home first)
  packRig(save, homeOf(save));
  const trip = startTrip(save);
  trip.site = structuredClone(save.sites?.[DOCK_ID] ?? newDock());
  trip.chickens = structuredClone(save.chickens);
  trip.hands = save.hands;
  const away = { ...save, ship: trip.ship, chickens: trip.chickens, stations: [trip.site], hands: save.hands, trip: null };
  save.hands = null;
  const leave = () => {
    const site = away.stations[0];
    packRig(away, site);
    trip.ship = away.ship;
    save.chickens = away.chickens;
    save.hands = away.hands; // (whatever he holds comes home in his arms)
    save.sites = { ...save.sites, [site.id]: site };
    comeHome(save);
    game.keep?.();
  };
  return { game: { ...game, save: away, keep: () => {} }, leave };
}
