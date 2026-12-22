// The local space mode: overhead flight between visible destinations, with landing pins on their surfaces.
import { el, setText } from '../../core/ui.js';
import { buildBlueShip } from '../../kit/ship/blue-ship.js';
import { buildShip } from '../../kit/ship/model.js';
import { usable } from '../../kit/ship/parts.js';
import { glow, modelRoot, place } from '../../kit/paint.js';
import { attachGestures } from '../../kit/controls/gestures.js';
import { TUNING as STICK, attachKeys, attachStick, cameraAxes, createStick } from '../../kit/controls/stick.js';
import { areaOf, opacityOf } from '../../kit/controls/areas.js';
import { addSteeringGestures, createActions, scenePicker } from '../../kit/controls/actions.js';
import { addTouch, lightModel } from '../../kit/controls/touch.js';
import { createSpaceFlight } from './flight.js';
import { destinationPanel } from './destination-panel.js';
import { TUNING } from './tuning.js';

const seeded = n => { const x = Math.sin(n * 91.7) * 15605.19; return x - Math.floor(x); };

function sky(scene) {
  const M = BABYLON.MeshBuilder, root = modelRoot('starfield', scene);
  const colors = ['#a7b2d7', '#e1e7ff', '#7889bb'].map(color => glow(scene, color));
  for (let i = 0; i < TUNING.stars; i++) {
    const star = M.CreateSphere('space-star', { diameter: 5 + seeded(i + 405) * 10, segments: 3 }, scene);
    place(star, colors[i % colors.length], root, seeded(i + 40) * 10400 - 5200, -28, seeded(i + 251) * 10400 - 5200);
    star.isPickable = false;
  }
  const light = new BABYLON.HemisphericLight('space-light', new BABYLON.Vector3(-0.35, 1, 0.25), scene);
  light.intensity = 1.15;
  return root;
}

function rocks(scene, root) {
  const paint = root.material('#a17d72');
  return Array.from({ length: TUNING.rocks }, (_, i) => {
    const x = -1700 + seeded(i + 601) * 5100, z = -1550 + seeded(i + 700) * 4700;
    const rock = place(BABYLON.MeshBuilder.CreatePolyhedron('drifting-rock', { type: 0, size: 18 + seeded(i + 750) * 25 }, scene),
      paint, root, x, -12, z);
    rock.isPickable = false;
    rock.scaling.set(1, 0.7, 0.75 + seeded(i + 805) * 0.4);
    return rock;
  });
}

function pinPositions(pads, extent) {
  if (pads.length < 2) return pads.map(() => [0, 0]);
  const center = axis => pads.reduce((sum, pad) => sum + pad[axis], 0) / pads.length;
  const x = center('x'), z = center('z');
  const scale = extent / Math.max(1, ...pads.map(pad => Math.hypot(pad.x - x, pad.z - z)));
  return pads.map(pad => [(pad.x - x) * scale, (pad.z - z) * scale]);
}

function landmark(scene, ui, destination) {
  const station = destination.id === 'station', M = BABYLON.MeshBuilder;
  const root = modelRoot(destination.id, scene);
  Object.assign(root, { kind: 'space-destination', destination });
  root.position.set(destination.x, 0, destination.z);
  const radius = station ? TUNING.stationRadius : TUNING.planetRadius;
  const shape = station ? M.CreateCylinder('space-station', { diameter: radius * 2, height: 42, tessellation: 12 }, scene)
    : M.CreateSphere('chicken-planet', { diameter: radius * 2, segments: 18 }, scene);
  place(shape, root.material(station ? '#536289' : '#72a951'), root);
  const ring = place(M.CreateTorus('destination-ring', { diameter: radius * 2 + 32, thickness: 6, tessellation: 48 }, scene),
    glow(scene, destination.color), root, 0, 10, 0);
  ring.isPickable = false;
  const label = setText(el('span', { class: 'space-landmark-label' }), destination.name);
  ui.append(label);
  const offsets = pinPositions(destination.docks, radius * 0.64);
  const pins = destination.docks.map((dock, i) => {
    const [x, z] = offsets[i], pin = modelRoot('dock-pin', scene);
    Object.assign(pin, { kind: 'space-dock', destination, dock, parent: root });
    pin.position.set(x, station ? 50 : 225, z);
    const lamp = M.CreateSphere('waypoint-light', { diameter: 45, segments: 8 }, scene);
    const outer = M.CreateTorus('waypoint-ring', { diameter: 70, thickness: 9, tessellation: 20 }, scene);
    const gap = Math.min(192, ...offsets.filter((_, j) => j !== i).map(([px, pz]) => Math.hypot(x - px, z - pz)));
    const reach = place(M.CreateGround('waypoint-touch-area', { width: gap * 0.76, height: gap * 0.76 }, scene), null, pin, 0, -2, 0);
    reach.visibility = 0;
    place(lamp, glow(scene, '#ffd66e'), pin);
    place(outer, glow(scene, '#fff2bf'), pin);
    return { pin, lamp, outer };
  });
  return { root, label, radius, pins, ring };
}

