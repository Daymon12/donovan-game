// The two big screens, each a plain sheet with pictures on it, and words only in the catalog: the boards as they look from above (overhead.js).
// The top one picks which of the six boards is in each of the four
// spots, closes and opens each, keeps setups (sets.js) and shows the catalog (shelf.js). The bottom one shows the garage's vehicles: a tap
// puts one in the small ship, or takes it out again; the one in it is amber.
// roof: the small ship's own screen, which shows and does what the top one does: { at (the header's), hung }.
// createScreens(scene, sheets (the header's screens), { K, root (in metres), origin, boards, sets, garage, shelf, overhead, frozen(spot), close(), roof })
// gives { nodes, changed(),
// spot(node, point) ({ u, v }, from its top left), tap(node, point, does, held), itemAt(node, point) (the catalog's thing there, or null),
// swipe(node, way) (the catalog's pages), picking (the spot he picks a board for, or null), large (the spot shown over the whole screen, or
// null), setups (are they shown), update(dtMs) }. does:
// { put(spot, number), power(spot) (false: a board is to be picked), bring(slot), keep(slot) (a setup), chosen(kind), pick(thing) }. Points are
// the scene's.
import { arrowBack, BACK, createSheet, edge, frame, house, inside, PAD, panel, slotBox, strokes } from './sheet.js';
import { TUNING } from './tuning.js';

const T = TUNING.screen, { look: LOOK } = T;
const PICTURES = { jeep: 'assets/station/garage-jeep.png', cruiser: 'assets/station/garage-cruiser.png', tractor: 'assets/station/garage-tractor.png',
  trailer: 'assets/station/garage-trailer.png', ship: 'assets/station/garage-ship.png' };
const MARK = { pen: '#b5452f', barn: '#a01f1f', school: '#3f6fd0', military: '#4f5f3a', storage: '#8a5a2c' };

// Where the garage's pictures are: two by two.
const tileAt = n => {
  const pad = 36, w = (T.wide - pad * 3) / 2, h = (T.high - pad * 3) / 2;
  return { x: pad + (n % 2) * (w + pad), y: pad + Math.floor(n / 2) * (h + pad), w, h };
};
function drawGarage(ctx, garage, pictures) {
  frame(ctx);
  garage.kinds.forEach((kind, n) => {
    const box = tileAt(n), on = garage.aboard === kind;
    panel(ctx, box, on);
    const fit = (picture, x, y, w, h) => {
      if (!picture?.ready) return;
      const k = Math.min(w / picture.image.width, h / picture.image.height), pw = picture.image.width * k, ph = picture.image.height * k;
      ctx.drawImage(picture.image, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph);
    };
    fit(pictures[kind], box.x + 24, box.y + 20, box.w - 48, box.h - 40);
    if (on) fit(pictures.ship, box.x + box.w - 190, box.y + 14, 176, 120); // (it is in the small ship)
  });
}

// The top screen. Its main view: a large square for each spot, as they lie when he stands before it (the ship's front up, its right side
// right), each with its power button in the corner and at its lower left
// one that shows it over the whole screen, and between them two small ones: the setups and
// the catalog. A tap on a large one shows all the boards, six equal squares, to pick which goes there. The setups are six slots and an arrow
// back: a tap on an empty one keeps how the four boards are now, a tap on a kept one brings that back, and a hold keeps over it.
const SLOTS = 6, BIG = (T.high - PAD * 3) / 2, SMALL = 170, SLOT = slotBox(0).w, PICK = Math.min((T.wide - PAD * 4) / 3, BIG);
const spotBox = ({ list }, n) => {
  const b = list[n], up = list.some(o => o.x0 > b.x0), right = b.side === 'left';
  return { x: right ? T.wide - PAD - BIG : PAD, y: up ? PAD : PAD * 2 + BIG, w: BIG, h: BIG };
};
const smallBox = n => ({ x: (T.wide - SMALL) / 2, y: T.high / 2 + (n ? 24 : -24 - SMALL), w: SMALL, h: SMALL });
const powerBox = ({ x, y, w }) => ({ x: x + w - 112, y: y + 12, w: 100, h: 100 });
const wholeBox = ({ x, y, h }) => ({ x: x + 12, y: y + h - 96, w: 84, h: 84 });
const LARGE = { x: (T.wide - T.high) / 2, y: 0, w: T.high, h: T.high }, LARGE_POWER = { x: T.wide - PAD - 120, y: PAD, w: 120, h: 120 };
const pickBox = n => {
  const left = (T.wide - PICK * 3 - PAD * 2) / 2;
  return { x: left + (n % 3) * (PICK + PAD), y: PAD + Math.floor(n / 3) * (PICK + PAD), w: PICK, h: PICK };
};

