// Wii Remotes, through the browser's WebHID (Chrome or Edge on a computer;
// not on the iPad). Pair the remote with the computer over Bluetooth first,
// then press "Wii Remote" in the game and pick it from the list.
//
// Hold the remote SIDEWAYS, like an old Nintendo controller: the D-pad on
// your left, the 1 and 2 buttons on your right. The D-pad then works like
// arrows on the screen.

const NINTENDO = 0x057e;
const FILTERS = [
  { vendorId: NINTENDO, productId: 0x0306 }, // Wii Remote
  { vendorId: NINTENDO, productId: 0x0330 }, // Wii Remote Plus ("-TR")
];
const LEDS = [0x10, 0x20, 0x40, 0x80];       // the four lights: remote 1 = light 1, ...

// The two button bytes at the start of every report the remote sends.
const BUTTONS = {
  left: [0, 0x01], right: [0, 0x02], down: [0, 0x04], up: [0, 0x08], plus: [0, 0x10],
  two: [1, 0x01], one: [1, 0x02], b: [1, 0x04], a: [1, 0x08], minus: [1, 0x10], home: [1, 0x80],
};

export const supported = typeof navigator !== 'undefined' && 'hid' in navigator;

const remotes = [];          // connected remotes, in the order they joined
const listeners = new Set(); // told whenever a remote connects or goes away

export function list() {
  return remotes;
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function changed() {
  for (const fn of listeners) fn(remotes);
}

// Ask the browser for a remote. Must be called from a tap or click.
// Returns how many remotes were added (0 = none picked, or the browser
// couldn't show the list - e.g. a built-in app browser instead of Chrome/Edge).
export async function connect() {
  if (!supported) return 0;
  let picked = [];
  try {
    picked = await navigator.hid.requestDevice({ filters: FILTERS });
  } catch {
    return 0;
  }
  const before = remotes.length;
  for (const d of picked) await add(d);
  return remotes.length - before;
}

async function add(device) {
  if (remotes.some((r) => r.device === device)) return;
  try {
    if (!device.opened) await device.open();
  } catch {
    return;
  }
  const remote = {
    device,
    held: {},                // which buttons are down right now
    rumbling: false,
    led: 0,
  };
  device.addEventListener('inputreport', (e) => {
    // Every report from 0x20 to 0x3f starts with the two button bytes.
    if (e.reportId < 0x20 || e.reportId > 0x3f || e.data.byteLength < 2) return;
    const b0 = e.data.getUint8(0);
    const b1 = e.data.getUint8(1);
    for (const [name, [byte, bit]] of Object.entries(BUTTONS)) {
      remote.held[name] = ((byte ? b1 : b0) & bit) !== 0;
    }
    // A status report (0x20) means the remote stopped sending: ask again.
    if (e.reportId === 0x20) askForButtons(remote);
  });
  remotes.push(remote);
  lights();
  askForButtons(remote);
  rumble(remote, 250); // a little buzz: "you're connected"
  changed();
}

function send(remote, id, bytes) {
  // Byte 0 of every report also carries the rumble motor (bit 0).
  const data = new Uint8Array(bytes);
  data[0] |= remote.rumbling ? 1 : 0;
  return remote.device.sendReport(id, data).catch(() => {});
}

// Report mode 0x30: just the buttons, sent every time one changes.
function askForButtons(remote) {
  send(remote, 0x12, [0x00, 0x30]);
}

// Light up 1, 2, 3, 4 so you can see which remote is which player.
function lights() {
  remotes.forEach((r, i) => {
    r.led = LEDS[i % LEDS.length];
    send(r, 0x11, [r.led]);
  });
}

export function rumble(remote, ms) {
  if (!remote) return;
  remote.rumbling = true;
  send(remote, 0x11, [remote.led]);
  clearTimeout(remote.rumbleTimer);
  remote.rumbleTimer = setTimeout(() => {
    remote.rumbling = false;
    send(remote, 0x11, [remote.led]);
  }, ms);
}

// Which way the D-pad points on the screen, holding the remote sideways.
// Returns { x, y } (each -1, 0 or 1; y = 1 is down the screen), or null.
export function dpad(remote) {
  const h = remote.held;
  // Sideways: the remote's "up" arrow points left, its "right" arrow points up.
  const x = (h.down ? 1 : 0) - (h.up ? 1 : 0);
  const y = (h.left ? 1 : 0) - (h.right ? 1 : 0);
  return x || y ? { x, y } : null;
}

// Any button at all (to let player 2 join).
export function anyButton(remote) {
  return Object.values(remote.held).some(Boolean);
}

if (supported) {
  // Remotes the browser already has permission for come back by themselves.
  navigator.hid.getDevices().then((ds) => ds.forEach((d) => add(d)));
  navigator.hid.addEventListener('connect', (e) => add(e.device));
  navigator.hid.addEventListener('disconnect', (e) => {
    const i = remotes.findIndex((r) => r.device === e.device);
    if (i < 0) return;
    remotes.splice(i, 1);
    lights();
    changed();
  });
}
