import type { Action, AnyCapability, GeneValues } from './capability.ts';
import { createGene, type Gene } from './genome.ts';
import { PERCEPTIONS, type PerceptionName } from './perceptions.ts';
import { hashText } from './random.ts';

export interface RegisteredAction {
  /** Position of its capability in the registry. */
  readonly capability: number;
  readonly action: Action;
  /** Label of the tie-breaking draw. */
  readonly purpose: number;
}

export interface PerceptionRequest {
  readonly name: PerceptionName;
  readonly radii: readonly { readonly capability: number; readonly of: (genes: GeneValues) => number }[];
}

/** Capabilities of a run, validated and sorted so that manifest order is irrelevant. */
export class Registry {
  readonly capabilities: readonly AnyCapability[];
  readonly genes: readonly Gene[];
  readonly actions: readonly RegisteredAction[];
  /** Each perception in use, once, with every radius asked for. */
  readonly requests: readonly PerceptionRequest[];

  constructor(manifest: readonly AnyCapability[]) {
    this.capabilities = manifest.toSorted((a, b) => compare(a.id, b.id));
    const ids = new Set<string>();
    const genes: Gene[] = [];
    const actions: RegisteredAction[] = [];
    const radii = new Map<PerceptionName, PerceptionRequest['radii'][number][]>();

    this.capabilities.forEach((capability, index) => {
      const { id } = capability;
      if (id === '' || id.includes('.')) throw new Error(`Invalid capability id "${id}"`);
      if (ids.has(id)) throw new Error(`Duplicate capability id "${id}"`);
      ids.add(id);

      for (const shortName of Object.keys(capability.genes).toSorted(compare)) {
        genes.push(createGene(id, index, shortName, capability.genes[shortName]!));
      }

      const actionIds = new Set<string>();
      for (const action of capability.actions) {
        if (actionIds.has(action.id)) throw new Error(`Duplicate action id "${id}.${action.id}"`);
        actionIds.add(action.id);
        actions.push({ capability: index, action, purpose: hashText(`${id}.${action.id}:tie`) });
      }

      for (const [name, of] of Object.entries(capability.perceptions)) {
        if (!isPerception(name)) throw new Error(`Capability "${id}" asks for unknown perception "${name}"`);
        const list = radii.get(name) ?? [];
        list.push({ capability: index, of });
        radii.set(name, list);
      }
    });

    this.genes = genes;
    this.actions = actions;
    this.requests = [...radii].map(([name, list]) => ({ name, radii: list }));
  }
}

function isPerception(name: string): name is PerceptionName {
  return Object.hasOwn(PERCEPTIONS, name);
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
