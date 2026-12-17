# Stickageddon improvement activity ledger

This ledger tracks the improvement-plan work separately from the game's runtime. Usage snapshots come from `omp stats --json`; archive transcripts/calls provide session turns, agent identities, and tool-call counts.

## Accounting rules and limits

- Record before/after snapshots per phase or delegated wave: main-agent and subagent requests, input/output tokens, cached-input tokens, costs, elapsed wall time, tests, and changed files.
- `omp stats` provides exact provider-reported token totals split by `agentType` (main/subagent) and model, but not a token breakdown per individual subagent. For parallel waves, token counts are exact only at category/model wave level. `archive.calls` identifies each worker's tool calls and task label; child transcript turn counts are not separately addressable here, so record tasks/reports and mark individual turns unavailable rather than infer them.
- OMP statistics are installation-wide and may include other concurrent sessions. Deltas are attributable to this activity only when no unrelated OMP work overlaps the snapshot interval. Baseline values below are cumulative and include earlier OMP/Basalt setup and benchmark requests; they are not Stickageddon-only totals.
- Distinguish model requests from conversation turns: multiple model requests may occur within one parent or worker turn.

## Baseline

Captured 2026-12-17 17:54:15 UTC, immediately before dispatching the Phase 0 worker. Project files were unchanged except the pre-existing untracked `IMPROVEMENT_PLAN.md` and this requested ledger.

| Agent category / model | Requests | Input tokens | Output tokens | Cached input tokens | Cost |
|---|---:|---:|---:|---:|---:|
| Main agents, all models | 633 | 2,734,197 | 699,316 | 78,428,707 | $0.18197837 |
| Subagents, all models | 130 | 1,287,640 | 21,437 | 1,339,542 | $0.00 |
| Qwen4-35B-A3B / Basalt | 130 | 1,287,640 | 21,437 | 1,339,542 | $0.00 |

### Phase 0 in-progress usage checkpoint — 2026-12-17 18:02:18 UTC

The Phase 0 worker was still running. Cumulative OMP counters at this checkpoint:

| Agent category / model | Requests | Input tokens | Output tokens | Cached input tokens | Cost |
|---|---:|---:|---:|---:|---:|
| Main agents, all models | 638 | 2,762,667 | 708,140 | 79,068,825 | $0.19563855 |
| Subagents, all models | 177 | 1,347,436 | 114,993 | 4,525,050 | $0.00 |
| Qwen4-35B-A3B / Basalt | 179 | 1,399,298 | 115,358 | 4,609,346 | $0.00 |

Since the Phase 0 baseline, the subagent category had made 47 additional model requests; the Basalt model counter had increased by 49. The worker's live status reported 56 requests at 18:02:18, so use the final snapshot for the completed total.

## Phase 1 build contract

Preserve the single-page game by concatenating ordered fragments inside one IIFE. The Qwen4 worker extracted the original script; integration review found that its contiguous slices crossed the simulation/render/main-loop boundary, so I separated those at whole-function boundaries and moved lifecycle declarations to `92-lifecycle.js`. `scheduleGameOver()` now contains the existing wall-clock timeout unchanged, giving Phase 2A an isolated lifecycle seam. `tools/build.mjs` writes/checks root `index.html`; no runtime imports or external assets. These boundary-only edits still require browser smoke proof; Phase 1 contains no intended gameplay fixes. `tests/smoke.mjs` remains integration-lead-owned.
### Phase 1 start usage snapshot — 2026-12-17 18:21:10 UTC

| Agent category / model | Requests | Input tokens | Output tokens | Cached input tokens | Cost |
|---|---:|---:|---:|---:|---:|
| Main agents, all models | 663 | 2,822,012 | 754,305 | 83,542,728 | $0.26939458 |
| Subagents, all models | 228 | 1,417,766 | 137,627 | 10,099,897 | $0.00 |
| Qwen4-35B-A3B / Basalt | 230 | 1,469,628 | 137,992 | 10,184,193 | $0.00 |

### Phase 1 completion — 2026-12-17 18:48:02 UTC

