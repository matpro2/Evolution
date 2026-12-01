import { CAPABILITIES } from '../sim/capabilities/index.ts';
import { SIM_CONFIG } from '../sim/config.ts';
import { Simulation } from '../sim/simulation.ts';

const WARMUP_TICKS = 50;
const MEASURED_TICKS = 200;

/** Light multiplier that keeps each population near its target while measuring. */
const CASES = [
  { population: 1000, light: 1 },
  { population: 5000, light: 5 },
];

for (const { population, light } of CASES) {
  const sim = new Simulation(
    {
      ...SIM_CONFIG,
      food: { ...SIM_CONFIG.food, light: SIM_CONFIG.food.light * light },
      start: { ...SIM_CONFIG.start, population },
    },
    CAPABILITIES,
  );
  for (let i = 0; i < WARMUP_TICKS; i++) sim.step();

  const times: number[] = [];
  let entities = 0;
  for (let i = 0; i < MEASURED_TICKS; i++) {
    entities += sim.entities.length;
    const start = performance.now();
    sim.step();
    times.push(performance.now() - start);
  }
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  const p95 = times.toSorted((a, b) => a - b)[Math.floor(times.length * 0.95)] ?? Number.NaN;
  console.log(
    `start ${population}: mean population ${Math.round(entities / MEASURED_TICKS)}, ` +
      `mean ${mean.toFixed(2)} ms/tick, p95 ${p95.toFixed(2)} ms/tick`,
  );
}
