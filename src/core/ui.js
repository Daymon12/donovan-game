// UI helpers for things drawn on top of the 3D view, built from elements (never HTML strings). There is no hint or
// message helper on purpose: the game shows no pop-up how-to text (pillar P1). Text on screen is written only here,
// and only for the owner-approved places that show text (the gate's "on-screen text" owner rule enforces it).

// el('div', { class: 'slot', style: { left: '10px' }, on: { pointerdown: fn } }, child, ...)
export function el(tag, { class: className, style = {}, on = {}, attrs = {} } = {}, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  Object.assign(node.style, style);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  for (const [type, fn] of Object.entries(on)) node.addEventListener(type, fn);
  for (const child of children) if (child) node.append(child);
  return node;
}

// svg('path', { d: 'M0 0', class: 'icon' }, child, ...): a drawing's part, its attributes as given.
export function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  for (const child of children) if (child) node.append(child);
  return node;
}

// Buttons normally show icons. Land has its approved action label. onPress runs on a tap or click.
export function button(icon, onPress, { class: className = '' } = {}) {
  const node = el('button', { class: `btn ${className}`.trim(), attrs: { type: 'button', 'aria-label': icon } });
  node.textContent = icon;
  node.addEventListener('click', e => {
    e.stopPropagation();
    onPress();
  });
  return node;
}

// Owner-approved labels and status readouts are kept with the UI helpers.
export function setText(node, value) {
  node.textContent = value;
  return node;
}
