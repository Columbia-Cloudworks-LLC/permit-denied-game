# Performance laboratory

Run from a clean checkout with the repository's Node version and Playwright browsers. Nothing in `scripts/perf/` is imported by the game. Keep the server in one terminal and run the lab in another. Results and optional PNGs land in the ignored `artifacts/` tree.

## Maximum Chaos

Use a fresh build tag for each revision. From the repository root, run the first pair before editing the engine, then run the second pair on the same host after editing. Keep the harness files identical. The optional `--edge` runs installed Edge with D3D11 on Windows. Omitting it selects Chromium with software rendering. Record the reported renderer and avoid running tests or builds during measurement.

```sh
node scripts/perf/build-chaos.mjs before
node scripts/perf/chaos.mjs before --edge
node scripts/perf/build-chaos.mjs after
node scripts/perf/chaos.mjs after --edge
node scripts/perf/compare-chaos.mjs before after
```

The build command injects local probes into its own Vite output under `artifacts/chaos`. Never publish this build. The runner opens it only over loopback. The normal Vite build has no test bridge. Use `--live-only` or `--check-only` for a single pass and `--standard-only` or `--strict-only` for one workload.

The Midtown overview uses the rush preset and the nearest 40 eligible cores with a 1.2 second warning. Advance dispatch 24 ticks and warm up 16 stationary frames. Breach each target's ground floor, shorten the warning to one tick, then set off eight propane blasts at eight burning sites. Fall durations and pile pulses stay unchanged. The measured interval includes the initial release.

- **Standard** retains ordinary game limits. It measures the cost of the existing experience.
- **Strict** adds `preserveEffects=1` to the session URL. While loading a town, full preservation allocates a reserve based on the number of core ground cells. County session links keep the preservation flag when the game rewrites the URL, so a refresh keeps the same limits. The reserve target is 60 slots per cell, up to 81,920 including existing particle slots. Spare objects stay outside both live lists until requested. Both pools can keep growing after the reserve is exhausted. Debris skips budget conversion and distance cleanup. Fire draws without the normal screen budget. This mode can require substantial memory. Particles still expire or leave surface marks, pieces can physically shatter, and upper floors still deliver the game's authored mass pulses.
- **Timing** covers at least 30 wall-clock seconds. Each frame interval runs from one animation callback to the next, including the callback after the last draw. The game receives at most 50 ms per callback. Inspect clamped time, discarded simulation time, and ticks completed. Compare both the full run and frames where all 40 cores are falling and submitted. The nearest-rank percentiles include the release. Timing includes the tracing overhead.
- **Memory** estimates JavaScript allocation from positive heap growth between consecutive main-thread V8 collections. This excludes the tails outside the first and last collections, native memory and GPU storage. Collection durations and GPU query times are separate from CPU and frame intervals. The GPU timer covers the final Pixi render. It may be unavailable or disjoint.
- **Parity** uses an independent 60 Hz fixed-step replay. It renders every tick through 120, then advances between later checkpoints. The comparator checks eight PNGs per mode, live and submitted counts, body IDs, material arrays, and state fingerprints. It returns a failure for any differing pixel or state, missing strict effect, or incompatible workload. A desktop trace cannot establish a mobile frame-rate guarantee.

### Checking the release build

Before shipping a renderer change, run `npm run test:startup` on the release build with its matching reel, full deployment SHA and public metadata. A local build can leave a few hundred bytes of apparent headroom that the release metadata consumes. Check cumulative gameplay bytes as well as the size of each script.

### Checking long frames

Pair each cold launch with the other build and repeat in reverse order. For each mode, report P99 from both full runs and check the counts for all 40 towers falling. Keep strict and standard results separate. For each frame, intersect every main-thread collection with the frame interval and take the union of those overlaps. Several short collections can together exceed 16.6 ms even if the longest event looks safe. Inspect the release frame separately from steady play. A GC event overlapping a slow frame does not explain all of its time.

Run allocation sampling separately from timing. Compare the same fixed ticks for the release, falling and settlement phases. Include collected objects and keep startup separate. Moving storage to town loading can reduce the cost of a hit while increasing retained memory. Observe the first load on the target device before enabling full preservation by default.

