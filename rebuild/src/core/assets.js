// Assets: the one place game files are fetched from the server (or the offline copy): sound files as bytes for the
// sound player, songs as one blob (iPads can be fussy streaming songs through the offline cache). The shared assets
// folder of the old game is used as it is. Name every asset by its whole path, '../assets/...', written out in the
// code: that is how tools/offline.cjs finds it for the offline copy (a path built from pieces would be missed).

export const isAsset = url => url.startsWith('../assets/');

export async function loadBytes(url, fetcher = globalThis.fetch) {
  if (!isAsset(url)) throw Error(`${url} is not under ../assets/`);
  return (await fetcher(url)).arrayBuffer();
}

export async function loadBlob(url, fetcher = globalThis.fetch) {
  if (!isAsset(url)) throw Error(`${url} is not under ../assets/`);
  return (await fetcher(url)).blob();
}
