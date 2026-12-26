// The groups of things he keeps together while building: each thing's own record says which group it is in (group: a number no other
// group in the save has), so it goes with the thing wherever that goes, a capsule too. A part is what stands for a thing here: its record
// in the save (a chicken's and a planted square's too), or a vehicle's kind ('jeep', 'cruiser', ...). What is in or on something (a box in
// the ship, a chicken in the jeep), and a capsule that opens where it is set down, has no part. partOf(save, station, node),
// squadOf(station, part), keepTogether(save, station, parts), setSquads(station, [[part, group]]).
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

const recordOf = (station, part) => (typeof part === 'string' ? station[part] : part);
export const squadOf = (station, part) => recordOf(station, part)?.group ?? null;

// Puts each part in its group, or in none (null).
export function setSquads(station, pairs) {
  for (const [part, group] of pairs) {
    if (part === 'jeep') station.jeep ??= { at: 'square', x: 0, z: 0, turn: 0 }; // (a jeep nobody moved yet has no record)
    const record = recordOf(station, part);
    if (!record) continue;
    if (group) record.group = group;
    else delete record.group;
  }
}

// Makes parts one group of their own, out of any they were in. Gives what each was in before, for undo.
export function keepTogether(save, station, parts) {
  const was = parts.map(part => [part, squadOf(station, part)]);
  save.squads = (save.squads ?? 0) + 1;
  setSquads(station, parts.map(part => [part, save.squads]));
  return was;
}
