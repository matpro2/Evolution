import type { EngineConfig } from './config.ts';
import type { Entity } from './entity.ts';
import type { SpatialGrid } from './grid.ts';
import type { Ledger } from './ledger.ts';
import type { World } from './world.ts';

export interface FoodTarget {
  /** Food of the target cell, normalized to 0..1. */
  readonly amount: number;
  /** Offset to the center of the cell, in wu. */
  readonly dx: number;
  readonly dy: number;
}

export interface PerceptionValues {
  /** Food of the cell underfoot, normalized to 0..1. */
  foodHere: number;
  /** Most attractive other cell within the radius; null when all are empty. */
  bestFood: FoodTarget | null;
  /** Other entities within the radius, normalized to 0..1. */
  crowding: number;
}

export type PerceptionName = keyof PerceptionValues;

export interface PerceptionEnvironment {
  readonly config: EngineConfig;
  readonly world: World;
  readonly ledger: Ledger;
  readonly grid: SpatialGrid;
  readonly foodOffsets: readonly FoodOffset[];
}

type Compute<T> = (environment: PerceptionEnvironment, self: Entity, radius: number) => T;

/** Generic primitives: any capability may ask for any of them. */
export const PERCEPTIONS: { readonly [N in PerceptionName]: Compute<PerceptionValues[N]> } = {
  foodHere({ config, world, ledger }, self) {
    return saturate(ledger.food[world.cellAt(self.x, self.y)]!, config.food.halfSaturation);
  },

  bestFood({ config, world, ledger, foodOffsets }, self, radius) {
    const { columns, rows, cellSize } = world;
    const food = ledger.food;
    const column = Math.floor(self.x / cellSize);
    const row = Math.floor(self.y / cellSize);
    let best = 0;
    let target = -1;
    for (const offset of foodOffsets) {
      if (offset.distance > radius) break;
      let c = column + offset.columns;
      let r = row + offset.rows;
      if (c < 0) c += columns;
      else if (c >= columns) c -= columns;
      if (r < 0) r += rows;
      else if (r >= rows) r -= rows;
      const cell = r * columns + c;
      const value = food[cell]! * offset.attenuation;
      if (value > best) {
        best = value;
        target = cell;
      }
    }
    if (target < 0) return null;
    const x = ((target % columns) + 0.5) * cellSize;
    const y = (Math.floor(target / columns) + 0.5) * cellSize;
    return {
      amount: saturate(best, config.food.halfSaturation),
      dx: world.deltaX(self.x, x),
      dy: world.deltaY(self.y, y),
    };
  },

  crowding({ config, grid }, self, radius) {
    return saturate(grid.countNeighbors(self, radius), config.perception.crowdHalf);
  },
};

/** Diminishing returns: 0 at 0, 0.5 at `half`, tends to 1. */
export function saturate(value: number, half: number): number {
  return value / (value + half);
}

export interface FoodOffset {
  readonly columns: number;
  readonly rows: number;
  /** wu between cell centers. */
  readonly distance: number;
  readonly attenuation: number;
}

/** Surrounding cells within the maximum radius, nearest first. */
export function createFoodOffsets(config: EngineConfig): FoodOffset[] {
  const { cellSize, columns, rows } = config.world;
  const { maxRadius, attenuation } = config.perception;
  const reach = Math.floor(maxRadius / cellSize);
  if (2 * reach + 1 > Math.min(columns, rows)) {
    throw new Error('perception.maxRadius must be smaller than half the world');
  }
  const offsets: FoodOffset[] = [];
  for (let r = -reach; r <= reach; r++) {
    for (let c = -reach; c <= reach; c++) {
      const distance = Math.sqrt(r * r + c * c) * cellSize;
      if (distance > 0 && distance <= maxRadius) {
        offsets.push({ columns: c, rows: r, distance, attenuation: attenuation / (attenuation + distance) });
      }
    }
  }
  return offsets.toSorted((a, b) => a.distance - b.distance || a.rows - b.rows || a.columns - b.columns);
}