### Renderer checks

Use Strict when checking a renderer change. Compare matched simulation ticks as well as wall time. A faster build can advance past the collapse during the same 30-second interval. Check the all-falling frame count, release cost and longest collection alongside the percentiles. Run the pair again in reverse order on a shared machine. Avoid building or running other tests while recording frame times.

Compare the frames with both `falling === 40` and `shown === 40` separately. Report the sample size, nearest-rank P99 and the release and second frame for each timed run. Match each main-thread GC interval to its frame, clipping at both frame boundaries and merging overlaps. Also inspect the individual events. A frame can lose a full budget across several short collections. For a long second texture upload, check compositor and raster work from the first payout in a separate trace. Compare the cash HUD at rest before and after the payout separately from the WebGL framebuffer.

The WebGL mesh uses one exact painter order for ordinary commands and streamed particle slots. Dense scenes pack a contiguous buffer. Smaller scenes retain sparse updates. The CPU path reconstructs the original commands when an unsupported material forces a fallback. Particle slots, terrain shadow outlines and broad-phase debris queries reuse storage. The collision grid must preserve the original cell and insertion order.

For vehicle panel changes, compare the ordered, projected coordinates and colors against the retained painter across the roster. The immediate painter reuses its double-precision clipping workspace. Only an unshared road pose consumed by the synchronous mesh can donate its projected storage. Check old poses again after steering and relighting. For ground marks, compare all five scorch layers. Dense solid buckets can use the same instanced faces as the overview. Stroke and tread buckets keep their Graphics path, including when a bucket changes type. Check the positions of surrounding buckets on replacement.

The game primes the geometry shader alongside fire and water during town loading. Record startup separately from frame times. In the WebGL 2 overview, the vertex shader expands airborne dust and moving brick and concrete from a table of poses. The renderer selects this path when at least 2,048 particle slots may be active or 64 debris bodies change pose. The upload grows in blocks of 16 rows above the first 16 rows. Measure floating-point texture transfers alongside buffer traffic. CPU projection remains available for small batches, settled pieces, edge-on shapes, unsupported hardware and table overflow. Changing paths never shortens a particle lifetime.

In the WebGL 2 overview, a persistent floating-point texture holds ordinary projected faces. Each instance references two adjacent texels and carries its own packed color. Cache hits keep their addresses even if the painter sorts particles across them. One end of the texture stores reusable faces and the other stages transient paint. A generation change retires obsolete addresses together. The CPU mirror survives GPU resource eviction. A full texture returns the frame to the vector painter. Unchanged stretches at either end of the order buffer need no upload.

With full preservation enabled, the WebGL 2 renderer can prepare up to 24 MiB of static upper-storey geometry during town loading. Compare startup and memory as well as the first collapse. Ground floors always repaint at release. Custom upper-floor painters must opt in to caching when their trim is static. Damage to the upper structure, a roof or a mounted fixture invalidates the prepared set, as do a different sun, a power outage and snow changes. The live painter also handles burial and changes of opacity. The optional strict renderer loads this preparation code separately. For large strict towns the standing overview also reserves burst storage before any tickets are issued. It budgets 60 particle records per occupied ground cell in a collapsible building, up to 81,920 idle slots, and sizes the sort workspace, pose table and face atlas from that estimate and the standing scene. The same large towns also reserve up to 6,144 fresh body and draw records at five per cell. These records receive their IDs when released. No body returns to the reserve. The particle staging buffer uses five words per packet. A dust pose uses the same slot as a chip, with a sentinel width and integer pose address. Check both directions of a material change and the first pose in a new texture row. Smaller towns and standard mode grow their renderer buffers on demand. All reserves can be exceeded. Check cold startup and retained memory alongside release-frame collections.

Long draped shadows use bounds aligned with the outline to reject groups of possible ear blockers. The clipping tests still use the original screen coordinates. Check the triangle order across winding changes, folds and near-vertical edges, then compare the full image while the sun and collapse height change.

