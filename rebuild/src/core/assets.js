// Assets: the one place game files are fetched from the server (or the offline copy): sound files as bytes for the
// sound player, songs as one blob (iPads can be fussy streaming songs through the offline cache). Name every bundled
// asset by its full 'assets/...' path in the code so tools/offline.cjs can include it in the offline copy.

export const isAsset = url => url.startsWith('assets/');

export async function loadBytes(url, fetcher = globalThis.fetch) {
  if (!isAsset(url)) throw Error(`${url} is not under assets/`);
  return (await fetcher(url)).arrayBuffer();
}

// Is the old game beside the rebuild (S330)? Its page, one folder up, carries the old game's title. Missing (the rebuild moved on its
// own), offline, or slower than waitMs: not there, so the game starts anyway without the old game's doors.
export async function oldGameBeside(fetcher = globalThis.fetch, waitMs = 2500) {
  const look = (async () => {
    const page = await fetcher('../index.html');
    return page.ok && (await page.text()).includes("<title>Donovan's Games</title>");
  })().catch(() => false);
  return Promise.race([look, new Promise(done => setTimeout(() => done(false), waitMs))]);
}

export async function loadBlob(url, fetcher = globalThis.fetch) {
  if (!isAsset(url)) throw Error(`${url} is not under assets/`);
  return (await fetcher(url)).blob();
}
