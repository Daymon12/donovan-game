// The owner's chicken models (assets/chickens, from blender/characters), drawn by kit/baked-model.js: every chicken shares the same shapes and
// colour pictures, so thirty cost little. fetchHen(scene, model) loads one ahead.
// dressHen(scene, parent, { model, feathers }, scale) puts one under parent and gives { ready, move(how, speed, dtMs) (how: 'stand',
// 'go' or 'run', at speed metres a second for one its size; standing it looks about and pecks),
// peck() (now), march(cycles, dtMs) (in step: how many double steps by now, a whole or a half one with both feet down; null: at attention),
// look() (at attention, once), light(level) (0 to 1, touched), clip (what it does now), meshes, error, dispose() }.
import { loadTexture } from '../core/assets.js';
import { sharedModel, placeModel } from './baked-model.js';

const FILES = Object.freeze({
  hen: { file: 'assets/chickens/chicken.glb', white: null, rust: 'assets/chickens/chicken-rust.jpg', gold: 'assets/chickens/chicken-gold.jpg',
    cocoa: 'assets/chickens/chicken-cocoa.jpg' },
  farmer: { file: 'assets/chickens/chicken-farmer.glb', white: null, rust: 'assets/chickens/chicken-farmer-rust.jpg',
    gold: 'assets/chickens/chicken-farmer-gold.jpg', cocoa: 'assets/chickens/chicken-farmer-cocoa.jpg' },
  military: { file: 'assets/chickens/chicken-military.glb', white: null, rust: 'assets/chickens/chicken-military-rust.jpg',
    gold: 'assets/chickens/chicken-military-gold.jpg', cocoa: 'assets/chickens/chicken-military-cocoa.jpg' },
  chick: { file: 'assets/chickens/chick.glb', yellow: null },
});
export const MODELS = Object.freeze(Object.keys(FILES));
// How far from the view (game units) the light shape takes over from the fine one.
export const NEAR = 300;
// How fast its feet carry each model as its file has them (metres a second, tools/blender/hen-steps.py prints them). Its steps go as quick as
// it does, so its feet stay where they are set down and it never floats: between least and most times that; faster than most, it runs.
const GROWN = Object.freeze({ walk: 0.315, run: 0.896 });
export const STEPS = Object.freeze({ hen: GROWN, farmer: GROWN, military: GROWN, chick: Object.freeze({ walk: 0.197, run: 0.523 }), least: 0.5,
  most: Object.freeze({ walk: 3, run: 2.6 }) });
// Marching, a squad's leader is bigger than the rest and they all step together: how far a double step goes (metres), between its and theirs;
// and how far into the walk both feet are down, the pose most like standing.
export const STRIDE = 0.27;
const FEET_DOWN = 7.5 / 24;
const CLIPS = Object.freeze({ stand: 'Idle', walk: 'Walk', run: 'Run', peck: 'Peck', look: 'LookAround' });
// How long it stands before it pecks or looks about (ms: at least, at most more).
const REST = [1200, 4200];
const LIT = 0.35;

// The one material for these feathers: the file's own, or the same with another picture.
function paintOf(scene, { container, paints }, { model, feathers }) {
  const own = container.materials[0], picture = FILES[model][feathers];
  if (!picture) return own;
  if (!paints[feathers]) {
    const paint = own.clone(`${own.name}-${feathers}`);
    for (const key of ['albedoTexture', 'bumpTexture']) if (paint[key] !== own[key]) paint[key]?.dispose();
    paint.bumpTexture = own.bumpTexture;
    paint.albedoTexture = loadTexture(picture, scene);
    paints[feathers] = paint;
  }
  return paints[feathers];
}

// Loads a model before anything wears it, so a chick is there the moment its egg opens (true once it is in).
export const fetchHen = (scene, model) => sharedModel(scene, FILES[model].file, Object.values(CLIPS)).then(shared => !!shared, () => false);

export function dressHen(scene, parent, look, scale) {
  let made = null, clips = null, gone = false, error = null, rest = REST[0] * Math.random(), lit = 0;
  const idle = dtMs => {
    if (clips.now === CLIPS.peck || clips.now === CLIPS.look) { if (clips.done) clips.play(CLIPS.stand); return; }
    clips.play(CLIPS.stand);
    if ((rest -= dtMs) > 0) return;
    rest = REST[0] + Math.random() * REST[1];
    clips.play(clips.has(CLIPS.look) && Math.random() < 0.35 ? CLIPS.look : CLIPS.peck, { loop: false });
  };
  const light = level => {
    lit = level;
    for (const mesh of made?.meshes ?? []) Object.assign(mesh, { renderOverlay: lit > 0, overlayColor: BABYLON.Color3.White(), overlayAlpha: LIT * lit });
  };
  const ready = sharedModel(scene, FILES[look.model].file, Object.values(CLIPS)).then(shared => {
    if (!shared || gone || scene.isDisposed) return false;
    made = placeModel(scene, parent, shared, { paint: paintOf(scene, shared, look), near: NEAR, scale });
    ({ clips } = made);
    clips.play(CLIPS.stand);
    if (lit) light(lit);
    return true;
  }).catch(problem => { error = String(problem.message ?? problem); return false; });
  return {
    ready,
    light,
    get error() { return error; },
    get clip() { return clips?.now ?? null; },
    get meshes() { return made?.meshes ?? []; },
    move(how, speed, dtMs) {
      if (!clips) return;
      const own = STEPS[look.model], gait = how === 'go' && speed <= own.walk * STEPS.most.walk ? 'walk' : 'run';
      if (how === 'stand') idle(dtMs);
      else clips.play(CLIPS[gait]);
      clips.step(dtMs, how === 'stand' ? 1 : Math.max(STEPS.least, Math.min(STEPS.most[gait], speed / own[gait])));
    },
    march(cycles, dtMs) {
      if (!clips) return;
      if (cycles !== null) {
        clips.play(CLIPS.walk);
        clips.pose((cycles + FEET_DOWN) % 1);
        return;
      }
      if (clips.now !== CLIPS.look || clips.done) clips.play(CLIPS.stand, { from: 0 });
      clips.step(dtMs, 1);
    },
    look() { if (clips?.has(CLIPS.look)) clips.play(CLIPS.look, { loop: false }); },
    peck() { if (clips && clips.now !== CLIPS.peck) { clips.play(CLIPS.stand); clips.play(CLIPS.peck, { loop: false }); } },
    dispose() {
      gone = true;
      made?.holder.dispose();
      made = clips = null;
    },
  };
}
