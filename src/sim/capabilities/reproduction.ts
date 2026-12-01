import { defineCapability } from '../capability.ts';

const PARAMETERS = {
  genes: {
    /** Score of reproducing once above the threshold (no unit). */
    urge: { min: 0, max: 2, initial: [0.8, 2], mutation: 0.15 },
    /** eu needed to want to reproduce. */
    threshold: { min: 8, max: 80, initial: [15, 45], mutation: 4 },
    /** Fraction of energy given to the child. */
    share: { min: 0.1, max: 0.7, initial: [0.25, 0.55], mutation: 0.05 },
  },
  /** eu/tick. Small cost of being fertile: no capability is free. */
  upkeep: 0.001,
} as const;

/** Split off a child once enough energy is stored. */
export const reproduction = defineCapability({
  id: 'reproduction',
  genes: PARAMETERS.genes,
  perceptions: {},
  actions: [
    {
      id: 'divide',
      isAvailable: ({ energy, genes: g }) => energy >= g.threshold,
      score: ({ genes: g }) => g.urge,
      effect: ({ energy, genes: g }) => ({ type: 'spawn', energy: energy * g.share }),
    },
  ],
  upkeep: () => PARAMETERS.upkeep,
});
