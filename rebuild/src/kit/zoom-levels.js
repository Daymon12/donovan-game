// The zoom levels (S428): how close the camera sits for him on foot, in a vehicle and in the ship, each as a closest level (standing
// still) and a farthest level (at full speed), 0 to 10, set behind the controls door and kept in the save beside the control areas
// (save.controls.views; controls.zoom is the zoom strip's area). Level 0 is the group's near distance, 10 its far one; the smart
// zoom (kit/camera.js) moves between them,
// as quickly as the group's zoom speed (S429), also 0 to 10: 5 is the gentle pace it starts at, each 2.5 up doubles it.

// near and far: the camera distances of levels 0 and 10; min and max: the levels a new save starts with (the view as it was).
export const ZOOM = Object.freeze({
  foot: Object.freeze({ near: 220, far: 1900, min: 2, max: 5 }),
  vehicle: Object.freeze({ near: 300, far: 2200, min: 2, max: 4 }),
  ship: Object.freeze({ near: 600, far: 4200, min: 4, max: 6 }),
});
export const GROUPS = Object.freeze(Object.keys(ZOOM));
const SPEED = Object.freeze({ start: 5, ease: 0.0015, double: 2.5 }); // (ease: kit/camera.js's share a millisecond at level 5)

const level = v => (Number.isFinite(v) ? Math.min(10, Math.max(0, Math.round(v))) : null);

// The closest and farthest levels of a group in this save, or its starting ones.
export function zoomLevels(save, group) {
  const saved = save?.controls?.views?.[group] ?? {}, min = level(saved.min) ?? ZOOM[group].min;
  return { min, max: Math.max(min, level(saved.max) ?? ZOOM[group].max), speed: level(saved.speed) ?? SPEED.start };
}

// Keeps one level (which: 'min', 'max' or 'speed'); of min and max, the other follows so the farthest is never closer than the closest.
export function setZoomLevel(save, group, which, value) {
  const now = { ...zoomLevels(save, group), [which]: level(value) ?? 0 };
  if (now.min > now.max) now[which === 'min' ? 'max' : 'min'] = now[which]; // (speed never crosses them)
  save.controls = { ...save.controls, views: { ...save.controls?.views, [group]: now } };
}

// The camera distances for a group's closest and farthest levels, and how quickly it moves between them.
export function zoomRange(save, group) {
  const { near, far } = ZOOM[group], { min, max, speed } = zoomLevels(save, group), at = l => near + (far - near) * l / 10;
  return { near: at(min), far: at(max), ease: SPEED.ease * 2 ** ((speed - SPEED.start) / SPEED.double) };
}
