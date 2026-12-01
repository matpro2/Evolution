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

## Open questions