- Worker `stickageddon-phase1-source-split` (Qwen4-35B-A3B/Basalt): 26 tool calls (8 bash, 4 write, 2 edit, 11 read, 1 grep); first/last calls 18:21:56–18:28:51 UTC (about 6m55s). Its original extraction rebuilt the prior HTML byte-for-byte, with no runtime dependencies.
- Integration review found its slices crossed the simulation/render/RAF function boundaries. I separated `simulateFrame`, `renderFrame`, lifecycle, and `loop` into their assigned modules, moved input-edge clearing into `simulateFrame` for fixed-step semantics, and routed the existing death timeout through `scheduleGameOver()`. These are structure-only seams; the timeout remains wall-clock until Phase 2A.
- An accidental duplicate worker (`stickageddon-phase1-source-split-2`) was stopped before edits: 9 read-only tool calls (5 read, 3 bash, 1 write) over about 1m24s. No files changed. The 20-call worker guardrail was exceeded by the completed worker (26 calls); use narrower bounded tasks for later waves.
- Final checks after the boundary edits: `node tools/build.mjs` wrote 50,071 bytes / 1,208 lines; `node tools/build.mjs --check` passed; `node tests/smoke.mjs` reported the same 4/7 as baseline. The three failures remain P/T auto-repeat, knocked-down enemy platform landing, and pause freeze; no new boot or syntax failure. `drawPlayerAttack()` now lives beside character rendering so Phase 2B can bind VFX to combat definitions without sharing `98-frame-render.js`.
- Usage delta from the 18:21:10 snapshot: main +43 requests, +138,239 input, +65,532 output, +4,951,887 cached input, +$0.09610877; subagent category +29 requests, +150,569 input, +133,657 output, +1,260,758 cached input, $0.00; Basalt Qwen4 model counter +30 requests, +150,973 input, +133,914 output, +1,315,618 cached input. The model and agent-type request counters differ by one.
- Archived tool-call counts through 18:48:02 UTC: main 58; completing worker 26; stopped duplicate 9. `omp stats` does not expose exact per-agent token splits; subagent token figures are aggregate across both tasks.

### Phase 1 end / Phase 2 Wave A start usage snapshot — 2026-12-17 18:48:02 UTC

| Agent category / model | Requests | Input tokens | Output tokens | Cached input tokens | Cost |
|---|---:|---:|---:|---:|---:|
| Main agents, all models | 706 | 2,960,251 | 819,837 | 88,494,615 | $0.36550335 |
| Subagents, all models | 257 | 1,568,335 | 271,284 | 11,360,655 | $0.00 |
| Qwen4-35B-A3B / Basalt | 260 | 1,620,601 | 271,906 | 11,499,811 | $0.00 |

### Phase 2 Wave A start usage snapshot — 2026-12-17 18:50:19 UTC

| Agent category / model | Requests | Input tokens | Output tokens | Cached input tokens | Cost |
|---|---:|---:|---:|---:|---:|
| Main agents, all models | 711 | 2,969,109 | 826,466 | 89,152,979 | $0.37628729 |
| Subagents, all models | 257 | 1,568,335 | 271,284 | 11,360,655 | $0.00 |
| Qwen4-35B-A3B / Basalt | 260 | 1,620,601 | 271,906 | 11,499,811 | $0.00 |

### Phase 2 Wave A completion — 2026-12-17 19:02:46 UTC

- 2A worker `stickageddon-phase2a-input-pause`: 10 tool calls; 2B worker `stickageddon-phase2b-weapons`: 13 tool calls. Their tool-call spans were about 56s and 40s respectively. Subagent counters increased by 15 requests total; individual token allocation is not exposed.
- Parent integration: adjusted `endAtk()` so per-weapon cooldown starts after the attack animation instead of expiring during it; expanded the shared smoke harness for weapon reach/damage/timing/cooldown, pause-frozen ragdolls/effects, and paused death deadlines.
- Checks after the final Wave A code/test edits: build wrote 53,468 bytes / 1,271 lines; `node tools/build.mjs --check` passed; `node tests/smoke.mjs` passed 7/8 scenarios. P/T repeat, weapon mechanics, pause freeze, and death/restart now pass; the remaining failure is the planned knocked-down enemy platform landing (2C).
- Usage delta from the 18:50:19 snapshot: main +17 requests, +60,269 input, +36,813 output, +2,718,252 cached input, +$0.05161592; subagent category +15 requests, +62,272 input, +24,339 output, +339,337 cached input, $0.00. The Basalt Qwen4 model counter matches this wave's subagent delta.
- Archived tool-call counts for 18:50:19–19:02:46 UTC: main 22; 2A worker 10; 2B worker 13. No checks were run by the workers; the parent ran the integration checks after both finished.

