// The six boards (the owner's: four spots on the top deck, and a board of his choosing in each). A board is all that stands on it: land,
// fences, crops, buildings, storages, things lying there and chickens. Up to four are out, one in a spot; the others are put away with
// everything on them, just as it stood. Put in a spot, a board moves there: where it was goes blank, and what was there is put away. Each
// spot's power button closes it, its board put away, and opens it again with the board it had last. All of them can be put away at once, and
// brought back where they were (while the ship flies: cockpit.js).
// Kept with the station: station.sets = { spots: [the board's number in each spot of boards.list, or null], away: { number: what is on it },
// pictures: how each put away looked (overhead.js), off (all of them away at once), last: [the
// board each spot had last], setups: { slot: which board is in each spot } }. Things put away are
// measured as if they stood on the first spot. A board out is in the station's own record, as all that is built: each thing is in one place
// only. A setup is only which board goes where, never what is built on them, so bringing one back undoes nothing. An older record has its four
// boards out as they are, and two empty ones more.
// createSets({ boards, site, turf }, save) gives { count, spots, off, here(spot) (is a board out there), on(spot) (a number, or null),
// things(number) (what is on it, for a picture), lively(spot) (does anything there move), choose(spot, number), toggle(spot) (false when the board it had
// last is in another spot now: he has to pick one), stow() (all of them away, or back), setup(slot) (its spots, or null), keepSetup(slot) (as the boards
// are now), bringSetup(slot) }.
import { TUNING } from './tuning.js';

const COUNT = TUNING.board.count, LISTS = ['fences', 'buildings', 'storages'];

export function setsOf(station) {
  const kept = (station.sets ??= { spots: [0, 1, 2, 3], away: {}, off: false });
  kept.last ??= kept.spots.map((n, spot) => n ?? spot);
  return kept;
}

// What stands on a spot, moved to another (from, to: two of boards.list). take: it is taken out of the record, chickens too.
function gather({ boards, site }, save, from, to, take) {
  const { station, followers } = site, { grid } = boards, by = { x: to.x0 - from.x0, z: to.z0 - from.z0 };
  const inside = ({ x, z }) => x >= from.x0 && x <= from.x1 && z >= from.z0 && z <= from.z1;
  const moved = thing => ({ ...thing, x: thing.x + by.x, z: thing.z + by.z }), out = {};
  const part = list => [list.filter(inside), list.filter(thing => !inside(thing))];
  for (const key of LISTS) {
    const [here, rest] = part(station[key] ?? []);
    out[key] = here.map(moved);
    if (take && here.length) station[key] = rest;
  }
  const [lying, rest] = part(station.floor?.loose ?? []);
  out.loose = lying.map(moved);
  if (take && lying.length) station.floor.loose = rest;
  const squares = held => {
    const all = Object.entries(held ?? {}).filter(([key]) => inside(grid.middle(...key.split(',').map(Number))));
    if (take) for (const [key] of all) delete held[key];
    return turned(grid, all, from, to);
  };
  [out.cuts, out.crops] = [squares(station.land?.cuts), squares(station.crops)];
  const pens = new Set(out.buildings.map(b => b.id)), where = hen => followers?.node(hen.id)?.position ?? hen.roam;
  const hens = (save.chickens ?? []).filter(hen => hen.at === 'station' && hen.roam?.station === station.id
    && (hen.roam.pen ? pens.has(hen.roam.pen) : inside(where(hen))));
  out.hens = hens.map(hen => ({ who: hen.id, roam: moved({ ...hen.roam, x: where(hen).x, z: where(hen).z }) }));
  if (take) for (const hen of hens) {
    hen.at = 'capsule'; // (put away, as in a capsule: someone still)
    delete hen.roam;
    followers?.remove(hen.id);
  }
  return out;
}

