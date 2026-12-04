// The dock's workbench (S234): every dock has one beside its ship, the station's too, a bench with a little 3D printer on it. A tap
// opens white spots in front of it with small models of the buildings he can build there, grey until the logs in this place's
// storages are enough (the first storage at each dock is free), then in full colour: that is the only place he finds out. A long press
// on a coloured model lifts a full-size one with the Force; dragged out and let go on clear ground, it is built there (lift.js asks
// lift, placeLifted and finishLift, like the tractor's). Its spots, side by side: the storage (S230) and an empty crate set down on the
// ground (5 logs, S231, refused with a shake when the ground has its RULES.looseAtFirst crates); fences are laid with the fence tool
// (S248, fences.js). Opened, the tools he does not have lie on the ground beside it in a row (S251; every bench is a spawn point for
// them, S239); a tap on one and he walks over and it goes straight into his backpack, gone from wherever it was left, or with every
// ring full it shakes and stays (S252). A building is built only on dirt (S298): off it, its squares show red and nothing is built.
// createWorkbench(scene, s, game) gives its parts.
import { modelRoot, place } from '../paint.js';
import { makePad } from '../pad.js';
import { makeCrate } from '../crate.js';
import { makeTool } from '../tools.js';
import { benchToBackpack, onBench } from '../../core/tools.js';
import { buildCrate, buildStorage, canBuild } from '../../core/storage.js';
import { shovelTip } from '../../core/ground.js';
import { makeStorage } from './storage.js';
import { dirtUnder } from './ground.js';
import { TUNING } from './tuning.js';

const W = TUNING.workbench;
// What each spot builds: its model, how wide it is to keep clear, how to build it and what then redraws.
const BUILDINGS = {
  storage: { model: makeStorage, r: TUNING.storage.solid, build: buildStorage, drawn: s => s.storages.refresh() },
  crate: { model: (scene, o) => makeCrate(scene, { count: 0, ...o }), r: TUNING.crate.r, build: buildCrate, drawn: s => s.cargo.refresh() },
};
const KINDS = Object.keys(BUILDINGS);
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function makeBench(scene) {
  const node = modelRoot('workbench', scene), M = BABYLON.MeshBuilder;
  const wood = node.material('#b5834a'), dark = node.material('#3a3f47'), light = node.material('#d8dde3');
  const box = (name, w, h, d, mat, x, y, z) => place(M.CreateBox(name, { width: w, height: h, depth: d }, scene), mat, node, x, y, z);
  box('bench-top', 60, 4, 30, wood, 0, 26, 0);
  for (const [x, z] of [[-26, -11], [26, -11], [-26, 11], [26, 11]]) box('bench-leg', 4, 24, 4, wood, x, 12, z);
  box('printer', 22, 4, 18, dark, 8, 30, 0); // (the little 3D printer: its base, frame and nozzle)
  for (const x of [-2, 18]) box('printer-post', 2, 18, 2, dark, x, 41, -7);
  box('printer-bar', 22, 2, 2, dark, 8, 50, -7);
  box('printer-nozzle', 4, 5, 4, light, 8, 46, -5);
  node.kind = 'workbench';
  return node;
}

