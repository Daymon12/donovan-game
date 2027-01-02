// The emblems of the tools of the device on his arm, and of the jetpack (S710): dark shapes on the round controls, drawn as paths about
// their own middle, some 60 across. toolIcon(name) gives one as a drawing to put in an svg.
import { svg, setText } from '../../core/ui.js';

const fill = d => ({ d }), line = (d, width) => ({ d, width });
const SHAPES = Object.freeze({
  scanner: [fill('M-20 -14 A26 26 0 0 0 14 20 Z'), line('M-3 3 L10 -10', 4), fill('M7.5 -12 A4.5 4.5 0 1 0 16.5 -12 A4.5 4.5 0 1 0 7.5 -12 Z'),
    line('M12 -24 A13 13 0 0 1 24 -12 M12 -32 A21 21 0 0 1 32 -12', 4)],
  blaster: [line('M17 0 A17 17 0 1 1 -17 0 A17 17 0 1 1 17 0 M0 -28 V-10 M0 28 V10 M-28 0 H-10 M28 0 H10', 5),
    fill('M3.5 0 A3.5 3.5 0 1 1 -3.5 0 A3.5 3.5 0 1 1 3.5 0 Z')],
  dig: [fill('M-13.4 -21.9 Q12.3 -24.4 24.4 7.7 L18.7 7 Q13.6 -10.9 12.4 -9.4 L-12.9 23 L-19.2 18.1 L6.1 -14.3 Q7.4 -15.9 -11.3 -16.4 Z')],
  fence: [fill('M-24 22 V-14 L-18 -22 L-12 -14 V22 Z M-6 22 V-14 L0 -22 L6 -14 V22 Z M12 22 V-14 L18 -22 L24 -14 V22 Z'),
    line('M-29 -5 H29 M-29 11 H29', 5)],
  jet: [fill('M0 -28 C13 -13 21 -3 19 10 A19 18 0 0 1 -19 10 C-19 1 -12 -3 -11 -12 C-5 -8 -1 -15 0 -28 Z')],
  undo: [line('M-16 -8 H8 A14 14 0 0 1 8 20 H-6', 5), fill('M-24 -8 L-10 -19 V3 Z')],
  backpack: [line('M-10 -16 V-22 A10 10 0 0 1 10 -22 V-16', 5),
    fill('M-18 -14 H18 A6 6 0 0 1 24 -8 V18 A6 6 0 0 1 18 24 H-18 A6 6 0 0 1 -24 18 V-8 A6 6 0 0 1 -18 -14 Z'),
    line('M-12 4 H12 M-12 12 H12', 3)],
  zoom: [line('M10 -8 A15 15 0 1 1 -20 -8 A15 15 0 1 1 10 -8 M6 3 L22 19', 5),
    line('M-5 -15 V-1 M-12 -8 H2', 3.5)],
  hammer: [fill('M-8 -15 L3 -26 L25 -4 L14 7 Z'), line('M5 -5 L-19 20', 9)],
  binoculars: [line('M-4 12 A10 10 0 1 1 -24 12 A10 10 0 1 1 -4 12 M24 12 A10 10 0 1 1 4 12 A10 10 0 1 1 24 12', 5),
    fill('M-24 8 L-17 -20 H-6 L-4 8 Z M24 8 L17 -20 H6 L4 8 Z'), line('M-5 -5 H5', 6)],
  focus: [line('M17 0 A17 17 0 1 1 -17 0 A17 17 0 1 1 17 0 M0 -28 V-20 M0 20 V28 M-28 0 H-20 M20 0 H28', 5),
    fill('M6 0 A6 6 0 1 1 -6 0 A6 6 0 1 1 6 0 Z')],
  redo: [line('M16 -8 H-8 A14 14 0 0 0 -8 20 H6', 5), fill('M24 -8 L10 -19 V3 Z')],
  tools: [fill('M-22 -22 H-4 V-4 H-22 Z M4 -22 H22 V-4 H4 Z M-22 4 H-4 V22 H-22 Z M4 4 H22 V22 H4 Z')],
  layer: [fill('M0 -22 L24 -10 L0 2 L-24 -10 Z'), line('M-22 2 L0 13 L22 2 M-22 13 L0 24 L22 13', 4.5)],
  gate: [fill('M-28 24 V-20 L-23 -26 L-18 -20 V24 Z M18 24 V-20 L23 -26 L28 -20 V24 Z'), line('M-11 -12 H11 V16 H-11 Z M-11 16 L11 -12', 4.5)],
  fenceType: [fill('M-20 20 V-10 L-14 -18 L-8 -10 V20 Z M8 20 V-10 L14 -18 L20 -10 V20 Z'),
    line('M-25 -2 H25 M-25 10 H25', 4.5), fill('M0 -24 L7 -14 H-7 Z')],
  packToggle: [line('M-10 -16 V-22 A10 10 0 0 1 10 -22 V-16', 5),
    fill('M-18 -14 H18 A6 6 0 0 1 24 -8 V18 A6 6 0 0 1 18 24 H-18 A6 6 0 0 1 -24 18 V-8 A6 6 0 0 1 -18 -14 Z'),
    line('M-12 4 H12 M-12 12 H12', 3)],
  grab: [line('M0 24 V-6 M-12 6 L0 -6 L12 6', 5),
    line('M16 -14 A16 16 0 1 1 -16 -14', 4)],
  force: [line('M-16 14 A22 22 0 0 1 16 14 M-10 6 A12 12 0 0 1 10 6', 4.5),
    fill('M6 -10 A6 6 0 1 1 -6 -10 A6 6 0 1 1 6 -10 Z')],
  inspect: [line('M-24 0 Q0 -20 24 0 Q0 20 -24 0 Z', 4.5),
    fill('M6 0 A6 6 0 1 1 -6 0 A6 6 0 1 1 6 0 Z')],
  'inspect-closed': [line('M-24 -2 Q0 16 24 -2 M-14 6 L-18 14 M0 8 V16 M14 6 L18 14', 4.5)],
  'rotate-left': [line('M16 -6 A17 17 0 1 1 2 -20', 5), fill('M-6 -22 L8 -28 L4 -12 Z')],
  'rotate-right': [line('M-16 -6 A17 17 0 1 0 -2 -20', 5), fill('M6 -22 L-8 -28 L-4 -12 Z')],
  check: [line('M-20 2 L-6 16 L22 -14', 6)],
  clear: [line('M-14 -14 L14 14 M14 -14 L-14 14', 5.5)],
  strafe: [line('M-24 0 H-10 M10 0 H24', 5), fill('M-28 0 L-16 -10 V10 Z M28 0 L16 -10 V10 Z'),
    fill('M5 0 A5 5 0 1 1 -5 0 A5 5 0 1 1 5 0 Z')],
  capsulize: [fill('M-10 -20 H10 L16 -10 V14 L10 22 H-10 L-16 14 V-10 Z'),
    line('M-14 -4 H14 M0 -4 V16', 3.5)],
  capture: [line('M18 0 A18 18 0 1 1 -18 0 A18 18 0 1 1 18 0', 4.5),
    line('M0 -28 V-11 M0 28 V11 M-28 0 H-11 M28 0 H11', 4),
    fill('M5 0 A5 5 0 1 1 -5 0 A5 5 0 1 1 5 0 Z')],
  gun1: [line('M14 0 A14 14 0 1 1 -14 0 A14 14 0 1 1 14 0', 4.5),
    fill('M4 0 A4 4 0 1 1 -4 0 A4 4 0 1 1 4 0 Z')],
  gun2: [line('M-20 12 L0 -18 L20 12', 4.5),
    fill('M-10 12 A4.5 4.5 0 1 1 -19 12 A4.5 4.5 0 1 1 -10 12 Z M19 12 A4.5 4.5 0 1 1 10 12 A4.5 4.5 0 1 1 19 12 Z')],
  gun3: [line('M-18 -14 H18 M-18 0 H18 M-18 14 H18', 5),
    fill('M22 -14 L14 -19 V-9 Z M22 0 L14 -5 V5 Z M22 14 L14 9 V19 Z')],
  'layer-green': [{ d: 'M-18 -18 H18 V18 H-18 Z', fill: '#5fb848', stroke: '#06202e', width: 4 }],
  'layer-brown': [{ d: 'M-18 -18 H18 V18 H-18 Z', fill: '#8b5a2b', stroke: '#06202e', width: 4 }],
  'layer-tan': [{ d: 'M-18 -18 H18 V18 H-18 Z', fill: '#d8b474', stroke: '#06202e', width: 4 }],
  'layer-blank': [line('M-18 -18 H18 V18 H-18 Z M-12 -12 L12 12 M12 -12 L-12 12', 4)],
  'brush-1': [fill('M-7 -7 H7 V7 H-7 Z')],
  'brush-4': [fill('M-16 -16 H-2 V-2 H-16 Z M2 -16 H16 V-2 H2 Z M-16 2 H-2 V16 H-16 Z M2 2 H16 V16 H2 Z')],
  'brush-8': [
    fill('M-21 -21 H-9 V-9 H-21 Z M-6 -21 H6 V-9 H-6 Z M9 -21 H21 V-9 H9 Z M-21 -6 H-9 V6 H-21 Z'),
    fill('M9 -6 H21 V6 H9 Z M-21 9 H-9 V21 H-21 Z M-6 9 H6 V21 H-6 Z M9 9 H21 V21 H9 Z'),
  ],
});

