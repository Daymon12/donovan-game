// The emblems of the tools of the device on his arm, and of the jetpack (S710): dark shapes on the round controls, drawn as paths about
// their own middle, some 60 across. toolIcon(name) gives one as a drawing to put in an svg.
import { svg } from '../../core/ui.js';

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
});

export function toolIcon(name) {
  return svg('g', { class: `icon icon-${name}` }, ...SHAPES[name].map(({ d, width }) => svg('path', width
    ? { d, class: 'icon-line', 'stroke-width': width } : { d, class: 'icon-fill' })));
}
