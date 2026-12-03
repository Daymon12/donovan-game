// Tests flying the ship round the station (src/modes/station/flight.js, S172) with the station test world: aboard, a finger flies
// the ship up and out over the walls, its scaffold stays at the dock, a tap on the ship in mid-flight does not climb out, and
// flying back to its docking spot lines it up, lands it on its spot and runs the landing (the bay opens, the cargo comes out).
import { run, assert, TUNING, enter } from './helpers/station-world.mjs';

run({
  'aboard, a finger flies the ship up and out over the walls; flown back to its dock it lines up, lands and unloads (S172)': () => {
    const { s, scene, place, tap } = enter();
    const step = n => { for (let i = 0; i < n; i++) place.update(16); };
    const dock = s.layout.get('ship'), space = scene.meshes.find(m => m.name === 'space');
    const press = (type, at) => {
      scene.pickResult = { hit: true, pickedMesh: space, pickedPoint: { x: at.x, y: 0, z: at.z } };
      place.parts.actions.handle({ type, x: 5, y: 5 });
    };
    assert.ok(space, 'past the room there is space to point at');
    tap(s.ship, s.layout.local('ship', [0, 40]));
    for (let i = 0; i < 4000 && !s.aboard; i++) place.update(16);
    assert.equal(s.aboard, true, 'he is aboard and it has lifted off');
    assert.equal(s.flight.state, 'docked');
    press('hold', { x: dock.x - 1200, z: dock.z + 1400 }); // (far out past the back wall)
    step(30);
    assert.equal(s.flight.state, 'flying', 'a held finger flies it');
    step(300);
    assert.ok(Math.hypot(s.ship.position.x - dock.x, s.ship.position.z - dock.z) > 600, 'it flew out, away from its dock');
    assert.ok(s.ship.position.y > TUNING.room.tall, 'up over the walls');
    assert.equal(s.scaffold.root.parent, null, 'its scaffold stays standing at the dock');
    place.parts.actions.handle({ type: 'holdEnd', x: 5, y: 5 });
    tap(s.ship);
    assert.equal(s.aboard, true, 'a tap on the ship in mid-flight does not climb out');
    press('tap', dock);
    for (let i = 0; i < 3000 && s.flight.state !== 'docked'; i++) place.update(16);
    assert.equal(s.flight.state, 'docked', 'flown back to its spot, it docked');
    assert.ok(Math.hypot(s.ship.position.x - dock.x, s.ship.position.z - dock.z) < 1, 'right on its spot');
    assert.ok(Math.abs(s.ship.rotation.y - dock.turn) < 1e-6, 'lined up the way it was parked');
    assert.ok(Math.abs(s.ship.position.y - TUNING.ship.y) < 1, 'landed');
    assert.equal(s.scaffold.root.parent, s.ship, 'the scaffold is back round it');
    assert.equal(s.aboard, false, 'and he is out of his seat');
    step(60);
    assert.equal(s.ship.bay.open, true, 'the landing opens the bay to unload');
  },
});
