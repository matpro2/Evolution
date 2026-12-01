# Design

## Goal

A 2D evolution simulator in which entities naturally develop varied survival strategies, without any single strategy dominating the others.

## Lessons from legacy/

Flaws of the old version, to avoid at all costs.

| Flaw | In the old code | Consequence |
| --- | --- | --- |
| Free energy | Passive `energyRegen` (base 10/s), no resources; reproduction costs 100 energy | One dominant strategy; only the 200-entity cap limits free reproduction, and slots go to whoever comes first in the loop |
| One behavior for all | `updateAI` rushes to the nearest hostile; no behavior gene | No behavior can evolve |
| Linear, unbalanced stats without usage cost | `base + points * perPoint`; e.g. `speed` is scaled by 0.1, then clamped by `MAX_SPEED` | Some stats are nearly always worth it; others soon stop paying |
| Hostility by DNA distance, plus large mutations | Hostile at a distance of 40, with 200-point genomes, while one mutation moves up to 25 points (distance up to 50) | A child can be born its parent's enemy: families kill each other |
| Frame-rate dependent damage and time | Contact damage and movement are applied per frame; vitals use an unbounded frame delta | Results change with the display rate, and the two drift apart |
| Uniform world | A single empty rectangle | No niches |
| Chart of averages | Mean DNA points per stat | Hides diversity: two opposite strategies look like one average |
| Simulation mixed with display, window-sized map, no seed | `Entity.draw`; `MAP_WIDTH = window.innerWidth * 2`; `Math.random` throughout | Not testable, not reproducible; the world depends on the window |

Intent worth keeping: a fixed trait budget, gradual aging, a spatial grid for neighbor queries.

## Principles of the new version

- **Closed energy economy.** Entities never create energy: it comes from world resources, flows between entities and leaves through use and loss. All of it must be accounted for.
- **Evolving behaviors.** Behavior is inherited and mutated like the body; no hard-coded strategy.
- **Trade-offs.** Traits have a usage cost and diminishing returns, so no trait is always worth maximizing.
- **Stable species.** Small mutations must not turn relatives into enemies; species last long enough to specialize.
- **Heterogeneous world.** Regions differ, so that several niches can coexist.
- **Diversity measures.** Track distributions and diversity, not only averages.

## Decisions

1. No AI model, no neural network. At each tick an entity takes its best-scoring available action; scores depend on its perceptions and its genes (weights and thresholds).
2. Maximum extensibility. Many capabilities will come (flight, camouflage, poison, groups, ambush, cooperation...). Adding one means writing a standalone module, without changing the engine.
3. Thousands of entities.
4. The user can intervene live.
5. Energy comes from the sun at a fixed rate and leaves as heat.
6. One action per tick: moving and eating exclude each other.
7. The world is a fixed-size torus with varying fertility.
8. Species exist for measurement only. The engine knows neither friend nor enemy.
9. The set of capabilities is fixed for a run.
10. Pace: every step is visible on screen, and only what the current step needs gets built.

# Architecture

Sections marked **[Step 2]** are built in step 2. Those marked **[Later]** give the principle and the extension point only; nothing is built in advance.

## Engine and capabilities [Step 2]

The **engine** owns the physical laws: world, time, energy accounts, movement, birth, death. It knows no capability in particular.

A **capability** is what an entity can perceive, want and do. Rules:

- One capability is one file in `src/sim/capabilities/`, plus one line in the manifest there. The manifest is not part of the engine. The capability declares its own parameters in its file; `src/sim/config.ts` holds engine parameters only.
- No capability imports another. They interact only through the world, perceptions and events.
- The engine iterates over the registry; it never tests for a capability by name.
- The registry rejects duplicate ids, invalid gene bounds and unknown perceptions at startup.

## Capability contract [Step 2, only the fields in use]

| Field | Meaning |
| --- | --- |
| `id` | Unique name; prefix of its genes |
| `genes` | For each gene: minimum, maximum, initial range, mutation strength |
| `perceptions` | What it needs to know, by name; each is computed once and shared by all capabilities that ask for it |
| `actions` | For each action: availability, score, energy cost, effect |
| `upkeep` | Energy paid every tick for having the capability, depending on its genes |
| `hooks` | Reactions to events |

Availability and score only read the frozen state. An effect does not change the world directly: it returns intents (move, eat, spawn...) that the engine resolves. An action the entity cannot pay for is unavailable.

How future capabilities are expected to fit, without changing the engine's logic:

| Capability | Expressed with |
| --- | --- |
| Flight | Perception of threats; action that moves away |
| Camouflage | Modifier on how visible the entity is to others; upkeep cost |
| Poison | Reaction to being eaten; state carried by the eater |
| Groups | Perception of similar neighbors; action that moves with them |
| Ambush | Score favoring stillness near prey; gene threshold to strike |
| Cooperation | Action whose intent is an energy transfer to a neighbor |

A new kind of intent or perception may have to be added once as a generic primitive. It must then serve any capability.

## Tick and action choice [Step 2]

1. Apply pending commands (once interventions exist).
2. The sun feeds the food cells.
3. Freeze the state and rebuild the spatial grid.
4. For each entity: compute perceptions, score available actions, choose one.
5. Charge upkeep, decision cost and action cost.
6. Resolve all intents simultaneously.
7. Handle deaths and births.

