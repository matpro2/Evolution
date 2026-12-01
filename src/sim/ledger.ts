import type { EngineConfig } from './config.ts';
import type { Entity } from './entity.ts';
import type { World } from './world.ts';

type Account = { energy: number };

function account(entity: Entity): Account {
  return entity as Account;
}

/**
 * The only module that writes energy. Energy enters with `shine` and leaves as
 * heat; every other operation moves it between accounts.
 */
export class Ledger {
  sunIn = 0;
  heatOut = 0;
  /** eu present before the first tick. */
  private initial = 0;
  private readonly cells: Float64Array;
  private readonly capacities: Float64Array;
  private readonly incomes: Float64Array;

  constructor(world: World, config: EngineConfig) {
    const { light, capacity, initialFill } = config.food;
    this.capacities = world.fertility.map((f) => f * capacity);
    this.incomes = world.fertility.map((f) => f * light);
    this.cells = this.capacities.map((c) => c * initialFill);
    for (const energy of this.cells) this.initial += energy;
  }

  get food(): ArrayLike<number> {
    return this.cells;
  }

  /** eu a cell can hold. */
  get foodCapacity(): ArrayLike<number> {
    return this.capacities;
  }

  /** Gives starting energy to an entity placed before the first tick. */
  endow(entity: Entity, amount: number): void {
    account(entity).energy += amount;
    this.initial += amount;
  }

  /** Sunlight grows food; light on a full cell is not absorbed. */
  shine(): void {
    // Summed apart: adding many tiny amounts to a large total loses precision.
    let absorbed = 0;
    for (let i = 0; i < this.cells.length; i++) {
      const before = this.cells[i]!;
      const after = Math.min(this.capacities[i]!, before + this.incomes[i]!);
      this.cells[i] = after;
      absorbed += after - before;
    }
    this.sunIn += absorbed;
  }

  /** Moves energy from an entity to heat, limited by what it has. */
  burn(entity: Entity, amount: number): void {
    const paid = Math.min(account(entity).energy, amount);
    account(entity).energy -= paid;
    this.heatOut += paid;
  }

  /** Moves food from a cell to an entity; the undigested share becomes heat. */
  eat(entity: Entity, cell: number, amount: number, digestion: number): void {
    const taken = Math.min(this.cells[cell]!, amount);
    const kept = taken * digestion;
    this.cells[cell]! -= taken;
    account(entity).energy += kept;
    this.heatOut += taken - kept;
  }

  /** Moves energy from parent to child; the lost share becomes heat. */
  give(parent: Entity, child: Entity, amount: number, loss: number): void {
    const given = Math.min(account(parent).energy, amount);
    const lost = given * loss;
    account(parent).energy -= given;
    account(child).energy += given - lost;
    this.heatOut += lost;
  }

  /** Returns a dead entity to its cell; losses and overflow become heat. */
  decay(entity: Entity, cell: number, loss: number): void {
    const energy = account(entity).energy;
    const room = this.capacities[cell]! - this.cells[cell]!;
    const returned = Math.min(room, energy * (1 - loss));
    account(entity).energy = 0;
    this.cells[cell]! += returned;
    this.heatOut += energy - returned;
  }

  /** eu currently held by cells and entities. */
  stored(entities: readonly Entity[]): number {
    let total = 0;
    for (const energy of this.cells) total += energy;
    for (const entity of entities) total += entity.energy;
    return total;
  }

  /** Invariant error in eu; zero up to rounding when nothing is created or lost. */
  imbalance(entities: readonly Entity[]): number {
    return this.stored(entities) - (this.initial + this.sunIn - this.heatOut);
  }
}
