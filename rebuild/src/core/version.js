// The game's version, in one place. The offline cache name follows it (tools/offline.cjs writes sw.js from it).
// Replaces the old src/version.js, and the old src/update.js too: the service worker fetches network first, so a new
// version arrives on the next launch without a check of its own.
export const VERSION = '0.1.10';
