// A stand-in for the browser's storage in node tests (the save's only home, core/save.js): keys and text in a map.
export function fakeStorage(keys = {}) {
  const m = new Map(Object.entries(keys));
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), map: m };
}
