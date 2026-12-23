// Undo for what the Force moves while he builds: undoable(rules, s, scene) is the Force's rules (lift.js) with each set-down kept in
// s.history, so undo lifts the thing where it went and sets it back where it was, turned as it was. A thing gone into a box, a
// storage or a capsule cannot be found again and is left there.
const SKIP = new Set(['backpack-ring', 'capsule', 'parking-pad', 'seed-spot', 'crate-item', 'pail']);
const LOOSE = ['slot', 'crate', 'loose-item'], HENS = ['chicken', 'walking-hen', 'jeep-hen'];
const REACH = 80; // (how near where it was set down the thing is looked for)

const kin = kind => [LOOSE, HENS].find(k => k.includes(kind)) ?? [kind];
const where = node => node.getAbsolutePosition?.() ?? node.position;
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function undoable(rules, s, scene) {
  let move = null; // ({ kind, node, from, turn, held, to })
  const find = ({ kind, node, to }) => {
    if (!node.isDisposed?.() && node.isEnabled?.() !== false && far(where(node), to) <= REACH) return node;
    return [...scene?.transformNodes ?? [], ...scene?.meshes ?? []]
      .filter(n => kin(kind).includes(n.kind) && n.kind !== 'slot' && !n.isDisposed?.() && n.isEnabled?.() !== false && far(where(n), to) <= REACH)
      .sort((a, b) => far(where(a), to) - far(where(b), to))[0] ?? null;
  };
  const back = entry => {
    const node = find(entry), lifted = node && api.liftRaw({ kind: node.kind, node });
    if (!lifted) return;
    lifted.node.rotation.y = entry.turn;
    lifted.node.position.x = entry.from.x;
    lifted.node.position.z = entry.from.z;
    if (!rules.put(entry.from, null)) rules.settle();
    rules.done('put');
  };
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
      move = null;
      return rules.settle();
    },
    done(how) {
      rules.done(how);
      const entry = move;
      move = null;
      if (entry?.to && (far(entry.from, entry.to) > 1 || Math.abs(entry.turned - entry.turn) > 0.01)) {
        s.history?.record({ undo: () => back(entry) });
      }
    },
  };
  return api;
}