### Phase 2 Wave A end usage snapshot — 2026-12-17 19:02:46 UTC

| Agent category / model | Requests | Input tokens | Output tokens | Cached input tokens | Cost |
|---|---:|---:|---:|---:|---:|
| Main agents, all models | 728 | 3,029,378 | 863,279 | 91,871,231 | $0.42790321 |
| Subagents, all models | 272 | 1,630,607 | 295,623 | 11,699,992 | $0.00 |
| Qwen4-35B-A3B / Basalt | 275 | 1,682,873 | 296,245 | 11,839,148 | $0.00 |

### Phase 2 Wave B start usage snapshot — 2026-12-17 19:04:44 UTC

| Agent category / model | Requests | Input tokens | Output tokens | Cached input tokens | Cost |
|---|---:|---:|---:|---:|---:|
| Main agents, all models | 731 | 3,035,286 | 869,131 | 92,460,829 | $0.43731599 |
| Subagents, all models | 272 | 1,630,607 | 295,623 | 11,699,992 | $0.00 |
| Qwen4-35B-A3B / Basalt | 275 | 1,682,873 | 296,245 | 11,839,148 | $0.00 |

### Phase 2 Wave B + Phase 3 final usage snapshot — 2026-12-17 19:28:02 UTC

| Agent category / model | Requests | Input tokens | Output tokens | Cached input tokens | Cost |
|---|---:|---:|---:|---:|---:|
| Main agents, all models | 772 | 3,189,184 | 931,083 | 96,833,871 | $0.52741221 |
| Subagents, all models | 316 | 1,720,584 | 334,287 | 13,032,645 | $0.00 |
| Qwen4-35B-A3B / Basalt | 320 | 1,773,254 | 334,984 | 13,213,358 | $0.00 |

### Phase 2 Wave B and Phase 3 completion

- Parallel workers started at 19:05:28 UTC. `stickageddon-phase2c-platform-collision` (Qwen4/Basalt): 17 tool calls (1 bash, 3 edit, 1 write, 3 grep, 9 read), 19:05:32–19:06:15 UTC; no tool errors. `stickageddon-phase2d-fixed-step` (Qwen4/Basalt): 39 calls (11 bash, 5 edit, 8 grep, 14 read, 1 write), 19:05:32–19:07:27 UTC; 2 tool errors. Its 39 calls exceeded the 20-call task guardrail; the bounded task completed and its code was integrated/tested.
- 2C changed `41-platforms.js`, `60-player.js`, `70-enemies.js`: shared swept one-way landing for player and upright/falling enemies; retained ground, coyote/double jump, enemy hops; ragdoll vertices retain their separate platform collision. 2D changed `40-ragdoll.js`, `99-main-loop.js`: fixed 1/60 s simulation, at most 4 catch-up steps per RAF, bounded frame dt/tab-resume, one render per RAF, zero-step input-edge retention.
- Parent integration changed `tests/smoke.mjs` and `README.md`; `node tools/build.mjs` generated `index.html` at 57,927 bytes / 1,349 lines. Chromium visual check opened the local file and showed the title and active arena. `.nojekyll` exists.
- Final checks: `node tools/build.mjs --check` passed; `node tests/smoke.mjs` passed 11/11 scenarios (including 30/60/120 Hz equivalence, zero-step Space edge retention, ≤80 ms simulation advance after a synthetic 5 s tab gap, swept high-speed landing, upward pass-through, and x-outside miss). All three rates produced player x=240.33, enemy state `idle`, and identical ragdoll bounds `[224.4, 258.7, 218.4, 221.0]`. Production hygiene found no test globals, external assets, or network APIs.
- README now documents controls/weapons, the source/build workflow, and GitHub Pages setup via Settings → Pages → deploy from a branch → `/(root)`; root `index.html` remains the Pages artifact.
- Usage delta from the 19:04:44 UTC Wave B start snapshot to this 19:28:02 snapshot: main +41 requests, +153,898 input, +61,952 output, +4,373,042 cached input, +$0.09009622; subagent category +44 requests, +89,977 input, +38,664 output, +1,332,653 cached input, $0.00; Qwen4/Basalt model +45 requests, +90,381 input, +38,739 output, +1,374,210 cached input, $0.00. The category/model request counters differ by one. As before, costs and token totals are installation-wide; no unrelated OMP work was observed during this interval.
- Archived calls from 19:04:44–19:28:02 UTC: parent 53 calls (5 errors), 2C 17 (0 errors), 2D 39 (2 errors). Parent recorded 0 new user messages in that interval. The two child task/session turn counts and per-child token/request allocations are unavailable; category/model totals above are the exact reported aggregates. Tool-call span covers the whole Wave B + integration interval; no separate usage snapshot was taken immediately at worker completion.
- Accounting scope closes at the 19:28:02 snapshot. Final ledger-bookkeeping calls after that checkpoint are intentionally excluded; implementation, tests, and worker activity are included.

