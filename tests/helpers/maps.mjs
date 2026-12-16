// The Blender maps (src/core/maps.js) read from disk and handed to the game, as start-up loads them on the page: tests that open
// a place made from a map import this first.
import { readFileSync } from 'node:fs';

const { setMap, MAPS } = await import('../../src/core/maps.js');
for (const [name, url] of Object.entries(MAPS)) {
  const bytes = readFileSync(new URL(`../../${url}`, import.meta.url));
  setMap(name, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
}
