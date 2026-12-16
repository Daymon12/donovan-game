// What every ship has (S129): a cargo bay at its back with a hinged ramp that folds down to the floor, and a hinged cockpit
// canopy (the whole top glass in its frame, hinged at its rear edge and lifting at the front, like an X-wing) over a seat
// and a little dashboard of buttons. addBay() puts them on a built ship (kit/ship/model.js calls it) and gives it
// ship.bay and ship.canopy, each with set(open, instant), update(dtMs), open (where it is going) and amount (0 shut to 1 open).
// They are plain boxes: the look can get nicer later without changing how they open.

const HINGE_MS = 450;

// A hinged piece: the pivot node turns about x between shut and open angles, moving there over HINGE_MS.
export function hinge(pivot, shut, opened) {
  let amount = 0, want = false;
  const apply = () => { pivot.rotation.x = shut + (opened - shut) * amount; };
  apply();
  return {
    pivot,
    get open() {
      return want;
    },
    get amount() {
      return amount;
    },
    set(open, instant = false) {
      want = open;
      if (instant) amount = open ? 1 : 0;
      apply();
    },
    update(dtMs) {
      const to = want ? 1 : 0;
      if (amount === to) return;
      amount = Math.min(1, Math.max(0, amount + Math.sign(to - amount) * dtMs / HINGE_MS));
      apply();
    },
  };
}

// The ship's body materials (kit/ship/model.js): body, dark, paint, glass, metal, glowPaint.
export function addBay(scene, root, { cell, m, tail, core, drop = 22 }) {
  const M = BABYLON.MeshBuilder, c = cell;
  const add = (parent, mesh, material, x, y, z) => {
    Object.assign(mesh, { material, parent });
    mesh.position.set(x, y, z);
    return mesh;
  };
  const box = (parent, material, [w, h, d], at) => add(parent, M.CreateBox('bay', { width: w, height: h, depth: d }, scene), material, ...at);
  const belly = -c * 0.2;

  // The cargo bay: a dark opening under the tail and the ramp hinged at the tail's edge. Shut, the ramp lies against the
  // belly pointing forward; open, it folds back and down until its end rests on the floor.
  const len = c * 1.1, width = c * 0.7;
  box(root, m.dark, [width * 0.9, c * 0.1, c * 0.6], [0, belly - c * 0.02, tail + c * 0.35]);
  const ramp = new BABYLON.TransformNode('ramp', scene);
  ramp.parent = root;
  ramp.position.set(0, belly, tail);
  box(ramp, m.metal, [width, c * 0.07, len], [0, 0, -len / 2]);
  for (const z of [0.3, 0.6]) box(ramp, m.dark, [width * 0.7, c * 0.02, c * 0.1], [0, c * 0.045, -len * z]);
  for (const x of [-1, 1]) {
    const pin = add(ramp, M.CreateCylinder('hinge', { diameter: c * 0.1, height: c * 0.12, tessellation: 8 }, scene), m.metal, x * width * 0.3, 0, 0);
    pin.rotation.z = Math.PI / 2;
  }
  const down = -Math.asin(Math.min(1, Math.max(0, drop) / len));
  const bay = hinge(ramp, Math.PI, down);

  // The cockpit: a seat with a backrest and a dashboard of buttons, under the canopy.
  const [cx, cz] = core, top = c * 0.2;
  box(root, m.dark, [c * 0.3, c * 0.14, c * 0.3], [cx, top + c * 0.02, cz - c * 0.04]);
  box(root, m.dark, [c * 0.3, c * 0.28, c * 0.05], [cx, top + c * 0.1, cz - c * 0.2]);
  box(root, m.metal, [c * 0.5, c * 0.1, c * 0.14], [cx, top + c * 0.03, cz + c * 0.28]);
  for (const x of [-0.16, 0, 0.16]) box(root, m.glowPaint, [c * 0.07, c * 0.025, c * 0.05], [cx + x * c, top + c * 0.1, cz + c * 0.28]);
  const canopy = new BABYLON.TransformNode('canopy', scene);
  canopy.kind = 'cockpit';
  canopy.parent = root;
  canopy.position.set(cx, top + c * 0.2, cz - c * 0.42);
  const glassW = c * 0.7, glassL = c * 1.0;
  box(canopy, m.glass, [glassW, c * 0.04, glassL], [0, 0, glassL / 2]);
  for (const x of [-1, 1]) box(canopy, m.paint, [c * 0.06, c * 0.07, glassL], [x * glassW / 2, 0, glassL / 2]);
  for (const z of [0, 1]) box(canopy, m.paint, [glassW, c * 0.07, c * 0.06], [0, 0, z * glassL]);
  const lid = hinge(canopy, 0, -1.1);

  Object.assign(root, { bay, canopy: lid });
  root.hinges = [bay, lid];
  return root;
}
