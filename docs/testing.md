# Test tiers and CI

## Partial demolition

Use the [destruction inspector](destruction-audit.md) to review individual pieces, arbitrary wall cuts, repeated dozer passes and collapse frames. The guide includes offline setup, catalog checks and contact sheets.

## Map regression checks

Run `node scripts/stock-trials.mjs --ids=gn-4887398` for a stock Chicago run. Add `--weather=worst` for severe weather, or omit the IDs to cover the atlas. Each JSON line reports objective times, the outcome and vehicle condition. Check outcomes explicitly. The driver uses simulation coordinates, so a win establishes feasibility only.

After `npm run build:dist`, run `node scripts/capture-visibility.mjs` to check rendered markers in severe weather. For the UI flow, restart a map from pause, check a completed task and its bonus, then leave via World Map after a destructive celebration. Confirm the receipt appears once, Sandbox is available on a revisit and neither skipping nor returning to the map triggers another recovery or payout. Check early exit and restart with pending earnings. Both should preserve the original wallet balance.

## Catalog changes

Finish adding or moving package files before starting Vitest. A running worker can retain the previous file list while a later glob sees a new layout. For a catalog mismatch, rerun the buildingJsonLf suite in a fresh process. If generation tests time out during a concurrent build or capture, finish the other work and rerun the affected files with `npm test -- --maxWorkers=1 <paths>` before diagnosing a regression.

Vitest loads the building and landmark files as two separate batches to avoid a module request per file in each worker. The catalog tests compare paths, order and raw contents with ordinary Vite globs. Keep those independent comparisons when changing either loader.

## Automated suites

`npm test` is the local presubmit: deterministic unit tests with a 30-second case budget. Heavyweight work is split so Linux and Windows no longer duplicate multi-minute generation and soak loops.

| Command | Project | What it covers | Where it runs |
| --- | --- | --- | --- |
| `npm test` | `unit` | Fast correctness, including classic/d10 generation smoke | Linux + Windows |
| `npm run test:integration` | `integration` | d30/d100 and campaign generation matrices, renderer draw cache | Linux, plus campaignMaps on Windows |
| `npm run test:soak` | `soak` | Accelerated 20-minute sandbox wreckage | Linux |
| `npm run test:bench` | `bench` | District sim timings and dense-city render samples | Manual / dispatch, not a merge gate |
| `node --test scripts/*.test.mjs` | — | Operational script tests (paths, deploy helpers, capture harness, and a regeneration of every authored building package into a temp directory) | Linux + Windows |
| `npm run check` | — | `tsc` for `src` and `checkJs` for operational scripts | Linux + Windows |
| `npm run test:startup` | — | Built game in Chromium, offline from the title through the first county, including mixer settings and renderer selection | Linux |
| `npm run build:release` | — | [Four-shot title capture](attract-reel.md), encode, verified assets, PWA and two loops in the actual menu | Linux CI runs the stages separately |
| `npm run build` | — | Typecheck, production bundle, initial-JS budget (`npm run build:dist` skips the typecheck when `check` already ran) | Linux + Windows |
| `npx fallow dead-code` / `npx fallow dupes` | — | Unused files/exports, import cycles, copy-paste clones (should report none) | Manual |
| `npm run health` | `unit` + `integration`, script tests | Function complexity and CRAP scored against real coverage (should report none) | Manual |

For a production size check, set `FACEBOOK_PAGE_URL` to the public page URL, `DEPLOY_SHA` to the full commit hash and `VERCEL_ENV` to `production` before running `npm run build`. Without that value the bundler removes the menu link and its icon, so a local build can pass the initial JavaScript budget while the release fails.

See [Production JavaScript budget](bundle-budget.md) for the title, mixer, atlas and gameplay limits. Run `npm run test:startup` after building to include deferred imports and verify that a fresh tab can play offline after installation.

CI and the title-screenshot workflow run on every pull request, not only pull requests into `main`. A stack layer whose base is the previous feature branch still gets Linux and Windows checks and, for an internal PR, its own preview. Fork PRs are not deployed.

Windows keeps the required check name `windows`. It is a representative smoke covering unit tests, script tests, the two-mode campaign matrix, production build and PWA verification. The Windows gate requires every unit shard, `windows-checks` (types, scripts and campaign maps) and `windows-build` (production bundle and PWA). A serial build used to wait for independent checks. Compare both the bundle step and the end of the Windows gate when changing this split. That still catches numerical drift on the classic/d10 lots, path separators in Node scripts, and filesystem layout of `dist/`. It does not rerun d100 campaign matrices or the soak.

