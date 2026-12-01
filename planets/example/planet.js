// Rock Pop Planet: an example community planet. Copy this folder to start yours.
//
// Tap the rocks before they fall off the bottom. Each one you pop is a point.

export default {
  name: 'Rock Pop Planet', // shown on the map and over the planet
  icon: '💥',
  color: '#c05bd8',        // the planet's colour out in space
  look: 'craters',         // 'craters' or 'bands'

  // Runs when you land. `kit` has everything you need (see planets/README.md).
  // Things made with kit.spawn / kit.loadModel / kit.onFrame / kit.onTap are
  // tidied up for you when you leave. (Return a function to tidy anything else.)
  start(kit) {
    const { W, H, scene, BABYLON } = kit;
    scene.clearColor = BABYLON.Color4.FromHexString('#2a1838ff');

    // Score, top left.
    const best = kit.load()?.best || 0;
    let score = 0;
    const label = kit.el('div', 'title');
    Object.assign(label.style, { top: '50px', fontSize: '44px' });
    kit.ui.append(label);
    const show = () => { label.textContent = `💥 ${score}   ⭐ Best ${Math.max(best, score)}`; };
    show();

    // Falling rocks.
    const rocks = [];
    let nextRock = 0;
    kit.onFrame((now, dt) => {
      if (now > nextRock) {
        nextRock = now + 900;
        const rock = { x: 100 + Math.random() * (W - 200), y: -60, speed: 0.12 + Math.random() * 0.15 };
        rock.model = kit.spawn('rock', 90);
        rocks.push(rock);
      }
      for (const r of [...rocks]) {
        r.y += r.speed * dt;
        r.model.position.copyFrom(kit.at(r.x, r.y, 20));
        r.model.rotation.y += dt * 0.002;
        if (r.y > H + 80) remove(r);
      }
    });

    function remove(r) {
      r.model.dispose();
      rocks.splice(rocks.indexOf(r), 1);
    }

    // Tap a rock to pop it.
    kit.onTap((x, y) => {
      const hit = rocks.find((r) => Math.hypot(r.x - x, r.y - y) < 70);
      if (!hit) return;
      kit.burst(hit.x, hit.y, { count: 14, color: '#ffb0ff' });
      kit.sound.boom(0.4);
      remove(hit);
      score++;
      show();
      if (score > best) kit.save({ best: score });
    });
  },
};
