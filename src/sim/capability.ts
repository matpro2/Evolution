import type { PerceptionName, PerceptionValues } from './perceptions.ts';

/** Declares one gene: bounds, range of the first generation, mutation step. */
export interface GeneSpec {
  readonly min: number;
  readonly max: number;
  readonly initial: readonly [low: number, high: number];
  /** Standard deviation of one mutation, in the unit of the gene. */
  readonly mutation: number;
}

export type GeneValues<G extends string = string> = Readonly<Record<G, number>>;

/** What an action asks for. The engine resolves all intents simultaneously. */
export type Intent =
  | { readonly type: 'move'; readonly dx: number; readonly dy: number }
  /** `amount`: eu wanted, before sharing and digestion. */
  | { readonly type: 'eat'; readonly amount: number }
  /** `energy`: eu taken from the parent for the child, before loss. */
  | { readonly type: 'spawn'; readonly energy: number };

/** Frozen view of the deciding entity. Valid only during the call. */
export interface ActionContext<G extends string = string, P extends PerceptionName = PerceptionName> {
  readonly energy: number;
  readonly age: number;
  /** Genes of this capability only, by short name. */
  readonly genes: GeneValues<G>;
  /** Perceptions declared by this capability. */
  readonly perceptions: Pick<PerceptionValues, P>;
  /** Uniform in [0, 1), constant for `periodTicks`, then drawn again. */
  random(purpose: string, periodTicks?: number): number;
}

export interface Action<G extends string = string, P extends PerceptionName = PerceptionName> {
  readonly id: string;
  isAvailable?(context: ActionContext<G, P>): boolean;
  /** Must be finite. "Do nothing" scores 0, so only a positive score is chosen. */
  score(context: ActionContext<G, P>): number;
  /** eu, on top of the physical cost of the intent. */
  cost?(context: ActionContext<G, P>): number;
  effect(context: ActionContext<G, P>): Intent;
}

/**
 * Everything the engine knows about a capability. Events (`hooks` in DESIGN.md)
 * come with the first capability that reacts to one.
 */
export interface Capability<G extends string = string, P extends PerceptionName = PerceptionName> {
  readonly id: string;
  readonly genes: Readonly<Record<G, GeneSpec>>;
  /** For each perception used, its radius in wu. */
  readonly perceptions: Readonly<Record<P, (genes: GeneValues<G>) => number>>;
  readonly actions: readonly Action<G, P>[];
  /** eu paid every tick. */
  upkeep(genes: GeneValues<G>): number;
}

/** A capability whose gene and perception names have been forgotten. */
// Method parameters are checked bivariantly, and the registry only ever passes
// a capability its own genes and perceptions, so this erasure is safe.
// oxlint-disable-next-line typescript/no-explicit-any
export type AnyCapability = Capability<any, any>;

/** Infers gene and perception names from a declaration. */
export function defineCapability<const G extends string, P extends PerceptionName>(
  capability: Capability<G, P>,
): Capability<G, P> {
  return capability;
}
