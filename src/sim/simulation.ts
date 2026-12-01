import type { ActionContext, AnyCapability, GeneValues, Intent } from './capability.ts';
import type { EngineConfig } from './config.ts';
import type { Entity } from './entity.ts';
import { firstGenes, groupGenes, inherit } from './genome.ts';
import { SpatialGrid } from './grid.ts';
import { Ledger } from './ledger.ts';
import { createFoodOffsets, PERCEPTIONS, saturate, type PerceptionEnvironment, type PerceptionValues } from './perceptions.ts';
import { hashText, random } from './random.ts';
import { Registry } from './registry.ts';
import { World } from './world.ts';

const START_X = hashText('start.x');
const START_Y = hashText('start.y');

/** What an entity will do this tick, decided on the frozen state. */
interface Decision {
  readonly intent: Intent | null;
  /** eu: upkeep, decision and action costs. */
  readonly cost: number;
}

interface MutableContext extends ActionContext {
  energy: number;
  age: number;
  genes: GeneValues;
  perceptions: PerceptionValues;
}

/** The physical laws. Knows no capability in particular. */
export class Simulation {
  readonly config: EngineConfig;
  readonly world: World;
  readonly ledger: Ledger;
  readonly registry: Registry;
  tick = 0;

  private living: Entity[] = [];
  private nextId = 0;
  private readonly environment: PerceptionEnvironment;
  private readonly demand: Float64Array;
  private readonly context: MutableContext;
  private readonly purposes = new Map<string, number>();
  /** Entity being evaluated, for the draws of its context. */
  private currentId = 0;
  /** Reused by `choose`: score of each registered action, NaN when excluded. */
  private readonly scores: number[];

  constructor(config: EngineConfig, manifest: readonly AnyCapability[]) {
    this.config = config;
    this.world = new World(config);
    this.ledger = new Ledger(this.world, config);
    this.registry = new Registry(manifest);
    this.environment = {
      config,
      world: this.world,
      ledger: this.ledger,
      grid: new SpatialGrid(this.world, config.perception.maxRadius / 2),
      foodOffsets: createFoodOffsets(config),
    };
    this.demand = new Float64Array(config.world.columns * config.world.rows);
    this.scores = this.registry.actions.map(() => Number.NaN);
    this.context = {
      energy: 0,
      age: 0,
      genes: {},
      perceptions: { foodHere: 0, bestFood: null, crowding: 0 },
      random: (purpose, periodTicks = 1) => this.draw(purpose, periodTicks),
    };
    this.populate();
  }

  get entities(): readonly Entity[] {
    return this.living;
  }

  step(): void {
    this.ledger.shine();
    this.environment.grid.rebuild(this.living);
    const decisions = this.living.map((entity) => this.decide(entity));
    this.charge(decisions);
    const births = this.resolve(decisions);
    this.renew(births);
    this.tick++;
  }

  private populate(): void {
    const { seed, start } = this.config;
    for (let i = 0; i < start.population; i++) {
      const id = this.nextId++;
      const entity = this.createEntity(
        id,
        random(seed, 0, id, START_X) * this.world.width,
        random(seed, 0, id, START_Y) * this.world.height,
        firstGenes(this.registry.genes, seed, id),
        0,
      );
      this.ledger.endow(entity, start.energy);
      this.living.push(entity);
    }
  }

  private createEntity(id: number, x: number, y: number, genes: number[], generation: number): Entity {
    const { genes: table, capabilities } = this.registry;
    const genesByCapability = groupGenes(table, genes, capabilities.length);
    return { id, x, y, energy: 0, age: 0, generation, genes, genesByCapability };
  }

  /** Reads the frozen state only. */
  private decide(entity: Entity): Decision {
    const { context, scores } = this;
    const { actions, capabilities } = this.registry;
    this.perceive(entity);
    this.currentId = entity.id;
    context.energy = entity.energy;
    context.age = entity.age;

    const { baseUpkeep, agingTicks, decisionCost } = this.config.life;
    const aging = entity.age / agingTicks;
    let fixedCost = baseUpkeep * (1 + aging * aging);
    for (let c = 0; c < capabilities.length; c++) {
      fixedCost += requireCost(capabilities[c]!.upkeep(entity.genesByCapability[c]!));
    }
    for (let a = 0; a < actions.length; a++) {
      const { action, capability } = actions[a]!;
      context.genes = entity.genesByCapability[capability]!;
      if (action.isAvailable && !action.isAvailable(context)) {
        scores[a] = Number.NaN;
        continue;
      }
      const score = action.score(context);
      if (!Number.isFinite(score)) throw new Error(`Action "${action.id}" returned a score that is not finite`);
      scores[a] = score;
      fixedCost += decisionCost;
    }

    // Best action first; one the entity cannot pay for is unavailable.
    for (;;) {
      const chosen = this.choose(entity.id);
      if (chosen < 0) return { intent: null, cost: fixedCost };
      const { action, capability } = actions[chosen]!;
      context.genes = entity.genesByCapability[capability]!;
      const intent = action.effect(context);
      const cost = fixedCost + requireCost(action.cost ? action.cost(context) : 0) + this.physicalCost(intent);
      const given = intent.type === 'spawn' ? requireCost(intent.energy) : 0;
      if (cost + given < entity.energy) return { intent, cost };
      scores[chosen] = Number.NaN;
    }
  }

