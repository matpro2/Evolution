import { describe, expect, it } from 'vitest';
import { CAPABILITIES } from './capabilities/index.ts';
import { defineCapability, type AnyCapability } from './capability.ts';
import { SIM_CONFIG, type EngineConfig } from './config.ts';
import type { Entity } from './entity.ts';
import { saturate } from './perceptions.ts';
import { Simulation } from './simulation.ts';

const SMALL: EngineConfig = {
  ...SIM_CONFIG,
  world: { ...SIM_CONFIG.world, columns: 40, rows: 30 },
  start: { population: 60, energy: 15 },
};

function run(manifest: readonly AnyCapability[], ticks: number, config = SMALL): Simulation {
  const sim = new Simulation(config, manifest);
  for (let i = 0; i < ticks; i++) sim.step();
  return sim;
}

function state(sim: Simulation): unknown {
  return { tick: sim.tick, entities: sim.entities, food: Array.from(sim.ledger.food) };
}

/** Accesses private state, so that tests can arrange situations. */
function living(sim: Simulation): Entity[] {
  return (sim as unknown as { living: Entity[] }).living;
}

function physicalState({ x, y, energy }: Entity): string {
  return [x, y, energy].map((value) => value.toFixed(9)).join();
}

const move = (id: string, dx: number, score: number, cost = 0): AnyCapability =>
  defineCapability({
    id,
    genes: { unused: { min: 0, max: 1, initial: [0, 1], mutation: 0.1 } },
    perceptions: {},
    actions: [{ id: 'go', score: () => score, cost: () => cost, effect: () => ({ type: 'move', dx, dy: 0 }) }],
    upkeep: () => 0,
  });

function shifts(manifest: readonly AnyCapability[], config = SMALL): number[] {
  const sim = new Simulation(config, manifest);
  const before = sim.entities.map(({ x }) => x);
  sim.step();
  return sim.entities.map((entity, i) => Math.round(sim.world.deltaX(before[i]!, entity.x)));
}

/** Children are numbered in processing order, so only adults can be compared. */
function adults(sim: Simulation): string[] {
  return sim.entities
    .filter(({ age }) => age > 0)
    .map((entity) => `${entity.id}:${physicalState(entity)}`)
    .toSorted();
}