function positionLabels(scene, camera, landmarks, W, H) {
  const engine = scene.getEngine?.();
  if (!engine || !BABYLON.Vector3.Project) return;
  const viewport = camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
  for (const { root, label, radius } of landmarks) {
    const at = new BABYLON.Vector3(root.position.x, 0, root.position.z - radius - 58);
    const p = BABYLON.Vector3.Project(at, BABYLON.Matrix.Identity(), scene.getTransformMatrix(), viewport);
    label.style.left = `${p.x * W / viewport.width}px`;
    label.style.top = `${p.y * H / viewport.height}px`;
  }
}

function play({ scene, ui, W, H, canvas, cleanup, game, args }) {
  const destinations = game.travel.destinations();
  const origin = destinations.find(destination => destination.id === args?.origin) ?? destinations[0];
  const other = destinations.find(destination => destination !== origin);
  const markers = destinations.map(destination => landmark(scene, ui, destination));
  const root = sky(scene), debris = rocks(scene, root);
  const ground = BABYLON.MeshBuilder.CreateGround('space-steering-plane', { width: 16000, height: 16000 }, scene);
  ground.visibility = 0;
  const parts = game.save.shipParts ?? [];
  const ship = usable(parts) ? buildShip(scene, parts, { cell: 64 }) : buildBlueShip(scene, { cell: 64 });
  ship.position.y = 14;
  ship.jets?.set(true);
  ship.pilot?.setEnabled(true);
  const planet = destinations.find(destination => destination.id === 'farm');
  const flight = createSpaceFlight({ ship, origin, towards: other, planet, heading: args?.heading, land: game.travel.land });
  const target = BABYLON.Vector3.Zero();
  const camera = new BABYLON.ArcRotateCamera('space-overhead', -Math.PI / 2, 0.001, 4300, target, scene);
  camera.mode = BABYLON.Camera?.ORTHOGRAPHIC_CAMERA ?? 1;
  camera.maxZ = 12000;
  const ext = TUNING.view, wide = ext * W / H;
  Object.assign(camera, { orthoLeft: -wide, orthoRight: wide, orthoTop: ext, orthoBottom: -ext });
  const panel = destinationPanel(ui, flight.approach);
  const highlight = (destination, dock) => {
    for (const { root, ring, pins } of markers) {
      ring.scaling.setAll(root.destination === destination ? 1.12 : 1);
      for (const { pin, lamp, outer } of pins) {
        const selected = pin.dock === dock;
        lamp.scaling.setAll(selected ? 1.38 : 1);
        outer.scaling.setAll(selected ? 1.38 : 1);
      }
    }
  };
  const choose = ({ node }) => { if (!flight.approaching) highlight(node.destination, panel.select(node.destination, node.dock)); };
  const actions = createActions(scenePicker(scene));
  const signals = {
    'space-destination': (node, level) => lightModel(scene, node, level),
    'space-dock': (node, level) => { node.scaling.y = 1 + 0.25 * level; },
  };
  const touch = addTouch(actions, signals);
  actions.on('space-destination', { tap: choose });
  actions.on('space-dock', { tap: choose });
  const steer = ({ point }) => { if (!flight.approaching) { panel.hide(); highlight(null, null); flight.steer(point); } };
  actions.on('ground', { tap: steer });
  actions.on('ship', { tap: () => undefined, doubleTap: () => flight.boost() }); // (a tap on it does nothing; a double tap boosts, S362)
  addSteeringGestures(actions, steer);
  // The bottom-left thumbstick (S382) flies the ship the same way: a push steers it at a pace up to top speed, full reach boosts.
  const stick = createStick({ node: ship, ahead: 1200, goTo: point => steer({ point }), stop: flight.stop, pace: flight.throttle,
    jetpack: on => on && flight.boost() }, { view: () => cameraAxes(camera), onFoot: () => !flight.approaching });
  let showStick = null;
  if (canvas?.getBoundingClientRect && ui) {
    showStick = attachStick(canvas, ui, stick, STICK, { area: () => areaOf(game.save, 'left'), rest: () => opacityOf(game.save, 'left'), look: 'walk' });
    cleanup(showStick); // (the player's areas, S386)
    cleanup(attachKeys(globalThis.window, stick));
  }
  if (canvas?.getBoundingClientRect) cleanup(attachGestures(canvas, gesture => actions.handle(gesture), { area: () => areaOf(game.save, 'zoom') }));
  const update = dtMs => {
    touch.update(dtMs);
    stick.update();
    showStick?.refresh();
    for (const [i, rock] of debris.entries()) {
      rock.position.x += dtMs * (i % 2 ? 0.012 : -0.008);
      rock.rotation.y += dtMs * 0.0005;
    }
    ship.hinges.forEach(hinge => hinge.update(dtMs));
    const midX = (origin.x + other.x) * 0.5, midZ = (origin.z + other.z) * 0.5;
    camera.target.set(midX * 0.54 + ship.position.x * 0.46, 0, midZ * 0.54 + ship.position.z * 0.46);
    positionLabels(scene, camera, markers, W, H);
    flight.update(dtMs);
  };
  update(0);
  return { update, actions, flight, ship, signals };
}

export default {
  make() {
    let space = null;
    return {
      enter(world) { space = play(world); },
      update(dtMs) { space?.update(dtMs); },
      exit() { space = null; },
      get parts() { return space; },
    };
  },
};
