// Undo for what the Force moves while he builds: undoable(rules, s, scene) is the Force's rules (lift.js) with each set-down kept in
// s.history, so undo lifts the thing where it went and sets it back where it was, turned as it was. A thing gone into a box, a
// storage or a capsule cannot be found again and is left there.
const SKIP = new Set(['backpack-ring', 'capsule', 'parking-pad', 'seed-spot', 'crate-item', 'pail', 'favorite']);
const LOOSE = ['slot', 'crate', 'loose-item'], HENS = ['chicken', 'walking-hen', 'jeep-hen'];
const REACH = 80; // (how near where it was set down the thing is looked for)

const kin = kind => [LOOSE, HENS].find(k => k.includes(kind)) ?? [kind];
const gone = node => node.isDisposed?.() ?? node.disposed; // (a redrawn crate is a new node)
// (worked out anew: one of a group was floating elsewhere a moment ago, and the engine keeps where it drew it)
const where = node => { node.computeWorldMatrix?.(true); return node.getAbsolutePosition?.() ?? node.position; };
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function undoable(rules, s, scene) {
  // (a loose thing in his hands keeps its turn on its record)
  const face = (node, turn) => {
    const hands = s.save?.hands;
    node.rotation.y = turn;
    if (hands && !hands.who && (hands.turn ?? 0) !== turn) hands.turn = turn;
  };
  let move = null; // ({ kind, node, from, turn, held, to })
  const find = ({ kind, node, to }) => {
    const hen = HENS.includes(kind) && s.followers?.node(node.who); // (itself, however far it has walked)
    if (hen) return hen;
    if (!gone(node) && node.isEnabled?.() !== false && far(where(node), to) <= REACH) return node;
    return [...scene?.transformNodes ?? [], ...scene?.meshes ?? []]
      .filter(n => kin(kind).includes(n.kind) && n.kind !== 'slot' && !gone(n) && n.isEnabled?.() !== false && far(where(n), to) <= REACH)
      .sort((a, b) => far(where(a), to) - far(where(b), to))[0] ?? null;
  };
  // Lifts what entry says (found again where it is now) and sets it at to, turned to turn: true when it went.
  const replay = (entry, to, turn) => {
    const node = find(entry), lifted = node && api.liftRaw({ kind: node.kind, node });
    if (!lifted) return false;
    if (turn !== undefined) face(lifted.node, turn);
    lifted.node.position.x = to.x;
    lifted.node.position.z = to.z;
    const ok = rules.put(to, null);
    if (!ok) rules.settle();
    rules.done('put');
    return ok;
  };
  const back = entries => [...entries].reverse().forEach(e => replay(e, e.from, e.turn));
  // (moved together, they go back together; also: takes back what was moved another way with them)
  const record = (entries, also = null) => s.history?.record({ undo: () => {
    also?.();
    if (entries.length > 1 && s.squad) s.squad.among(entries.map(find).filter(Boolean), () => back(entries));
    else back(entries);
  } });
  // Another of the board's things moved along with the held one (board-tray.js): the entry to undo it, or null.
  s.moveThing = ({ kind, node, at, to, turn: now }) => {
    const turn = node.rotation?.y ?? 0, ok = replay({ kind, node, to: at }, to, now);
    return ok ? { kind, node, from: { x: at.x, z: at.z }, to, turn } : null;
  };
  s.recordMoves = record;
  const api = {
    ...rules,
    liftRaw: source => rules.lift(source),
    lift(source) {
      const lifted = api.liftRaw(source);
      move = lifted && s.building?.() && !SKIP.has(source.kind)
        ? { kind: source.kind, node: source.node, from: { x: lifted.from.x, z: lifted.from.z }, turn: lifted.node.rotation.y, held: lifted.node }
        : null;
      return lifted;
    },
    put(pt, thing) {
      const ok = rules.put(pt, thing);
      if (ok && move) Object.assign(move, { to: { x: pt.x, z: pt.z }, turned: move.held.rotation.y });
      return ok;
    },
    settle() {
      if (move && s.save?.hands) face(move.held, move.turn); // (back as it was, however it was turned in the air)
      move = null;
      return rules.settle();
    },
    done(how) {
      rules.done(how);
      const entry = move;
      move = null;
      if (s.tray?.landed(entry?.to ? entry : null)) return; // (a group is one step to undo)
      if (entry?.to && (far(entry.from, entry.to) > 1 || Math.abs(entry.turned - entry.turn) > 0.01)) record([entry]);
    },
  };
  return api;
}