The dense painter translates moving faces from their original double-precision coordinates into the transient texture in one pass. Check a moving piece at its starting position again after several offsets, including after a switch back to CPU painting. Settled specks reuse their projected faces until the fade or position changes. Masonry parts share small storage pages and reuse face colors while illumination is unchanged. Test a lighting change as well as a change of pose.

For a preserved WebGL 2 burst, compare a landed chip across a pose change, a fade step and reuse of its pool slot. Each 1,024-slot page stores the original packed chip and its paint inputs. The painter inserts it at its current depth with the same tie order as airborne particles. The ground height can change independently of its local pose. Compare rolling wheels at both zoom levels, including a turn, a damaged vehicle and a smaller model after a larger one. Only the local wheel shape is reusable. Reproject it at the new pose and sort just the live panel count.

For paired runs, use the same build output for each repeat. Run each mode in the order baseline, candidate, candidate, baseline and then reverse that order. Keep separate results for the full interval, the frames showing all 40 falling buildings and the common prefix of identical simulation ticks. Pool the original frame intervals before calculating percentiles. Report how many pairs improved alongside the pooled metrics.

When reviewing the 16.6 ms budget, sum the non-overlapping portions of all main-thread collections inside each frame. A frame can lose more than the budget even when every individual collection is short. Keep the release frame and report the largest individual pause separately.

After a large burst, a pool of at least 4,096 slots keeps the resident path through settlement. The shader generates dust and moving masonry from the pose texture. Include both the pose and face textures when measuring transfers. Compare the first release, dense motion and settlement separately. Count visible submissions and compare full-frame RGBA at fixed ticks. Raw instance totals can change when unused page padding disappears.

The debris contact solver reads a snapshot of double-precision positions, velocities and axes. It resolves the original pairs in order, wakes bodies immediately and writes touched poses back after the final pass. The grid and solver grow reusable arrays at high-water marks. Particle emission, gameplay events, vehicle logic and other work can still allocate. Measure those costs in a separate sampling run and check the GC trace from the timed run.

Large particle pools maintain an ordered list of surviving slots. The next simulation step merges newly allocated slots in index order. Rendering after a late emission checks the full pool until the next step rebuilds the list.

Run the resident face, pose, packet, contour, mesh, sort, pool and grid tests when changing these paths.

```sh
npm test -- src/render/residentFaces.test.ts src/render/geometryPoses.test.ts src/fx/particles.test.ts src/render/particleStream.test.ts src/render/contour.test.ts src/render/overviewMesh.test.ts src/render/overviewBatches.test.ts src/sim/bodyGrid.test.ts
```

