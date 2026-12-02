// Start-up: builds the stage and the engine, lists the places you can be in, and opens the first one.
// Back (edge swipe, Escape) always goes to the place manager, which never freezes when there is nowhere to go.
import { createStage } from './core/stage.js';
import { createEngine } from './core/engine.js';
import { createPlaces } from './core/places.js';
import voidPlace from './shell/void.js';

export function start(win = window, doc = document) {
  const stage = createStage(win, doc);
  const engine = createEngine(stage);
  const places = createPlaces({ engine, stage });
  places.add('void', voidPlace);
  stage.onBack(() => places.back());
  win.addEventListener('resize', () => engine.resize());
  places.go('void');
  engine.start(dt => places.frame(dt));
  return { stage, engine, places };
}

if (globalThis.document?.getElementById('stage')) globalThis.rebuild = start();
