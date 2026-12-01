import type { EngineConfig } from './config.ts';
import { hashText, random } from './random.ts';

const FERTILITY = hashText('world.fertility');

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Geometry of the torus and its fixed fertility map. Holds no energy. */
export class World {
  readonly columns: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly width: number;
  readonly height: number;
  /** Fertility of each cell, in (0, 1]. */
  readonly fertility: Float64Array;

  constructor(config: EngineConfig) {
    const { columns, rows, cellSize } = config.world;
    this.columns = columns;
    this.rows = rows;
    this.cellSize = cellSize;
    this.width = columns * cellSize;
    this.height = rows * cellSize;
    this.fertility = createFertility(config);
  }

  wrapX(x: number): number {
    return wrap(x, this.width);
  }

  wrapY(y: number): number {
    return wrap(y, this.height);
  }

  /** Shortest signed offset from one x to another. */
  deltaX(from: number, to: number): number {
    return shortest(to - from, this.width);
  }

  deltaY(from: number, to: number): number {
    return shortest(to - from, this.height);
  }

  cellAt(x: number, y: number): number {
    const column = Math.min(this.columns - 1, Math.floor(x / this.cellSize));
    const row = Math.min(this.rows - 1, Math.floor(y / this.cellSize));
    return row * this.columns + column;
  }
}

function wrap(value: number, size: number): number {
  const r = value % size;
  const positive = r < 0 ? r + size : r;
  // A tiny negative value can round up to `size` itself.
  return positive >= size ? 0 : positive;
}

function shortest(delta: number, size: number): number {
  if (delta > size / 2) return delta - size;
  if (delta < -size / 2) return delta + size;
  return delta;
}

/** Value noise that wraps around both axes. */
function createFertility(config: EngineConfig): Float64Array {
  const { columns, rows, patchCells, fertilityMin, fertilityContrast } = config.world;
  const knotsX = Math.max(1, Math.round(columns / patchCells));
  const knotsY = Math.max(1, Math.round(rows / patchCells));
  const knot = (kx: number, ky: number): number =>
    random(config.seed, 0, (ky % knotsY) * knotsX + (kx % knotsX), FERTILITY);

  const map = new Float64Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const u = (column / columns) * knotsX;
      const v = (row / rows) * knotsY;
      const kx = Math.floor(u);
      const ky = Math.floor(v);
      const sx = smooth(u - kx);
      const sy = smooth(v - ky);
      const top = knot(kx, ky) * (1 - sx) + knot(kx + 1, ky) * sx;
      const bottom = knot(kx, ky + 1) * (1 - sx) + knot(kx + 1, ky + 1) * sx;
      const noise = top * (1 - sy) + bottom * sy;
      map[row * columns + column] = fertilityMin + (1 - fertilityMin) * noise ** fertilityContrast;
    }
  }
  return map;
}
