// The rebuild's service worker: keeps the game playable offline. Written by tools/offline.cjs from the files that
// are really there; do not edit by hand (the gate checks it). Network first, so updates arrive on the next launch,
// and the saved copy when there is no internet. The cache name follows src/core/version.js.
const CACHE = 'rebuild-0.1.9';
const FILES = [
  './',
  'index.html',
  'src/core/assets.js',
  'src/core/chickens.js',
  'src/core/engine.js',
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
  'src/kit/grid.js',
  'src/kit/hen.js',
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
  'src/kit/walker.js',
  'src/main.js',
  'src/modes/farm/index.js',
  'src/modes/farm/land.js',
  'src/modes/farm/tuning.js',
  'src/modes/station/cargo.js',
  'src/modes/station/dock.js',
  'src/modes/station/doors.js',
  'src/modes/station/feel.js',
  'src/modes/station/flight.js',
  'src/modes/station/flock.js',
  'src/modes/station/follower.js',
  'src/modes/station/index.js',
  'src/modes/station/inspection.js',
  'src/modes/station/jeep-flock.js',
  'src/modes/station/jeep-park.js',
  'src/modes/station/jeep.js',
  'src/modes/station/ladders.js',
  'src/modes/station/launch.js',
  'src/modes/station/layout.js',
  'src/modes/station/lift.js',
  'src/modes/station/loading.js',
  'src/modes/station/parking-pads.js',
  'src/modes/station/pen.js',
  'src/modes/station/room.js',
  'src/modes/station/scaffold.js',
  'src/modes/station/ship-physics.js',
  'src/modes/station/snap.js',
  'src/modes/station/solids.js',
  'src/modes/station/taps.js',
  'src/modes/station/targets.js',
  'src/modes/station/touch.js',
  'src/modes/station/trailer.js',
  'src/modes/station/tuning.js',
  'src/shell/place-list.js',
  'src/shell/smoke.js',
  'src/style.css',
  '../lib/babylon.js',
  '../lib/babylonjs.loaders.min.js',
  '../assets/audio/wave.m4a',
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
