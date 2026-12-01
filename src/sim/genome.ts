import type { GeneSpec, GeneValues } from './capability.ts';
import { hashText, random } from './random.ts';

export interface Gene extends GeneSpec {
  /** Full name: `capability.gene`. */
  readonly name: string;
  readonly shortName: string;
  /** Position of its capability in the registry. */
  readonly capability: number;
  readonly purposes: readonly [occurs: number, a: number, b: number, c: number];
}

export function createGene(capabilityId: string, capability: number, shortName: string, spec: GeneSpec): Gene {
  const name = `${capabilityId}.${shortName}`;
  const { min, max, initial, mutation } = spec;
  const [low, high] = initial;
  if (!(min < max && low >= min && high <= max && low <= high && mutation > 0)) {
    throw new Error(`Gene ${name} has invalid bounds`);
  }
  return {
    ...spec,
    name,
    shortName,
    capability,
    purposes: [
      hashText(`${name}:occurs`),
      hashText(`${name}:a`),
      hashText(`${name}:b`),
      hashText(`${name}:c`),
    ],
  };
}

/** Draws the genes of an entity of the first generation. */
export function firstGenes(genes: readonly Gene[], seed: number, id: number): number[] {
  return genes.map(({ initial: [low, high], purposes }) => low + (high - low) * random(seed, 0, id, purposes[0]));
}

/**
 * Copies a parent, then mutates each gene with the same probability, so the
 * mean number of mutations does not depend on the number of genes. Only one
 * parent is used for now (asexual); the list is the extension point.
 */
export function inherit(
  genes: readonly Gene[],
  parents: readonly [readonly number[], ...(readonly number[])[]],
  mutationsPerBirth: number,
  seed: number,
  tick: number,
  childId: number,
): number[] {
  const probability = mutationsPerBirth / genes.length;
  return genes.map((gene, i) => {
    const value = parents[0][i]!;
    const [occurs, a, b, c] = gene.purposes;
    if (random(seed, tick, childId, occurs) >= probability) return value;
    const sum =
      random(seed, tick, childId, a) + random(seed, tick, childId, b) + random(seed, tick, childId, c);
    // The sum of three uniforms has mean 1.5 and standard deviation 0.5.
    return reflect(value + (sum - 1.5) * 2 * gene.mutation, gene.min, gene.max);
  });
}

/** Bounces a value back inside its bounds, so genes do not pile up on them. */
export function reflect(value: number, min: number, max: number): number {
  if (value < min) return Math.min(max, 2 * min - value);
  if (value > max) return Math.max(min, 2 * max - value);
  return value;
}

/** Groups values by capability, keyed by short name. */
export function groupGenes(genes: readonly Gene[], values: readonly number[], capabilities: number): GeneValues[] {
  const groups: Record<string, number>[] = Array.from({ length: capabilities }, () => ({}));
  genes.forEach((gene, i) => {
    groups[gene.capability]![gene.shortName] = values[i]!;
  });
  return groups;
}
