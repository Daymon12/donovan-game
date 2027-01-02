// The boards as they really look from straight above, for the top big screen: a camera over each spot, like a video camera pointing down, its picture
// as the ship lies when he stands before the screen (its front up). It has to cost a phone next to nothing: they are snapshots, a new one only when
// something changed. Close to the screen those with something alive on them are live, filmed in turn, one small picture at a time, and with one shown
// large only that, sharper, and only while something lives on it. The grass stands still in them all (filming: now). Out of view nothing is filmed. A
// board put away keeps the last picture of it, small, in the station's record (station.sets.pictures: { number: a picture as text }), and there it
// stands as still as it is. createOverhead(scene, { K, boards, sets, station, ready() (can they be filmed), lively(spot) (does anything on it move),
// changed() (a board has its first picture), kept() (one to save) }) gives { filming, paint(number) (what a sheet shows the board with, or null: no
// picture yet), film(spot), take(spot, number) (it is put away), put(number) (it is out again), stale() (something changed), update(dtMs, { seen (is
// the screen in view), close (is he at it), large (the one spot shown large, or null) }) }.
import { TUNING } from './tuning.js';

const V = TUNING.overhead;

// All that stands over a spot: its floor of light, land, buildings, animals, him. Not the sky round it, nor the planet.
export function over(meshes, { x0, x1, z0, z1 }, K) {
  const low = -V.under / K, high = V.high / K, most = V.most / K;
  return meshes.filter(mesh => {
    if (mesh.kind === 'big-screen' || mesh.isVisible === false || mesh.visibility === 0 || !mesh.isEnabled()) return false;
    const box = mesh.getBoundingInfo?.().boundingBox, a = box?.minimumWorld, b = box?.maximumWorld;
    return !!box && b.x > x0 && a.x < x1 && b.z > z0 && a.z < z1 && b.y > low && a.y < high && b.x - a.x < most && b.z - a.z < most;
  });
}

function createEye(scene, K) {
  const eye = new BABYLON.FreeCamera('overhead', new BABYLON.Vector3(0, V.high / K, 0), scene);
  eye.rotation.set(Math.PI / 2, -Math.PI / 2, 0); // (down, the ship's front at the top)
  Object.assign(eye, { mode: 1, minZ: 0.1 / K, maxZ: (V.high + V.under) / K }); // (1: no perspective)
  return ({ x0, x1, z0, z1 }) => {
    eye.position.set((x0 + x1) / 2, V.high / K, (z0 + z1) / 2);
    Object.assign(eye, { orthoLeft: (z0 - z1) / 2, orthoRight: (z1 - z0) / 2, orthoTop: (x1 - x0) / 2, orthoBottom: (x0 - x1) / 2 });
    return eye;
  };
}

// What shows a picture just as it is, with no light on it.
function createPaint(scene, n) {
  const paint = new BABYLON.StandardMaterial(`overhead-${n}`, scene);
  Object.assign(paint, { disableLighting: true, backFaceCulling: true });
  if (BABYLON.ImageProcessingConfiguration) paint.imageProcessingConfiguration = new BABYLON.ImageProcessingConfiguration(); // (it is filmed with the scene's)
  return paint;
}

// A film as a small picture in text. Its rows come from the bottom up.
async function asText(film) {
  const { width: size } = film.getSize(), raw = await film.readPixels();
  if (!raw || typeof document === 'undefined') return null;
  const full = document.createElement('canvas'), small = document.createElement('canvas'), ctx = full.getContext('2d');
  full.width = full.height = size;
  small.width = small.height = V.kept;
  const picture = ctx.createImageData(size, size), row = size * 4;
  for (let y = 0; y < size; y++) picture.data.set(raw.subarray((size - 1 - y) * row, (size - y) * row), y * row);
  for (let i = 3; i < picture.data.length; i += 4) picture.data[i] = 255;
  ctx.putImageData(picture, 0, 0);
  small.getContext('2d').drawImage(full, 0, 0, V.kept, V.kept);
  return small.toDataURL('image/jpeg', V.quality);
}

export function createOverhead(scene, parts) {
  const { K, boards, sets, station, ready, lively, changed, kept } = parts, able = !!BABYLON.RenderTargetTexture;
  const films = [], paints = [], aim = able && createEye(scene, K), pictures = () => (station.sets.pictures ??= {});
  let since = Infinity, turn = 0, settle = 0, filming = false; // (settle: then all are taken once more, for what came in late)
  const old = new Set(); // (boards changed since their snapshot)
  // (the large one is as many pixels as the view is high, no more: a phone with a small one has less to do)
  const sharp = () => Math.min(V.large, scene.getEngine?.()?.getRenderHeight?.() || V.large);
  const all = () => { for (const n of sets.spots) if (n !== null) old.add(n); };
  const film = (spot, pixels = V.size) => {
    const n = sets.on(spot);
    if (!able || !sets.here(spot) || !ready()) return false;
    const first = !films[n], was = films[n];
    if (was && was.getSize().width !== pixels) films[n] = null;
    if (!films[n]) {
      const made = films[n] = new BABYLON.RenderTargetTexture(`overhead-${n}`, pixels, scene, true);
      made.samples = V.samples;
      made.clearColor = BABYLON.Color4.FromHexString(`${TUNING.screen.look.back}ff`);
      paints[n] ??= createPaint(scene, n);
    }
    const now = films[n];
    now.activeCamera = aim(boards.list[spot]);
    now.renderList = over(scene.meshes, boards.list[spot], K);
    const whole = now.renderList.every(mesh => mesh.isReady?.(true) ?? true);
    filming = true;
    now.render();
    filming = false;
    if (whole) old.delete(n); else old.add(n); // (something on it is still loading: once more)
    if (paints[n].emissiveTexture !== now) {
      paints[n].emissiveTexture?.dispose();
      paints[n].emissiveTexture = now;
    }
    if (first) { settle = V.settleMs; changed(); }
    return true;
  };
  return {
    get filming() { return filming; },
    film,
    paint(n) {
      if (able && !paints[n] && pictures()[n]) {
        paints[n] = createPaint(scene, n);
        paints[n].emissiveTexture = new BABYLON.Texture(pictures()[n], scene);
      }
      return paints[n] ?? null;
    },
    take(spot, n) {
      if (!film(spot)) return;
      asText(films[n]).then(text => {
        if (!text || sets.spots.includes(n)) return; // (out again by now)
        pictures()[n] = text;
        kept();
      }).catch(() => {}); // (then it is drawn, as one never seen)
    },
    put(n) { if (station.sets.pictures) delete station.sets.pictures[n]; },
    stale() { all(); settle = V.settleMs; },
    update(dtMs, { seen, close, large }) {
      since += dtMs;
      if (settle > 0 && (settle -= dtMs) <= 0) all();
      if (!able || !seen || since < (large !== null ? V.largeMs : V.everyMs)) return;
      if (large !== null) {
        const n = sets.on(large);
        const pixels = sharp();
        if (films[n]?.getSize().width === pixels && !old.has(n) && !lively(large)) return;
        since = 0;
        return void film(large, pixels);
      }
      const out = boards.list.map((_, spot) => spot).filter(sets.here), fresh = out.find(spot => !films[sets.on(spot)]);
      const moves = close && fresh === undefined ? out.filter(lively) : [];
      const wrong = spot => old.has(sets.on(spot)) || films[sets.on(spot)].getSize().width !== V.size; // (shown large till now)
      const due = fresh ?? out.find(wrong) ?? moves[turn++ % moves.length];
      if (due === undefined) return;
      since = 0;
      film(due);
    },
  };
}