// A board from above in a square of the sheet: a hole, with its real picture behind it (behind: a list of them).
function drawBoard(ctx, parts, n, area) {
  const paint = parts.overhead?.paint(n);
  if (!paint) return drawThings(ctx, parts, parts.sets.things(n), area);
  ctx.clearRect(area.x, area.y, area.w, area.h);
  return parts.behind.push({ paint, box: area });
}
// One there is no picture of yet, drawn, with all that is on it (things: sets.js, measured on the first spot).
function drawThings(ctx, { boards: { list: [on], grid } }, things, area) {
  const k = area.w / (on.x1 - on.x0), to = (x, z) => ({ x: area.x + (z - on.z0) * k, y: area.y + (x - on.x0) * k });
  const fill = (b, colour) => { ctx.fillStyle = colour; ctx.fillRect(b.x, b.y, b.w, b.h); };
  const dot = ({ x, z }, size, colour) => { const p = to(x, z), r = area.w * size; fill({ x: p.x - r, y: p.y - r, w: r * 2, h: r * 2 }, colour); };
  fill(area, LOOK.tile);
  for (const [key, layer] of Object.entries(things.cuts ?? {})) {
    const colour = Object.values(T.land)[layer], b = grid.box(...key.split(',').map(Number)), p = to(b.x0, b.z0), q = to(b.x1, b.z1);
    if (colour) fill({ x: p.x, y: p.y, w: q.x - p.x + 0.5, h: q.y - p.y + 0.5 }, colour);
  }
  for (const thing of things.loose ?? []) dot(thing, 0.02, '#e0a75a');
  for (const post of things.fences ?? []) dot(post, 0.014, LOOK.ink);
  for (const store of things.storages ?? []) dot(store, 0.035, MARK.storage);
  for (const { who, roam } of things.hens ?? []) if (who) dot(roam, 0.012, LOOK.ink);
  for (const b of things.buildings ?? []) house(ctx, to(b.x, b.z), area.w * (b.kind === 'pen' ? 0.07 : 0.11), MARK[b.kind] ?? LOOK.ink);
}
// A board's own mark, so he knows it again wherever it is: its number on its colour.
function badge(ctx, { x, y }, n) {
  ctx.beginPath();
  ctx.arc(x + 42, y + 42, 28, 0, Math.PI * 2);
  ctx.fillStyle = T.boards[n];
  ctx.fill();
  Object.assign(ctx, { fillStyle: LOOK.back, font: '800 38px system-ui, sans-serif', textAlign: 'center', textBaseline: 'middle' });
  ctx.fillText(String(n + 1), x + 42, y + 45);
}
function drawPower(ctx, box, on) {
  ctx.beginPath();
  ctx.arc(box.x + box.w / 2, box.y + box.h / 2, box.w / 2 - 3, 0, Math.PI * 2);
  Object.assign(ctx, { fillStyle: on ? LOOK.bright : LOOK.back, strokeStyle: on ? LOOK.edge : LOOK.on, lineWidth: 5 });
  ctx.fill();
  ctx.stroke();
  const x = box.x + box.w / 2, y = box.y + box.h / 2 + 4, r = box.w * 0.27;
  Object.assign(ctx, { strokeStyle: on ? LOOK.ink : LOOK.on, lineWidth: 9, lineCap: 'round' });
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2 + 0.65, Math.PI * 1.5 - 0.65);
  ctx.moveTo(x, y - r - 7);
  ctx.lineTo(x, y - 4);
  ctx.stroke();
}
function drawMain(ctx, parts) {
  const { boards, sets } = parts;
  frame(ctx);
  boards.list.forEach((_, spot) => {
    const box = spotBox(boards, spot), n = sets.on(spot);
    ctx.globalAlpha = sets.off ? 0.35 : 1;
    if (n !== null) drawBoard(ctx, parts, n, box);
    edge(ctx, box, n === null ? LOOK.tile : LOOK.edge, 6);
    if (n !== null) badge(ctx, box, n);
    if (parts.frozen(spot)) drawStopped(ctx, box);
    ctx.globalAlpha = 1;
    drawPower(ctx, powerBox(box), sets.here(spot));
    if (sets.here(spot)) drawWhole(ctx, wholeBox(box));
  });
  drawSetupsSign(ctx, smallBox(0));
  drawCatalogSign(ctx, smallBox(1));
}
// Two arrows out to the corners: over the whole screen.
function drawWhole(ctx, box) {
  panel(ctx, box, false);
  const x = box.x + box.w / 2, y = box.y + box.h / 2, far = 24, tip = 15;
  strokes(ctx, [1, -1].flatMap(k => [[x + k * 7, y - k * 7, x + k * far, y - k * far], [x + k * far, y - k * far, x + k * (far - tip), y - k * far],
    [x + k * far, y - k * far, x + k * far, y - k * (far - tip)]]), LOOK.ink, 8);
}
// One board over the whole screen, an arrow back at its left and its power button at its right.
function drawLarge(ctx, parts, spot) {
  const n = parts.sets.on(spot);
  frame(ctx);
  drawBoard(ctx, parts, n, LARGE);
  badge(ctx, LARGE, n);
  if (parts.frozen(spot)) drawStopped(ctx, LARGE);
  arrowBack(ctx);
  drawPower(ctx, LARGE_POWER, true);
}
// A stopped board: under ice, with two bars.
function drawStopped(ctx, { x, y, w, h }) {
  Object.assign(ctx, { globalAlpha: 0.45, fillStyle: TUNING.pause.ice });
  ctx.fillRect(x, y, w, h);
  Object.assign(ctx, { globalAlpha: 1, fillStyle: LOOK.ink });
  for (const k of [-1, 1]) ctx.fillRect(x + w / 2 + k * 34 - 17, y + h / 2 - 60, 34, 120);
}
// A house and a plus: the catalog.
function drawCatalogSign(ctx, box) {
  panel(ctx, box, false);
  house(ctx, { x: box.x + box.w * 0.42, y: box.y + box.h * 0.47 }, box.w * 0.27, MARK.barn);
  const x = box.x + box.w * 0.76, y = box.y + box.h * 0.74;
  strokes(ctx, [[x - 20, y, x + 20, y], [x, y - 20, x, y + 20]], LOOK.on, 13);
}
// Four boards as one, and a star: his setups.
function drawSetupsSign(ctx, box) {
  panel(ctx, box, false);
  const mid = { x: box.x + box.w / 2, y: box.y + box.h / 2 }, size = box.w * 0.27;
  ctx.fillStyle = LOOK.back;
  for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(mid.x + u * size * 0.6 - size / 2, mid.y + v * size * 0.6 - size / 2, size, size);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = box.w * (i % 2 ? 0.11 : 0.25), a = (i * Math.PI) / 5 - Math.PI / 2;
    ctx[i ? 'lineTo' : 'moveTo'](mid.x + Math.cos(a) * r, mid.y + Math.sin(a) * r);
  }
  ctx.closePath();
  Object.assign(ctx, { fillStyle: LOOK.on, strokeStyle: LOOK.back, lineWidth: 6, lineJoin: 'round' });
  ctx.fill();
  ctx.stroke();
}
function drawSetups(ctx, parts) {
  const { boards, sets } = parts, small = SLOT / 2 - 18;
  frame(ctx);
  arrowBack(ctx);
  for (let slot = 0; slot < SLOTS; slot++) {
    const box = slotBox(slot), setup = sets.setup(slot), mx = box.x + SLOT / 2, my = box.y + SLOT / 2;
    const now = !!setup && setup.every((n, spot) => n === sets.on(spot));
    edge(ctx, box, now ? LOOK.on : setup ? LOOK.edge : LOOK.tile, now ? 14 : 6);
    if (!setup) strokes(ctx, [[mx - 36, my, mx + 36, my], [mx, my - 36, mx, my + 36]], LOOK.bright, 12);
    else setup.forEach((n, spot) => {
      const at = spotBox(boards, spot), to = { x: at.x > PAD ? mx + 4 : mx - 4 - small, y: at.y > PAD ? my + 4 : my - 4 - small, w: small, h: small };
      if (n === null) return edge(ctx, to, LOOK.tile, 4);
      drawBoard(ctx, parts, n, to);
      return badge(ctx, to, n);
    });
  }
}
// (at the lower right of a board that is out: the four spots, the one it is in lit)
function whereabouts(ctx, { boards }, { x, y, w, h }, spot) {
  const size = 26, left = x + w - size * 2 - 22, top = y + h - size * 2 - 22;
  ctx.fillStyle = LOOK.back;
  ctx.fillRect(left - 8, top - 8, size * 2 + 20, size * 2 + 20);
  boards.list.forEach((_, n) => {
    const b = spotBox(boards, n);
    ctx.fillStyle = n === spot ? LOOK.on : LOOK.bright;
    ctx.fillRect(left + (b.x > PAD ? size + 4 : 0), top + (b.y > PAD ? size + 4 : 0), size, size);
  });
}
function drawPick(ctx, parts, spot) {
  const { sets } = parts;
  frame(ctx);
  for (let n = 0; n < sets.count; n++) {
    const box = pickBox(n), at = sets.spots.indexOf(n);
    drawBoard(ctx, parts, n, box);
    edge(ctx, box, at === spot ? LOOK.on : LOOK.edge, at === spot ? 14 : 6);
    badge(ctx, box, n);
    if (at >= 0) whereabouts(ctx, parts, box, at);
  }
}

