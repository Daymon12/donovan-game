// What is put away in capsules (S697, S705): capsulesOf(save) gives every capsule there is, wherever it lies (his hands, his backpack, the
// small ship, the ground of any place, the pod, inside another capsule), and stowed(save, kind) says whether one of them holds that vehicle.
// A vehicle is in one place only, so whoever looks for one, and would make a new one when there is none, asks here first.
const CAPSULE = 'capsule';
const lying = place => [...(place?.floor?.loose ?? []), place?.pod];

export function capsulesOf(save) {
  const away = save.trip ?? {}, found = [];
  const look = things => {
    for (const thing of things) {
      if (thing?.item !== CAPSULE) continue;
      found.push(thing);
      look(thing.holds?.loose ?? []);
    }
  };
  look([save.hands, away.hands, ...(save.backpack ?? []), ...(save.ship?.slots ?? []), ...(away.ship?.slots ?? []),
    ...[...(save.stations ?? []), ...Object.values(save.sites ?? {}), away.site].flatMap(lying)]);
  return found;
}

export const stowed = (save, kind) => capsulesOf(save).some(capsule => !!capsule.holds?.vehicles?.[kind]);
