import { describe, expect, it } from 'vitest';
import { CAPABILITIES } from './capabilities/index.ts';
import { defineCapability, type AnyCapability } from './capability.ts';
import { SIM_CONFIG } from './config.ts';
import type { Entity } from './entity.ts';
import { createGene, inherit, reflect } from './genome.ts';
import { SpatialGrid } from './grid.ts';
import { Ledger } from './ledger.ts';
import { random } from './random.ts';
import { Registry } from './registry.ts';
import { World } from './world.ts';

const world = new World(SIM_CONFIG);

function entityAt(id: number, x: number, y: number): Entity {
  return { id, x, y, energy: 0, age: 0, generation: 0, genes: [], genesByCapability: [] };
}

describe('random', () => {
  it('depends only on its arguments, and on each of them', () => {
    expect(random(1, 2, 3, 4)).toBe(random(1, 2, 3, 4));
    expect(new Set([random(1, 2, 3, 4), random(0, 2, 3, 4), random(1, 0, 3, 4), random(1, 2, 0, 4), random(1, 2, 3, 0)]).size).toBe(5);
  });

  it('is uniform in [0, 1)', () => {
    const bins = Array.from({ length: 10 }, () => 0);
    for (let i = 0; i < 100_000; i++) {
      const value = random(7, i % 100, Math.floor(i / 100), 11);
      bins[Math.floor(value * 10)]!++;
    }
    for (const count of bins) expect(Math.abs(count - 10_000)).toBeLessThan(500);
  });
});

describe('world', () => {
  it('wraps positions into the torus', () => {
    expect(world.wrapX(-1)).toBe(world.width - 1);
    expect(world.wrapX(world.width)).toBe(0);
    expect(world.wrapX(-1e-20)).toBe(0);
  });

  it('measures the shortest way around', () => {
    expect(world.deltaX(5, world.width - 5)).toBe(-10);
    expect(world.deltaY(world.height - 5, 5)).toBe(10);
  });

  it('has rich and poor cells, none barren', () => {
    const sorted = world.fertility.toSorted();
    expect(sorted[0]).toBeGreaterThanOrEqual(SIM_CONFIG.world.fertilityMin);
    expect(sorted[Math.floor(sorted.length * 0.1)]).toBeLessThan(0.15);
    expect(sorted[Math.floor(sorted.length * 0.9)]).toBeGreaterThan(0.45);
  });
});

describe('spatial grid', () => {
  it.each([5, 20, 60, 500])('counts the same neighbors as a naive search (radius %d)', (radius) => {
    const entities = Array.from({ length: 300 }, (_, i) =>
      entityAt(i, random(3, 0, i, 1) * world.width, random(3, 0, i, 2) * world.height),
    );
    const grid = new SpatialGrid(world, 30);
    grid.rebuild(entities);
    for (const self of entities) {
      const naive = entities.filter((other) => {
        const dx = world.deltaX(self.x, other.x);
        const dy = world.deltaY(self.y, other.y);
        return other !== self && dx * dx + dy * dy <= radius * radius;
      }).length;
      expect(grid.countNeighbors(self, radius)).toBe(naive);
    }
  });
});

describe('genome', () => {
  const spec = { min: 0, max: 1, initial: [0.4, 0.6], mutation: 0.1 } as const;

  it.each([3, 30])('keeps the mean number of mutations per birth with %d genes', (count) => {
    const genes = Array.from({ length: count }, (_, i) => createGene('test', 0, `g${i}`, spec));
    const parent = genes.map(() => 0.5);
    let mutations = 0;
    for (let id = 0; id < 5000; id++) {
      const child = inherit(genes, [parent], 1, 1, 10, id);
      mutations += child.filter((value) => value !== 0.5).length;
    }
    expect(mutations / 5000).toBeCloseTo(1, 1);
  });

  it('never leaves the bounds', () => {
    const genes = [createGene('test', 0, 'wild', { ...spec, mutation: 5 })];
    for (let id = 0; id < 2000; id++) {
      const [value] = inherit(genes, [[0.5]], 1, 1, 0, id);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('reflects at the bounds', () => {
    expect(reflect(-0.25, 0, 1)).toBe(0.25);
    expect(reflect(1.25, 0, 1)).toBe(0.75);
    expect(reflect(9, 0, 1)).toBe(0);
  });

  it('rejects invalid bounds', () => {
    expect(() => createGene('test', 0, 'bad', { ...spec, min: 2 })).toThrow('invalid bounds');
  });
});

describe('ledger', () => {
  it('cannot give, burn or eat more than is available', () => {
    const ledger = new Ledger(world, SIM_CONFIG);
    const parent = entityAt(0, 0, 0);
    const child = entityAt(1, 0, 0);
    const before = ledger.food[0]!;
    ledger.endow(parent, 10);
    ledger.eat(parent, 0, 1e9, 0.8);
    expect(ledger.food[0]).toBe(0);
    expect(parent.energy).toBeCloseTo(10 + before * 0.8);
    ledger.give(parent, child, 1e9, 0.1);
    expect(parent.energy).toBe(0);
    ledger.burn(child, 1e9);
    expect(child.energy).toBe(0);
    expect(ledger.imbalance([parent, child])).toBeCloseTo(0, 6);
  });

  it('turns the overflow of a decayed entity into heat', () => {
    const ledger = new Ledger(world, SIM_CONFIG);
    const entity = entityAt(0, 0, 0);
    ledger.endow(entity, 1e6);
    ledger.decay(entity, 0, 0.5);
    expect(ledger.food[0]).toBeCloseTo(ledger.foodCapacity[0]!);
    expect(ledger.imbalance([entity])).toBeCloseTo(0, 6);
  });
});

describe('registry', () => {
  const base = defineCapability({ id: 'sample', genes: {}, perceptions: {}, actions: [], upkeep: () => 0 });

  it('rejects duplicate ids', () => {
    expect(() => new Registry([base, base])).toThrow('Duplicate capability id');
  });

  it('rejects duplicate actions', () => {
    const action = { id: 'a', score: () => 0, effect: () => ({ type: 'eat', amount: 0 }) as const };
    expect(() => new Registry([{ ...base, actions: [action, action] }])).toThrow('Duplicate action id');
  });

  it('rejects unknown perceptions', () => {
    const bad = { ...base, perceptions: { telepathy: () => 1 } } as unknown as AnyCapability;
    expect(() => new Registry([bad])).toThrow('unknown perception "telepathy"');
  });

  it('names genes after their capability', () => {
    const names = new Registry(CAPABILITIES).genes.map((gene) => gene.name);
    expect(names).toContain('foraging.speed');
    expect(new Set(names).size).toBe(names.length);
  });

  it('merges identical perception requests', () => {
    const one = defineCapability({ ...base, id: 'one', perceptions: { crowding: () => 5 } });
    const two = defineCapability({ ...base, id: 'two', perceptions: { crowding: () => 9 } });
    const { requests } = new Registry([one, two]);
    expect(requests).toHaveLength(1);
    expect(requests[0]!.radii).toHaveLength(2);
  });
});

