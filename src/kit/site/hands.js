// What his hands do on a landing site (S465, S468, S710): the round controls at the bottom right (controls/main-button.js) and their mirrored
// left wheel (the walking stick, two more favourites, and a round zoom button). The right main button is the right thumbstick with the tool in
// his hand: the scanner and the Force (scanner.js), digging or fences (hand-tools.js), or his blaster, which is the jeep's gun (kit/jeep-gun.js)
// with him as the turret: he turns to aim. A tap on any of the four favourites (two right, two left) puts a tool on the main button, or runs
// an action (undo, backpack); held, a panel changes the favourite. The right small button is always the jetpack, lit while held, or boosts what
// he drives; the left small button takes him up into build mode, and in a vehicle steps through the views. How near the view is, is set in
// the controller settings only, and kept apart on foot, in a vehicle and in the ship (S471).
// createHands(scene, s, game, { canvas, ui, follow }) gives { gun, gunStick, jet, zoom, swap(slot),
// pick(slot, tool), wire(stick, leftStick), update(dtMs), dispose() }.
import { attachMainButton, attachLeftWheel } from '../controls/main-button.js';
import { areaOf, opacityOf, toolOf, equip, equippedOf, zoomStopsOf, flyHighOf } from '../controls/areas.js';
import { TUNING } from './tuning.js';
import { dropHeld } from '../../core/backpack.js';
import { createToolPanel } from '../controls/tool-panel.js';
import { createScanHud } from '../controls/scan-hud.js';
import { createCrosshair } from '../controls/crosshair.js';
import { createChickenLineup } from '../controls/chicken-lineup.js';
import { looseOf } from '../../core/home.js';
import { boostOf } from './flight.js';
import { createHandTools } from './hand-tools.js';
import { attachKeys, createGunStick, createBrushStick, createUndoStick, createBackpackStick, cameraAxes, RIGHT, ARROWS } from '../controls/stick.js';
import { createJeepGun, GUN } from '../jeep-gun.js';
import { ridden } from './ridden.js';
import { can } from '../../core/groups.js';
import { backpackOf } from '../../core/backpack.js';
import { capsuleBucketOf } from '../../core/capsule.js';
import { chooseTip, shovelTip, TIPS } from '../../core/ground.js';

const GROUND_LAYERS = Object.freeze(['green', 'brown', 'tan', 'blank']);
const groundLayer = save => (GROUND_LAYERS.includes(save.controls?.groundLayer) ? save.controls.groundLayer : 'green');
const BRUSH_SIZES = Object.freeze([1, 4, 8]);
const brushSize = save => (BRUSH_SIZES.includes(save.controls?.brushSize) ? save.controls.brushSize : 1);
const PICKER_TOOLS = Object.freeze(['scanner', 'blaster', 'dig', 'fence']);
const FENCE_TYPES = Object.freeze(['wood', 'iron', 'wire']);
const GUN_VARIANTS = Object.freeze(['gun1', 'gun2', 'gun3']);

// Where each starts before it was ever zoomed (on foot the place's own start; a vehicle and the ship a little and far farther out).
const START = Object.freeze({ vehicle: 1.25, ship: 2.2 });

// The blaster's turret is him: it turns him to aim, from about his chest (the jeep gun's muzzle, made his size). Its rounds fly
// faster than the jeep gun's and are a little bigger (S474).
const SIZE = 0.6;
export const BLASTER = Object.freeze({ ...GUN, ms: 95, speed: 1300, size: 4.5, color: '#7df9ff', style: 'laser' });
const CAP_BULLET = Object.freeze({ ...GUN, ms: 120, speed: 1200, size: 5.5, color: '#ff8c1a', style: 'orb' });

function createHistory(limit = 50) {
  const past = [], future = [];
  return {
    clear() { past.length = future.length = 0; },
    record(entry) {
      if (!entry?.undo) return;
      past.push(entry);
      if (past.length > limit) past.shift();
      future.length = 0;
    },
    undo() {
      const entry = past.pop();
      if (!entry) return false;
      entry.undo();
      if (entry.redo) future.push(entry);
      return true;
    },
    redo() {
      const entry = future.pop();
      if (!entry) return false;
      entry.redo();
      past.push(entry);
      return true;
    },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
  };
}

