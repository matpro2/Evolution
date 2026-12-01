import { fitCanvas } from './render/canvas.ts';
import { WorldView } from './render/worldView.ts';
import { CAPABILITIES } from './sim/capabilities/index.ts';
import { PACE, SIM_CONFIG } from './sim/config.ts';
import { Simulation } from './sim/simulation.ts';

/** Weight of the latest tick in the displayed moving average. */
const TICK_TIME_WEIGHT = 0.05;

const canvas = document.querySelector<HTMLCanvasElement>('#world');
const ctx = canvas?.getContext('2d');
if (!canvas || !ctx) {
  throw new Error('Canvas #world with a 2D context is required');
}

const sim = new Simulation(SIM_CONFIG, CAPABILITIES);
const view = new WorldView(ctx, sim);
const tickDuration = 1000 / PACE.ticksPerSecond;
let previous: number | null = null;
let pending = 0;
let tickTime = 0;

/** Real time only decides how many fixed ticks to run. */
function frame(now: number): void {
  pending += previous === null ? 0 : now - previous;
  previous = now;
  pending = Math.min(pending, tickDuration * PACE.maxTicksPerFrame);
  while (pending >= tickDuration) {
    pending -= tickDuration;
    const start = performance.now();
    sim.step();
    const elapsed = performance.now() - start;
    tickTime = tickTime === 0 ? elapsed : tickTime + (elapsed - tickTime) * TICK_TIME_WEIGHT;
  }
  fitCanvas(canvas!);
  view.draw({ tickTime });
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
