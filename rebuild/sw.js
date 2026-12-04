// The rebuild's service worker: keeps the game playable offline. Written by tools/offline.cjs from the files that
// are really there; do not edit by hand (the gate checks it). Network first, so updates arrive on the next launch,
// and the saved copy when there is no internet. The cache name follows src/core/version.js.
const CACHE = 'rebuild-0.1.10';
const FILES = [
  './',
  'index.html',
  'src/core/assets.js',
  'src/core/bundle.js',
  'src/core/chickens.js',
  'src/core/engine.js',
  'src/core/force.js',
  'src/core/ground.js',
  'src/core/groups.js',
  'src/core/home.js',
  'src/core/inventory.js',
  'src/core/legacy.js',
  'src/core/lists.js',
  'src/core/members.js',
  'src/core/places.js',
  'src/core/rules.js',
  'src/core/save.js',
  'src/core/scene.js',
  'src/core/shuttle.js',
  'src/core/sound.js',
  'src/core/stage.js',
  'src/core/storage.js',
  'src/core/tools.js',
  'src/core/tractor.js',
  'src/core/trailer.js',
  'src/core/trip.js',
  'src/core/ui.js',
  'src/core/version.js',
  'src/core/wallet.js',
  'src/kit/camera.js',
  'src/kit/collide.js',
  'src/kit/controls/actions.js',
  'src/kit/controls/choices.js',
  'src/kit/controls/force.js',
  'src/kit/controls/gestures.js',
  'src/kit/controls/touch.js',
  'src/kit/crate.js',
  'src/kit/forcebar.js',
  'src/kit/grid.js',
  'src/kit/hen.js',
  'src/kit/horde-view.js',
  'src/kit/horde.js',
  'src/kit/jeep-gun.js',
  'src/kit/jeep-seats.js',
  'src/kit/jeep.js',
  'src/kit/pad.js',
  'src/kit/paint.js',
  'src/kit/person.js',
  'src/kit/ship/bay.js',
  'src/kit/ship/hangar.js',
  'src/kit/ship/model.js',
  'src/kit/ship/part-models.js',
  'src/kit/ship/parts.js',
  'src/kit/site/backpack.js',
  'src/kit/site/cargo.js',
  'src/kit/site/chop.js',
  'src/kit/site/dock.js',
  'src/kit/site/feel.js',
  'src/kit/site/fences.js',
  'src/kit/site/flight.js',
  'src/kit/site/flock.js',
  'src/kit/site/follower.js',
  'src/kit/site/ground.js',
  'src/kit/site/hatch.js',
  'src/kit/site/inspection.js',
  'src/kit/site/jeep-flock.js',
  'src/kit/site/jeep-park.js',
  'src/kit/site/jeep.js',
  'src/kit/site/ladders.js',
  'src/kit/site/layout.js',
  'src/kit/site/lift.js',
  'src/kit/site/loading.js',
  'src/kit/site/parking-pads.js',
  'src/kit/site/pen.js',
  'src/kit/site/scaffold.js',
  'src/kit/site/ship-physics.js',
  'src/kit/site/site.js',
  'src/kit/site/snap.js',
  'src/kit/site/solids.js',
  'src/kit/site/storage.js',
  'src/kit/site/taps.js',
  'src/kit/site/targets.js',
  'src/kit/site/touch.js',
  'src/kit/site/tractor.js',
  'src/kit/site/trailer.js',
  'src/kit/site/tuning.js',
  'src/kit/site/warp.js',
  'src/kit/site/workbench.js',
  'src/kit/tools.js',
  'src/kit/walker.js',
  'src/kit/zombie.js',
  'src/main.js',
  'src/modes/farm/arrival.js',
  'src/modes/farm/index.js',
  'src/modes/farm/land.js',
  'src/modes/farm/tuning.js',
  'src/modes/farm/zombies.js',
  'src/modes/station/doors.js',
  'src/modes/station/index.js',
  'src/modes/station/launch.js',
  'src/modes/station/room.js',
  'src/modes/station/tuning.js',
  'src/shell/place-list.js',
  'src/shell/smoke.js',
  'src/style.css',
  'lib/babylon.js',
  'lib/babylonjs.loaders.min.js',
  'assets/audio/wave.m4a',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('rebuild-') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  event.respondWith(fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
    .then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    })
    .catch(() => caches.match(req, { ignoreSearch: true })));
});