const packScannedInto = (save, s, game, scanHud, capSelection, glowNode) => {
  const list = capSelection.length ? capSelection.splice(0, capSelection.length) : [];
  if (!list.length) return false;
  const looseList = looseOf(s.station), cols = Math.ceil(Math.sqrt(list.length));
  const vehicles = {}, packed = [], hens = [], buildings = [];
  list.forEach(({ node, kind }, i) => {
    glowNode(node, false);
    const k = kind || node?.kind || 'crate', bucket = capsuleBucketOf(k) ?? 'loose';
    const lx = ((i % cols) - (cols - 1) / 2) * 115, lz = -200 - Math.floor(i / cols) * 115;
    if (bucket === 'vehicles') {
      const turn = node?.rotation?.y ?? Math.PI;
      const { parking, returnToShipParking, ...was } = s.station?.[k] ?? {};
      vehicles[k] = k === 'jeep' ? { at: 'floor', x: lx, z: lz, turn }
        : { ...was, ...(k === 'trailer' ? { hitched: false } : {}), at: { x: lx, z: lz, turn } };
      delete s.station[k];
      if (k === 'jeep') delete save.ship?.jeep;
    } else if (bucket === 'hens' && node?.who != null) {
      const hen = save.chickens?.find(c => c.id === node.who);
      if (hen) { hen.at = 'capsule'; delete hen.roam; }
      s.followers?.remove?.(node.who);
      hens.push({ who: node.who, x: lx, z: lz });
    } else if (bucket === 'buildings') {
      buildings.push({ kind: k, x: lx, z: lz, turn: node?.rotation?.y ?? 0 });
    } else if (Number.isInteger(node?.loose) && looseList[node.loose]) {
      const { x, z, ...was } = looseList[node.loose];
      packed.push({ ...was, x: lx, z: lz });
    } else {
      packed.push({ item: k, count: 1, single: true, x: lx, z: lz });
    }
    node?.setEnabled?.(false);
  });
  for (const idx of list.map(x => x.node?.loose).filter(Number.isInteger).sort((a, b) => b - a)) {
    looseList.splice(idx, 1);
  }
  const p = s.player.position, ry = s.player.rotation.y;
  const at = { x: p.x + Math.sin(ry) * 38, z: p.z + Math.cos(ry) * 38 };
  const holds = { kind: 'board', vehicles, loose: packed, hens, ...(buildings.length ? { buildings } : {}) };
  const emblem = Object.keys(vehicles).length ? 'wheel' : 'globe';
  looseList.push({ item: 'capsule', count: 1, single: true, emblem, ...at, holds });
  s.jeepKit?.park?.restore?.();
  s.trailer?.refresh?.();
  s.cargo?.refresh?.();
  game.sound?.drum?.(true, 0.3);
  game.keep();
  scanHud?.close?.();
  scanHud?.update?.();
  return true;
};

const glowOrange = (scene, node, on) => {
  if (!node || !scene?.meshes) return;
  const inside = mesh => { for (let n = mesh; n; n = n.parent) if (n === node) return true; return false; };
  for (const mesh of scene.meshes) {
    const m = mesh.material;
    if (!m || m.isGlow || !inside(mesh)) continue;
    m.capBase ??= m.emissiveColor ? [m.emissiveColor.r, m.emissiveColor.g, m.emissiveColor.b] : [0, 0, 0];
    const [r, g, b] = on ? [1, 0.48, 0.05] : m.capBase;
    m.emissiveColor = new BABYLON.Color3(r, g, b);
  }
};

const cycleIn = (save, game, key, list, fallback) => {
  const cur = list.indexOf(list.includes(save.controls?.[key]) ? save.controls[key] : fallback);
  save.controls = { ...save.controls, [key]: list[(cur + 1) % list.length] };
  game.keep();
};
const activeToolOf = save => (PICKER_TOOLS.includes(toolOf(save)) ? toolOf(save) : 'scanner');
const gunVariantOf = save => (GUN_VARIANTS.includes(save.controls?.gunVariant) ? save.controls.gunVariant : 'gun1');

