// The engine: the one owner of the Babylon engine and the render loop. Each frame it asks for the scene to draw
// (the place manager hands over the current place's scene) and passes the frame time, capped so a slow frame
// never makes things jump.

const MAX_FRAME_MS = 50;

// {engine, start(frame), stop(), frameMs()}; frame(dtMs) returns the scene to render, or nothing.
export function createEngine(stage) {
  const engine = new BABYLON.Engine(stage.canvas, true, { stencil: true, antialias: true }, true);
  engine.setHardwareScalingLevel(1 / stage.pixelRatio());
  let running = false;
  const frameMs = () => Math.min(engine.getDeltaTime(), MAX_FRAME_MS);
  return {
    engine,
    frameMs,
    start(frame) {
      if (running) return;
      running = true;
      engine.runRenderLoop(() => {
        const scene = frame(frameMs());
        if (scene && !scene.isDisposed) scene.render();
      });
    },
    stop() {
      running = false;
      engine.stopRenderLoop();
    },
    resize: () => engine.resize(),
  };
}
