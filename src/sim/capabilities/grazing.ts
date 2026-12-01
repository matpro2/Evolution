import { defineCapability } from '../capability.ts';

const PARAMETERS = {
  genes: {
    /** Weight of the food felt underfoot (no unit). Same scale as other weights. */
    appetite: { min: 0, max: 2, initial: [0.5, 1.5], mutation: 0.15 },
    /** Normalized food (0..1) below which eating is not attractive. */
    threshold: { min: 0, max: 0.9, initial: [0, 0.4], mutation: 0.06 },
    /** eu per tick from a full cell. Bounds span one to fifty base upkeeps. */
    bite: { min: 0.05, max: 1.5, initial: [0.2, 0.8], mutation: 0.1 },
  },
  /** eu/tick per eu of bite. Large mouths must eat often to pay for themselves. */
  biteUpkeep: 0.03,
} as const;

/** Eat the food underfoot. */
export const grazing = defineCapability({
  id: 'grazing',
  genes: PARAMETERS.genes,
  perceptions: { foodHere: () => 0 },
  actions: [
    {
      id: 'eat',
      score: ({ genes: g, perceptions }) => g.appetite * Math.max(0, perceptions.foodHere - g.threshold),
      effect: ({ genes: g }) => ({ type: 'eat', amount: g.bite }),
    },
  ],
  upkeep: (g) => g.bite * PARAMETERS.biteUpkeep,
});