The Linux and Windows unit suites start alongside the builds. Five Linux and six Windows runners each take a share of the files for their OS. Each runs two Vitest workers so CPU-heavy simulations contend less with concurrent imports. Every runner uses the same Vitest project, isolation, timeouts and slow-test warnings as local `npm test`. Reproduce one Linux share with `npm test -- --config vitest.shards.config.mjs --maxWorkers=2 --shard=1/5` or one Windows share with `npm test -- --config vitest.shards.config.mjs --maxWorkers=2 --shard=1/6` on that OS.

Vitest discovers the files. The sequencer groups the four game suites on one runner so its two workers share the compiled game modules. Each file keeps its own environment. The grouping applies only when every shard can still take a file. The sequencer charges the full estimate for those suites before assigning the remaining files longest first to the lightest runner, using the path to break ties. To rebalance, update `scripts/unit-durations.json` from the median per-file times over three green runs on both operating systems, in milliseconds as `[Windows, Linux]`. Keep files taking at least 1.5 seconds on either. New and shorter files get a default weight plus the cost of starting a worker and loading modules. Estimate per-file overhead on each OS by summing collection, environment and preparation times and dividing by the number of files across those runs. Keep shard numbers consecutive from 1 in each matrix. When comparing changes, report both per-case warnings and the first-to-last test span for each OS. Check the longest required path through deploy separately. For Windows reruns, use the same directory and a direct npm install for both revisions. A directory junction changes import costs.

Seven `reel-shots` workers capture four slots in parallel, splitting the wide shot into four consecutive ranges. The `attract-reel` job verifies and joins their outputs. Only then do the final Linux build and its browser checks start. The interface job compares the installed title assets with that run's verified cut and checks playback and reduced motion.

The interface and privacy runners prepare the pinned Chromium headless shell and FFmpeg alongside compilation. On a cache hit, a real headless launch and screenshot verify the runner can use the shell. If that fails, install the Linux dependencies. Cache misses and the published title screenshot still use full provisioning. They wait for the successful `build` job in the same workflow run before fetching `game-build`. Keep the check in both jobs when changing the composite action. The title screenshot builds its own game. Compare elapsed time through deployment, including queue time, since browser preparation now overlaps the build.

Deployment uses the verified artifact, the scripts and the root version manifest. Keep publishing scripts usable with Node alone. Test in a fresh folder containing just `scripts/` and `package.json` with `node --test scripts/deploy-vercel.test.mjs scripts/configure-github-domain.test.mjs scripts/facebook-metadata.test.mjs scripts/github-redirect.test.mjs`.

Measure the first replay separately from subsequent recordings. Include cold module loads in the timing. The game tests use happy-dom with the same Vite transform mode as the simulation tests so a shard can reuse compiled modules. Start on the recorded site, restore any temporary layout override before generating a regional recording, and keep the independent replay rebuild. Compare slow cases by file and full test name across both operating systems and retain the same comparison group between revisions.

For identity assertions on large graphs, compare references with `Object.is`. Vitest 3 also attempts deep equality on different objects in a negated `toBe`, even when the assertion passes.

Use fresh fixtures for the state a test mutates. Contract tests can stand just the real landmarks and transit with `missionTestTown`. Use full generation for geometry, site art, feature snapshots and regional recordings. Keep the complete catalog in discovery and capacity tests.

A session test should verify the actual seed and level definition sent to generation. Keep paired builds, geometry, road reachability, headquarters, density and lot validation together in `campaignMaps.test.ts`. Reproduce the cross-platform subset with `npm run test:integration -- src/world/campaignMaps.test.ts`. The Linux campaign layout matrix separately checks the raw generator twice per unique input, plus full validation for the remaining seeds.

Use `missionStreets` for destructive scenarios that need the real plan and roads. When the fitted ground matters, use `missionOnSurvey` to copy the surface, terrain and grade together. Use `testCrossroads` for dispatch or lane logic. Keep full maps for route, placement and replay assertions. Share a survey only between read-only checks. If the scenario changes the site, give it fresh state. Keep slow warnings visible at 300 ms.

For dispatch rules, advance `stepAuthority` and `stepTraffic` in that order at every fixed tick. Verify that units actually enter and let the world index new roadblocks. Use `stepWorld` throughout when movement frees an entrance or changes a post, including Guard waves, pursuit and replay. Compare admissions, active units, queues and HQ state on every tick before narrowing a simulation. A final count alone can miss a vehicle stuck at an entrance.

When optimizing a survey, compare the same seeds and seasons, including road points, placements and ordered validation findings. Keep spatial indexes local to the pass that owns the geometry. A new survey must see moved lots and changed roads.

Run `node scripts/verify-privacy.mjs` after a preview build to execute both privacy suites sequentially. The `cross-tab` suite keeps the game and settings tabs in one context for real storage events and telemetry timing. The `isolated` suite covers production visibility, prior consent, mobile layouts, unavailable storage and test maps. CI gives each a separate software renderer. The `privacy` check requires both suites.

