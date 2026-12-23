// The folders of the board's buttons (board-tray.js), as on a tablet: one dragged onto another makes one, a folder goes in a folder,
// and one dragged out goes up a level. Chickens go into folders of five by themselves. createFolders() keeps who is in which, by the
// thing itself: a thing redrawn when it is set down is found again by its chicken's name, else as the nearest of its sort. Kept until
// the game is left.
const PACK = 5;
const gone = node => node.isDisposed?.() ?? node.disposed;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const place = node => ({ x: node.position.x, z: node.position.z });
const leaves = x => (x.list ? x.list.flatMap(leaves) : [x]);
const within = (x, folder) => !!x && (x === folder || within(x.parent, folder));

export function createFolders() {
  let members = [], folders = [], seen = new Set(); // (a member or folder has parent: the folder it is in, or null)
  const loose = new Set(); // (chickens taken right out stay out)
  const match = thing => {
    const same = members.find(m => m.node === thing.node) ?? (thing.node.who ? members.find(m => m.who === thing.node.who) : null);
    if (same) return same;
    const stale = members.filter(m => !seen.has(m) && !m.who && m.name === thing.name && gone(m.node));
    const at = place(thing.node);
    return stale.sort((a, b) => far(a.at, at) - far(b.at, at))[0] ?? null;
  };
  const move = (x, to) => {
    if (x.parent) x.parent.list = x.parent.list.filter(y => y !== x);
    x.parent = to;
    to?.list.push(x);
  };
  const make = (parent, auto = false) => {
    const folder = { list: [], auto, parent: null };
    folders.push(folder);
    move(folder, parent);
    return folder;
  };
  const room = f => f.auto && f.list.filter(x => !x.list && seen.has(x) && x.name === 'chicken').length < PACK;
  // An empty folder goes; one of the person's with a single thing gives it up to the folder it is in.
  const tidy = () => {
    const spare = () => folders.find(f => f.list.length < (f.auto ? 1 : 2));
    for (let f = spare(); f; f = spare()) {
      for (const x of [...f.list]) move(x, f.parent);
      move(f, null);
      folders = folders.filter(other => other !== f);
    }
  };
  const look = things => {
    const known = things.map(t => [t, members.find(m => m.node === t.node)]);
    seen = new Set(known.map(([, m]) => m).filter(Boolean));
    const fresh = known.filter(([, m]) => !m).map(([t]) => t).sort((a, b) => (a.node.uniqueId ?? 0) - (b.node.uniqueId ?? 0));
    for (const thing of fresh) {
      let m = match(thing);
      if (!m) {
        m = { name: thing.name, who: thing.node.who, parent: null };
        members.push(m);
      }
      m.node = thing.node;
      seen.add(m);
      if (m.name === 'chicken' && !m.parent && !loose.has(m)) move(m, folders.find(room) ?? make(null, true));
    }
    for (const m of seen) if (!gone(m.node)) m.at = place(m.node);
  };
  // A thing or a folder as a button, or null when none of it stands there.
  const button = x => {
    const all = leaves(x).filter(m => seen.has(m));
    if (!all.length) return null;
    const folder = x.list ? x : null;
    return { name: all[0].name, node: all[0].node, nodes: all.map(m => m.node), members: all, folder, item: x,
      kids: folder ? x.list.map(button).filter(Boolean) : [] };
  };
  return {
    // What stands now (things: [{ node, name }]) as the outermost buttons, in an order that holds. A folder's has kids, its buttons.
    buttons(things) {
      look(things);
      const order = x => members.indexOf(leaves(x.item)[0]);
      return [...members, ...folders].filter(x => !x.parent).map(button).filter(Boolean)
        .sort((a, b) => a.name.localeCompare(b.name) || order(a) - order(b));
    },
    // The node a thing is now, though it was redrawn since.
    now: node => members.find(m => m.node === node)?.node ?? node,
    // Button from is let go on button onto: into it when it is a folder, else the two make one.
    join(from, onto) {
      const a = from.item, b = onto.item;
      if (within(b, a) || a.parent === b) return null; // (never into itself)
      let home = b.list ? b : null;
      if (!home) {
        home = make(b.parent);
        move(b, home);
      }
      move(a, home);
      tidy();
      return home;
    },
    // A button dragged out of its folder: up a level.
    remove({ item }) {
      if (!item.parent) return;
      move(item, item.parent.parent);
      if (!item.parent && !item.list) loose.add(item);
      tidy();
    },
  };
}
