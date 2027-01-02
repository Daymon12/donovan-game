// The catalog on the top big screen: big squares for its categories, and a tap on one shows small models of all in it, six at a time; with
// more than that a swipe sideways, or a tap on the dots at the left, shows the next. The arrow goes back a step, the house to the four boards.
// Each square has its name under its picture, and over them all it says where he is: Catalog, or Catalog: Animals.
// createShelf(catalog (stock.js's CATALOG), order (the things as they are in the picture), names (of the things)) gives { open, category, page, pages,
// show() (the categories), tap(x, y, { pick(thing) }), itemAt(x, y) (the thing there, or null), swipe(way) (1 the next page, -1 the one before),
// draw(ctx), onPicture(fn) (told when the picture is there) }. x, y: on the sheet.
import { arrowBack, BACK, edge, frame, house, inside, PAD, panel, slotBox } from './sheet.js';
import { TUNING } from './tuning.js';

const T = TUNING.screen, { look: LOOK } = T, EACH = 6, PICTURE = 'assets/station/catalog.png', { cell: CELL, across: ACROSS } = TUNING.catalog;
const HOME = { ...BACK, y: BACK.y + BACK.h + PAD }, DOTS = { x: PAD, y: HOME.y + HOME.h + PAD, w: BACK.w, h: T.high - HOME.y - HOME.h - PAD * 2 };

const write = (ctx, text, x, y, size, align = 'center') => {
  Object.assign(ctx, { fillStyle: LOOK.ink, font: `700 ${size}px system-ui, sans-serif`, textAlign: align, textBaseline: 'middle' });
  ctx.fillText(text, x, y);
};

export function createShelf(catalog, order, names = {}) {
  let open = false, category = null, page = 0, told = () => {}, ready = false;
  const image = globalThis.Image ? new globalThis.Image() : null;
  if (image) Object.assign(image, { onload() { ready = true; told(); }, src: PICTURE });
  const all = () => (category === null ? catalog : catalog[category].things), pages = () => Math.max(1, Math.ceil(all().length / EACH));
  const shown = () => all().slice(page * EACH, (page + 1) * EACH);
  const go = (to, at = 0) => { [category, page] = [to, at]; return true; };
  const at = (x, y) => shown()[Array.from({ length: EACH }, (_, n) => n).find(n => inside(slotBox(n), x, y))] ?? null;
  const picture = (ctx, thing, { x, y, w, h }) => {
    const n = order.indexOf(thing);
    if (ready && n >= 0) ctx.drawImage(image, (n % ACROSS) * CELL, Math.floor(n / ACROSS) * CELL, CELL, CELL, x, y, w, h);
  };
  return {
    get open() { return open; },
    get category() { return category; },
    get page() { return page; },
    get pages() { return pages(); },
    onPicture(fn) { told = fn; },
    show() { open = true; return go(null); },
    itemAt: (x, y) => (category === null ? null : at(x, y)),
    swipe(way) {
      const to = Math.max(0, Math.min(pages() - 1, page + way));
      return to !== page && go(category, to);
    },
    tap(x, y, { pick }) {
      if (inside(HOME, x, y)) { open = false; return true; }
      if (inside(BACK, x, y)) { open = category !== null; return go(null); }
      if (inside(DOTS, x, y)) return pages() > 1 && go(category, (page + 1) % pages());
      const thing = at(x, y);
      if (!thing) return false;
      if (category === null) return go(catalog.indexOf(thing));
      pick(thing);
      return true;
    },
    draw(ctx) {
      frame(ctx);
      arrowBack(ctx);
      panel(ctx, HOME, false);
      house(ctx, { x: HOME.x + HOME.w / 2, y: HOME.y + HOME.h / 2 + 4 }, HOME.w * 0.27, LOOK.ink);
      write(ctx, category === null ? 'Catalog' : `Catalog: ${catalog[category].name}`, slotBox(0).x, slotBox(0).y / 2 + 4, 44, 'left');
      shown().forEach((thing, n) => {
        const box = slotBox(n), group = category === null;
        ctx.fillStyle = LOOK.tile;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        picture(ctx, group ? thing.things[0] : thing, { x: box.x + 32, y: box.y + 12, w: box.w - 64, h: box.h - 64 });
        write(ctx, group ? thing.name : names[thing] ?? '', box.x + box.w / 2, box.y + box.h - 32, 34);
        edge(ctx, box, LOOK.edge, group ? 10 : 5);
      });
      for (let n = 0; n < pages() && pages() > 1; n++) {
        ctx.beginPath();
        ctx.arc(DOTS.x + DOTS.w / 2, DOTS.y + 30 + n * 46, 14, 0, Math.PI * 2);
        ctx.fillStyle = n === page ? LOOK.on : LOOK.bright;
        ctx.fill();
      }
    },
  };
}