The `test` check requires all Linux unit jobs plus both TypeScript checks, soak and script tests. The Linux type checks run alongside bundling, so they still gate deployment without holding up the browser tests. The `windows` check requires all Windows unit jobs plus typechecks, scripts, build and PWA verification on Windows. Linux `integration` runs independently. The Linux `build` uploads `game-build` for `privacy-browser` and `interface`. Deployment waits for all these checks. New PR pushes supersede running checks on the same PR. Pushes to `main` always finish.

`scripts/verify-release.mjs` takes comma lists so one runner shares a single preview: `RELEASE_TEST_SUITE=binder,menus,hud` runs suites in order. CI runs the offline startup check and HUD instrument suite together on separate servers, waits for both exit codes, then runs the menu suite alone with the built game. Run `binder`, `coverage`, `seasons`, `ice` and `performance` locally when touching the debug binder, seasons, or frame cost (season, ice and crop rules are also covered by `src/world/season.test.ts`). The per-width layout suite (`verify-open-issues.mjs`) was removed: it took 7–20 minutes per runner, mostly redrawing the frozen game on a software GPU, to check debug-binder reachability. Playwright Chromium comes from the Actions cache through `.github/actions/setup-playwright`, keyed on the installed Playwright version. Benchmarks print timing lines and are excluded from ordinary correctness jobs; run `npm run test:bench` when investigating frame or debris cost.

`scripts/capture-exterior-realism.mjs [name-filter]` captures 1080p review shots for the building exterior and climate work: focused test pads (rooftop kits, facades and regional dress on one building, `testAsset=building:<id>`), driven shots in which the dozer rams a pad's building so the roof plant comes down, and whole towns in Sonoran, canyon, Gulf, plains, alpine and temperate counties in several seasons and skies. It drives the production build, so run `npm run build:dist` first, hides the HUD and binder, and writes PNGs to `artifacts/exterior-realism/` (gitignored). Like the other captures it is measurement for a human reviewer, not a test; visibility and stability tests cannot establish artistic quality.

The previous Vitest worker-source rewrite (`scripts/vitest-rpc-timeout*.mjs`) is gone. Unit and integration files run in parallel across the runner's cores, in CI as well as locally. Soak and bench keep a single worker so their timings are not starved by sibling files. The unit project uses `scripts/unit-progress.mjs` to yield between cases after a second of work. A whole file of synchronous cases can otherwise starve worker acknowledgements, even when each case passes. Any case that computes for most of a minute must yield with `pumpVitestRpc()`, as soak and the long campaign-generation matrices do, so birpc ACKs stay under 60s.

On slower machines, run gameplay capture and video encoding separately from `npm test` to reduce CPU contention. If county or replay checks time out, isolate them with `npm test -- src/game/Game.test.ts src/game/GameReplay.test.ts --maxWorkers=1` and compare with the clean Linux and Windows checks before diagnosing a regression.

Expected local budgets: unit cases finish in seconds; integration can take a few minutes; soak is the long simulation; bench is measurement-only.

`npm run health` collects V8 coverage (Vitest for `src/`, c8 for `scripts/` and `.claude/hooks/`), merges it into `coverage/coverage-final.json`, and runs `fallow health --coverage` on it. Without coverage, fallow estimates it and flags any untested function at cyclomatic 5 or more. A full run takes about 15 minutes; `-- --quick` collects unit coverage only, and `-- --reuse` rescores the last coverage after an edit. A few timing-bounded generation tests time out under instrumentation; that does not affect the scores, and `npm test` stays the correctness gate.

DOM code (HUD, menus, binder panels, privacy dialogs, and the game shell) is tested in happy-dom: start the test file with `// @vitest-environment happy-dom` and import `src/render/domTestShims.ts` for the browser APIs happy-dom lacks. The game shell test stands in for the Pixi `Application` and the ticker, then drives `frame()` by hand.

`.fallowrc.jsonc` tells fallow which files run directly (`scripts/*.mjs`, `.claude/hooks/*.mjs`) so their exports count as used. When a new operational script is only invoked by path, it is covered by that glob; a script in a subdirectory needs its own entry.

### Reading the PR timing report

The unit performance job runs after the Windows and Linux unit jobs. It reads their Vitest logs and writes the comparison to the Actions run summary. Internal PRs also get one comment that updates with each tested head. It previews the ten slowest new warnings per OS and links to the complete tables. Forks get the Actions summary only. The report runs independently of deployment and warnings are advisory.

