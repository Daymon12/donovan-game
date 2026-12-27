// What stands for a thing that can be picked up together with others while building (kit/site/squad.js): its record in the save (a
// chicken's and a planted square's too), or a vehicle's kind ('jeep', 'cruiser', ...). What is in or on something (a box in the ship, a
// chicken in the jeep), and a capsule that opens where it is set down, has none. partOf(save, station, node).
const VEHICLES = Object.freeze(['jeep', 'cruiser', 'tractor', 'trailer']);

const opens = thing => thing.item === 'capsule' && !!thing.holds?.loose?.length;

export function partOf(save, station, node) {
  const { kind } = node ?? {};
  if (kind === 'crate' || kind === 'loose-item') {
    const thing = station.floor?.loose?.[node.loose];
    return thing && !opens(thing) ? thing : null;
  }
  if (kind === 'crop') return station.crops?.[node.key] ?? null;
  if (kind === 'chicken') return save.chickens.find(c => c.id === node.who && c.at === 'station') ?? null;
  if (kind === 'storage') return station.storages?.[node.storage] ?? null;
  if (VEHICLES.includes(kind)) return kind === 'jeep' || station[kind] ? kind : null; // (no record: it is in or on something)
  return station.buildings?.includes(node?.entry) ? node.entry : null;
}
