// The game's version, in one place. The offline cache name follows it (tools/offline.cjs writes sw.js from it).
// The service worker fetches network first, so a new
// version arrives on the next launch without a check of its own.
export const VERSION = '0.1.10';
