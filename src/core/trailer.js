// The trailer has its own boxes and moves as a unit between the station and ship.
import { mayAct } from './members.js';
import { makeContainer, aboardChickenIds, chickenIds, takeChicken } from './inventory.js';
import { chickenRank, LEADER_RANK } from './chickens.js';
import { RULES } from './rules.js';
import { stowed } from './stowed.js';

export const newTrailer = () => ({ ...makeContainer(RULES.trailerBoxes), hitched: false });
// The trailer at this place: in the ship, or standing here, or null when it is somewhere else (S343: it stays where it was left, a
// planet's dock too). His own station makes the first one, unless a dock holds it.
export function trailerOf(save, station) {
  if (save.ship.trailer || station.trailer) return save.ship.trailer ?? station.trailer;
  if (station.open || stowed(save, 'trailer') || Object.values(save.sites ?? {}).some(site => site.trailer)) return null;
  return (station.trailer = newTrailer());
}
const mayLoad = (save, station) => mayAct(station, save.player) && !save.trip && !save.ship.trailer && !!trailerOf(save, station);
// Boxes go in only while the tractor is not in it: four boxes or the tractor (S220).
const roomForBoxes = (save, station) => mayLoad(save, station) && !trailerOf(save, station).tractor;
const hen = (save, who) => save.chickens.find(c => c.id === who);

export function packTrailer(save, station, preferredSlot = null) {
  const held = save.hands;
  if (!roomForBoxes(save, station) || !held?.item || held.holds) return false; // (an empty crate only moves about on the ground, S231; capsules
  // ride in the ship's slots)
  const trailer = trailerOf(save, station), boxes = trailer.slots;
  const empty = boxes[preferredSlot] === null ? preferredSlot : boxes.indexOf(null);
  if (held.who) {
    if (!boxChicken(save, boxes, held.who, preferredSlot)) return false;
  } else {
    if (empty < 0) return false;
    boxes[empty] = { item: held.item, count: held.count };
  }
  save.hands = null;
  return true;
}

function boxChicken(save, boxes, who, preferredSlot = null) {
  const chicken = hen(save, who);
  if (!chicken || chickenRank(chicken) === LEADER_RANK || boxes.some(box => chickenIds(box).includes(who))) return false;
  const accepts = box => box?.who && box.count < RULES.shipChickenPerSlot;
  const box = accepts(boxes[preferredSlot]) ? boxes[preferredSlot] : boxes.find(accepts);
  if (box) {
    (box.companions ??= []).push(who);
    box.count++;
  } else {
    const i = boxes[preferredSlot] === null ? preferredSlot : boxes.indexOf(null);
    if (i < 0 || boxes.filter(box => box?.who).length >= RULES.trailerChickenBoxes) return false;
    boxes[i] = { item: 'chicken', count: 1, who };
  }
  chicken.at = 'trailer';
  delete chicken.roam;
  return true;
}

export function boxFollowingChicken(save, station, who) {
  if (!roomForBoxes(save, station) || !station.trailer?.hitched || hen(save, who)?.roam?.station !== station.id) return false;
  return boxChicken(save, station.trailer.slots, who);
}

export function unpackTrailer(save, station, i, who = null) {
  if (!mayLoad(save, station) || save.hands) return false;
  const trailer = trailerOf(save, station), box = trailer.slots[i];
  if (!box) return false;
  if (box.who) {
    const chosen = takeChicken(trailer, i, who);
    if (!chosen) return false;
    save.hands = chosen;
    hen(save, save.hands.who).at = 'hands';
  } else {
    save.hands = box;
    trailer.slots[i] = null;
  }
  return true;
}

export function placeTrailer(save, station, { hitched, at = null, parking = null }) {
  if (!mayLoad(save, station)) return false;
  const trailer = trailerOf(save, station);
  Object.assign(trailer, { hitched, at });
  if (parking === 'ship' && !hitched) trailer.parking = parking;
  else delete trailer.parking;
  if (hitched && parking === 'ship') trailer.returnToShipParking = true;
  else delete trailer.returnToShipParking;
  return true;
}

export function trailerFitsShip(save, station, crew, staged = false) {
  if (!mayLoad(save, station) || !(station.trailer?.hitched || (staged && station.trailer?.parking === 'ship'))) return false;
  const birds = [...aboardChickenIds(save.ship), ...station.trailer.slots.flatMap(chickenIds), ...crew];
  const leaders = birds.filter(who => chickenRank(hen(save, who)) === LEADER_RANK).length;
  return leaders <= RULES.shipLeaderLimit && birds.length - leaders <= RULES.shipOtherChickenLimit;
}

export function stowTrailerRig(save, station, crew) {
  if (!save.ship.jeep || !trailerFitsShip(save, station, crew)) return false;
  save.ship.trailer = station.trailer;
  delete station.trailer;
  save.ship.jeep.crew = [...crew];
  for (const who of save.ship.jeep.crew) {
    const chicken = hen(save, who);
    chicken.at = 'rig';
    delete chicken.roam;
  }
  return true;
}

export function unloadTrailerRig(save, station) {
  if (!mayAct(station, save.player) || save.trip || !save.ship.trailer) return [];
  station.trailer = save.ship.trailer;
  delete save.ship.trailer;
  if (station.trailer.returnToShipParking) {
    Object.assign(station.trailer, { hitched: false, parking: 'ship', at: null });
    delete station.trailer.returnToShipParking;
  }
  return save.ship.jeep?.crew ?? [];
}
