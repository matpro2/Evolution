import { fitCanvas } from './render/canvas.ts';
import { WorldView } from './render/worldView.ts';
import { CAPABILITIES } from './sim/capabilities/index.ts';
import { PACE, SIM_CONFIG } from './sim/config.ts';
import { Simulation } from './sim/simulation.ts';
import { Clock } from './ui/clock.ts';
import { createControlBar } from './ui/controlBar.ts';
import { CORE_KEYS, runCoreKey, type CoreActions } from './ui/keyboard.ts';
import { Navigation, sizeOf } from './ui/navigation.ts';
import { TOOLS } from './ui/tools/index.ts';
import { createToolMenu } from './ui/tools/menu.ts';
import { ToolRegistry } from './ui/tools/registry.ts';

/** Weight of the latest tick in the displayed moving average. */
const TICK_TIME_WEIGHT = 0.05;
/** ms of simulation per frame. Keeps the view near 30 frames per second under load. */
const FRAME_BUDGET = 20;

function start(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
  const sim = new Simulation(SIM_CONFIG, CAPABILITIES);
  const view = new WorldView(ctx, sim);
  const clock = new Clock({ ...PACE, frameBudget: FRAME_BUDGET });
  const navigation = new Navigation(canvas, sim.world);

  let tickTime = 0;
  const step = (): void => {
    const before = performance.now();
    sim.step();
    const elapsed = performance.now() - before;
    tickTime = tickTime === 0 ? elapsed : tickTime + (elapsed - tickTime) * TICK_TIME_WEIGHT;
  };

  const actions: CoreActions = {
    togglePause: () => clock.togglePause(),
    stepOnce: () => clock.stepOnce(step),
    setSpeed: (speed) => clock.setSpeed(speed),
    shiftSpeed: (direction) => clock.shiftSpeed(direction),
    recenter: () => navigation.recenter(),
  };
  const refreshBar = createControlBar(document.body, actions);

  const tools = new ToolRegistry(CORE_KEYS);
  for (const tool of TOOLS) tools.register(tool);
  createToolMenu(document.body, tools);

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    // A control reached with the keyboard keeps its own use of Space.
    if (event.key === ' ' && event.target !== document.body && event.target !== canvas) return;
    if (runCoreKey(event, actions) || (!event.repeat && tools.runKey(event.key))) event.preventDefault();
  });

  let previous: number | null = null;
  const frame = (now: number): void => {
    clock.advance(previous === null ? 0 : now - previous, step, () => performance.now());
    previous = now;

    fitCanvas(canvas);
    const size = sizeOf(canvas);
    const ratio = window.devicePixelRatio;
    navigation.resize(size);
    view.draw(navigation.camera, size, ratio);
    tools.runFrame({ ctx, sim, camera: navigation.camera, view: size }, ratio);
    refreshBar({
      paused: clock.paused,
      speed: clock.speed,
      actualSpeed: clock.actualSpeed,
      tick: sim.tick,
      population: sim.entities.length,
      tickTime,
    });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

const canvas = document.querySelector<HTMLCanvasElement>('#world');
const ctx = canvas?.getContext('2d');
if (!canvas || !ctx) {
  throw new Error('Canvas #world with a 2D context is required');
}
start(canvas, ctx);
