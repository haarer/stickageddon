# STICKAGEDDON improvement plan

## Goal and constraints

Improve gameplay correctness and make changes delegable to fast, lower-capability coding agents, while preserving the player's experience:

- The published game remains one self-contained `index.html`, playable from GitHub Pages with no runtime dependencies.
- Build tooling, if introduced, must use Node's built-ins only; the generated HTML is the deployable artifact.
- Keep tasks narrow, file-bounded, and testable. One integration owner controls shared contracts and final `index.html` generation.
- Do not let multiple workers edit the same file or generated output at once.

## Findings driving the work

From the current source review:

1. `index.html:97-105`: `P` and `T` toggle on every repeated `keydown`; holding either can pause/unpause or mute/unmute unpredictably.
2. `index.html:386-395`, `index.html:533-550`: staff and axe are rendered, but player attack range/damage are generic. Only stars alter the player's attack mechanic. The README currently promises more weapon impact than the implementation delivers.
3. `index.html:619-631`: knocked-down enemies resolve against the ground only, unlike upright enemies; they fall through platforms.
4. `index.html:1117-1145`: the update uses variable `dt`, while ragdoll initialization and damping assume a 60 Hz update (`index.html:286`, `index.html:303-340`). Ragdolls can vary with display refresh rate.
5. `index.html:1150-1151`: paused frames still advance particles, popups, and ragdolls.
6. The 1,198-line inline script has no automated regression suite. It works as a standalone artifact, but is a poor surface for concurrent patching by small-context agents.

## Recommended sequence

### Phase 0 — Baseline and acceptance harness

**Owner:** integration lead (stronger model). **Workers:** one fast agent may implement the harness in its own new files.

- Record the current game as the visual/behavior baseline. No gameplay changes in this phase.
- Add a dependency-free browser smoke-test harness for: start vs jump, repeated `P`/`T`, weapon pickup/use, platform landing, enemy platform traversal, pause freeze, and death/restart.
- Keep test instrumentation out of production HTML. If private state must be inspected, inject a test-only hook into a test build, never `window.__G` in the shipped page.
- Add a `node --check` step for extracted inline JS or the built script.

**Acceptance:** one command runs syntax + the narrow browser scenarios; production artifact has no test globals or network requests.

### Phase 1 — Create parallel-safe source seams without changing game behavior

**Owner:** one agent only; this is a shared-contract/refactor task, not a parallel task.

- Extract the inline code into small source sections/modules: input/lifecycle, combat/weapons, actors/AI, physics/ragdolls, rendering/effects, and game loop.
- Add `tools/build.mjs` using Node built-ins to assemble those sources into the standalone `index.html`.
- Preserve the current standalone file as the deliverable. GitHub Pages serves the generated HTML; players still need no build step or external assets.
- Document the source-of-truth/build command in README; add a check that a build leaves `index.html` current.

**Acceptance:** rebuilt HTML behaves identically to baseline, remains a single file with inline JS/CSS, and has no external script/style dependencies. Do not mix bug fixes into the extraction commit.
### Source layout and worker ownership

Keep one shared lexical scope by concatenating ordered script fragments inside the existing IIFE; do not introduce browser ES-module imports. Use:

```text
src/index.template.html
src/game/00-core.js
src/game/10-controls-audio.js
src/game/20-state-effects.js
src/game/30-character-render.js
src/game/40-ragdoll.js
src/game/41-platforms.js
src/game/50-combat.js
src/game/60-player.js
src/game/70-enemies.js
src/game/80-world-effects.js
src/game/90-world-ui.js
src/game/91-simulation.js
src/game/92-lifecycle.js
src/game/98-frame-render.js
src/game/99-main-loop.js
tools/build.mjs
index.html                 # generated GitHub Pages artifact
```

The template owns the complete HTML/CSS and a unique inline-script marker. `tools/build.mjs` concatenates the fragments in this order, replaces the marker, and either writes `index.html` or checks it with `--check`. Keep the script wrapper and all behavior in the assembled output; no external runtime assets.

