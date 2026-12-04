// The asset groups (S265, S266, guardrail G29), as data: every kind of asset is in one group, a group may sit inside a parent group
// (trucks inside vehicles) and keeps all its parent's standards, and each group lists what its members can do. Game code asks can()
// instead of naming kinds one by one, so a standard added to a group here reaches every member at once; the tests make sure each
// member really does it (tests/mode-station-groups.tests.mjs). Changing a group or adding one is a group change (S267, rebuild/CLAUDE.md):
// say it to the owner first and name it in the commit.

// Each group: its parent group (or null) and its own standards. lift: the Force lifts it; rotate: the rotate emblem turns it a
// quarter; both set it down where it is let go and keep it there in the save. store: it goes into a storage, carried there in his
// hands or let go on it with the Force (S268). workbench: it has a workbench of its own, which goes wherever it goes (S271).
export const GROUPS = Object.freeze({
  building: Object.freeze({ parent: null, can: Object.freeze(['lift', 'rotate']) }),
  workshop: Object.freeze({ parent: 'building', can: Object.freeze(['workbench']) }), // (a building with a bench: the dock, the barn)
  item: Object.freeze({ parent: null, can: Object.freeze(['store']) }),
});

// Each kind of asset and its one group.
export const MEMBERS = Object.freeze({
  pen: 'building',
  'changing-room': 'building',
  dock: 'building',
  storage: 'building',
  scaffold: 'workshop', // (the dock: the metal frame with ladder and catwalk the ship parks against; 'dock' above is the co-op square)
  log: 'item',
  rock: 'item',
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
