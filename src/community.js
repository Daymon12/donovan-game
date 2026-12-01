// Community planets: planets other people make, each in its own folder
// under planets/ (see planets/README.md).
//
//   planets/list.js            - the names of the planet folders, in order
//   planets/<name>/planet.js   - the planet: its name, look, and start(kit)
//   planets/<name>/owner.txt   - the GitHub name of the person who owns it
//   planets/<name>/assets/     - its models, pictures and sounds (any planet may use them)
//
// Each one shows up out in space and on the map, in a spot picked for it
// (so nobody has to pick one, and they never land on top of each other).
// Fly over it to land, and its start(kit) runs. A planet that is broken
// (won't load, or crashes) is skipped, or shows a "broken" message with a
// way back to space: it never stops the rest of the game.
import { PLANETS, STATION } from './travel.js';
import { button, el } from './hud.js';
import * as sound from './sound.js';

const RESERVED = new Set(['zombie', 'mountain', 'chicken', 'station']);
const NAME = /^[a-z0-9][a-z0-9-]{1,29}$/;
const LOOKS = new Set(['bands', 'craters']);
const loaded = {}; // key -> the planet's module (its default export)

// Read planets/list.js and every planet in it. Call once, before space opens.
export async function loadCommunityPlanets() {
  let names = [];
  try {
    names = (await import('../planets/list.js')).default || [];
  } catch (err) {
    console.warn('Community planets: no list', err);
    return;
  }
  const results = await Promise.allSettled(names.map(async (name) => {
    if (!NAME.test(name) || RESERVED.has(name)) throw new Error(`bad planet name "${name}"`);
    const mod = (await import(`../planets/${name}/planet.js`)).default;
    if (!mod || typeof mod.start !== 'function') throw new Error(`planets/${name}/planet.js has no start()`);
    return [name, mod];
  }));
  const spots = placeAll(names.length);
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled') {
      console.warn('Community planet skipped:', r.reason);
      return;
    }
    const [key, mod] = r.value;
    loaded[key] = mod;
    PLANETS[key] = {
      name: String(mod.name || key).slice(0, 30),
      icon: String(mod.icon || '🪐').slice(0, 4),
      color: /^#[0-9a-f]{6}$/i.test(mod.color) ? mod.color : '#7f8cff',
      kind: LOOKS.has(mod.look) ? mod.look : 'bands',
      dx: spots[i].dx,
      dy: spots[i].dy,
      community: true,
      level: () => 1,
      levelName: () => '',
    };
  });
}

// Spots for the community planets: rings round the middle of space, clear
// of the game planets, the station, and each other. Always the same spot for
// the same place in the list.
function placeAll(count) {
  const taken = [...Object.values(PLANETS), STATION].map((p) => ({ dx: p.dx, dy: p.dy }));
  const spots = [];
  for (let ring = 0; spots.length < count && ring < 20; ring++) {
    const radius = 2000 + ring * 650;
    const steps = Math.floor((2 * Math.PI * radius) / 800);
    for (let s = 0; s < steps && spots.length < count; s++) {
      const a = (s / steps) * Math.PI * 2 + ring * 0.4 + 0.3;
      const spot = { dx: Math.round(Math.cos(a) * radius), dy: Math.round(Math.sin(a) * radius * 0.75) };
      if (taken.every((t) => Math.hypot(t.dx - spot.dx, t.dy - spot.dy) > 700)) {
        taken.push(spot);
        spots.push(spot);
      }
    }
  }
  return spots;
}

export function isCommunityPlanet(key) {
  return !!loaded[key];
}

