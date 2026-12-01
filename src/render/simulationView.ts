import type { Entity } from '../sim/entity.ts';
import type { Ledger } from '../sim/ledger.ts';
import type { Simulation } from '../sim/simulation.ts';

/** Read-only face of the simulation: what displays and tools may see. */
export type SimulationView = Readonly<Pick<Simulation, 'config' | 'world' | 'registry' | 'tick'>> & {
  readonly entities: readonly Readonly<Entity>[];
  readonly ledger: Readonly<Pick<Ledger, 'food' | 'foodCapacity'>>;
};
