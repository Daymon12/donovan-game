// Assets: the one place game files are fetched from the server (or the offline copy): sound files as bytes for the
// sound player, songs as one blob (iPads can be fussy streaming songs through the offline cache). Name every bundled
// asset by its full 'assets/...' path in the code so tools/offline.cjs can include it in the offline copy.

export const isAsset = url => url.startsWith('assets/');

export async function loadBytes(url, fetcher = globalThis.fetch) {
  if (!isAsset(url)) throw Error(`${url} is not under assets/`);
  return (await fetcher(url)).arrayBuffer();
}

export async function loadBlob(url, fetcher = globalThis.fetch) {
  if (!isAsset(url)) throw Error(`${url} is not under assets/`);
  return (await fetcher(url)).blob();
}