export function toolIcon(name) {
  const [base, count] = String(name).split(':');
  const shapes = SHAPES[base] ?? SHAPES.tools;
  const kids = shapes.map(({ d, width, fill: tint, stroke }) => svg('path', tint
    ? { d, fill: tint, stroke: stroke ?? '#06202e', 'stroke-width': width ?? 4 }
    : width ? { d, class: 'icon-line', 'stroke-width': width } : { d, class: 'icon-fill' }));
  if (count !== undefined && base === 'scanner') { // (how many are selected: a badge at its corner)
    const label = svg('text', { x: 22, y: 31, 'text-anchor': 'middle', fill: '#ffffff', 'font-size': 20, 'font-weight': 900,
      'font-family': 'system-ui, sans-serif' });
    setText(label, count);
    kids.push(svg('circle', { cx: 22, cy: 24, r: 14, fill: '#1478d4', stroke: '#e8fbff', 'stroke-width': 2.5 }), label);
  } else if (count !== undefined) {
    const wide = String(count).length > 2;
    const label = svg('text', { x: 0, y: wide ? 9 : 12, 'text-anchor': 'middle',
      fill: count === 'MAX' ? '#ff9f43' : '#e8fbff', stroke: '#06202e', 'stroke-width': wide ? 3 : 0, 'paint-order': 'stroke',
      'font-size': wide ? 15 : 22, 'font-weight': 900, 'font-family': 'system-ui, sans-serif' });
    setText(label, count);
    kids.push(label);
  }
  return svg('g', { class: `icon icon-${base}` }, ...kids);
}