function makeSlotMeta({ save, game, s, history, scanHud, capCount, onFireMain, onCapsuleShot, onPackFull, onCapsulize, scanning, onDoneEdit,
  isStrafe, onToggleStrafe, building, onBuildTool }) {
  // Build mode: the fence and digging on the left (tapped again, put away); on the right rotate for what he holds (else what the tool in
  // hand is set to), and undo, which puts a held thing back.
  const buildSlot = (slot, tool) => {
    if (slot === 'three' || slot === 'four') {
      const pick = slot === 'three' ? 'fence' : 'dig';
      return { icon: pick, lit: tool === pick, press: () => onBuildTool(tool === pick ? 'scanner' : pick) };
    }
    const held = !!s.force?.active, none = { icon: '', lit: false, press: () => {} };
    if (slot === 'undo') return { icon: 'undo', lit: false, press: () => (held ? s.letGoLast?.() || s.force.cancel() : history.undo()) };
    if (held) {
      if (slot === 'two') return none;
      const turns = s.squad.holding || (s.force.canRotate && !(s.tray?.size > 1)); // (what the board's buttons picked does not turn)
      return turns ? { icon: 'rotate-right', lit: false, press: () => s.aim.turn() } : none;
    }
    if (tool === 'fence') {
      if (slot === 'two') return { icon: 'gate', lit: !!s.hands?.tools.hole, press: () => s.hands.tools.gate() };
      return { icon: 'fenceType', lit: false, press: () => cycleIn(save, game, 'fenceType', FENCE_TYPES, 'wood') };
    }
    if (tool !== 'dig') return none;
    if (slot === 'one') return { icon: `layer-${groundLayer(save)}`, lit: false, press: () => cycleIn(save, game, 'groundLayer', GROUND_LAYERS, 'green') };
    return { icon: `brush-${brushSize(save)}`, lit: brushSize(save) > 1, press: () => cycleIn(save, game, 'brushSize', BRUSH_SIZES, 1) };
  };
  return slot => {
    const n = capCount(), tool = activeToolOf(save), packFull = !backpackOf(save).includes(null);
    if (slot === 'main') { // (the scanner in build mode and while the Force holds a thing; else it shoots, digs or fences)
      const other = tool === 'dig' || tool === 'fence' ? tool : 'blaster';
      const count = s.walker.lofty ? s.squad.count : 0; // (how many he has selected, or in the air)
      return { icon: !scanning() ? other : count ? `scanner:${count}` : 'scanner', lit: false, press: onFireMain };
    }
    if (building() && !n) return buildSlot(slot, tool);
    if (slot === 'one') {
      const cnt = s.armyThrow?.count ?? 0, full = !!s.armyThrow?.full;
      if (cnt > 0 || s.armyThrow?.charging || s.lineup?.isOpen) {
        return { icon: full ? 'capsulize:MAX' : cnt > 0 ? `capsulize:${cnt}` : 'capsulize',
          lit: !!s.armyThrow?.charging || !!s.lineup?.isOpen || cnt > 0, press: () => s.lineup?.toggle?.() };
      }
      return { icon: packFull ? 'capsulize:MAX' : n > 0 ? `capsulize:${n}` : 'capsulize',
        lit: packFull || n > 0, press: packFull ? onPackFull : onCapsuleShot };
    }
    if (slot === 'two') {
      if (s.armyThrow) return { icon: 'capture', lit: !!s.armyThrow.capturing, press: () => {} };
      return { icon: 'undo', lit: false, press: () => history.undo() };
    }
    if (slot === 'undo') return { icon: 'undo', lit: false, press: () => history.undo() };
    if (s.force?.active) {
      if (slot === 'three') return { icon: 'rotate-right', lit: false, press: () => s.force?.rotate?.(1) };
      return { icon: 'check', lit: true, press: () => s.force?.setDown?.() };
    }
    if (n > 0) {
      if (slot === 'three') return { icon: scanHud?.isOpen ? 'inspect' : 'inspect-closed', lit: !!scanHud?.isOpen, press: () => scanHud?.toggle?.() };
      return { icon: `capsulize:${n}`, lit: true, press: onCapsulize };
    }
    if (tool === 'dig') {
      if (slot === 'three') return { icon: `layer-${groundLayer(save)}`, lit: false, press: () => cycleIn(save, game, 'groundLayer', GROUND_LAYERS, 'green') };
      return { icon: `brush-${brushSize(save)}`, lit: brushSize(save) > 1, press: () => cycleIn(save, game, 'brushSize', BRUSH_SIZES, 1) };
    }
    if (tool === 'fence') {
      if (slot === 'three') return { icon: 'fenceType', lit: false, press: () => cycleIn(save, game, 'fenceType', FENCE_TYPES, 'wood') };
      return { icon: 'check', lit: true, press: onDoneEdit };
    }
    if (slot === 'three') return { icon: 'strafe', lit: !!isStrafe?.(), press: onToggleStrafe };
    return { icon: 'tools', lit: false, press: () => {} };
  };
}

const anchorOf = (scene, player) => {
  const node = player.forceTarget, camera = scene.activeCamera, engine = scene.getEngine?.();
  if (!node || !camera || !engine) return null;
  const w = engine.getRenderWidth(), h = engine.getRenderHeight(), k = engine.getHardwareScalingLevel();
  const p = BABYLON.Vector3.Project(new BABYLON.Vector3(node.position.x, 0, node.position.z), BABYLON.Matrix.Identity(),
    scene.getTransformMatrix(), camera.viewport.toGlobal(w, h));
  return { x: p.x * k, y: p.y * k };
};

