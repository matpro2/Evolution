import type { GeneValues } from './capability.ts';

export interface Entity {
  readonly id: number;
  x: number;
  y: number;
  /** eu. Written by the ledger only. */
  readonly energy: number;
  /** Ticks since birth. */
  age: number;
  /** 0 for the first entities, parent + 1 otherwise. */
  readonly generation: number;
  /** Values in the order of the gene table. */
  readonly genes: readonly number[];
  /** The same values, grouped by capability in registry order and keyed by short name. */
  readonly genesByCapability: readonly GeneValues[];
}
