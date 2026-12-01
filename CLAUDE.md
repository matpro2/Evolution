# Evolution

2D evolution simulator. Goal: entities naturally develop varied survival strategies, with no single strategy dominating. See [DESIGN.md](DESIGN.md) for the design principles.

## Stack

TypeScript (strict), CSS, Vite, Vitest, Oxlint. No UI framework. **No new dependency without asking the user first.**

## Commands

- `npm run dev`: start the dev server
- `npm test`: run the tests once
- `npm run typecheck`: type-check everything, then `src/sim/` alone without DOM types
- `npm run lint`: run Oxlint on `src/`
- `npm run bench`: measure the tick time at 1,000 and 5,000 entities
- `npm run build`: type-check, then production build into `dist/`

## Structure

- `src/sim/`: pure simulation. No DOM, Canvas or `window`; must be testable alone. Never imports `render/` or `ui/`.
- `src/render/`: Canvas display. Reads the simulation state, never modifies it.
- `src/ui/`: HTML/CSS panels and controls.
- `src/ui/tools/`: observation tools, one module each, with their manifest `index.ts`; `src/render/overlays/` for what they draw.
- `src/main.ts`: wires everything together.
- `src/sim/config.ts`: engine parameters only; mentions no capability.
- `src/sim/capabilities/`: one file per capability, which declares its own parameters, plus the manifest `index.ts`.
- `src/bench/`: tick time measurement.
- `legacy/`: old version, for understanding intent only. Do not edit, import or copy it.

## Rules

- One step at a time; nothing that was not asked for.
- Fixed-timestep simulation, independent of display; seeded random generator (no `Math.random`, no wall clock in `src/sim/`).
- Every engine parameter lives in `src/sim/config.ts`; every capability parameter lives in the file of its capability. Both need their unit and justification in a comment. Adding a capability = one file + one manifest line.
- The navigation core (camera, time control) knows no observation tool. Every tool is a standalone module registered in the tool manifest (id, name, on/off switch, default state, optional shortcut); removing it from the manifest must break nothing.
- All code, comments, UI and commits in English; replies to the user in French.
- No commit or push unless the user asks.
- End every task with tests, typecheck and build, and describe what the user should see.

## Pace

- Every step produces a result visible on screen that the user can judge (design step 1 is the only exception).
- The core runs and is displayed from step 2: entities that move, eat, reproduce and die.
- After that, each step adds ONE thing, visible and testable.
- No over-engineering: build only what the current step needs. Extension points are described in DESIGN.md, not implemented in advance.
