// The asset groups (S265, S266, guardrail G29), as data: every kind of asset is in one group, a group may sit inside a parent group
// (trucks inside vehicles) and keeps all its parent's standards, and each group lists what its members can do. Game code asks can()
// instead of naming kinds one by one, so a standard added to a group here reaches every member at once; the tests make sure each
// member really does it (tests/mode-station-groups.tests.mjs). Changing a group or adding one is a group change (S267, RULES.md):
// say it to the owner first and name it in the commit.

// Each group: its parent group (or null) and its own standards. lift: the Force lifts it; rotate: a tap in the right thumbstick's
// area (or R) turns it a quarter while it floats (S387, S389); both set it down where it is let go and keep it there in the save.
// store: it goes into a storage, carried there in his hands or let go on it with the Force (S268).
// weapons: an enemy has weapons, and they say what it can reach and hurt (S285; a zombie's are its hands, kit/zombie.js).
// A zombie (S272): hp: it has hits and loses one when hit; flash: it flashes when hit; burst: knocked out, it bursts and is gone,
// with no stars and no drop (S281); emerge: it comes up out of the ground or walks out of the trees (S276); chase: it follows
// what it sees and wanders when there is nothing (S284, S286); keep: it is saved on the planet where it stands.
// dirt: it is built and set down only on dirt (S298, G31): over grass, trees or the stream its squares show red and nothing is built
// (a place with no land, the station's floor, is all floor). A vehicle (the ship, jeep, tractor, trailer, cruiser) is lifted by the Force.
// parks: a vehicle has its own parking space at every place the ship takes it, the station and each planet's site (S340).
// slides: run into something, it keeps going along it and loses only the part of its speed that went into it; head on it stops, and a
// towed trailer swings aside past what it clips instead of stopping the jeep (S361). boosts: a double tap on it while it is driven
// or flown speeds it up for a while, then it eases back (S362: the ship most and longest, the tractor a little; the trailer boosts
// the jeep towing it).
// damage: it has a life by its size that enemies' weapons take down, and at none it blows up and is gone (S289, S307, core/damage.js).
// shoots: a ship weapon rides on the flying ship and shoots by itself at every enemy in range, or at the one tapped (S295, S296).
// A capsule (S705): lift: the Force lifts it, with no scan; rotate: it turns there, always upright; pack: it goes into his backpack; opens: set on
// the pod it opens the board with what it holds (core/board.js).
// A crop (S313, S314): plant: planted only on dirt, a square at a time, by a seed bag the Force drags over it; water: it grows only
// once watered (from the pen's pail, or by itself beside the stream); grow: it grows green and turns gold when ripe; cut: ripe, he
// cuts it into what it gives (hay: a hay bundle).
// A chicken (S321-S324): grow: hatched a chick, it grows up; school: let go on the school with the Force (S418) it studies and
// comes out schooled, and only then leaves its pen for the fenced ground; job: schooled, the barn gives it a job (military or farmer) and its hat.
export const GROUPS = Object.freeze({
  building: Object.freeze({ parent: null, can: Object.freeze(['lift', 'rotate', 'dirt', 'damage', 'capsulize']) }),
  vehicle: Object.freeze({ parent: null, can: Object.freeze(['lift', 'rotate', 'parks', 'slides', 'boosts', 'capsulize']) }),
  'ship-weapon': Object.freeze({ parent: null, can: Object.freeze(['shoots']) }),
  item: Object.freeze({ parent: null, can: Object.freeze(['store', 'capsulize']) }),
  enemy: Object.freeze({ parent: null, can: Object.freeze(['weapons']) }),
  capsule: Object.freeze({ parent: null, can: Object.freeze(['lift', 'rotate', 'pack', 'opens', 'capsulize']) }),
  crop: Object.freeze({ parent: null, can: Object.freeze(['plant', 'water', 'grow', 'cut']) }),
  chicken: Object.freeze({ parent: null, can: Object.freeze(['grow', 'school', 'job', 'capsulize']) }),
  zombie: Object.freeze({ parent: 'enemy', can: Object.freeze(['hp', 'flash', 'burst', 'emerge', 'chase', 'keep']) }),
});

// Each kind of asset and its one group.
export const MEMBERS = Object.freeze({
  pen: 'building',
  storage: 'building',
  barn: 'building', // (chicken planet's big red barn: opened, it gives seed bags, S309, S312)
  school: 'building', // (small and blue, beside the barn: chicks learn the pen's gate there, S310, S321)
  military: 'building', // (small and green, with round targets, beside the barn, S311)
  ship: 'vehicle',
  jeep: 'vehicle',
  tractor: 'vehicle',
  trailer: 'vehicle',
  cruiser: 'vehicle', // (his hover bike, S494)
  turret: 'ship-weapon', // (the ship's first weapon, under its nose)
  log: 'item',
  rock: 'item',
  'seed-bag': 'item', // (chicken hay seeds from the barn: the Force drags it over dirt to plant, S313)
  hay: 'item', // (a bundle of cut hay: into the pen's food trough, S314)
  capsule: 'capsule', // (the one kind of capsule: it holds a chicken, a thing or a whole board, S705)
  'chicken-hay': 'crop', // (the first crop, S313, S314)
  chicken: 'chicken', // (every chicken in the save: on the farm, in the ship, on a planet)
  'zombie-normal': 'zombie', // (the slow one: shuffles)
  'zombie-fast': 'zombie', // (thin, orange shirt, runs)
  'zombie-farmer': 'zombie', // (straw hat and overalls, the slowest)
  'zombie-medium': 'zombie', // (the second boss)
  'zombie-boss': 'zombie', // (the main boss, more than twice as tall as he is)
});

export const groupOf = (kind, members = MEMBERS) => members[kind] ?? null;

// A group's parents, nearest first (a loop in the table stops at the group it came back to).
export function parentsOf(group, groups = GROUPS) {
  const up = [];
  for (let g = groups[group]?.parent; g && !up.includes(g) && g !== group; g = groups[g]?.parent) up.push(g);
  return up;
}

// Everything a kind can do: its group's standards and every parent's.
export function standardsOf(kind, members = MEMBERS, groups = GROUPS) {
  const group = groupOf(kind, members);
  if (!group) return [];
  return [...new Set([group, ...parentsOf(group, groups)].flatMap(g => groups[g]?.can ?? []))];
}

export const can = (kind, standard, members = MEMBERS, groups = GROUPS) => standardsOf(kind, members, groups).includes(standard);

// Every kind in a group, its child groups' members included.
export const membersOf = (group, members = MEMBERS, groups = GROUPS) =>
  Object.keys(members).filter(kind => [members[kind], ...parentsOf(members[kind], groups)].includes(group));