- **Score**: normalized perceptions, passed through gene thresholds, times gene weights, summed. "Do nothing" always exists and scores 0.
- **Ties**: broken by a hash of seed, tick, entity and action, so the order of capabilities gives no advantage.
- **Decision cost**: a small energy cost per action evaluated. More capabilities means a more expensive body.
- **No first-in-loop advantage**: every entity decides on the same frozen state. When demand on a food cell exceeds its stock, the stock is shared in proportion to demand.

## Genome [Step 2]

Genes are named `capability.gene` and registered by capabilities; the engine only sees a list of bounded numbers. The child copies its parent (asexual), then each gene may mutate by a small step of its declared strength, reflected at its bounds. The mean number of mutations per birth is a single parameter, independent of the number of genes, so adding capabilities does not raise the mutation load.

Extension point: inheritance receives a list of parents, so sexual reproduction can come later.

## Energy [Step 2]

Only the ledger moves energy between accounts; capabilities cannot write it.

| From | To | When |
| --- | --- | --- |
| Sun | Food cell | Regrowth, limited by the cell's fertility and capacity; excess light is not absorbed |
| Food cell | Entity, with a share to heat | Eating (efficiency below 1) |
| Entity | Heat | Upkeep, movement, decision, other action costs |
| Parent | Child, with a share to heat | Birth |
| Dead entity | Food cell, with a share to heat | Death |

Invariant, tested at every tick: change in stored energy = sun in - heat out + interventions (zero until they exist). Nothing else creates energy. Population has no cap: energy limits it.

Death comes from empty reserves; aging leads there, as upkeep grows gradually with age.

## World, time and randomness [Step 2]

- Torus of fixed size, divided into food cells. Fertility is a smooth map generated from the seed: rich and poor areas.
- Fixed timestep. Display only decides how many ticks to run, with a bound per frame.
- Random numbers are a hash of (seed, tick, entity, purpose), not a shared sequence. Adding a capability does not shift the draws of the others.
- Same seed, same configuration, same code and same JavaScript engine give the same run.

## Neighbors and performance [Step 2]

Entities are plain objects. One spatial grid is shared by all perceptions, and the perception radius is bounded, so cost grows with local density rather than with the square of the population. Step 2 measures and reports the tick time at 1,000 and 5,000 entities (tentative goal: 10 ms at 5,000).

## Navigation, time and observation tools [Step 3]

The navigation core (camera and time control) knows no observation tool. Pause and speed only change when ticks run, never what a tick does: at the same tick, the state is the same at any speed. When the computer cannot keep up, the delay is dropped and the actual speed is shown.

Copies of the torus fill the view, so no edge is visible. Where the view is larger than the world, whatever repeats the centered map is slightly darkened.

An observation tool is a standalone module in `src/ui/tools/` (`src/render/overlays/` for what it draws), registered in the tool manifest, as capabilities are. It has an id, a name, an on/off switch, a default state and an optional shortcut. It reads the simulation and never modifies it. Removing it from the manifest breaks nothing. `src/main.ts` is the only place where core and tools meet.

## Extension points [Later]

| Topic | Principle | Extension point | Introduced |
| --- | --- | --- | --- |
| Event reactions | Damage, death, birth, meal...: capabilities react without knowing each other | Open list of event types; `hooks` in the contract | First capability that reacts |
| Event modifiers | Contributions are added and multiplied before an event applies, so order does not matter | `hooks` | First capability that needs one |
| Commands | Queue applied at the start of a tick, never mid-tick | Phase 1 of the tick | Interventions step, without log |
| Log and replay | Numbered commands; seed + commands = same run | Command queue | Future step |
| Typed-array storage | One column per field instead of objects | Entity storage kept in one module | If measurements require it |
| Web Worker | Simulation off the main thread | `src/sim` has no DOM; commands are serializable | If measurements require it |
| Expression gene | Below a threshold a capability is inactive and free, so capabilities appear and vanish by evolution | An ordinary gene read by the registry | Future step |
| Gene distributions, species | Observe diversity, not only averages; species are genetic clusters | Read-only access to the state | Steps 5 and 6 |
| Hill numbers, invasion tests, coexistence across seeds | Quantify diversity; check that a rare strategy can enter and that none always wins | Same data, outside the engine | Future steps |

No engine rule rewards rarity. Diversity must come from niches, trade-offs and interactions.

## Step 2: minimal visible core

- World, regrowing food, energy ledger, movement, eating, reproduction, death, all displayed.
- Three capabilities as registry modules: `grazing` (eat here), `foraging` (look for food, wander when none is seen), `reproduction`.
- Tests: energy invariant, same seed gives the same run, order independence, and a capability defined in a test that works without any engine change.
- Excluded: event system, commands, attack, species, charts.

## Roadmap

One addition per step, each judged on screen.

| Step | Addition | What you will see |
| --- | --- | --- |
| 2 | Core | Map with rich and poor areas, food that regrows, dots that move, eat, multiply and die |
| 3 | Navigation and time control | Zoom and drag the map without edges; pause, single step, speeds from x0.1 to x10; control bar; empty tool menu |
| 4 | Entity inspector (first observation tool) | Click an entity: energy, genes, scores, current action |
| 5 | Gene distributions | Live histograms that shift or split |
| 6 | Species (measurement) | Colors by species, list with counts |
| 7 | Attack | Entities biting others, remains that can be eaten |
| 8 | Flight | Prey moving away from attackers |
| 9+ | One capability per step (armor, camouflage, poison, ambush, groups, cooperation); order chosen by the user | A new behavior each time |
| Later | Interventions; place in the order chosen by the user | Click to add food or entities |
| As needed | Expression gene, replay, advanced diversity measures, optimization | Defined when the step comes |
