// The action map (guardrail G25): what each gesture does to each kind of thing, in one list per place. A gesture is
// handed to the thing under the finger: the first node up its parents with a kind (a ship, a chicken, a person, a
// crate...). If that kind has no action for this gesture, the ground gets it (tap the ground: walk there). The same
// gesture always means the same on the same kind of thing, because every place registers its kinds here.

// pick(x, y): { node, point } for what is under that spot, or null. Returns { on(kind, actions), handle(gesture) }.
export function createActions(pick) {
  const kinds = new Map();
  const kindOf = node => {
    for (let n = node; n; n = n.parent) if (n.kind) return n;
    return null;
  };
  return {
    // actions: { tap(target), doubleTap, hold, holdEnd, dragStart, drag, dragEnd }; target = { node, point, gesture }.
    on(kind, actions) {
      kinds.set(kind, { ...(kinds.get(kind) || {}), ...actions });
    },
    // A double tap on something with no double-tap action is a tap: a quick second tap is never lost.
    handle(gesture) {
      const hit = pick(gesture.x, gesture.y), thing = hit && kindOf(hit.node);
      const forThing = thing && kinds.get(thing.kind);
      if (gesture.type === 'doubleTap' && forThing && !forThing.doubleTap) gesture = { ...gesture, type: 'tap' };
      const own = forThing?.[gesture.type];
      if (own) return own({ node: thing, point: hit.point, gesture }), thing.kind;
      const onGround = kinds.get('ground') || {};
      const ground = onGround[gesture.type] || (gesture.type === 'doubleTap' ? onGround.tap : null);
      if (ground && hit?.point) return ground({ node: null, point: hit.point, gesture }), 'ground';
      return null;
    },
    kinds: () => [...kinds.keys()],
  };
}

// pick for a Babylon scene: the mesh under a canvas spot and where on it.
export function scenePicker(scene) {
  return (x, y) => {
    const r = scene.pick(x, y);
    return r?.hit ? { node: r.pickedMesh, point: r.pickedPoint } : null;
  };
}