Assign source ownership after the split: 2A → `10-controls-audio.js`, `91-simulation.js`, `92-lifecycle.js`, `98-frame-render.js`; 2B → `30-character-render.js`, `50-combat.js`, `60-player.js`; 2C → `41-platforms.js`, `60-player.js`, `70-enemies.js`; 2D → `40-ragdoll.js`, `99-main-loop.js`. 2B and 2C both need `60-player.js` for combat timing and player/platform physics respectively, so run those tasks in separate waves (2B first, then 2C), never in parallel. The current `41-platforms.js` contains the player factory; 2C may move that declaration into `60-player.js` while adding the shared platform helper. Corpse/ragdoll platform response remains in `40-ragdoll.js` under 2D ownership; 2C must document whether the new actor helper applies to corpses. `tests/smoke.mjs` remains integration-lead-owned because it is one shared runner; workers must not edit it. The integration lead adds test assertions after each worker wave, then runs the affected checks.


> If extraction proves riskier than the near-term fixes justify, keep changes serialized in `index.html`; do not ask several agents to patch the same monolith.

### Phase 2 — Parallel behavior fixes (only after Phase 1 contracts land)

Run each worker wave only with disjoint files and stable interfaces. Assign one worker per task; workers own only the listed source files and do not edit the shared `tests/smoke.mjs` runner. The integration lead adds assertions after each wave and runs checks only when that wave's edits have stopped. The deliberate 2B/2C overlap in `60-player.js` is serialized as specified above.

#### 2A. Input edge handling and true pause

**Files:** `10-controls-audio.js`, `91-simulation.js`, `92-lifecycle.js`, `98-frame-render.js`. The integration lead owns `tests/smoke.mjs`.

- Make pause and mute edge-triggered (ignore auto-repeat keydown).
- Make pause freeze all simulation time, including particles, popups, ragdolls, shake/flash timers, and delayed game-over effects; rendering and the pause overlay continue. Keep frame rendering state-only apart from pause-gated visual timers.
- Preserve Space-to-start and Space-to-jump distinction; startup press must not leak into the first jump.

**Acceptance:** holding P toggles once; holding T toggles once; after pausing, world state is unchanged over a timed interval; Space starts without jumping, then a later Space press jumps.

#### 2B. Weapon mechanics match their presentation

**Files:** `30-character-render.js`, `50-combat.js`, `60-player.js`. The integration lead owns `tests/smoke.mjs`.

- Make staff and axe materially distinct from bare hands, not just drawn differently. Use explicit per-weapon/per-move data for reach, damage, knockback, active timing, and any cooldown.
- Staff: longer, broad sweep. Axe: slower/heavier hit. Shurikens: ranged throw; retain existing limitation if intended (one weapon at a time).
- Drive hit detection and weapon VFX from the same attack definition to avoid a visible hit with no collision or vice versa.
- Refresh README claims only after behavior is implemented.

**Acceptance:** deterministic tests show different reach/damage/timing by weapon; unarmed behavior remains unchanged; drops/pickups swap weapon correctly; no regressions to enemy weapons.

#### 2C. Shared swept collision for all actor states

**Files:** `41-platforms.js`, `60-player.js`, `70-enemies.js`. The integration lead owns `tests/smoke.mjs`.

- Implement a single one-way platform landing helper with a swept crossing test, horizontal overlap, and clear behavior when moving upward or downward.
- Use it for player, standing enemies, and knocked-down enemies. Decide whether corpses also land on platforms; document that choice in the code/tests.
- Preserve ground landing, coyote time, double jump, and enemy hop navigation.

**Acceptance:** high-speed downward crossings land on the correct platform; rising actors pass through; actors outside platform x extents do not land; both upright and knocked-down enemies can land.

#### 2D. Frame-rate-independent simulation/ragdolls