## Reproduce a comparison

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
# In another terminal
npm run perf -- --list
npm run perf -- dense chicago --repeat 2 --out artifacts/before
# Repeat against the other build, with --out artifacts/after
node scripts/perf/compare.mjs artifacts/before artifacts/after
```

The default is Playwright Chromium with SwiftShader, useful for compatibility. Add `--edge` on Windows for headless Edge with ANGLE D3D11. Check the actual renderer in each JSON. Use a fixed display refresh rate, one foreground workload, the same browser and a clean profile. Select the server with `--port`. When driving a different checkout or using Windows Node against WSL, pass `--revision <server-commit>` and use a different output directory for each revision and configuration. The default revision comes from local Git. For a production build, the entry digest is also recorded. The development entry digest alone does not identify dependencies.

The local driver intercepts a single game entry during boot to stop the application ticker and access the returned Game. It checks the entry shape, blocks service workers, declines analytics in an isolated browser context and validates a full 1600 × 900 drawing buffer. No changes are written to the served application. The HUD overlays the full canvas in live mode. No capture or CDP round trips run inside the timing loop.

## Chicago tower drive

Run both builds against the same lab scripts, changing the output directory for each build.

```sh
npm run perf -- chicagoTowerMax chicagoTower --fixed 240 --warmup 12 --prepareOnly --repeat 2 --out artifacts/chi-before
```

The two routes start at (72, 102) and drive east with the blade down. The max run sets every core track to level 10 in the isolated browser profile and leaves optional attachments unequipped. Use `chicagoMax` to drive from the usual spawn. The lab skips the arrival flight so timed frames start with player control.

`--prepareOnly` advances fixed ticks without waiting for display refresh or submitting frames to WebGL. It measures simulation, scene preparation and HUD work. Omit the flag to include submission and use a live run to measure FPS. Compare fixed runs with `node scripts/perf/compare.mjs artifacts/chi-before artifacts/chi-after` and check that each loadout matches its own baseline.

In headless Chromium at 1600 × 900, two runs per build against bc68a7c averaged 20.81 → 18.41 ms of CPU work per tick with all core upgrades and 18.91 → 17.33 ms stock. Scene preparation accounted for 18.53 → 16.13 ms in the upgraded runs. All four state comparisons matched. The route covers initial tower contact and damage. It does not exercise a full tower collapse.

## Los Angeles perimeter

Use the production preview above. Add `--edge` for GPU-backed Edge on Windows. The control removes the two perimeter drawing callbacks in the isolated page. Both runs keep the same survey, pile grid, player clamp, traffic, seed and camera. Compare the means of `stats.frame.calls` and `stats.frame.cpu` as well as the frame intervals. `laDrive` heads south through the underpass. `laBridge` starts on the west approach and climbs east over it. The two stationary shots show the busiest tower cluster and a stop on the south edge.

```sh
npm run perf -- laEdge laDrive laBridge laDowntown --diagnostic --noPerimeterArt --out artifacts/la/control
npm run perf -- laEdge laDrive laBridge laDowntown --diagnostic --out artifacts/la/enabled
npm run perf -- laDrive --fixed 420 --noPerimeterArt --out artifacts/la/control-replay
npm run perf -- laDrive --fixed 420 --out artifacts/la/enabled-replay
node scripts/capture-los-angeles.mjs --out artifacts/la/review
node scripts/capture-los-angeles.mjs --roads --out artifacts/la/roads
```

Compare the two fixed-run state digests separately. The capture script records poses, counts and the maximum submitted tape alpha in `captures.json`. To repeat just the south-edge comparison, pass `far approach border` after the options. All three use the same camera. Pass `interchange flyover viaduct underpass` to inspect the stack and the two playable heights at the central crossing. Use `--daylight golden-hour` to inspect the skyline in low sun.

The `--roads` set includes all five channel crossings, the ramp splits, the canyon, gateway transitions, local streets and the service district. Pass individual names such as `rampWest throat walk top arterialBridge gate` to compare a change at fixed poses. The street coverage test in `src/world/hollywoodCounty.test.ts` checks the asphalt at five lateral offsets every 0.24 units or less along each public ground segment.

## Drive, stress and replay

```sh
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
# In another terminal
npm run perf -- --dev suburb canopy block dense chicago breach --historical --out artifacts/history
npm run perf -- --dev multi collapse forest yards tandem --fixed 120 --capture --out artifacts/events
npm run perf -- --dev traffic --traffic 1.5 --diagnostic --out artifacts/mn42
npm run perf -- --dev parked --parked 350 --out artifacts/rack
npm run perf -- --dev props --props 600 --out artifacts/props
npm run perf -- --dev endurance --seconds 300 --out artifacts/long
npm run perf -- --dev dense --county IL5 --camera 50,49,1 --zoom 1.25 --daylight overcast
```

- Defaults are 25 idle warm-up frames at one step per frame and 20 seconds of live driving. Override `--warmup`, `--seconds`, `--seed`, `--county` (such as WI4), `--country CA`, `--camera x,y,z`, `--season`, `--weather`, `--daylight`, or `--zoom`. Hard-coded driving approaches and lot cameras apply to the default seeds. Check actual starts, damage, targets, elapsed simulation time and odometer on any override.
- Driving alternates four seconds forward with six in reverse. Overviews pan. `--historical` uses the earlier hidden-HUD layout, drives during warmup and feeds raw display deltas as in capture-neighborhoods. Regular live runs use the runtime's 50 ms input cap and the unmodified catch-up budget. Never pool the modes.
- Production works with ordinary maps, the single-building minimum, driving, camera traversal and fixed replays. Direct damage, synthetic racks, traffic controls and restarts require `--dev`. The Wisconsin tower fixtures remove ground cells on the first measured tick. The Minnesota grove uses the game's prop destruction path. Synthetic vehicle/prop grids intentionally overlap lots and can cause contacts. Treat them as stress loads only.
- Minnesota Downtown has four functional exits. Test 1, 1.5, 2, 3 and 4 separately and compare moving populations. The lab attaches traffic before the regular garrison using the same profile. Authored Chicago and Manhattan resolve plan continuations inside the world margin. On the PR 242 baseline both have zero exits. A higher cap does not guarantee higher throughput.
- `--fixed N` drives exactly N frames of one 60 Hz step each after warmup. The HUD is hidden, only cosmetic shake noise is seeded, and frame pacing is deliberately omitted. `--capture` saves the last frame. `--film` saves every third fixed tick as a PNG for 20 fps playback. Never time the resulting movie. Compare the SHA-256 of state samples and diff the captures independently. The digest covers dozer motion, cash, objectives, broken prop IDs, vehicle identities and poses, cell damage counts, collapse phases and rubble. It is a regression signal, not a complete save.

## Interpret the numbers

Each run writes one JSON file per route. `--repeat 2` adds a numbered file. In live mode FPS is measured intervals divided by elapsed rAF time. Percentiles use nearest rank, buckets count strictly greater than 16.67, 33.34, 50 and 100 ms. A 33.4 ms timestamp can cross a bucket boundary on a 60 Hz display. Look at the raw trace too. rAF intervals report browser delivery opportunities, not physical scanout. The interval precedes the CPU work in its row.

- `frame.cpu` spans Game.frame through the end of Application.render. Simulation, camera aim, WorldRenderer preparation, HUD state/rendering and synchronous Pixi submission are disjoint. Other CPU includes input, layout setup, counters and unwrapped loop work. The sum excludes browser scheduling outside the callback. GPU queries are asynchronous, discarded on disjoint, and absent when unsupported or unresolved. Never add GPU time to CPU.
- `--plain` skips method timing, GPU queries and diagnostics. `--diagnostic` adds WebGL call counters, nested submission preparation and shadow timings, and 10 Hz world samples instead of 2 Hz. These nested timings are already in preparation. Counters for vehicle contacts, candidates, checks and indexing are last-tick snapshots where available. Do not use diagnostic runs interchangeably with ordinary results.
- `cached` is resident draw entries. `commands - rebuilt` is the number of reused submissions. Casters count direct shadow entries, not unique simulation objects. Visible centers are projected civilian centers in the viewport, independent of occlusion. Moving is speed above 0.5 world units/s. Slow is below 0.1. Jam is at least one second on the driver's jam timer. Waiting uses the driver's general wait timer and does not isolate junction delays. Seen counts distinct civilian IDs across samples, not completed trips.
- For a separate deterministic CPU matrix use `OUT=artifacts/vehicle.json npx vite-node scripts/perf/vehicle-cost.ts` after creating the output directory. This times decisions, physics and traffic settlement, excluding full world updates. Its 150 warm-up and 900 measured ticks are different from the live browser route. Each row includes a sampled gameplay hash, motion and timing series. The final row adds 350 driveway cars.
- Keep all runs, including regressions. Prefer alternating revision order on the same machine. Check hashes in fixed mode and inspect traces, counts, elapsed simulation seconds and clipped/dropped time in live mode. The comparison command fails on differing controls and fixed state. It cannot turn different live impacts or route progress into an equivalent workload.

## Restart isolation

```sh
npm run perf -- --dev restarts --variant full --cycles 100 --ticks 1 --out artifacts/rapid
npm run perf -- --dev restarts --variant full --cycles 10 --ticks 720 --out artifacts/pool
npm run perf -- --dev restarts --variant ticker --cycles 25 --ticks 60 --natural --out artifacts/ticker
```

The default WI3 route controls a stock machine with the blade down for 720 fixed steps per reset, forward for the first 132. Preparation and full modes draw every 18 ticks including tick zero, and once at the end. The one-tick probe isolates replacement. The ticker variant runs Pixi normally for ticks/60 seconds per reset. Other variants are `sim`, `prepare`, `new` (successive layouts), `menu` (pause/resume), `home` (yard/sandbox), and `campaign` (debug jumps through six levels). Menu, home and campaign render a transition frame each cycle. These are lifecycle probes, not timed playthroughs or simulated campaign wins.

The default probe uses CDP garbage collection after each cycle. `--natural` observes without forcing it. Compare like for like. The data separates JS used bytes, backing storage, DOM listeners/nodes, non-null Pixi-managed objects and synchronous reset/preparation/submit times. Resource counts are specific to this Pixi version and unavailable fields are null. None is a measurement of total process memory or VRAM. To inspect a suspected leak use a separate page and compare heap snapshots after early and late cycles. Do not collect snapshots during frame-time runs.

## Circulation survey

Use Node with the project dependencies installed. A default survey runs every authored plan and nine procedural controls for 120 simulated seconds each. Narrow the list with CODES, change the duration with SECONDS_RUN, or use SECONDS_RUN=0 for just the graphs. SEED overrides the county seed. Keep timings isolated from other loads.

```sh
mkdir -p artifacts
OUT=artifacts/survey.json npx vite-node scripts/perf/circulation.ts
CODES=MN6 MULT=1,1.25,1.5,2,3,4 SECONDS_RUN=120 OUT=artifacts/mn.json npx vite-node scripts/perf/circulation.ts
CODES=MN6,WI4 SEED=72531142 MULT=1,1.5 SECONDS_RUN=90 OUT=artifacts/repeat.json npx vite-node scripts/perf/circulation.ts
OUT=artifacts/paint.json npx vite-node scripts/perf/vehicle-paint.ts
```

The survey uses an idle dozer, the Sandbox garrison, real traffic decisions, rigid vehicle contacts and settlement at 60 Hz. It omits later waves and other world steps. The same script can be copied to 0127ffe for a comparison. It counts removals within four units of a gateway independently and separates removals elsewhere. On the new build compare those counts with the driver's own completed trips. Cars already in town at the start can also exit. Vehicles disabled by damage remain in the world. The number of distinct IDs alone cannot measure throughput.

Road entries list segment ID, class, directed lane IDs and centerline points. Components ignore private drives, and gateway pairs are ordered reachable destinations. A bridge in the bridges list is breakable. Flow is the number of moving samples on a lane. Every quarter second the survey samples operational civilians, speed above 0.5 and a stuck timer over five seconds. Distance integrates sampled speed in world units. The series stores second, population, moving, stalled and cumulative completions. The wait clock counts stops at the junction limit, including unfinished episodes. Divide waitSeconds by waits for observed seconds per episode. Raw contacts can repeat across physics ticks and include objects other than cars. Damaged counts distinct civilians with visible part damage.

## Browser stress cases

```sh
npm run perf -- --dev rush midtown strip sound afternoon idle --seconds 60 --out artifacts/street
npm run perf -- --dev blocked detour bridge parking tower gridlock --seconds 30 --out artifacts/events
npm run perf -- --dev active --seconds 180 --out artifacts/long
npm run perf -- --dev rush --ambient off --seconds 15 --out artifacts/off
npm run perf -- --dev rush --ambient normal --seconds 15 --out artifacts/normal
npm run perf -- --dev rush --ambient stress --seconds 15 --out artifacts/stress
npm run perf -- --dev traffic --preset deserted --out artifacts/quiet
```

A preset uses the same link as a player. A raw multiplier instead uses the lab attachment hook. The lab records the actual selected config. The blocked scene drives the dozer after five seconds, releasing the throttle at seven. Detour deposits two owned piles at Chicago junctions at five seconds and removes that mass at seventeen. The fixture checks that both locations actually registered braking hazards before removal. Compare pileLanes over time to separate the high deposits from unrelated stationary obstacles in blocked. Bridge breaks an Austin pier using the game's normal damage path. Parking gives the two closest driveway cars opposing impulses. Tower hits the base of the nearest supported tower after three seconds. These interventions use elapsed simulation time. Check the final bridge phases, target states, events and per-sample lane data before interpreting a route.

The active scene also samples Pixi resource counts. Population rows include visible moving centers before occlusion, queue counts and submitted ambient groups. The diagnostic ambientPrep timer is nested in preparation. It excludes later Pixi drawing of queued effects. Compare full preparation and frame intervals across the three modes. No camera data enters driving decisions.

## Terrain studies

Use a production preview on the usual port. The five names use the regular game entry with a Sandbox plan link, seed 43179, normal traffic and late-afternoon light. For a fixed-step visual comparison, use the same scene, browser, controls, warmup and frame count on both builds.

```sh
npm run perf -- hollywood farmland valley urban bluff --seconds 12 --repeat 3 --out artifacts/hills
npm run perf -- chicago manhattan vegas suburb yards --fixed 140 --capture --out artifacts/flat
node_modules/.bin/vite-node scripts/perf/survey.ts
```

The last command times the seeded analytic function, two grid interpolation methods, normal queries, survey construction and CPU tile geometry. It also reports interpolation error, array sizes and local invalidation. Pass a local single-channel Float32 elevation TIFF as the last argument for an offline scale, grade and compression experiment. No raster is bundled. These Node timings exclude browser painting and upload.

For an incremental CPU comparison in `compare-driving.mjs`, alternate the same study with and without `flattenStudy: true` in the JSON `RUNS` queue. This lab-only control clears the fitted elevations and derived caches before the timed window. Plan, density and inputs stay fixed. Relief-specific artwork, visibility and the path travelled can differ. Compare per-frame CPU medians and population as well as refresh intervals. Compare real legacy maps across two builds separately. Keep setup, restarts and dev-only event traces separate from production timing. See [terrain elevation](terrain-elevation.md) for the links and constraints.

## Direct canvas films

```sh
SHOTS='[{"id":"strip","name":"minute","seconds":60,"preset":"gridlock","start":[47,161.5,0],"camera":[56,164,3],"zoom":0.96,"holdDispatch":true},{"id":"rooftops","skip":5,"seconds":8}]' PORT=5173 OUT=artifacts/film node scripts/perf/film.mjs
ffmpeg -framerate 30 -i artifacts/film/minute/%05d.jpg -c:v libx264 -crf 16 -pix_fmt yuv420p -movflags +faststart artifacts/minute.mp4
```

Use --edge on Windows. The driver warms three steps, then calls two separate fixed 60 Hz simulation advances per 30 Hz presentation to avoid live catch-up clipping. It reads the WebGL canvas immediately after submission. Skip is a pre-roll in whole seconds. The JSON includes pre-roll and verifies the total tick count. The optional --scout mode fast-forwards to a single preview and can test additional camera tuples in a shot's views array. Neither path measures live performance. The optional holdDispatch flag in the fixed development take defers reinforcements and new roadblocks to avoid a police ram. It leaves the original garrison, civilians, the player and physics in place. Live timings use normal dispatch.

## Alternating populated runs

`scripts/perf/compare-driving.mjs` takes a JSON array in RUNS. Each entry creates a fresh page. Keep all servers on loopback, run one tab at a time and pause builds during live measurements. The same script can drive a second server on another revision. Use the real commit for each revision field. Append `--edge` for the Windows Edge lab. Start with two development servers. For example, use a source archive of 90276f6 at port 5281 and the current checkout at port 5282.

```sh
export REVISION=$(git rev-parse HEAD)
export PORT=5282
RUNS='[{"id":"chicago","name":"first","port":5281,"revision":"90276f6","cameraMode":"follow","seconds":30,"warmup":60},{"id":"chicago","name":"second","cameraMode":"follow","seconds":30,"warmup":60}]' OUT=artifacts/follow node scripts/perf/compare-driving.mjs
RUNS='[{"id":"chicago","idle":true,"cameraMode":"track","trace":true},{"id":"bridge","seconds":8,"trace":true},{"id":"multi","delay":3,"cameraMode":"track","focusCamera":true,"preset":"rush"},{"id":"pool","disturbance":"yard","preset":"rush"}]' OUT=artifacts/diagnosis node scripts/perf/compare-driving.mjs
RUNS='[{"id":"active","seconds":900,"warmup":80,"endurance":true}]' OUT=artifacts/endurance node scripts/perf/compare-driving.mjs
```

- Repeat the first pair for `manhattan` and `vegas`, reversing the order between pairs. Run three pairs per city. Use the median of the three run values and include full ranges, individual traces and all slow frames. Use 5 pairs of `bridge`. For a production check serve both production builds on separate ports and pass `production:true` on ordinary driving scenes. Do not request a dev-only injection there.
- The default aim tracks the player directly unless the scene has a fixed view. `follow` restores the game's own camera. `fixed` holds the start location. `track` moves through a reversing arc, `overview` traverses a wider area, `zoom` cycles continuously from 0.42 to 1.30, `threshold` crosses 0.55 by 0.025 each way and `wideThreshold` by 0.085. `focusCamera` centers the arc on the intervention. `idle` holds player input. Otherwise the driver pushes forward for four seconds and reverses for six, repeating. Check both the integrated positions and the maximum excursion. This is a repeated street traverse.
- `trace` wraps passes, actual command paints, display-list mutations and WebGL calls. Wrapping costs time. Compare like modes. The command build, ordering, shading and paint measurements overlap. CPU frame time includes simulation, HUD, camera, preparation, submission and the residual. Timer queries report asynchronous GPU time when available. Never sum GPU time with CPU time. An interval ends when a frame starts. Inspect the preceding work when diagnosing a long interval.
- `noPolice`, `noShadows`, `hideTraffic`, `ambient:"off"` and `preset:"deserted"` are separate experiments. Only the first removes police and disables further dispatch. Only the third hides traffic during dynamic drawing while leaving vehicle simulation active. Compare its fixed 300-step digest with a visible control at the same demand. Normal gameplay has no benchmark branches. `trace` and raw multipliers are useful with the [capacity fixtures](capacity.md).
- Use the [terrain counters](terrain-invalidation.md) beside the span phases, clipped seconds, simulation drops and measured intervals. Check commanded destruction against actual final phases. The yard case directly damages the pool and nearby objects. The multiple tower case starts three failures on the same tick. Neither measures player skill.
- `endurance` keeps the full interval series, 10-second CPU and GPU window totals, and half-second snapshots of live vehicles, reservations, queues, paint, shadow and Pixi resources. The lab collects garbage just before warm-up and after recording, never inside the measured interval. The observer itself owns samples and a set of seen IDs. End heap includes the loaded scene and measurement overhead. Post-reset tests use a different workload. No count here measures total VRAM.
- For the traffic cross-check use the [circulation survey](#circulation-survey) with `SEEDS=43179,57223` on procedural plans and `SECONDS_RUN=240` on Seattle, Omaha, Honolulu and Ontario. Count completed trips at verified exits. Keep denied admission attempts separate from failed searches by active drivers. The [campaign survey](authority-survey.md) uses the actual authority and objective rules with scripted steering.

## Local tablet measurements

Add `diagnostics=1` to the query on a game link. The optional Frame meter loads on demand and marks the session as a test for analytics. Tap Start, play, expand the meter and tap Stop. Copy the JSON on a secure origin or use Save. Reset clears the result. A map reset stops a live run. Remove the parameter and reload to disable it.

Intervals are foreground gameplay animation timestamps. Pauses, hidden tabs and freezes break the chain. The bounded histogram estimates percentiles. FPS, slow intervals, game time and simulation time cover the run. Scene, renderer, heap (when available) and activity counters are snapshots. Terrain triangles count the visible base lattice only. A null heap value means unavailable. The report stays local unless the player shares it. There is no persistent device ID. Compare the same seed, viewport, controls, route and settings, including a warm repeat after several minutes of play.

For controlled desktop comparisons alternate production builds on separate loopback ports. Use identical warm-up, duration, camera and activity. Report the median and range of run-level results, plus slow intervals normalized for exposure. Use equal-step comparisons for simulation identity. Keep diagnostic traces, development fixtures, CPU throttling and video capture separate from headline timing.
