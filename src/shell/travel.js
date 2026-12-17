// Space transitions keep one trip active from station launch through the farm and back to the station. From the big ship in orbit
// (S580, S585) the small ship goes down to a planet's helipad, landing by itself, and launching from the farm brings it back up there:
// that ends the trip, and the game is saved.
import { startTrip, comeHome, quitAway } from '../core/trip.js';
import { departureHeading, destinations } from './destinations.js';

export function routeSpace(save, getPlaces) {
  let approachingHome = false;
  const options = { remember: false, resetHistory: true };
  return {
    destinations: () => destinations(save),
    departureHeading,
    launch(origin, heading) {
      const places = getPlaces();
      if (places.current !== origin || !['station', 'farm'].includes(origin)) return false;
      if (origin === 'farm') { // (back up to the big ship, S585: the old space view is left out until the space layer, S585)
        comeHome(save);
        places.go('orbit', { from: origin }, options);
        return true;
      }
      if (!save.trip) startTrip(save);
      places.go('space', { origin, heading }, options);
      return true;
    },
    land(id, dock) {
      const places = getPlaces();
      if (places.current !== 'space' || !save.trip) return false;
      const selected = destinations(save).find(place => place.id === id)?.docks.find(pad => pad.id === dock);
      if (!selected) return false;
      if (id === 'station') {
        // The approach renders the returning ship and station together. The disk save waits for touchdown.
        approachingHome = true;
        comeHome(save);
      }
      places.go(id, { dock }, options);
      return true;
    },
    // From the big ship in orbit down to a planet (S580): it lands by itself on its first helipad.
    down(id) {
      const places = getPlaces(), pad = destinations(save).find(place => place.id === id)?.docks[0];
      if (places.current !== 'orbit' || !pad) return false;
      if (!save.trip) startTrip(save);
      places.go(id, { dock: pad.id, down: true }, options);
      return true;
    },
    reachedHome() { approachingHome = false; },
    get canSave() { return !approachingHome; },
    back() {
      const places = getPlaces();
      if (!save.trip || places.current !== 'space') return false;
      quitAway(save);
      places.go('station', {}, options);
      return true;
    },
  };
}