### Phase 0 completion — 2026-12-17 18:11:54 UTC

- Baseline screenshot: `/tmp/stickageddon-before.png` (960×540).
- `node tests/smoke.mjs`: hygiene, inline-script syntax, test-build boot, start/jump, weapon pickup/throw, platform landing, and death/restart passed. P/T repeat, knocked-down enemy platform landing, and pause freeze failed as expected from the plan's baseline findings. These failures are target behavior, not harness failures.
- Worker: `stickageddon-phase0-smoke-harness`, Qwen4-35B-A3B/Basalt, 666 s wall time; 104 tool calls (64 bash, 25 edit, 12 read, 2 write, 1 wait). The final harness uses Node's built-in WebSocket; its P/T events send `autoRepeat: true`. No production file was changed.
- Usage delta from the 17:54:15 baseline: main +22 requests, 68,031 input, 29,689 output, 3,469,250 cached input tokens, $0.0563401; subagents +98 requests, 130,126 input, 116,190 output, 8,760,355 cached input tokens, $0.00. The Basalt model counter rose by 100 requests, two more than the `subagent` category; OMP's model and agent-type aggregates do not fully align.
- Updated the user-level worker instructions to cap narrow tasks at 20 tool calls and two implementation/debug iterations after this run; task prompting and integration review remain the safety boundary.

## Work log

| Phase / wave | Start–end (UTC) | Parent turns / model requests | Subagent tasks / model requests | Input / output / cached tokens (main; subagent) | Checks and outcome |
|---|---|---|---|---|---|
| Phase 0 — baseline and acceptance harness | 17:54:15–18:11:54 | 1 user turn / 22 model requests / 33 tool calls | 1 worker / 98 model requests / 104 tool calls (64 bash, 25 edit, 12 read, 2 write, 1 wait) | 68,031 / 29,689 / 3,469,250; 130,126 / 116,190 / 8,760,355 | Screenshot captured; harness run 4/7 scenarios pass, with the three planned baseline defects exposed |
| Phase 1 — parallel-safe source seams | 18:21:10–18:48:02 | 1 user turn / 43 main model requests / 58 tool calls | 1 completed worker + 1 stopped duplicate / 29 subagent-category requests / 35 tool calls | 138,239 / 65,532 / 4,951,887; 150,569 / 133,657 / 1,260,758 | Build + `--check` pass; smoke 4/7, same three baseline failures |
| Phase 2 Wave B + Phase 3 integration | 19:04:44–19:28:02 | 0 new user turns / 41 main requests / 53 tool calls | 2 workers / 44 subagent-category requests (Qwen4 +45) / 56 worker tool calls (17 + 39) | 153,898 / 61,952 / 4,373,042; 89,977 / 38,664 / 1,332,653 | Final integration proof 11/11; see completion notes above |
| Phase 2 Wave A — input/pause + weapons | 18:50:19–19:02:46 | 0 new user turns / 17 main model requests / 22 tool calls | 2 workers / 15 subagent requests / 23 tool calls (10 + 13) | 60,269 / 36,813 / 2,718,252; 62,272 / 24,339 / 339,337 | Build + `--check` pass; 7/8 scenarios pass; only platform landing remains |
| Phase 3 — integration and release proof | Included in 19:04:44–19:28:02 Wave B/final interval | 0 new user turns / included above | No new agents | Included above | Build check and 11/11 browser smoke pass; Pages root, `.nojekyll`, README and live render verified |