export function createWorkbench(scene, s, game) {
  const { save, station } = s, node = makeBench(scene);
  let open = false, spots = [], ghost = null, tools = [], toolsKey = '';
  // Beside the ship's left side, near its back, turned to face out.
  const pose = () => {
    const ship = s.layout.get('ship'), at = s.layout.local('ship', [-(s.ship.size.w / 2 + W.side), -W.along]);
    return { ...at, turn: ship.turn - Math.PI / 2 };
  };
  const out = (d, side = 0) => { // (a spot d in front of the bench, side along it)
    const p = pose(), c = Math.cos(p.turn), t = Math.sin(p.turn);
    return { x: p.x + t * d + c * side, z: p.z + c * d - t * side };
  };
  const placeBench = () => {
    const p = pose();
    node.position.set(p.x, 0, p.z);
    node.rotation.y = p.turn;
  };
  // While it is open, the tools lie on the ground in a row past the bench's end (S251), drawn again when which ones are there changes.
  const showTools = () => {
    const ids = open ? onBench(save, game.lists) : [], key = `${ids.join()}:${shovelTip(save)}`;
    if (key === toolsKey) return;
    toolsKey = key;
    tools.forEach(t => t.parent.dispose()); // (its circle, and the tool with it)
    const turn = pose().turn;
    tools = ids.map((id, i) => { // (each in a white circle like the building models, S256)
      const pad = modelRoot('workbench-spot', scene), at = out(W.toolOut, W.toolSide + i * W.toolGap);
      makePad(scene, pad, W.toolPad);
      Object.assign(pad, { kind: 'bench-tool', tool: id });
      pad.position.set(at.x, 0, at.z);
      const tool = Object.assign(makeTool(scene, id, { tip: shovelTip(save) }), { parent: pad, kind: null });
      tool.rotation.set(Math.PI / 2, turn, 0); // (lying flat on the ground, handle toward the bench)
      tool.position.set(0, W.toolY, -W.toolPad * 0.35);
      tool.scaling.setAll(W.toolSize);
      return tool;
    });
  };
  s.blockers.add({ get x() { return node.position.x; }, get z() { return node.position.z; }, r: W.solid, h: 30 });
  const close = () => { spots.forEach(n => n.dispose()); spots = []; open = false; };
  function show() {
    close();
    open = true;
    spots = KINDS.map((building, i) => {
      const pad = modelRoot('workbench-spot', scene), at = out(W.out, (i - (KINDS.length - 1) / 2) * W.gap);
      makePad(scene, pad, W.pad);
      pad.position.set(at.x, 0, at.z);
      const affordable = canBuild(station, building), model = BUILDINGS[building].model(scene, { grey: !affordable });
      model.kind = null; // (a touch on it is a touch on its spot)
      model.parent = pad;
      model.scaling.setAll(W.model);
      Object.assign(pad, { kind: 'blueprint', building, affordable });
      return pad;
    });
  }
  const api = {
    node,
    get open() { return open; },
    get floating() { return !!ghost; },
    // How wide (half) the floating building is on the ground.
    footR: () => (ghost ? BUILDINGS[ghost.building].r : 0),
    models: () => spots,
    tools: () => tools,
    // Tool id from beside the bench into his backpack (gone from wherever it was left, S239); full, it shakes (S252).
    take(id) {
      if (!benchToBackpack(save, game.lists, id, station)) return s.feel.shake(tools.find(t => t.tool === id)?.parent ?? node), false;
      showTools();
      s.backpack.refresh();
      game.keep();
      return true;
    },
    toggle() {
      if (open) close();
      else show();
      showTools();
      s.feel.shake(node);
      return true;
    },
    // The Force lifts a full-size building from a coloured model; a grey one cannot be built yet.
    lift(pad) {
      if (!pad?.affordable || save.hands) return null;
      ghost = BUILDINGS[pad.building].model(scene);
      ghost.kind = null;
      ghost.building = pad.building;
      return { node: ghost, from: { x: pad.position.x, z: pad.position.z }, scale: 1, reach: TUNING.storage.w / 2 };
    },
    // Let go on clear ground away from the dock: it is built there. Refused (the ground full of crates), it shakes.
    placeLifted(pt) {
      const kind = BUILDINGS[ghost.building], r = kind.r;
      const clear = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => !s.blockers.blocked(pt.x + dx, pt.z + dz));
      const ground = { x: pt.x, z: pt.z, w: 2 * r, d: 2 * r };
      if (!clear || far(pt, node.position) < W.out || !dirtUnder(s, ground)) return false;
      // (refused: the bench shakes, and the ghost goes back)
      if (!kind.build(save, station, { x: pt.x, z: pt.z, turn: ghost.rotation.y })) return s.feel.shake(node), false;
      kind.drawn(s);
      close();
      game.keep();
      return true;
    },
    finishLift() {
      ghost?.dispose();
      ghost = null;
    },
    update() {
      placeBench();
      showTools();
    },
  };
  placeBench();
  showTools();
  return api;
}

// A tap on the workbench opens or shuts its spots; a long press on a model lifts its building. A tap on a storage with something in
// his hands walks him over to put it in; with empty hands it opens onto its circles (the inspection's, like a crate); a long press lifts it.
export function addBuildTaps({ s, on, go, force }) {
  on('workbench', { tap: () => s.workbench.toggle() });
  const by = ({ x, z }) => { // (where he stands to reach a tool on the ground: short of it, on his side)
    const p = s.player.position, d = Math.hypot(p.x - x, p.z - z) || 1;
    return { x: x + (p.x - x) / d * W.reach, z: z + (p.z - z) / d * W.reach };
  };
  on('bench-tool', { tap: ({ node }) => go(by(node.position), () => s.workbench.take(node.tool), node) });
  on('blueprint', { hold: ({ node, gesture }) => force.begin({ kind: 'blueprint', node }, gesture) });
  const stand = node => {
    const p = s.player.position, d = Math.hypot(p.x - node.position.x, p.z - node.position.z) || 1, r = TUNING.storage.stand;
    return { x: node.position.x + (p.x - node.position.x) / d * r, z: node.position.z + (p.z - node.position.z) / d * r };
  };
  on('storage', {
    tap: ({ node }) => (s.save.hands ? go(stand(node), () => s.storages.put(node), node) : s.inspection.toggle(node)),
    hold: ({ node, gesture }) => force.begin({ kind: 'storage', node }, gesture), // (a building: the Force lifts it, S265)
  });
}
