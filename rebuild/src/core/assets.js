// Assets: the one place game files are fetched from the server (or the offline copy): sound files as bytes for the
// sound player, songs as one blob (iPads can be fussy streaming songs through the offline cache). Name every bundled
// asset by its full 'assets/...' path in the code so tools/offline.cjs can include it in the offline copy.

export const isAsset = url => url.startsWith('assets/');

// Model loading uses the same asset boundary as sound and maps; kit code never fetches its own files.
export async function loadModel(url, scene) {
  if (!isAsset(url)) throw Error(`${url} is not under assets/`);
  if (!globalThis.BABYLON?.SceneLoader?.LoadAssetContainerAsync) return null;
  return BABYLON.SceneLoader.LoadAssetContainerAsync('', url, scene);
}

export async function loadBytes(url, fetcher = globalThis.fetch) {
  if (!isAsset(url)) throw Error(`${url} is not under assets/`);
  return (await fetcher(url)).arrayBuffer();
}

export async function loadBlob(url, fetcher = globalThis.fetch) {
  if (!isAsset(url)) throw Error(`${url} is not under assets/`);
  return (await fetcher(url)).blob();
}