const AIM_DIST = 400, AIM_Y = 38;
const aimScreen = (scene, player, canvas, off = { r: -11, f: 16, y: AIM_Y }) => {
  const engine = scene.getEngine?.(), camera = scene.activeCamera;
  if (!engine || !camera?.viewport || !BABYLON.Vector3.Project) {
    return canvas ? { x: canvas.clientWidth * 0.5, y: canvas.clientHeight * 0.45 } : null;
  }
  const w = engine.getRenderWidth(), h = engine.getRenderHeight(), k = engine.getHardwareScalingLevel?.() ?? 1;
  const p = player.position, ry = player.rotation.y, m = player.explorer?.muzzle?.();
  const sr = Math.sin(ry), cr = Math.cos(ry);
  const ox = m ? m.x : p.x + cr * off.r + sr * off.f;
  const oz = m ? m.z : p.z - sr * off.r + cr * off.f;
  const oy = m ? m.y : p.y + off.y;
  const at = new BABYLON.Vector3(ox + sr * AIM_DIST, oy, oz + cr * AIM_DIST);
  const view = camera.getViewMatrix?.(true), proj = camera.getProjectionMatrix?.();
  const transform = view && proj ? view.multiply(proj) : scene.getTransformMatrix();
  const v = BABYLON.Vector3.Project(at, BABYLON.Matrix.Identity(), transform, camera.viewport.toGlobal(w, h));
  if (v.z < 0 || v.z > 1) return null;
  const sx = canvas?.clientWidth ? canvas.clientWidth / w : k;
  const sy = canvas?.clientHeight ? canvas.clientHeight / h : k;
  return { x: v.x * sx, y: v.y * sy };
};

const nearestStop = (v, stops) => stops.reduce((best, s, i) => (Math.abs(s - v) < Math.abs(stops[best] - v) ? i : best), 0);

const ZOOM_FACES = Object.freeze(['hammer', 'binoculars', 'focus']); // (what each step is for, on foot)
const makeZoom = (follow, save, s, { game, onFoot, group }) => {
  const stops = () => zoomStopsOf(save);
  const stopIdx = () => s.zoomMode ?? nearestStop(follow?.inness ?? 0.5, stops());
  const apply = i => {
    if (i !== stopIdx() && onFoot()) game.sound?.click?.();
    if (i === 0 && s.zoomMode !== 0) s.zoomBefore = s.zoomMode; // (how he was seen before he went up)
    s.zoomMode = i;
    const target = stops()[i];
    if (i && group() === 'foot') save.controls = { ...save.controls, viewStop: i };
    if (i || !onFoot()) follow?.setZoom?.(target, { ease: true });
  };
  // On foot the view is always one of the settings' two (mid, close): the one he chose, or in a save from when a pinch zoomed, the nearest.
  const settle = first => {
    const chosen = save.controls?.viewStop ?? null, old = first && save.controls?.zooms?.foot != null;
    if (first && s.zoomMode != null) return;
    s.zoomMode = chosen;
    if (chosen === null && !old) return;
    const [, mid, close] = stops(), { closest, farthest } = s.camera, near = (farthest - follow.distance) / (farthest - closest);
    s.zoomMode ??= Math.abs(near - close) < Math.abs(near - mid) ? 2 : 1;
    follow.setZoom?.(stops()[s.zoomMode], { ease: !first });
  };
  // Brought down he is seen as he was before he went up.
  const down = () => {
    if (s.zoomMode !== 0) return;
    game.sound?.click?.();
    s.zoomMode = s.zoomBefore ?? null;
  };
  return {
    shown: () => !!follow && !s.aboard && !s.seated,
    down, settle,
    select: apply,
    face: () => (!onFoot() ? 'zoom' : ZOOM_FACES[s.zoomMode === 0 ? 0 : Math.max(1, stopIdx())]), // (the hammer: he is up in the air)
    lit: () => false,
    update() {},
    tap() {
      if (onFoot() && s.zoomMode === 0) down();
      else if (onFoot()) apply(0); // (on foot: up on his jetpack, or down again)
      else if (group() === 'vehicle') apply((stopIdx() + 1) % 3);
    },
  };
};

const capTargetsOf = (scene, player, s) => [...(scene.transformNodes ?? []), ...(scene.meshes ?? [])]
  .filter(n => n && n !== player && n.kind && n.isEnabled?.() !== false
    && (can(n.kind, 'capsulize') || n.kind === 'crate' || n.kind === 'loose-item' || n.kind === 'walking-hen'))
  .map(n => {
    const p = n.getAbsolutePosition?.() ?? n.position;
    return { x: p.x, y: p.y, z: p.z, r: 36, kind: n.kind, hit: () => s.onCapSelect?.(n, n.kind) };
  });
const wristMuzzle = p => p.explorer?.muzzle?.() ?? undefined;
const fireAhead = (player, g, ms = 16) => {
  const p = player.position, ry = player.rotation.y;
  g.hold({ x: p.x + Math.sin(ry) * 400, z: p.z + Math.cos(ry) * 400 });
  g.update(ms);
  g.release();
};

