// The zoom levels (S428, S429, src/kit/zoom-levels.js): for him on foot, in a vehicle and in the ship, a closest (standing still) and
// a farthest (at full speed) level and a zoom speed, each 0 to 10, kept in the save with the control areas, turned into camera terms.
import fixture from './helpers/fixture.cjs';
const { run, assert } = fixture;
const { ZOOM, GROUPS, zoomLevels, setZoomLevel, zoomRange } = await import('../src/kit/zoom-levels.js');

run({
  'each of foot, vehicle and ship has a closest and a farthest level, 0 to 10, starting where the view was': () => {
    assert.deepEqual(GROUPS, ['foot', 'vehicle', 'ship']);
    for (const group of GROUPS) {
      const { min, max, speed } = zoomLevels({}, group);
      assert.ok(min >= 0 && max <= 10 && min <= max, group);
      assert.deepEqual({ min, max, speed }, { min: ZOOM[group].min, max: ZOOM[group].max, speed: 5 });
    }
  },
  'a level set is kept in the save; broken or out-of-range values fall back or are held to 0 to 10': () => {
    const save = {};
    setZoomLevel(save, 'foot', 'min', 1);
    setZoomLevel(save, 'foot', 'max', 9);
    assert.deepEqual(zoomLevels(save, 'foot'), { min: 1, max: 9, speed: 5 });
    setZoomLevel(save, 'ship', 'max', 14);
    assert.equal(zoomLevels(save, 'ship').max, 10);
    save.controls.views.vehicle = { min: 'x', max: null };
    assert.deepEqual(zoomLevels(save, 'vehicle'), { min: ZOOM.vehicle.min, max: ZOOM.vehicle.max, speed: 5 });
  },
  'kept apart from the zoom strip\'s area, which is also in the controls': () => {
    const strip = { l: 0.9, t: 0.1, r: 1, b: 0.5 }, save = { controls: { zoom: strip } };
    setZoomLevel(save, 'foot', 'min', 4);
    assert.deepEqual(save.controls.zoom, strip, 'the strip is untouched');
    assert.equal(zoomLevels(save, 'foot').min, 4);
  },
  'the farthest is never closer than the closest: raising the closest past it brings it along': () => {
    const save = {};
    setZoomLevel(save, 'foot', 'max', 3);
    setZoomLevel(save, 'foot', 'min', 7);
    assert.deepEqual(zoomLevels(save, 'foot'), { min: 7, max: 7, speed: 5 });
    setZoomLevel(save, 'foot', 'max', 2);
    assert.deepEqual(zoomLevels(save, 'foot'), { min: 2, max: 2, speed: 5 }, 'lowering the farthest past it brings the closest down');
  },
  'levels become distances: 0 is the group\'s nearest, 10 its farthest, evenly between': () => {
    const save = {};
    setZoomLevel(save, 'ship', 'min', 0);
    setZoomLevel(save, 'ship', 'max', 10);
    const ship = zoomRange(save, 'ship');
    assert.deepEqual({ near: ship.near, far: ship.far }, { near: ZOOM.ship.near, far: ZOOM.ship.far });
    setZoomLevel(save, 'foot', 'min', 5);
    assert.equal(zoomRange(save, 'foot').near, (ZOOM.foot.near + ZOOM.foot.far) / 2);
  },
  'the zoom speed, 0 to 10: higher moves between closest and farthest quicker; 5 is the gentle starting pace (S429)': () => {
    const save = {}, at = speed => (setZoomLevel(save, 'foot', 'speed', speed), zoomRange(save, 'foot').ease);
    const slow = at(0), mid = at(5), fast = at(10);
    assert.ok(slow < mid && mid < fast, `${slow} < ${mid} < ${fast}`);
    assert.ok(Math.abs(mid - 0.0015) < 1e-9, 'level 5: the pace it had');
    setZoomLevel(save, 'foot', 'speed', 3);
    assert.equal(zoomLevels(save, 'foot').speed, 3);
  },
});