describe('extensibility', () => {
  it('runs a capability defined here, with no engine change', () => {
    const jump = defineCapability({
      id: 'jump',
      genes: { reach: { min: 1, max: 9, initial: [3, 5], mutation: 0.1 } },
      perceptions: { crowding: () => 10 },
      actions: [
        {
          id: 'hop',
          score: () => 1000,
          cost: () => 0.01,
          effect: ({ genes }) => ({ type: 'move', dx: genes.reach, dy: 0 }),
        },
      ],
      upkeep: ({ reach }) => reach * 0.001,
    });
    const sim = new Simulation(SMALL, [...CAPABILITIES, jump]);
    const gene = sim.registry.genes.findIndex(({ name }) => name === 'jump.reach');
    const before = sim.entities.map(({ x }) => x);
    sim.step();
    sim.entities.forEach((entity, i) => {
      expect(sim.world.deltaX(before[i]!, entity.x)).toBeCloseTo(entity.genes[gene]!);
    });
    expect(sim.ledger.imbalance(sim.entities)).toBeCloseTo(0, 8);
  });

  it('runs a capability with its own parameters, with config.ts untouched', () => {
    const PARAMETERS = {
      genes: {
        /** wu per tick. Any visible distance will do. */
        stride: { min: 0.5, max: 3, initial: [1, 2], mutation: 0.2 },
      },
      /** eu/tick per wu of stride. Arbitrary, only needs to be visible in the result. */
      strideUpkeep: 0.25,
    } as const;
    const pacing = defineCapability({
      id: 'pacing',
      genes: PARAMETERS.genes,
      perceptions: {},
      actions: [{ id: 'walk', score: () => 1, effect: ({ genes }) => ({ type: 'move', dx: 0, dy: genes.stride }) }],
      upkeep: ({ stride }) => stride * PARAMETERS.strideUpkeep,
    });
    const sim = new Simulation(SMALL, [pacing]);
    sim.step();
    const { baseUpkeep, decisionCost, moveCost } = SMALL.life;
    for (const { energy, genes } of sim.entities) {
      const stride = genes[0]!;
      const spent = baseUpkeep + decisionCost + moveCost * stride * stride + stride * PARAMETERS.strideUpkeep;
      expect(energy).toBeCloseTo(SMALL.start.energy - spent, 9);
    }
    expect(Object.keys(SIM_CONFIG)).not.toContain('capabilities');
  });

  it('never names a capability in the engine', () => {
    const sources = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(sources).length).toBeGreaterThan(5);
    for (const [path, source] of Object.entries(sources)) {
      for (const { id } of CAPABILITIES) {
        expect(source.includes(id), `${path} mentions "${id}"`).toBe(false);
      }
      expect(source.includes('./capabilities'), `${path} imports capabilities`).toBe(false);
    }
  });

  it('has no capability importing another', () => {
    const sources = import.meta.glob<string>(['./capabilities/*.ts', '!./capabilities/index.ts'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(sources)).toHaveLength(CAPABILITIES.length);
    for (const source of Object.values(sources)) expect(source).not.toMatch(/from '\.\/|capabilities\//);
  });

  it('rejects negative costs: they would be free energy', () => {
    const cheat = defineCapability({ id: 'cheat', genes: {}, perceptions: {}, actions: [], upkeep: () => -1 });
    expect(() => run([cheat], 1)).toThrow('Invalid energy cost');
  });
});

describe('order independence', () => {
  it('gives exactly the same run for any manifest order', () => {
    expect(state(run(CAPABILITIES.toReversed(), 300))).toEqual(state(run(CAPABILITIES, 300)));
  });

  it('gives the same tick for any entity order, up to rounding', () => {
    const a = run(CAPABILITIES, 100);
    const b = run(CAPABILITIES, 100);
    living(b).reverse();
    a.step();
    b.step();
    expect(adults(b)).toEqual(adults(a));
  });
});

describe('action choice', () => {
  it('takes the best score', () => {
    expect(new Set(shifts([move('low', 1, 1), move('high', 2, 5)]))).toEqual(new Set([2]));
  });

  it('does nothing unless a score is above 0', () => {
    expect(new Set(shifts([move('zero', 1, 0), move('negative', 2, -1)]))).toEqual(new Set([0]));
  });

  it('breaks ties evenly', () => {
    const config = { ...SMALL, start: { population: 2000, energy: 15 } };
    const result = shifts([move('a', 1, 1), move('b', 2, 1), move('c', 3, 1)], config);
    for (const dx of [1, 2, 3]) {
      expect(Math.abs(result.filter((shift) => shift === dx).length - 2000 / 3)).toBeLessThan(100);
    }
  });

  it('falls back on the next action when the best is too expensive', () => {
    expect(new Set(shifts([move('rich', 2, 9, 1000), move('modest', 1, 1)]))).toEqual(new Set([1]));
  });

  it('rejects scores that are not finite', () => {
    expect(() => shifts([move('bad', 1, Number.NaN)])).toThrow('not finite');
  });
});

describe('food sharing', () => {
  it('splits a cell in proportion to demand, whatever the order', () => {
    const eater = defineCapability({
      id: 'eater',
      genes: { bite: { min: 1, max: 1000, initial: [100, 900], mutation: 1 } },
      perceptions: {},
      actions: [{ id: 'eat', score: () => 1, effect: ({ genes }) => ({ type: 'eat', amount: genes.bite }) }],
      upkeep: () => 0,
    });
    const sim = new Simulation({ ...SMALL, start: { population: 5, energy: 15 } }, [eater]);
    for (const entity of living(sim)) Object.assign(entity, { x: 5, y: 5 });
    const { food, life } = SMALL;
    const stock = Math.min(sim.ledger.foodCapacity[0]!, sim.ledger.food[0]! + sim.world.fertility[0]! * food.light);
    const total = sim.entities.reduce((sum, { genes }) => sum + genes[0]!, 0);
    expect(total * saturate(stock, food.halfSaturation)).toBeGreaterThan(stock);
    sim.step();
    for (const entity of sim.entities) {
      const gain = entity.energy - 15 + life.baseUpkeep + life.decisionCost;
      expect(gain).toBeCloseTo((stock * food.digestion * entity.genes[0]!) / total, 9);
    }
    expect(sim.ledger.food[0]).toBeCloseTo(0, 9);
  });
});

describe('death', () => {
  it('removes an entity that runs out of energy and keeps the balance', () => {
    const idle = defineCapability({
      id: 'idle',
      genes: { unused: { min: 0, max: 1, initial: [0, 1], mutation: 0.1 } },
      perceptions: {},
      actions: [],
      upkeep: () => 1,
    });
    const sim = new Simulation({ ...SMALL, start: { population: 3, energy: 2.5 } }, [idle]);
    sim.step();
    sim.step();
    expect(sim.entities).toHaveLength(3);
    sim.step();
    expect(sim.entities).toHaveLength(0);
    expect(sim.ledger.imbalance([])).toBeCloseTo(0, 9);
  });
});
