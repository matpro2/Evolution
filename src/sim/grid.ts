import type { Entity } from './entity.ts';
import type { World } from './world.ts';

/** Buckets of entities, rebuilt once per tick and shared by all perceptions. */
export class SpatialGrid {
  private readonly world: World;
  private readonly columns: number;
  private readonly rows: number;
  private readonly bucketWidth: number;
  private readonly bucketHeight: number;
  private readonly buckets: Entity[][];

  constructor(world: World, bucketSize: number) {
    this.world = world;
    this.columns = Math.max(1, Math.floor(world.width / bucketSize));
    this.rows = Math.max(1, Math.floor(world.height / bucketSize));
    this.bucketWidth = world.width / this.columns;
    this.bucketHeight = world.height / this.rows;
    this.buckets = Array.from({ length: this.columns * this.rows }, () => []);
  }

  rebuild(entities: readonly Entity[]): void {
    for (const bucket of this.buckets) bucket.length = 0;
    for (const entity of entities) {
      const column = Math.min(this.columns - 1, Math.floor(entity.x / this.bucketWidth));
      const row = Math.min(this.rows - 1, Math.floor(entity.y / this.bucketHeight));
      this.buckets[row * this.columns + column]!.push(entity);
    }
  }

  /** Number of other entities within `radius` of `self`, across the torus edges. */
  countNeighbors(self: Entity, radius: number): number {
    const { world, columns, rows } = this;
    const spanX = span(self.x, radius, this.bucketWidth, columns);
    const spanY = span(self.y, radius, this.bucketHeight, rows);
    const radiusSquared = radius * radius;
    let count = 0;
    for (let j = 0; j < spanY.count; j++) {
      const row = (spanY.first + j + rows) % rows;
      for (let i = 0; i < spanX.count; i++) {
        const column = (spanX.first + i + columns) % columns;
        for (const other of this.buckets[row * columns + column]!) {
          const dx = world.deltaX(self.x, other.x);
          const dy = world.deltaY(self.y, other.y);
          if (dx * dx + dy * dy <= radiusSquared && other !== self) count++;
        }
      }
    }
    return count;
  }
}

/** Buckets overlapping [center - radius, center + radius], each visited once. */
function span(center: number, radius: number, size: number, total: number): { first: number; count: number } {
  if (2 * radius >= size * (total - 1)) return { first: 0, count: total };
  const first = Math.floor((center - radius) / size);
  const last = Math.floor((center + radius) / size);
  return { first, count: last - first + 1 };
}