// The pictures, when there are pictures to be had (not in a test).
function loadPictures(ready) {
  if (!globalThis.Image) return {};
  return Object.fromEntries(Object.entries(PICTURES).map(([kind, url]) => {
    const picture = { image: new globalThis.Image(), ready: false };
    picture.image.onload = () => { picture.ready = true; ready(); };
    picture.image.src = url;
    return [kind, picture];
  }));
}

export function createScreens(scene, sheets, given) {
  const parts = { ...given, behind: [] }, { boards, garage, sets, shelf, overhead } = parts;
  const made = Object.fromEntries(Object.entries(sheets).map(([name, at]) => [name, createSheet(scene, name, at, parts)]));
  if (parts.roof) made.ship = createSheet(scene, 'ship', parts.roof.at, parts, made.boards, parts.roof.hung); // (the small ship's: the same)
  let stale = true, since = Infinity, picking = null, setups = false, large = null;
  const pictures = loadPictures(() => { stale = true; }), all = n => Array.from({ length: n }, (_, i) => i);
  const onSetups = (x, y, { bring, keep }, held) => {
    const slot = all(SLOTS).find(i => inside(slotBox(i), x, y));
    if (slot === undefined) setups = held; // (the arrow, or beside them: back)
    else if (held || !sets.setup(slot)) keep(slot);
    else setups = !bring(slot);
    return true;
  };
  const onBoards = (x, y, does, held) => {
    const { put, power } = does;
    if (setups) return onSetups(x, y, does, held);
    if (held) return false;
    if (shelf.open) return shelf.tap(x, y, does);
    if (large !== null) {
      const off = inside(LARGE_POWER, x, y);
      if (off) power(large);
      if (off || inside(BACK, x, y)) large = null;
      return off || large === null;
    }
    if (picking === null && inside(smallBox(0), x, y)) return (setups = true);
    if (picking === null && inside(smallBox(1), x, y)) return shelf.show();
    if (picking !== null) { // (the one that is there already, or beside them all: back as it was)
      const n = all(sets.count).find(i => inside(pickBox(i), x, y)), spot = picking;
      picking = null;
      if (n !== undefined) put(spot, n);
      return true;
    }
    const spot = boards.list.findIndex((_, n) => inside(spotBox(boards, n), x, y));
    if (spot < 0) return false;
    if (sets.here(spot) && inside(wholeBox(spotBox(boards, spot)), x, y)) large = spot;
    else if (!inside(powerBox(spotBox(boards, spot)), x, y) || !power(spot)) picking = spot;
    return true;
  };
  const onGarage = (x, y, { chosen }, held) => {
    if (held) return false;
    const n = garage.kinds.findIndex((_, i) => inside(tileAt(i), x, y));
    if (n < 0) return false;
    chosen(garage.kinds[n]);
    return true;
  };
  const sheetSpot = (node, point) => { const { u, v } = made[node.sheet].spot(point); return [u * T.wide, v * T.high]; };
  const redraw = done => { if (done) [stale, since] = [true, Infinity]; return done; };
  shelf.onPicture(() => { stale = true; });
  return {
    nodes: Object.fromEntries(Object.entries(made).map(([name, { mesh }]) => [name, mesh])),
    get picking() { return picking; },
    get large() { return large; },
    get setups() { return setups; },
    changed() { stale = true; },
    spot: (node, point) => made[node.sheet].spot(point),
    tap(node, point, does, held = false) {
      return redraw((node.sheet === 'garage' ? onGarage : onBoards)(...sheetSpot(node, point), does, held));
    },
    itemAt: (node, point) => (node.sheet === 'boards' && shelf.open ? shelf.itemAt(...sheetSpot(node, point)) : null),
    swipe: (node, way) => node.sheet !== 'garage' && redraw(shelf.swipe(way)),
    update(dtMs) {
      since += dtMs;
      if (large !== null && !sets.here(large)) [large, stale] = [null, true]; // (put away from under it)
      const eye = scene.activeCamera, seen = one => one.mesh.isEnabled() && one.faces(eye) && (eye?.isInFrustum?.(one.mesh) ?? true);
      overhead?.update(dtMs, { seen: !shelf.open && [made.boards, made.ship].some(one => one && seen(one)), close: parts.close?.() ?? false, large });
      if (!stale || since < T.everyMs) return;
      [stale, since] = [false, 0];
      parts.behind.length = 0;
      made.boards.draw(ctx => (shelf.open ? shelf.draw(ctx) : setups ? drawSetups(ctx, parts) : large !== null ? drawLarge(ctx, parts, large)
        : picking === null ? drawMain(ctx, parts) : drawPick(ctx, parts, picking)));
      for (const one of [made.boards, made.ship]) one?.show(parts.behind);
      made.garage.draw(ctx => drawGarage(ctx, garage, pictures));
    },
  };
}
