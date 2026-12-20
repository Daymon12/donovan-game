// Trips between the places. From the big ship in orbit (S580, S585) the small ship goes down to a planet's helipad, landing by itself,
// and launching from the farm brings it back up there: that ends the trip, and the game is saved. The space view (modes/space) is
// between them on no way now; it waits for the space layer (S585), and flying home or quitting from it ends on the big ship.
import { startTrip, comeHome, quitAway } from '../core/trip.js';
import { departureHeading, destinations } from './destinations.js';

export function routeSpace(save, getPlaces) {
  const options = { remember: false, resetHistory: true };
  const home = () => {
    comeHome(save);
    getPlaces().go('orbit', { from: 'farm' }, options);
    return true;
  };
  return {
    destinations: () => destinations(save),
    departureHeading,
    launch: origin => getPlaces().current === origin && origin === 'farm' && home(), // (back up to the big ship, S585)
    land(id, dock) {
      const places = getPlaces();
      if (places.current !== 'space' || !save.trip) return false;
      if (!destinations(save).find(place => place.id === id)?.docks.some(pad => pad.id === dock)) return false;
      if (id === 'station') return home();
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
    back() {
      const places = getPlaces();
      if (!save.trip || places.current !== 'space') return false;
      quitAway(save);
      places.go('orbit', {}, options);
      return true;
    },
  };
}