// Landed on a community planet: run its start(kit). onExit() goes back to space.
export function communityScreen(world, ui, key, onExit) {
  const planet = loaded[key];
  const { scene } = world;
  const root = new BABYLON.TransformNode(`planet-${key}`, scene);
  const clearColor = scene.clearColor.clone();
  // A fresh, flat view of the board, the same for every planet.
  world.setTilt(0);
  world.setZoom(1);
  world.originX = 0;
  world.cameraX = 0;
  world.cameraY = 0;
  world.placeCamera();
  const stops = [];
  const models = {};
  let left = false;

  const leave = () => {
    if (left) return;
    left = true;
    onExit();
  };

  // Everything a planet gets to use. (See planets/README.md.)
  const kit = {
    world, scene, ui, root, BABYLON,
    W: world.W, H: world.H,
    // Board spot -> 3D position (x right, y down, h up).
    at: (x, y, h = 0) => world.at(x, y, h),
    // A file in this planet's assets folder, or another planet's.
    here: (file) => `planets/${key}/assets/${file}`,
    assetUrl: (otherPlanet, file) => `planets/${otherPlanet}/assets/${file}`,
    // One of the game's own models: 'ship', 'rock', 'piece', 'zombieA',
    // 'zombieC', 'boss', 'pine', 'pineCrooked'. size = pixels across.
    spawn(name, size, options) {
      const m = world.spawn(name, size, options);
      m.parent = root;
      return m;
    },
    // A .glb model from any assets folder, `size` pixels across.
    async loadModel(url, size = 100) {
      if (!models[url]) models[url] = BABYLON.LoadAssetContainerAsync
        ? BABYLON.LoadAssetContainerAsync(url, scene)
        : BABYLON.SceneLoader.LoadAssetContainerAsync('', url, scene);
      const container = await models[url];
      if (left) return null;
      const copy = container.instantiateModelsToScene((n) => n, true, { doNotInstantiate: true });
      const pivot = new BABYLON.TransformNode(url, scene);
      pivot.parent = root;
      const top = copy.rootNodes[0];
      top.parent = pivot;
      const { min, max } = top.getHierarchyBoundingVectors(true);
      const across = Math.max(max.x - min.x, max.z - min.z) || 1;
      top.position.subtractInPlace(min.add(max).scale(0.5));
      pivot.scaling.setAll(size / across);
      pivot.anims = {};
      for (const g of copy.animationGroups) pivot.anims[g.name.replace(/^Clone of /, '')] = g;
      return pivot;
    },
    // fn(now, dtMs) every frame, until you leave the planet.
    onFrame(fn) {
      const stop = world.onFrame((now, dt) => {
        try { fn(now, dt); } catch (err) { broken(err); }
      });
      stops.push(stop);
      return stop;
    },
    // fn(x, y) when the screen is tapped (board pixels), until you leave.
    onTap(fn) {
      const stage = document.getElementById('stage');
      const down = (e) => {
        const box = stage.getBoundingClientRect();
        const x = (e.clientX - box.left) * (world.W / box.width);
        const y = (e.clientY - box.top) * (world.H / box.height);
        try { fn(x, y); } catch (err) { broken(err); }
      };
      stage.addEventListener('pointerdown', down);
      const stop = () => stage.removeEventListener('pointerdown', down);
      stops.push(stop);
      return stop;
    },
    button: (x, y, label, onPress, options) => button(ui, x, y, label, onPress, options),
    el,
    sound,
    burst: (x, y, options) => world.burst(x, y, options || {}),
    shake: (ms, amount) => world.shake(ms, amount),
    // This planet's own save (kept on the device).
    save(data) {
      try { localStorage.setItem(`donovan-planet-${key}`, JSON.stringify(data)); } catch { /* fine */ }
    },
    load() {
      try { return JSON.parse(localStorage.getItem(`donovan-planet-${key}`)); } catch { return null; }
    },
    backToSpace: leave,
  };

  // The way home is always there, whatever the planet does.
  const back = button(ui, world.W - 130, 50, '🚀 Space', leave, { width: 200, height: 64, fontSize: 26 });
  back.style.zIndex = '50';

  function broken(err) {
    console.error(`Planet ${key} broke:`, err);
    stops.forEach((s) => s());
    stops.length = 0;
    const msg = el('div', 'title');
    msg.textContent = `🛠️ ${PLANETS[key].name} is being fixed!`;
    Object.assign(msg.style, { top: `${world.H * 0.4}px`, fontSize: '52px' });
    ui.append(msg);
  }

  let cleanup = null;
  try {
    const result = planet.start(kit);
    if (result && typeof result.then === 'function') {
      result.then((c) => { if (typeof c === 'function') { if (left) c(); else cleanup = c; } }).catch(broken);
    } else if (typeof result === 'function') {
      cleanup = result;
    }
  } catch (err) {
    broken(err);
  }

  return () => {
    left = true;
    stops.forEach((s) => s());
    try { cleanup?.(); } catch (err) { console.error(err); }
    root.dispose(false, true);
    scene.clearColor = clearColor;
  };
}
