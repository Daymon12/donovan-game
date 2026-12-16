// The places' maps made in Blender (S397, S406): each one's bytes, loaded once at start-up (before the first place opens) so a
// place can read its map the moment it is entered. Name every map by its full 'assets/...' path so the offline copy has it.
import { loadBytes } from './assets.js';

// (each place's map is three files: its points, for heights and rules; its ground model, drawn exactly as made, S410; and where
// its things stand, S406)
export const MAPS = Object.freeze({ 'chicken-planet': 'assets/maps/chicken-planet.bin',
  'chicken-planet-ground': 'assets/maps/chicken-planet-ground.bin', 'chicken-planet-things': 'assets/maps/chicken-planet-things.json' });
const loaded = new Map();

// Loads every map (fetcher: the network's fetch; tests give their own). Resolves when all are in.
export async function loadMaps(fetcher = globalThis.fetch) {
  await Promise.all(Object.entries(MAPS).map(async ([name, url]) => loaded.set(name, await loadBytes(url, fetcher))));
}

// A map's bytes as given (tests read the file from disk), or as loaded.
export const setMap = (name, bytes) => loaded.set(name, bytes);
export function mapBytes(name) {
  if (!loaded.has(name)) throw Error(`map ${name} is not loaded`);
  return loaded.get(name);
}