const makeCapState = (scene, s, game, save, ui) => {
  const capSelection = [], glowNode = (n, on) => glowOrange(scene, n, on);
  const onRemove = i => { const [rm] = capSelection.splice(i, 1); if (rm) glowNode(rm.node, false); scanHud?.update?.(); };
  const tryCapsulize = () => packScannedInto(save, s, game, scanHud, capSelection, glowNode);
  const scanHud = ui ? createScanHud(ui, { items: () => capSelection.map(x => x.kind), onCapsulize: tryCapsulize, onRemove }) : null;
  s.onCapSelect = (n, k) => {
    if (!n || capSelection.some(x => x.node === n)) return;
    capSelection.push({ node: n, kind: k || n.kind || 'item' });
    glowNode(n, true);
    scanHud?.update?.();
  };
  return { capSelection, scanHud, tryCapsulize, clear: () => { capSelection.splice(0).forEach(x => glowNode(x.node, false)); scanHud?.update?.(); } };
};

// While a finger is on the scanner or the main button, the walking stick still turns him (but for strafing).
function steer(s, player, sticks) {
  player.steering = [...sticks, s.scannerStick].some(x => x?.active) && !player.strafeMode;
}

function makeGunPair(scene, s, game, player, crosshair) {
  const rig = { position: player.position, rotation: { y: 0 }, scaling: { x: SIZE }, turret: { position: { z: 0 }, rotation: player.rotation } };
  let tools = null;
  const gun = createJeepGun(scene, rig, { gun: BLASTER, targets: () => s.enemies?.() ?? [],
    muzzle: () => player.explorer?.muzzle?.(),
    onFire: ({ recoil } = {}) => { tools?.worked(); player.explorer?.shot?.(recoil); crosshair?.kick?.(recoil ?? 1); },
    onOverheat: () => game.sound?.drum?.(false, 0.25) });
  const capGun = createJeepGun(scene, rig, { gun: CAP_BULLET, targets: () => capTargetsOf(scene, player, s),
    muzzle: () => wristMuzzle(player), onFire: () => crosshair?.kick?.(1.2, { capsule: true }) });
  tools = createHandTools(scene, s, game, gun); // (S708: the blaster, digging or fences)
  return { gun, capGun, tools };
}

const isBuildTool = tool => tool === 'dig' || tool === 'fence';
// Build mode is the top-down view, on foot: going in, the scanner is in his hand; coming out, what he held before, never a build tool.
// build(tool): into it with a tool in hand (a tap on the board's emblem).
function makeBuildMode(s, save, { pick, onFoot, zoomOut }) {
  let was = null, heldBefore = null;
  const buildMode = () => {
    if (!onFoot()) return;
    const now = !!s.building?.(), tool = toolOf(save);
    if (now === was) return;
    if (now && was !== null) {
      if (!isBuildTool(tool)) heldBefore = tool;
      pick('main', 'scanner');
    } else if (!now && (isBuildTool(tool) || (was && tool === 'scanner'))) pick('main', (was && heldBefore) || 'scanner');
    was = now;
  };
  const build = tool => {
    zoomOut();
    if (!was && !isBuildTool(toolOf(save))) heldBefore = toolOf(save);
    was = true;
    pick('main', tool);
  };
  return { building: () => onFoot() && !!s.building?.(), buildMode, build };
}

// The main button is the scanner in build mode and while the Force holds a thing: what it shows, and what a press does now. Up in build
// mode a click lifts what the crosshair is on (loft-aim.js); held, it selects all he flies into and lifts it together (squad.js).
function makeMain(s, save, building, { brushStick, blasterStick, gunStick }) {
  const scanning = () => !!s.force?.active || (building() && toolOf(save) === 'scanner');
  const mainStick = () => (s.walker.lofty && scanning() ? s.aim.stick : null)
    ?? [brushStick, scanning() ? s.scannerStick : null, s.gunStick, blasterStick, gunStick].find(x => x?.ready()) ?? null;
  return { scanning, mainStick };
}

// He carries nothing: what the Force had when the game shut is set down at his feet.
function emptyHands(s, game, player) {
  const p = player.position, turn = player.rotation.y, d = TUNING.hands.drop;
  if (!dropHeld(game.save, { x: p.x + Math.sin(turn) * d, z: p.z + Math.cos(turn) * d }, s.station)) return;
  game.keep();
  s.cargo?.refresh?.();
}