// Squares' keys, moved from one spot to another: both have the same squares.
function turned(grid, entries, from, to) {
  const first = b => grid.square((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), a = first(from), b = first(to);
  return Object.fromEntries(entries.map(([key, value]) => {
    const [i, j] = key.split(',').map(Number);
    return [`${i + b.i - a.i},${j + b.j - a.j}`, value];
  }));
}

// What was put away stands on a spot again.
function stand({ boards, site }, save, things, to) {
  if (!things) return;
  const { station, followers } = site, [from] = boards.list, by = { x: to.x0 - from.x0, z: to.z0 - from.z0 };
  const moved = thing => ({ ...thing, x: thing.x + by.x, z: thing.z + by.z });
  for (const key of LISTS) if (things[key]?.length) (station[key] ??= []).push(...things[key].map(moved));
  if (things.loose?.length) ((station.floor ??= {}).loose ??= []).push(...things.loose.map(moved));
  const squares = held => turned(boards.grid, Object.entries(held ?? {}), from, to);
  Object.assign((station.land ??= { cuts: {}, sparse: true }).cuts, squares(things.cuts));
  if (Object.keys(things.crops ?? {}).length) Object.assign(station.crops ??= {}, squares(things.crops));
  for (const { who, roam } of things.hens ?? []) {
    const hen = (save.chickens ?? []).find(c => c.id === who);
    if (!hen) continue;
    Object.assign(hen, { at: 'station', roam: { ...moved(roam), station: station.id } });
    if (!hen.roam.inside) followers?.add(who, hen.roam);
  }
}

export function createSets(parts, save) {
  const { boards, site } = parts, { station } = site, kept = setsOf(station), [first] = boards.list;
  const away = (spot, flying = false) => {
    const n = kept.spots[spot];
    if (n === null || kept.off) return;
    if (!flying) parts.overhead?.take(spot, n); // (its last picture, for the screen)
    kept.away[n] = gather(parts, save, boards.list[spot], first, true);
    if (!flying) parts.garage?.clear(boards.list[spot]);
  };
  const out = (spot, asWas = false) => {
    const n = kept.spots[spot];
    if (n === null || kept.off) return;
    if (!asWas) parts.pause?.thaw(spot); // (opened, all on it goes on; back from a flight, all is as it was, stopped or not)
    stand(parts, save, kept.away[n], boards.list[spot]);
    delete kept.away[n];
    parts.overhead?.put(n);
  };
  const drawn = () => {
    for (const part of [parts.turf, site.fences, site.placed, site.storages, site.cargo, site.farmyard?.fields]) part?.refresh?.();
    site.history?.clear?.(); // (what he did last may be put away now)
  };
  const api = {
    count: COUNT,
    get spots() { return kept.spots; },
    get off() { return kept.off; },
    on: spot => kept.spots[spot],
    here: spot => !kept.off && kept.spots[spot] !== null,
    things(n) {
      const spot = kept.spots.indexOf(n);
      return spot >= 0 && !kept.off ? gather(parts, save, boards.list[spot], first, false) : kept.away[n] ?? {};
    },
    // Does anything on a board out move: a chicken or what grows?
    lively(spot) {
      const { hens, crops } = gather(parts, save, boards.list[spot], first, false);
      return hens.length > 0 || Object.keys(crops).length > 0;
    },
    // Board n into a spot: false when it is there already, or while he holds something up.
    choose(spot, n) {
      if (!(spot in kept.spots) || !(n >= 0 && n < COUNT) || kept.spots[spot] === n || site.force?.active) return false;
      const was = kept.spots.indexOf(n);
      away(spot);
      if (was >= 0) { away(was); kept.spots[was] = null; }
      kept.spots[spot] = kept.last[spot] = n;
      out(spot);
      drawn();
      return true;
    },
    toggle(spot) {
      if (site.force?.active || kept.off) return true;
      if (kept.spots[spot] === null) return !kept.spots.includes(kept.last[spot]) && api.choose(spot, kept.last[spot]);
      away(spot);
      kept.last[spot] = kept.spots[spot];
      kept.spots[spot] = null;
      drawn();
      return true;
    },
    setup: slot => kept.setups?.[slot] ?? null,
    keepSetup(slot) {
      if (kept.off) return false;
      (kept.setups ??= {})[slot] = [...kept.spots];
      return true;
    },
    bringSetup(slot) {
      const want = api.setup(slot);
      if (!want || kept.off || site.force?.active) return false;
      const changed = want.map((_, spot) => spot).filter(spot => want[spot] !== kept.spots[spot]);
      changed.forEach(spot => away(spot)); // (all of them first: one may be on its way to another's spot)
      for (const spot of changed) {
        kept.last[spot] = want[spot] ?? kept.spots[spot] ?? kept.last[spot];
        kept.spots[spot] = want[spot];
      }
      changed.forEach(out);
      if (changed.length) drawn();
      return true;
    },
    stow() {
      if (site.force?.active) return false;
      if (!kept.off) kept.spots.forEach((_, spot) => away(spot, true)); // (a vehicle there is out of sight, and there again after)
      kept.off = !kept.off;
      kept.spots.forEach((_, spot) => out(spot, true));
      drawn();
      return true;
    },
  };
  return api;
}