  private perceive(entity: Entity): void {
    const values = this.context.perceptions as unknown as Record<string, unknown>;
    const { maxRadius } = this.config.perception;
    for (const { name, radii } of this.registry.requests) {
      let radius = 0;
      for (const { capability, of } of radii) {
        radius = Math.max(radius, of(entity.genesByCapability[capability]!));
      }
      values[name] = PERCEPTIONS[name](this.environment, entity, Math.min(radius, maxRadius));
    }
  }

  /** Index of the best action, or -1 for "do nothing", which scores 0. */
  private choose(id: number): number {
    const { scores } = this;
    const { actions } = this.registry;
    let best = -1;
    let bestScore = 0;
    for (let a = 0; a < scores.length; a++) {
      const score = scores[a]!;
      if (score > bestScore) {
        best = a;
        bestScore = score;
      } else if (best >= 0 && score === bestScore && this.tie(id, a) > this.tie(id, best)) {
        best = a;
      }
    }
    return actions[best] ? best : -1;
  }

  private tie(id: number, action: number): number {
    return random(this.config.seed, this.tick, id, this.registry.actions[action]!.purpose);
  }

  private physicalCost(intent: Intent): number {
    const { moveCost, birthOverhead } = this.config.life;
    switch (intent.type) {
      case 'move':
        return moveCost * (intent.dx * intent.dx + intent.dy * intent.dy);
      case 'spawn':
        return birthOverhead;
      case 'eat':
        return 0;
    }
  }

  private charge(decisions: readonly Decision[]): void {
    this.living.forEach((entity, i) => this.ledger.burn(entity, decisions[i]!.cost));
  }

  /** Resolves all intents at once and returns the children. */
  private resolve(decisions: readonly Decision[]): Entity[] {
    const { config, world, ledger, demand } = this;
    const { halfSaturation, digestion } = config.food;

    // Demand is gathered on the stock before anyone eats, then shared in proportion.
    const meals: { entity: Entity; cell: number; amount: number }[] = [];
    this.living.forEach((entity, i) => {
      const intent = decisions[i]!.intent;
      if (intent?.type !== 'eat') return;
      const cell = world.cellAt(entity.x, entity.y);
      const amount = Math.max(0, intent.amount) * saturate(ledger.food[cell]!, halfSaturation);
      demand[cell]! += amount;
      meals.push({ entity, cell, amount });
    });
    const shares = meals.map(({ cell }) => Math.min(1, ledger.food[cell]! / demand[cell]!) || 0);
    meals.forEach(({ entity, cell, amount }, i) => {
      ledger.eat(entity, cell, amount * shares[i]!, digestion);
      demand[cell] = 0;
    });

    const births: Entity[] = [];
    this.living.forEach((entity, i) => {
      const intent = decisions[i]!.intent;
      if (intent?.type === 'move') {
        entity.x = world.wrapX(entity.x + intent.dx);
        entity.y = world.wrapY(entity.y + intent.dy);
      } else if (intent?.type === 'spawn') {
        births.push(this.spawn(entity, intent.energy));
      }
    });
    return births;
  }

  private spawn(parent: Entity, energy: number): Entity {
    const { seed, genome, life } = this.config;
    const id = this.nextId++;
    const genes = inherit(this.registry.genes, [parent.genes], genome.mutationsPerBirth, seed, this.tick, id);
    const child = this.createEntity(id, parent.x, parent.y, genes, parent.generation + 1);
    this.ledger.give(parent, child, energy, life.birthLoss);
    return child;
  }

  /** Removes the dead, ages the living, adds the newborn. */
  private renew(births: readonly Entity[]): void {
    const survivors: Entity[] = [];
    for (const entity of this.living) {
      if (entity.energy > 0) {
        entity.age++;
        survivors.push(entity);
      } else {
        this.ledger.decay(entity, this.world.cellAt(entity.x, entity.y), this.config.life.decayLoss);
      }
    }
    survivors.push(...births);
    this.living = survivors;
  }

  private draw(purpose: string, periodTicks: number): number {
    let label = this.purposes.get(purpose);
    if (label === undefined) {
      label = hashText(purpose);
      this.purposes.set(purpose, label);
    }
    // Offset by the id so that entities do not all redraw on the same tick.
    const period = Math.floor((this.tick + this.currentId) / periodTicks);
    return random(this.config.seed, period, this.currentId, label);
  }
}

/** A negative cost would be free energy. */
function requireCost(cost: number): number {
  if (!(cost >= 0 && cost < Infinity)) throw new Error(`Invalid energy cost: ${cost}`);
  return cost;
}