**Files:** `40-ragdoll.js`, `99-main-loop.js`. The integration lead owns `tests/smoke.mjs`.

- Use a fixed-step accumulator (for example 1/60 s) with a bounded catch-up count, or make all integration and damping explicitly `dt`-aware. Prefer fixed-step for the hand-rolled Verlet solver.
- Render once per animation frame; do not let simulation step count depend on the display refresh rate.
- `simulateFrame` consumes queued input edges after each simulation tick; a render frame with zero fixed steps must retain those edges for the next tick, and catch-up ticks must not repeat them.
- Define pause, hit-stop, slow motion, and tab-resume behavior against simulation time; avoid large catch-up bursts after a hidden tab.
- Shared interface: 2A owns `simulateFrame(dt)`, input-edge consumption, and pause-gated `renderFrame(dt)` timers. 2D owns the RAF accumulator: call `simulateFrame(fixedStep)` per tick, then `renderFrame(clampedFrameDt)` once per RAF; do not edit 2A's modules. `simulateFrame` clears queued `pressed` edges after each tick, so zero-step frames retain edges and catch-up ticks consume them only once.

**Acceptance:** same deterministic scenario at 30/60/120 Hz produces equivalent player position, enemy state, and ragdoll bounds within documented tolerances; no spiral-of-death after tab resume.

### Phase 3 — Integration, docs, and release proof

**Owner:** integration lead; no feature agents editing during this phase.

- Run the full targeted browser matrix and syntax/build checks after the final merge.
- Compare against the Phase 0 baseline for input feel, wave progression, and render appearance.
- Update README controls and weapon details to match code; mention source/build workflow while keeping `index.html` the Pages artifact.
- Verify Pages needs no path rewrite: root `index.html`, inline resources, `.nojekyll` retained.
- Remove test-only hooks/artifacts; confirm generated artifact matches source build.

**Acceptance:** clean build; all smoke tests pass; no console errors; Pages artifact has no external requests; working tree has only intended changes.

## Delegation strategy for fast local Qwen workers

The 5090/24 GB VRAM and 64 GB RAM make local fast-agent execution plausible, but the harness will only use that GPU if its model/backend is configured to route inference to the local Qwen/Basalt endpoint; hardware alone does not change agent routing. Verify that connection with one small task before dispatching a wave. Hardware does not remove shared-file conflicts or guarantee that more simultaneous generations increase throughput. Start with **2 workers**, then try 3–4 only if measured throughput improves and each worker has an isolated file. Keep architecture and final integration with the stronger orchestrator.

Use the fast model for bounded implementation and verification, not open-ended design. Each task prompt should include:

1. Exact goal and observable acceptance criteria.
2. Exact allowed files; explicitly forbid editing generated `index.html` unless the task owns the build/integration step.
3. Shared interfaces/data structures and related tests.
4. Non-goals and compatibility constraints (no dependencies, standalone output, no changes to unrelated feel).
5. Ask for a short report: changed files, behavior, checks run, unresolved risks.

Do **not** dispatch all Phase 2 tasks against the current single `index.html`. First establish the source seams, then dispatch 2A–2D in parallel. Merge one task at a time, regenerate the artifact centrally, and run tests only after edits are settled.

### Copyable task prompt template

> Implement **[one named behavior]** in **[allowed source file(s)]** only. Acceptance: **[specific observable cases]**. Preserve the standalone `index.html` output, no external dependencies, and the agreed interfaces in this plan. Do not edit other files or add unrelated cleanup. Run only the checks for this task after your final edit. Report exact changed files, tests/checks and results, and remaining risks. If the interface is insufficient, stop and report the smallest required interface change instead of inventing one.

## Not in the first tranche

- Broad visual redesign or new enemy archetypes: defer until correctness and weapon feel are trustworthy.
- Large framework/engine migration: not justified for the current small static game.
- Performance optimization without a measured bottleneck.
- Concurrent edits to the same module or generated HTML.
