import { defineCapability } from '../capability.ts';

const PARAMETERS = {
  genes: {
    /** Weight of the best visible food (no unit). */
    drive: { min: 0, max: 2, initial: [0.2, 1], mutation: 0.15 },
    /** Score of wandering when no food is seen (no unit). */
    restlessness: { min: 0, max: 1, initial: [0.1, 0.6], mutation: 0.08 },
    /** Weight of crowding (no unit): tendency to leave busy places. */
    crowdAversion: { min: 0, max: 2, initial: [0, 0.5], mutation: 0.12 },
    /** wu per tick. Upper bound crosses a cell in two ticks. */
    speed: { min: 0.2, max: 5, initial: [0.5, 4], mutation: 0.35 },
    /** wu. From barely the adjacent cells to the perception bound. */
    vision: { min: 10, max: 60, initial: [15, 50], mutation: 4 },
  },
  /** eu/tick per wu^2. Full vision costs about 0.6 base upkeep: area is paid for. */
  visionUpkeep: 0.000005,
  /** wu. Two cells: the entities competing for the same food. */
  crowdRadius: 20,
  /** Ticks a wandering direction is kept. Long enough to leave a depleted patch. */
  wanderTicks: 40,
} as const;

/** Go to the best visible food, or wander when none is seen. */
export const foraging = defineCapability({
  id: 'foraging',
  genes: PARAMETERS.genes,
  perceptions: {
    bestFood: (g) => g.vision,
    crowding: () => PARAMETERS.crowdRadius,
  },
  actions: [
    {
      id: 'search',
      score: ({ genes: g, perceptions: { bestFood, crowding } }) =>
        (bestFood ? g.drive * bestFood.amount : g.restlessness) + g.crowdAversion * crowding,
      effect: ({ genes: g, perceptions: { bestFood }, random }) => {
        const dx = bestFood ? bestFood.dx : random('foraging.wanderX', PARAMETERS.wanderTicks) - 0.5;
        const dy = bestFood ? bestFood.dy : random('foraging.wanderY', PARAMETERS.wanderTicks) - 0.5;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance === 0) return { type: 'move', dx: 0, dy: 0 };
        const step = bestFood ? Math.min(g.speed, distance) : g.speed;
        return { type: 'move', dx: (dx / distance) * step, dy: (dy / distance) * step };
      },
    },
  ],
  upkeep: (g) => g.vision * g.vision * PARAMETERS.visionUpkeep,
});