function makeSticks(scene, s, game, save, player, tools, { pick, onFoot }) {
  const boardDig = () => toolOf(save) === 'dig' && (!!s.ground?.paint || (!s.ground && !!s.turf?.paint));
  const backpackStick = createBackpackStick({
    ready: () => (toolOf(save) === 'backpack' || !!s.backpack?.open) && onFoot() && !s.force?.active,
    rings: () => s.backpack?.nodes?.() ?? [], center: () => player.position, view: () => cameraAxes(scene.activeCamera),
    force: s.force, anchor: () => anchorOf(scene, player), onFocus: ring => s.backpack?.focus?.(ring),
    onTap: () => { s.backpack?.toggle?.(); },
    onSelectEmpty: ring => { s.backpackTarget = ring.ringIndex; pick('main', 'scanner'); return s.scannerStick; },
  });
  const brushStick = createBrushStick(tools, { from: () => player.position,
    ready: () => boardDig() && onFoot() && !s.force?.active });
  const undoStick = createUndoStick(s.history, { ready: () => toolOf(save) === 'undo' && onFoot() && !s.force?.active });
  const gunOpts = { view: () => cameraAxes(scene.activeCamera), from: () => player.position,
    facing: () => ({ x: Math.sin(player.rotation.y), z: Math.cos(player.rotation.y) }) };
  const gunStick = createGunStick(tools, { ...gunOpts,
    ready: () => !['scanner', 'undo'].includes(toolOf(save)) && !boardDig() && onFoot() && !s.force?.active });
  const scans = () => !!s.building?.() && toolOf(save) === 'scanner'; // (build mode's button is the scanner, never the blaster)
  const blasterStick = createGunStick(tools, { ...gunOpts,
    ready: () => !scans() && !boardDig() && activeToolOf(save) !== 'fence' && onFoot() && !s.force?.active });
  return { boardDig, backpackStick, brushStick, undoStick, gunStick, blasterStick };
}

// Up on his jetpack while the zoom button has him there; under a roof there is no room: he shakes his head and stays down (down()).
function goUp(s, player, onFoot, down) {
  const p = player.position, want = s.zoomMode === 0 && onFoot(), [low, top] = TUNING.loft.high, high = Math.min(top, low + (top - low) * flyHighOf(s.save)
    + (s.loftMore ?? 0));
  const roof = want ? s.blockers?.ceilingAt?.(p.x, p.z, p.y, 1) ?? Infinity : Infinity;
  const roofed = roof - (s.blockers?.floorAt?.(p.x, p.z, p.y) ?? 0) < high * 1.3;
  if (roofed) { down(); player.explorer?.shakeHead?.(); }
  s.walker.rise?.(want && !roofed ? high : 0);
}

// Every frame, with the jetpack button held or not. s.jetting: he flies off it, or is coming down from it (not under a roof, nor carrying
// with the Force). Held up in build mode it takes him higher (s.loftMore), and he stays where it is let go, till he comes down.
function jetHeld(s, held, onFoot, dtMs) {
  const { x, y, z } = s.player.position, ground = s.walker.ground, { high: [low, top], lift } = TUNING.loft;
  const open = (s.blockers?.ceilingAt?.(x, z, y, 1) ?? Infinity) - ground > low * 1.3;
  if (!onFoot || s.force?.active) s.jetting = false;
  else if (held && s.walker.jetting && open) s.jetting = true;
  else if (!s.walker.jetting && y - ground < 1) s.jetting = false;
  const room = (top - low) * (1 - flyHighOf(s.save));
  s.loftMore = !s.walker.lofty ? 0 : Math.min(room, (s.loftMore ?? 0) + (held ? lift * dtMs : 0));
}

const makeSlotHold = (s, building, capSelection, lineup) => slot => {
  if (building() || capSelection.length > 0 || !s.armyThrow) return null;
  if (slot === 'two') return { down: () => s.armyThrow.startCapture(), up: () => s.armyThrow.stopCapture(), cancel: () => s.armyThrow.stopCapture() };
  if (slot !== 'one') return null;
  return { down: () => true, long: () => (lineup.close(), s.armyThrow.startCharge()),
    up: held => (held ? s.armyThrow.releaseCharge() : lineup.toggle()), cancel: () => s.armyThrow.cancelCharge() };
};

