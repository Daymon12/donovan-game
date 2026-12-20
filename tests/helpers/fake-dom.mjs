// A stand-in for the browser page in node tests: elements with children, styles, classes, attributes and events, a
// document with the rebuild's stage, canvas and ui layer, a window with a size, and the page's storage (empty).
// install({ width, height }) puts them on globalThis and returns { win, doc } plus fire(target, type, fields) to send events.
import { fakeStorage } from './fake-storage.mjs';

class FakeElement {
  constructor(tag) {
    Object.assign(this, { tagName: tag.toUpperCase(), children: [], parent: null, style: {}, className: '', attrs: {}, listeners: {} });
    this.textContent = '';
  }
  append(...kids) {
    for (const k of kids) {
      if (k.parent) k.remove();
      k.parent = this;
      this.children.push(k);
    }
  }
  remove() {
    if (!this.parent) return;
    this.parent.children = this.parent.children.filter(c => c !== this);
    this.parent = null;
  }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return this.attrs[name] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  closest() { return null; }
}

const target = () => ({
  listeners: {},
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
});

// Sends an event to every listener of a fake element, document or window.
export function fire(on, type, fields = {}) {
  const event = { type, target: on, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...fields };
  for (const fn of on.listeners[type] || []) fn(event);
  return event;
}

export function install({ width = 1194, height = 834, ratio = 2 } = {}) {
  const byId = {};
  const doc = Object.assign(target(), {
    body: new FakeElement('body'),
    createElement: tag => new FakeElement(tag),
    createElementNS: (ns, tag) => new FakeElement(tag),
    getElementById: id => byId[id] || null,
  });
  for (const [id, tag] of [['stage', 'div'], ['view', 'canvas'], ['ui', 'div']]) {
    byId[id] = new FakeElement(tag);
    doc.body.append(byId[id]);
  }
  const win = Object.assign(target(), { innerWidth: width, innerHeight: height, devicePixelRatio: ratio });
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.localStorage = fakeStorage();
  return { win, doc };
}
