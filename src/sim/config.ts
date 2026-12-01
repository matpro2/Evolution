/**
 * Single source of truth for every engine parameter.
 *
 * Each entry must carry a comment stating its unit and why this value was chosen.
 * Capabilities declare their own parameters in their own file, with the same
 * requirement; no capability is mentioned here.
 *
 * Units: "eu" = energy unit, "wu" = world length unit, "tick" = one fixed step.
 */

export interface EngineConfig {
  readonly seed: number;
  readonly world: {
    readonly columns: number;
    readonly rows: number;
    readonly cellSize: number;
    readonly patchCells: number;
    readonly fertilityMin: number;
    readonly fertilityContrast: number;
  };
  readonly food: {
    readonly light: number;
    readonly capacity: number;
    readonly initialFill: number;
    readonly halfSaturation: number;
    readonly digestion: number;
  };
  readonly life: {
    readonly baseUpkeep: number;
    readonly agingTicks: number;
    readonly decisionCost: number;
    readonly moveCost: number;
    readonly birthOverhead: number;
    readonly birthLoss: number;
    readonly decayLoss: number;
  };
  readonly genome: { readonly mutationsPerBirth: number };
  readonly perception: {
    readonly maxRadius: number;
    readonly attenuation: number;
    readonly crowdHalf: number;
  };
  readonly start: { readonly population: number; readonly energy: number };
}

export const SIM_CONFIG = {
  /** Any integer. Arbitrary; the same seed gives the same run. */
  seed: 1,

  world: {
    /** Cells. 160 x 90 fills a 16:9 screen with square cells. */
    columns: 160,
    rows: 90,
    /** wu per cell side. Sets the length scale; 10 keeps speeds readable (a few wu/tick). */
    cellSize: 10,
    /** Cells between two fertility control points. 10 gives patches larger than any vision radius. */
    patchCells: 10,
    /** Fraction of full fertility. Never zero, so poor areas can be crossed and colonized. */
    fertilityMin: 0.04,
    /** Exponent on the 0..1 noise. 2 makes rich patches distinct from large poor areas. */
    fertilityContrast: 2,
  },

  food: {
    /** eu per tick for a cell of fertility 1. Total sunlight sets the carrying capacity:
     * 0.05 sustains over a thousand entities (0.02 gave about five hundred). */
    light: 0.05,
    /** eu stored by a cell of fertility 1. 10 = 200 ticks of light, so regrowth is visible. */
    capacity: 10,
    /** Fraction of capacity at start. Half full: no initial famine, no initial glut. */
    initialFill: 0.5,
    /** eu at which a bite yields half of its size: diminishing returns on depleted cells. */
    halfSaturation: 1.5,
    /** Fraction of eaten energy kept. Below 1: every transfer loses heat. */
    digestion: 0.8,
  },

  life: {
    /** eu/tick at age 0. With `light`, sets the population; 0.03 gives a newborn a few hundred ticks. */
    baseUpkeep: 0.03,
    /** Ticks at which upkeep has doubled from aging (grows with the square of age).
     * 800 renews generations faster than 1500 did, so evolution shows sooner. */
    agingTicks: 800,
    /** eu per scored action. Small next to baseUpkeep, but many capabilities add up. */
    decisionCost: 0.001,
    /** eu/wu^2. Moving 2 wu/tick costs about one base upkeep; speed is paid squared. */
    moveCost: 0.008,
    /** eu lost per birth. Fixed, so many tiny children cost more than a few large ones. */
    birthOverhead: 2,
    /** Fraction of the energy given to the child that is lost as heat. */
    birthLoss: 0.1,
    /** Fraction of the energy of a dead entity that is lost as heat. */
    decayLoss: 0.5,
  },

  genome: {
    /** Mean mutated genes per birth, whatever the number of genes. About one keeps relatives alike. */
    mutationsPerBirth: 1,
  },

  perception: {
    /** wu. Upper bound on every perception radius; bounds the cost per entity. */
    maxRadius: 60,
    /** wu at which distant food looks half as attractive. Three cells: near food is preferred. */
    attenuation: 30,
    /** Neighbors at which crowding reads 0.5. */
    crowdHalf: 4,
  },

  start: {
    /** Entities. Below carrying capacity, so growth is visible. */
    population: 300,
    /** eu per entity. About 300 ticks of life without food. */
    energy: 15,
  },
} as const satisfies EngineConfig;

/** Display pacing; does not affect simulation results. */
export const PACE = {
  /** Ticks per second of real time. One tick per frame at 60 Hz: motion is smooth and evolution visible. */
  ticksPerSecond: 60,
  /** Ticks. Bound per frame, so a hidden tab or slow machine never causes a runaway catch-up. */
  maxTicksPerFrame: 4,
} as const;