export function createHands(scene, s, game, { canvas = null, ui = null, follow = null } = {}) {
  const save = game.save, player = s.player, history = (s.history ??= createHistory());
  // (not sat in a chair, nor gone inside another ship: the big ship's, S592)
  const onFoot = () => !s.aboard && !s.seated && s.player.isEnabled?.() !== false && !s.jeepKit?.driving && !ridden(s) && !s.walker.climbing;
  const crosshair = ui ? createCrosshair(ui) : null;
  const { gun, capGun, tools } = makeGunPair(scene, s, game, player, crosshair);
  let packFromTool = false, capAimMs = 0, strafeMode = false, strafeHeld = false, lastXhairShow = false;
  const muzzleOff = { r: -11, f: 16, y: AIM_Y };
  const trackMuzzle = () => {
    const m = player.explorer?.muzzle?.();
    if (!m) return;
    const dx = m.x - player.position.x, dz = m.z - player.position.z, sr = Math.sin(player.rotation.y), cr = Math.cos(player.rotation.y);
    muzzleOff.r = dx * cr - dz * sr;
    muzzleOff.f = dx * sr + dz * cr;
    muzzleOff.y = m.y - player.position.y;
  };
  const pick = (slot, tool) => { equip(save, slot, tool); game.keep(); }, swap = slot => pick('main', equippedOf(save, slot));
  const { boardDig, backpackStick, brushStick, undoStick, gunStick, blasterStick } = makeSticks(scene, s, game, save, player, tools, { pick, onFoot });
  const turning = [blasterStick, gunStick, brushStick], origTap = backpackStick.up;
  backpackStick.up = () => { origTap(); packFromTool = !!s.backpack?.open; };
  const area = name => () => areaOf(save, name);
  // The small button: the jetpack on foot; driving or flying, a boost.
  const jet = { shown: () => onFoot() || !!boostOf(s), lit: () => !!s.walker.jetting,
    down: () => { jet.held = true; if (onFoot()) s.walker.jetpack(true); else boostOf(s)?.(); }, up: () => { jet.held = false; s.walker.jetpack(false); },
    held: false,
    update: dtMs => jetHeld(s, jet.held, onFoot(), dtMs) };
  const { building, buildMode, build } = makeBuildMode(s, save, { pick, onFoot, zoomOut: () => z.select(0) });
  const group = () => (s.aboard ? 'ship' : s.jeepKit?.driving || ridden(s) ? 'vehicle' : 'foot');
  const zooms = () => ((save.controls ??= {}).zooms ??= {});
  let was = null;
  const keepZoom = () => {
    if (!follow?.use) return;
    follow.reach(s.aboard ? s.camera.flying : s.camera.farthest); // (the site's own distances: the big ship's, S592)
    const g = group();
    const from = was;
    was = g;
    if (g === 'ship' && from !== g) delete zooms().ship; // (always from its own distance: nothing there changes it)
    follow.use(g, zooms(), s.camera.distance * (START[g] ?? 1));
    if (g === 'foot' && from !== g) z.settle(from === null); // (out of a vehicle he stays on the ground, seen as he was)
  };
  if (follow) {
    game.previewZoom = (v, mode) => { // (from the settings; flying, only how high he is changes)
      z.select(mode ?? 1);
      if (mode || !onFoot()) follow.setZoom?.(v);
    };
    game.zoomStop = () => s.zoomMode ?? nearestStop(follow.inness ?? 0.5, zoomStopsOf(save));
  }
  const z = makeZoom(follow, save, s, { game, onFoot, group }), zoom = z;
  const parts = [];
  if (canvas?.getBoundingClientRect && ui) parts.push({ dispose: attachKeys(globalThis.window, gunStick, RIGHT, { keys: ARROWS, boost: null }) });
  const { capSelection, scanHud, tryCapsulize } = makeCapState(scene, s, game, save, ui);
  const lineup = s.lineup = createChickenLineup(ui, { items: () => s.armyThrow?.pocket?.() ?? [], max: s.armyThrow?.max ?? 6, onReorder: () => game.keep?.() });
  parts.push(lineup, ...(scanHud ? [scanHud] : []), ...(crosshair ? [{ dispose: () => crosshair.dispose() }] : []));
  const tempLeftArcs = () => !!(s.force?.active || building() || capSelection.length > 0 || isBuildTool(activeToolOf(save)));
  const strafe = { shown: () => onFoot() && !tempLeftArcs(), down: () => { strafeHeld = true; }, up: () => { strafeHeld = false; },
    flick: ({ x, y }) => { // (a dodge the way the thumb went, as it is seen)
      const { forward, right } = cameraAxes(scene.activeCamera);
      s.walker.roll(Math.atan2(right.x * x - forward.x * y, right.z * x - forward.z * y));
    } };
  const onCapsuleShot = () => (capAimMs = 520, player.gunColor = 'orange', crosshair?.kick?.(1.1, { capsule: true }),
    fireAhead(player, capGun), player.explorer?.shot?.(), game.sound?.drum?.(true, 0.15));
  const toggleStrafe = () => { strafeMode = !strafeMode; };
  const { scanning, mainStick } = makeMain(s, save, building, { brushStick, blasterStick, gunStick });
  const slotMeta = makeSlotMeta({ save, game, s, history, scanHud, capCount: () => capSelection.length, onFireMain: () => fireAhead(player, gun),
    onCapsuleShot, onPackFull: () => (player.explorer?.shakeHead?.(), game.sound?.drum?.(false)),
    onCapsulize: tryCapsulize, scanning, onDoneEdit: () => pick('main', 'scanner'), isStrafe: () => strafeMode || strafeHeld, onToggleStrafe: toggleStrafe,
    building, onBuildTool: tool => pick('main', tool) });
  const slotHold = makeSlotHold(s, building, capSelection, lineup);
  function wire(stick, leftStick = () => s.stick) {
    const wheel = attachMainButton(canvas, ui, { area: area('right'), alpha: () => opacityOf(save, 'right'), stick,
      tool: slot => slotMeta(slot).icon, lit: slot => slotMeta(slot).lit || (slot === 'one' && !!s.armyThrow?.charging),
      trio: () => building() && !capSelection.length, tapOpen: true, hold: slotHold,
      swap: slot => slotMeta(slot).press(), open: slot => slotMeta(slot).press(), jet });
    const leftWheel = attachLeftWheel(canvas, ui, { area: area('left'), alpha: () => opacityOf(save, 'left'), stick: leftStick,
      tool: slot => slotMeta(slot).icon, lit: slot => slotMeta(slot).lit, longOpen: false, showSlots: tempLeftArcs,
      swap: slot => slotMeta(slot).press(), open: () => {}, zoom, strafe });
    parts.push(wheel, leftWheel);
  }
  return {
    gun,
    crosshair,
    tools,
    history,
    pick,
    gunStick,
    mainStick,
    blasterStick,
    brushStick,
    undoStick,
    backpackStick,
    jet,
    zoom,
    strafe,
    swap,
    build,
    icon: slot => slotMeta(slot).icon,
    press: slot => slotMeta(slot).press(),
    capsulize: tryCapsulize,
    get strafeMode() { return strafeMode; },
    toggleStrafe,
    wire,
    update(dtMs) {
      keepZoom();
      jet.update(dtMs);
      lineup.sync();
      goUp(s, player, onFoot, z.down);
      buildMode();
      if (game.save.hands && !s.force?.active) emptyHands(s, game, player);
      if (s.backpackTarget != null && toolOf(save) !== 'scanner') s.backpackTarget = null;
      if (s.backpackTarget != null && s.force?.active && can(save.hands?.item, 'pack')) {
        const stored = s.force.setDown();
        if (stored) {
          s.backpackTarget = null;
          s.scannerStick?.up?.();
          pick('main', 'backpack');
        }
      }
      const wantsPack = toolOf(save) === 'backpack' && onFoot();
      if (!wantsPack && packFromTool && !s.force?.active) { s.backpack?.hide?.(); packFromTool = false; }
      player.gunMode = toolOf(save) === 'blaster' && onFoot(); // (the gun is chosen, S473)
      gunStick.update();
      blasterStick.update();
      brushStick.update();
      backpackStick.update(dtMs);
      zoom.update(dtMs);
      gun.update(dtMs);
      capGun.update(dtMs);
      if (gun.firing || gun.overheated) { capAimMs = 0; player.gunColor = null; }
      else if (capAimMs > 0) { capAimMs = Math.max(0, capAimMs - dtMs); if (!capAimMs) player.gunColor = null; }
      player.gunHeat = gun.heat;
      player.gunOverheated = gun.overheated;
      player.strafeMode = (strafeMode || strafeHeld) && onFoot() && !s.force?.active && !boardDig() && activeToolOf(save) !== 'fence';
      player.gunAiming = ((player.strafeMode && !scanning()) || gun.firing || gun.overheated || capAimMs > 0) && onFoot(); // (S490)
      tools.update(dtMs);
      steer(s, player, turning);
      trackMuzzle();
      const zoomedIn = !!follow && follow.camera.radius <= (s.camera?.closest ?? 220) + 220;
      const showXhair = onFoot() && !s.walker.lofty && !s.force?.active
        && ((zoomedIn && !boardDig() && activeToolOf(save) !== 'fence') || player.gunAiming || gun.firing || gun.overheated || capAimMs > 0);
      lastXhairShow = showXhair;
      crosshair?.update(dtMs, { show: showXhair, pos: showXhair ? aimScreen(scene, player, canvas, muzzleOff) : null,
        heat: gun.heat, overheated: gun.overheated, firing: gun.firing, capsule: capAimMs > 0 });
      parts.forEach(p => p.update?.());
    },
    syncCrosshair() {
      if (!lastXhairShow || !crosshair) return;
      trackMuzzle();
      crosshair.reposition?.(aimScreen(scene, player, canvas, muzzleOff));
    },
    dispose() {
      parts.forEach(p => p.dispose());
      gun.dispose();
      capGun.dispose();
      tools.dispose();
    },
  };
}
