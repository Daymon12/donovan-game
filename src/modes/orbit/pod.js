// The pod in the big ship's left lower room (S705, S706), in front of the build screen: a capsule let go over it with the Force settles
// above it, both light up as if switched on, and the board opens with all the capsule holds standing on it (garage.js shows the
// vehicles). Lifted off with the Force, all on the board goes back into it and the board shuts; he carries it off, in his backpack too.
// With no capsule on the pod there is no board. What is where is the save's (core/board.js), so it is the same after a reload.
// createPod(scene, { site, projector, grid, garage, turf, origin, at, time() }, game)
// (turf: the board's land, kit/site/turf.js; at: the pod's foot, origin: the middle of the board's back
// edge, both in the site's units) gives { node, capsule (on it, or null), take(), put(), dropAt(pt), hover(at), sized(), update(dtMs) }.
import { podInto } from '../../kit/capsule-model.js';
import { makeCargoItem } from '../../kit/crate.js';
import { can } from '../../core/groups.js';
import { looseOf } from '../../core/home.js';
import { ontoPod, openBoard, closeBoard, podOf, chickenCapsule, zombieCapsule } from '../../core/board.js';
import { makeContainer } from '../../core/inventory.js';
import { RULES } from '../../core/rules.js';
import { backpackOf, intoBackpack } from '../../core/backpack.js';
import { isCapsule } from '../../core/capsule.js';
import { capsulesOf } from '../../core/stowed.js';
import { ridden } from '../../kit/site/ridden.js';
import { TUNING } from './tuning.js';

const smooth = t => t * t * (3 - 2 * t);
const clamp = t => Math.max(0, Math.min(1, t));

// Restores the starter grass, chicken-farm and zombie capsules beside the pod if missing from the save. (Chicken planet's zombies moved into
// theirs, so none are left there.)
function ensureStarterCapsules(save, station, at, site, game) {
  let changed = false;
  if (!capsulesOf(save).some(c => c.emblem === 'globe' || c.holds?.land)) {
    const logs = [-1, 1].map(k => ({ item: 'log', count: 5, x: 420 + k * 25, z: -110 }));
    looseOf(station).push({ item: 'capsule', count: 1, single: true, emblem: 'globe', x: at.x - 160, z: at.z,
      holds: { kind: 'board', vehicles: {}, loose: logs, hens: [], land: { cuts: {} } } });
    changed = true;
  }
  if (!capsulesOf(save).some(c => c.emblem === 'chicken')) {
    const podV = podOf(station)?.holds?.vehicles ?? {}, vehicles = {};
    const away = k => !!save.ship?.[k] || Object.values(save.sites ?? {}).some(site => !!site[k]);
    const take = (k, rec) => {
      if (podV[k] || away(k)) return;
      for (const c of capsulesOf(save)) if (c !== podOf(station) && c.holds?.vehicles?.[k]) delete c.holds.vehicles[k];
      delete station[k];
      vehicles[k] = rec;
    };
    take('tractor', { at: { x: 265, z: -245, turn: Math.PI } });
    take('trailer', { ...makeContainer(RULES.trailerBoxes), hitched: false, at: { x: 265, z: -340, turn: Math.PI } });
    looseOf(station).push(chickenCapsule(save, { x: at.x - 105, z: at.z }, { vehicles }));
    changed = true;
  }
  if (!capsulesOf(save).some(c => c.emblem === 'zombie')) {
    for (const place of Object.values(save.sites ?? {})) delete place.zombies;
    looseOf(station).push(zombieCapsule({ x: at.x - 215, z: at.z }));
    changed = true;
  }
  if (changed) { site.cargo.refresh(); game.keep?.(); }
}

