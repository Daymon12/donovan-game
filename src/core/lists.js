// The lists the game reads (guardrail G8): items you can carry, vehicles, skins and station rooms. Adding a new one is
// adding an entry, never changing the code that shows or uses them. The stock entries are here; galaxies and later
// steps add their own with add(). Every entry is checked when it is added, so a bad one fails at once, not in play.

const SHAPES = {
  items: { icon: 'string', stack: 'number', deletable: 'boolean' },
  vehicles: { icon: 'string', kind: 'string' },
  skins: { icon: 'string', jacket: 'string' },
  rooms: { icon: 'string' },
};

function checked(listName, id, entry) {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) throw Error(`${listName}: "${id}" is not a list id (lower-case words and dashes)`);
  for (const [field, type] of Object.entries(SHAPES[listName])) {
    if (typeof entry[field] !== type) throw Error(`${listName}.${id} needs ${field} (${type})`);
  }
  if (listName === 'items' && (entry.stack < 1 || !Number.isInteger(entry.stack))) throw Error(`items.${id}: stack is a whole number, 1 or more`);
  return Object.freeze({ id, ...entry });
}

export function createLists() {
  const lists = Object.fromEntries(Object.keys(SHAPES).map(name => [name, new Map()]));
  const api = {
    add(listName, id, entry) {
      if (!lists[listName]) throw Error(`No list called "${listName}"`);
      if (lists[listName].has(id)) throw Error(`${listName}.${id} is already in the list`);
      lists[listName].set(id, checked(listName, id, entry));
      return api;
    },
    get(listName, id) {
      const entry = lists[listName]?.get(id);
      if (!entry) throw Error(`${listName}.${id} is not in the list`);
      return entry;
    },
    has: (listName, id) => !!lists[listName]?.has(id),
    all: listName => [...(lists[listName]?.values() || [])],
  };
  return api;
}

// The stock game's entries (S29, S31, S34, S4, S48, S6, S55, S50, S52).
export function stockLists() {
  return createLists()
    .add('items', 'rock', { icon: '🪨', stack: 5, deletable: true })
    .add('items', 'egg', { icon: '🥚', stack: 5, deletable: true })
    .add('items', 'log', { icon: '🪵', stack: 5, deletable: true }) // (a chopped tree's, S222)
    .add('items', 'seed-bag', { icon: '🌱', stack: 5, deletable: true }) // (chicken hay seeds, free from the barn, S312, S313)
    .add('items', 'hay', { icon: '🌾', stack: 5, deletable: true }) // (a bundle of cut hay, for the pen's trough, S314)
    .add('items', 'axe', { icon: '🪓', stack: 1, deletable: false, tool: true }) // (his tools: one of each, S237)
    .add('items', 'shovel', { icon: '🪏', stack: 1, deletable: false, tool: true })
    .add('items', 'pickaxe', { icon: '⛏️', stack: 1, deletable: false, tool: true })
    .add('items', 'capsule', { icon: '💊', stack: 1, deletable: false }) // (a scanned thing held in a pill, core/capsule.js, S441)
    .add('items', 'fence-tool', { icon: '🚧', stack: 1, deletable: false, tool: true }) // (lays fences, S248)
    .add('items', 'chicken', { icon: '🐔', stack: 1, deletable: false })
    .add('vehicles', 'ship', { icon: '🚀', kind: 'space' })
    .add('vehicles', 'jeep', { icon: '🚙', kind: 'ground' })
    .add('vehicles', 'tractor', { icon: '🚜', kind: 'ground' })
    .add('vehicles', 'cruiser', { icon: '🏍️', kind: 'ground' })
    .add('skins', 'classic', { icon: '🧑', jacket: '#2ec4ff' })
    .add('skins', 'orange', { icon: '🧑', jacket: '#ff7a45' })   // player two's jacket
    .add('rooms', 'pen', { icon: '🐔' })
    .add('rooms', 'changing-room', { icon: '👕' })
    .add('rooms', 'dock', { icon: '🛸' }) // (no floor spots: things are kept in storages, S250)
    .add('rooms', 'lab', { icon: '🧪' }); // (beside the station, through its right wall, S454)
}
