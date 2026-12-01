import { describe, expect, it } from 'vitest';
import { CAPABILITIES } from './capabilities/index.ts';
import { SIM_CONFIG } from './config.ts';
import { Simulation } from './simulation.ts';

const TICKS = 5000;
const MEAN_GENERATIONS = 5;
/** Relative to the stored energy. Far above rounding, far below one meal. */
const TOLERANCE = 1e-9;

interface Run {
  readonly sim: Simulation;
  readonly populations: readonly number[];
  readonly worstImbalance: number;
}

function run(): Run {
  const sim = new Simulation(SIM_CONFIG, CAPABILITIES);
  const populations: number[] = [];
  let worstImbalance = 0;
  for (let i = 0; i < TICKS; i++) {
    sim.step();
    populations.push(sim.entities.length);
    const error = Math.abs(sim.ledger.imbalance(sim.entities)) / sim.ledger.stored(sim.entities);
    worstImbalance = Math.max(worstImbalance, error);
  }
  return { sim, populations, worstImbalance };
}

function mean(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

describe('acceptance: default parameters, fixed seed, no display', () => {
  const first = run();
  const second = run();

  it('lasts several generations', () => {
    expect(mean(first.sim.entities.map(({ generation }) => generation))).toBeGreaterThan(MEAN_GENERATIONS);
  });

  it('does not go extinct', () => {
    expect(Math.min(...first.populations)).toBeGreaterThan(100);
  });

  it('stays below what sunlight can feed', () => {
    const { food, life } = SIM_CONFIG;
    const light = first.sim.world.fertility.reduce((sum, f) => sum + f * food.light, 0);
    expect(Math.max(...first.populations)).toBeLessThan((light * food.digestion) / life.baseUpkeep);
  });

  it('does not keep growing in the second half', () => {
    const third = mean(first.populations.slice(TICKS / 2, (TICKS * 3) / 4));
    const fourth = mean(first.populations.slice((TICKS * 3) / 4));
    expect(fourth / third).toBeLessThan(1.25);
  });

  it('balances energy at every tick', () => {
    expect(first.worstImbalance).toBeLessThan(TOLERANCE);
  });

  it('ends in exactly the same state with the same seed', () => {
    expect(second.sim.entities).toStrictEqual(first.sim.entities);
    expect(second.sim.ledger.food).toStrictEqual(first.sim.ledger.food);
    expect([second.sim.ledger.sunIn, second.sim.ledger.heatOut]).toStrictEqual([
      first.sim.ledger.sunIn,
      first.sim.ledger.heatOut,
    ]);
    expect(second.populations).toStrictEqual(first.populations);
  });

  it('ends in another state with another seed', () => {
    const other = new Simulation({ ...SIM_CONFIG, seed: SIM_CONFIG.seed + 1 }, CAPABILITIES);
    expect(other.entities).not.toEqual(new Simulation(SIM_CONFIG, CAPABILITIES).entities);
  });
});