export function createPod(scene, { site, projector, grid, garage, turf, origin, at, time = () => Infinity, parent = null }, game) {
  const T = TUNING.pod, { save } = game, { station } = site;
  const node = podInto(scene, new BABYLON.TransformNode('capsule-pod', scene));
  node.parent = parent;
  node.position.set(at.x, at.y, at.z);
  let capsule = null, age = Infinity, light = T.idle, near = false, opened = false, podArmed = false; // (age: how long ago the capsule was let go over it)
  const draw = () => {
    capsule?.dispose();
    const held = podOf(station);
    capsule = held && Object.assign(makeCargoItem(scene, held.item, held), { kind: 'capsule', parent: node.parent });
    capsule?.position.set(at.x, at.y + T.sits, at.z);
  };
  // The kit's parts see what the save says now: which vehicles are here, what is in the trailer, which chickens walk about.
  const sync = hens => {
    site.fences.refresh();
    site.placed?.refresh?.();
    site.storages?.refresh?.();
    turf.refresh();
    site.ground = turf.ground; // (the land, while there is any: dug, fenced and stood on as a planet's)
    site.farmyard?.fields?.refresh?.();
    site.jeepKit.park.restore();
    site.trailer.refresh();
    for (const { who, x, z } of hens) site.followers.add(who, { x, z });
    for (const c of save.chickens) if (c.at === 'capsule' && site.followers.has(c.id)) site.followers.remove(c.id);
    site.jeepKit.settle();
  };
  const open = () => {
    const hens = openBoard(save, station, origin), size = podOf(station)?.size;
    if (size) grid.set(size.across, size.deep);
    garage.appear();
    sync(hens ?? []);
    draw();
  };
  const driving = () => site.jeepKit.driving || site.jeepKit.park.busy || !!ridden(site);
  const over = pt => Math.hypot(pt.x - at.x, pt.z - at.z) <= T.catches;
  const api = {
    node,
    get capsule() { return capsule; },
    // The Force lifts it off: not while he sits in a vehicle, which would go into the capsule with him in it.
    take() {
      if (!podOf(station) || save.hands || driving()) return false;
      garage.vanish();
      site.zombies?.keep();
      if (!closeBoard(save, station, origin, { vehicles: garage.standing(), inside: garage.inside })) return false;
      sync([]);
      projector.shut();
      draw();
      return true;
    },
    put() {
      if (!ontoPod(save, station)) return false;
      [age, opened] = [0, false];
      open();
      return true;
    },
    swapFromBackpack(slotIndex) {
      if (driving()) return false;
      const pack = backpackOf(save), wanted = pack[slotIndex];
      if (!wanted) return false;
      let old = null;
      if (podOf(station)) {
        if (!api.take()) return false;
        old = save.hands;
        save.hands = null;
      }
      pack[slotIndex] = old;
      save.hands = wanted;
      if (!api.put()) {
        save.hands = null;
        pack[slotIndex] = wanted;
        if (old) { save.hands = old; api.put(); }
        return false;
      }
      site.backpack?.refresh?.();
      site.cargo?.refresh?.();
      game.sound?.drum?.(true, 0.3);
      game.keep?.();
      return true;
    },
    swapFromFloor(looseIndex) {
      if (driving()) return false;
      const floor = looseOf(station), wanted = floor[looseIndex];
      if (!isCapsule(wanted)) return false;
      const { x, z, ...cap } = floor.splice(looseIndex, 1)[0];
      let old = null;
      if (podOf(station)) {
        if (!api.take()) { floor.splice(looseIndex, 0, wanted); return false; }
        old = save.hands;
        save.hands = null;
      }
      if (old) {
        const pack = backpackOf(save), free = pack.indexOf(null);
        if (free >= 0) pack[free] = old;
        else floor.push({ ...old, x: at.x - 160, z: at.z });
      }
      save.hands = cap;
      if (!api.put()) { save.hands = null; floor.push(wanted); return false; }
      site.backpack?.refresh?.();
      site.cargo?.refresh?.();
      game.sound?.drum?.(true, 0.3);
      game.keep?.();
      return true;
    },
    // Where the Force may let go of a capsule (kit/site/lift.js): over the pod it goes onto it at once, with no check mark.
    dropAt: pt => (can(save.hands?.item, 'opens') && over(pt) ? { kind: 'pod', catches: true, move: () => api.put() } : null),
    hover(pt) { near = !!pt && can(save.hands?.item, 'opens') && over(pt); },
    // The board was made bigger or smaller: the capsule remembers it.
    sized() {
      const held = podOf(station);
      if (!held) return;
      held.size = { ...grid.size };
      game.keep?.();
    },
    update(dtMs) {
      age += dtMs;
      const down = smooth(clamp(age / T.dropMs)), on = clamp((age - T.dropMs) / T.onMs);
      const want = capsule ? (down < 1 ? T.idle : 1 + T.flash * (1 - on)) : near ? T.near : T.idle;
      light = want > light && capsule ? want : light + (want - light) * Math.min(1, dtMs * T.ease);
      node.light(light);
      let rescued = false;
      for (const thing of looseOf(station)) {
        if (isCapsule(thing) && site.hasFloor && !site.hasFloor(thing)) {
          Object.assign(thing, { x: at.x - 160, z: at.z });
          rescued = true;
        }
      }
      if (rescued) { site.cargo.refresh(); game.keep?.(); }
      if (!capsule) { podArmed = false; return; }
      const p = site.player.position, byHim = !driving() && !site.aboard && site.player.isEnabled?.() !== false
        && Math.hypot(p.x - at.x, p.z - at.z) < 42;
      if (!byHim) podArmed = true;
      else if (podArmed && !save.hands && backpackOf(save).includes(null)) {
        podArmed = false;
        if (api.take()) {
          intoBackpack(save);
          site.backpack?.refresh?.();
          site.cargo.refresh();
          game.sound?.drum?.(true, 0.3);
          game.keep?.();
          return;
        }
      }
      capsule.position.y = at.y + T.sits + (1 - down) * T.lift;
      capsule.rotation.y = smooth(on) * Math.PI * 2; // (one turn as it switches on, its emblem to the front again)
      capsule.light(Math.max(T.seams, light));
      if (opened || on <= 0.5 || time() < TUNING.projector.first) return;
      opened = true;
      projector.open();
    },
  };
  // Nothing is ever stuck out in space: with no board, a thing lying out there is brought in, beside where he starts.
  if (!podOf(station)) {
    const { x, z } = site.player.position;
    for (const thing of looseOf(station)) if (garage.inside(thing.x, thing.z)) Object.assign(thing, { x: x + T.aside, z });
    site.cargo.refresh();
  }
  ensureStarterCapsules(save, station, at, site, game);
  // Clear accidental non-sparse land from the garage ('wheel') capsule so it starts blank again (sparse tiles stay saved).
  const onPod = podOf(station);
  if (onPod?.emblem === 'wheel' && ((onPod.holds?.land && !onPod.holds.land.sparse) || (station.land && !station.land.sparse))) {
    delete onPod.holds?.land;
    delete station.land;
    game.keep?.();
  }
  open();
  return api;
}