A case is **newly slow** when Vitest flags it over 300 ms on one OS and the latest earlier successful sharded push to `main` did not flag the same file and full case name on that OS. Vitest decides before rounding the displayed milliseconds. A new or renamed case can appear here. A removed or renamed case can also leave the warning list, so check the test counts before interpreting a drop. A test changing shards keeps its identity.

The history column counts warnings in up to three successful main runs. For cases flagged in all three, the report shows the five largest increases over their median. Faster cases have no individual timing in the default output. With no compatible baseline the report shows current totals only. Missing shards, repeated files and incomplete counts must be investigated before interpreting the comparison.

Revisit the named cases first, especially ones newly slow on both systems. Reproduce with the unit command above and the file path, then compare the same CI shards. Keep the threshold and full assertions. If a Vitest upgrade changes output, update `scripts/unit-performance.mjs` and replay its tests with `node --test scripts/unit-performance.test.mjs` before relying on the report.

## Recorded playthroughs

The Debug binder's **Record Playthrough** closes the binder, restarts the current site (a Time Challenge level restarts like Restart Site), and captures every fixed step from the first frame. A blinking **REC** badge stays on screen; **Stop** on the badge, **Stop Recording** in the binder, or any restart, new layout or site change finishes the capture. The payload (`src/debug/playthrough.ts`, format `permit-denied-playthrough` v1) holds:

- the setup that rebuilds the site: session rules (mode, level, seed, season, biome, effects, test map), the campaign run, and the career loadout (stats and attachments) the run used;
- the drive control applied on each step (`[step, throttle, steer, blade]`, change entries only), so keyboard and touch record the same way;
- discrete actions with the step they happened before: attachment presses (**Q** / **Shift**), Home Yard range resets (**T**), the resubmission fee that was charged, and **V** road cars;
- an end-state digest: cash, elapsed, dozer pose, heat and track, rubble count and mass, cell states and total cell HP.

The last capture is kept in `localStorage` (`pd.playthrough.last`); **Save File** downloads it as JSON and **Load Replay…** opens one. **Replay Last** rebuilds the site and feeds the recorded steps. Live keyboard, touch, attachment, resubmission and road-car input are ignored during a replay. Recordings are format version 2; version 1 files (which carried in-run upgrade picks) no longer load. The badge shows progress with **Pause**/**Play**, **Restart**, **Perf** (the timing overlay) and **Exit**. Replay runs at real 60 Hz pacing, so the perf overlay reads like live play. Freeze Simulation and Step One Frame step it one recorded frame at a time. When every step has run, the simulation holds and the badge reports **MATCH** or **DRIFT** with the fields that differ.

Replay is exact on the same build: same seed, same steps, same floating-point results. A recording made on another build may drift once simulation code changes; the payload names its build. Debug-bridge pose edits (`setDozerPose`, `lookAtWorld`) and test-yard edits are not recorded.

Automation drives the same flow through the debug bridge:

```js
__pd.startRecording();               // restart the site and capture
const run = __pd.stopRecording();    // payload, also kept as the last playthrough
__pd.replayPlaythrough(run);         // object or JSON text; omit to replay the last one
__pd.playthroughStatus();            // { state, step, steps, paused, done, drift, ... }
__pd.playthroughControl('pause');    // 'play' | 'pause' | 'restart' | 'exit'
```

`drift: []` once `done` is a match. `src/game/GameReplay.test.ts` records a ranch demolition from the binder and checks that its replay matches. Long holds and playback can use several fixed ticks per display frame. Count actual simulation ticks at each input edge because the frame budget can drop time on a busy runner. Keep per-frame controls at 60 Hz and check for actions after the last recorded tick.

### Daylight captures

Run `node scripts/capture-daylight.mjs` for the 1600 × 900 review matrix. Pass a name regex such as `'^suburb|^chicago'` to narrow it. The script starts its own Vite server, holds the game ticker and records seed, framing, weather, stage and page errors in adjacent JSON files under `artifacts/daylight/after`. Set `CAPTURE_OUT` to keep runs separate. For a reference run, use the same script in the reference checkout with `BASELINE=1` to skip alternate skies.

`MOTION=1 node scripts/capture-daylight.mjs '^dozer$|^collapse$'` samples forward driving input and fixed simulation steps. The tower case damages ground-floor supports once and waits for the simulated drop to settle. Set `TIMING=1` on the default suburb, street and Chicago captures for 8 warmups and 24 measured frames. The browser probe counts WebGL draws, samples timer queries when available and synchronizes with a one-pixel readback. Report it separately from normal animation cadence and the Node render-preparation benches.

## Repeatable browser measurements

Use the [performance laboratory](performance-lab.md) for matched production and development runs, traffic and collision stress, fixed-step comparisons and restart isolation. Run `npm run perf -- --list` to list the scenarios.
