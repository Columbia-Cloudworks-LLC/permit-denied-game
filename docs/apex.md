# APEX

This pass uses shared renderer, traffic, fleet, collision and hazard code. The destination names belong to the measurement harness. No map or graphics setting opts into a different physics step.

## Runtime

1. **Ready.** Build contact envelopes for parked vehicles and warm the exact pose cache for the rest of the fleet. Consume the dispatch flag after the collision grid includes the placed props. New arrivals still invalidate the grid. At the ordinary blocked-lane refresh, replay unchanged prop footprints in the same lane order. Recheck position, size, heading and identity. A removed prop no longer contributes an obstacle. Contact preparation advances neither the live simulation nor its RNG.
2. **Resident.** Keep exact source alpha runs on retained tower pieces. Repack the colour word on a parent fade, including partially transparent details. Geometry that only has quantized colour takes the original repaint path. Keep the previous draw order for immutable runs. A change in camera selection, alpha, depth, command identity or buffer position breaks the run at that position.
3. **Horizon.** Prepare projected sections of up to 48 consecutive facade commands. A fully visible section submits in its original order. Edge sections keep the same 64-pixel guard and individual bounds tests. Live decks, changing walls, zoom splits and terrain offsets keep their own paths. Retain stable slots across local traffic changes and return displaced panels to their previous locations as a vehicle passes.
4. **Flashpoint.** Prepare the water and combustion passes on towns with interaction sites. Render the foreground machine between plumes and sparks using the same face pipeline as the world, with the existing graphics fallback. During a warning, calculate geometric damage coefficients for one nearby building per tick. Revalidate the source, footprint and current cell coordinates before using them. Only the real detonation tick examines live health, cladding, ignition, debris, vehicles and RNG. New or moved geometry falls back to the original calculation.
5. **Lockstep.** Measure callback cadence, CPU cost and ticks per callback separately. Keep the production canvas at 1600 × 900 and DPR 1. Test production builds with the same GPU and display refresh. The live clock includes the first moving frame. Boot and setup are measured separately as `meta.readyMs`, which includes a stationary 60-frame setup with zero simulation time. These are fresh browser launches with normal OS and GPU caches. The test aligns the dozer to an existing generated site in Wabush. Chicago uses the actual town overview action. The skyline and pan routes use a fixed camera sweep.

## Reproduction

Run from the checkout, or pass an absolute production build path with `--dist` on a Windows GPU host. Install project dependencies, build with `npm run build`, and use new tags for each series. Do not run a video encoder or another game benchmark during a live measurement.

```sh
node scripts/perf/apex.mjs --edge --tag=apex
node scripts/perf/redline.mjs --edge --live --tag=long --routes=chicago,skyline,pan,wabush --ticks=1200
node scripts/perf/redline.mjs --edge --fixed --profile --tag=profile --routes=chicago,wabush
node scripts/perf/redline.mjs --edge --check --tag=before --dist=/path/to/baseline --routes=wabush,chicago,skyline,pan,aurelia,dothan,rugby
node scripts/perf/redline.mjs --edge --check --tag=after --routes=wabush,chicago,skyline,pan,aurelia,dothan,rugby
node scripts/perf/compare-redline.mjs before after wabush chicago skyline pan aurelia dothan rugby
node scripts/perf/redline.mjs --edge --film --tag=apex-01 --routes=wabush,chicago
```

The series runner starts ten separate browsers per route and records all twenty results before checking the gate. A failing cadence gate exits nonzero. Each drive must average at least 59.5 callbacks per second, with CPU p95 at or below 1000/60 ms, no intervals at least 25 ms, one physics step per callback and no dropped simulation time. Wabush must include overlapping water, loose cargo and combustion. Its overlap window must also pass. The JSON traces contain requestAnimationFrame timestamps and CPU times. The drive input caps long gaps at 50 ms before handing time to the game. The capped amount is separate from the game’s own dropped-step counter. The callback clock does not measure physical display scanout.

The fixed route compares 27 sampled frames through tick 390 and a fingerprint of scalar dozer, vehicle, building, water, cargo, heat, debris and particle state. Review the changed-pixel counts as well as the thresholds. The film pass replays each recorded tick count and checks effect counts before saving frames. A 60 fps container holds the prior rendered image at a missed slot. Never interpolate it or count it as a live callback.

## Original APEX measurements

The comparison uses Windows Edge, a GeForce RTX 3070 and an i7-8700K. The baseline has one real-time run per scene. The APEX medians come from ten independent launches of each requested scene. The film selects the fifth run when sorted from slowest to fastest for each scene. The recording of Wabush launch 02 shows the first individual pass.

| Scene | Baseline FPS | APEX median FPS | CPU p95 before / after | First moving CPU before / after | Clean launches |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wabush | 59.69 | 59.77 | 12.9 / 12.4 ms | 29.9 / 26.2 ms | 3 / 10 |
| Chicago, town overview | 51.38 | 58.92 | 26.3 / 15.9 ms | 51.0 / 41.5 ms | 0 / 10 |

The strict gate failed. Eight Wabush launches passed the simultaneous interaction window. One Wabush launch slowed to 51.88 FPS and the game discarded 16.8 ms, in addition to the frame time cap. Host contention was observed during development. All ten final launches are retained. The recurring Chicago gaps cluster near first motion and a GPU spike around tick 172. The extended overview drive had five gaps through tick 195 and no further gaps through tick 1,200.

The initial measurements used fresh pages in one browser for the baseline and separate browsers for the ten-launch series. Setup timers start when opening the game page and include the alignment and 60 stationary renders. They include variation from browser and system cache state. The two samples differ in how much of the browser was already running.

After the measured build, integration tests exposed a missing identity cache for retained rooftop activity. The final source restores it and initializes the renderer test with the same gameplay art as the app. The paired footage and the twenty-run distribution remain attached to their measured build. The final build has a separate live spot check and seven-route image and state comparison in the archive.

## Cold starts and the first payout

These changes run through the shared town and renderer paths. The performance scripts use the same fixed tick, camera positions, zoom, routes and pass criteria as the initial APEX series.

- Before the first playable town, a disposable lot exercises lane following, driving, grade contacts, collapse, spray, grain and combustion on the WebGL 2 path. It allocates the first small outlined text texture. The temporary renderer is destroyed and sunlight restored. The next call to `createTown` resets shared IDs and debris randomness, including after a failed warm-up.
- Traffic creation indexes junction distances for the seeded routes. After dispatch, `prepareRoadArt` runs the steering and suspension of copied civilian vehicles for three ticks. It also predicts suspension settling on braced vehicles. It leaves the live clock, controls, queues and random streams alone. Only paint can be reused. A match requires the original vehicle, paint version, offsets and sunlight. The two shadow passes also require the same ground and revision. When those tests pass, local panel projections can follow a translating car. The normal paint path handles every miss.
- Near a multi-storey cutaway, the renderer can build reusable wall and interior faces in a spare mesh. It examines at most 80 commands per frame and checks a 0.55 ms allowance every eight. The live command list still decides coverage, alpha and depth. Any missing or changed piece draws immediately.
- The dashboard promotes the clipped reels and cash counter for motion. The glow fades to transparent at a constant six-pixel blur radius with the original brightness, scale, duration and easing. The startup flash never changes the cash balance. Reduced motion still bypasses the animation.

### Qualification

This pass used Windows Edge on the RTX 3070 and i7-8700K at 1600 × 900, DPR 1. Each series used ten fresh launches per route. No launch was replaced. The first revision passed 1/10 in Wabush and 3/10 in Chicago. It reduced the median first moving frame from 41.45 to 18.0 ms in Chicago and from 26.15 to 23.5 ms in Wabush. Its separate Chicago GPU query read 19.2 ms at tick 172. It still missed the gate.

The final revision also carries forward the projected panels and primes the GL texture. Windows reported 99% total CPU use in a spot check early in the first series on that build. Machine load varied between and within series. The results describe these runs and cannot isolate the effect of each code change.

The final build ran two complete series. The first passed 0/20. Before and after the repeat, CPU load readings were 18% and 62%. That repeat passed 11/20. Across both, 11/40 drives qualified. Every Wabush drive had water, grain and fire active together.

| Series | Route | Clean | Median FPS | FPS range | Median first CPU | Median CPU p95 | Median setup |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| First | Wabush | 0/10 | 49.27 | 33.15–58.61 | 40.1 ms | 30.45 ms | 15.11 s |
| First | Chicago | 0/10 | 27.77 | 21.43–40.31 | 40.85 ms | 50.8 ms | 14.45 s |
| Repeat | Wabush | 6/10 | 60.00 | 41.26–60.00 | 21.35 ms | 13.15 ms | 8.19 s |
| Repeat | Chicago | 5/10 | 58.15 | 28.86–60.00 | 24.85 ms | 18.85 ms | 9.04 s |

For a closer comparison, four separate Edge processes replayed 225 fixed ticks with GPU queries. Chicago ran the pre-change build first, then the final build. Wabush reversed the order. The pre-change build here includes the rooftop correction. The GPU peak covers ticks 170 through 200, which include the first Chicago payout. Setup includes page load, alignment and 60 zero-time renders.

| Route | First CPU before → after | CPU p95 | GPU peak | Setup |
| --- | ---: | ---: | ---: | ---: |
| Chicago | 52.4 → 19.3 ms | 19.3 → 15.9 ms | 87.5 → 16.3 ms | 8.66 → 9.35 s |
| Wabush | 29.7 → 22.4 ms | 14.0 → 14.3 ms | 10.2 → 10.2 ms | 7.76 → 7.96 s |

All 189 fixed checkpoints on the seven routes matched the reference in RGB pixels and state signatures. Canvas comparisons exclude the HTML counter. In a separate 390-tick profile the Chicago GPU query read 8.25 ms at tick 172 and peaked at 10.29 ms in that window. These diagnostics cannot establish presentation cadence. The 20/20 target remains open.

## CPU pass

The shared city renderer now keeps fully opaque walls and furnishings from a settled near view. `TowerLayers` checks the live wall spans, camera bounds, dozer corridor and shell key before accepting the layer. A fade, cutaway, skipped frame, changed surface, moving receiver or active collapse returns to the ordinary builder. The parent cache keeps the layer current while stationary. Zooming and settled frames use distinct near keys so the settled mesh is ready when the dozer starts moving.

The overview mesh keeps the same reserve ratio with 2,048-face pages and room for 352 faces between them. Crossing traffic can move a short sequence of unchanged panels directly from their retained data. A larger insertion moves the anchors of the affected sequence together. Changed opacity, vertex order, material revisions, parent fades, the WebGL 1 upload path and empty ranges still use the same validation. The renderer tests replay the actual GPU update ranges through insertions, shrinking vehicles, disappearing storeys and compaction.

Only the artwork for an intact distant road vehicle is eligible for vertical translation. The renderer checks the minimum height of all projected vertices and part origins, then rejects anything that could hit the ground clamp. Both shadow passes still use the actual pose on graded roads. Original panels can share the plane used for visibility, area sorting and partitioning. Split faces compute their own planes. Opening preparation now covers six ticks of copied civilian traffic and exercises intact walls before damage in the temporary scene. This adds work to loading. No playable ticks are advanced.

Grain banks share each corner height within a draw and keep centre terrain samples until the ground revision changes. Pile levels, wetness, colour and lighting stay live. The simulation, colliders, time step, effect counts, resolution and visibility distances are unchanged.

At an elevator, intact exterior panels and shaft linings carry local paint keys including sag, damage state, lighting and power. An exposed floor rechecks cover and edge contacts. Merged and broken walls, changing shadows, roof decks and equipment still use their regular paint paths. At the Wabush rupture on tick 143 the building rebuilt 25 pieces, down from 130 in the first revision. These changes leave the drawing order and controls intact.

### CPU measurements

The main Chicago mesh queued 1.39 → 0.78 MiB per frame on average and 2.07 → 1.25 MiB at p95. Retained geometry lookups averaged 3,071 → 1,643 per frame. These figures count the first 390 fixed ticks on the prior APEX build and the final CPU build. They include short gaps coalesced for upload and exclude other GPU buffers.

Each row covers ten independent production browser launches. All launches count. The first pass preceded the elevator changes. The last two series tested the same final build. The load test ran alongside the project's unit tests in WSL with four workers, other ongoing system work and the fixed-frame image comparison. The extra test workload ended after 20 launches. It did not complete the full unit suite or start the full integration matrix. The focused integration tests ran separately. Other system activity varied as well. Host CPU is the estimated range of whole-machine usage averaged over individual drives, sampled every second and including the browser. The same series-wide range is shown for both routes.

| Series | Route | Gate | Median FPS | Median first CPU | Median CPU p95 | Median setup | Long gaps | Dropped | Host CPU |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| First | Wabush | 3/10 | 59.69 | 25.30 ms | 15.85 ms | 9.29 s | 16 | 0 ms | 28–49% |
| First | Chicago | 4/10 | 59.85 | 23.75 ms | 16.70 ms | 9.12 s | 10 | 0 ms | 28–49% |
| Final | Wabush | 3/10 | 59.54 | 22.80 ms | 14.45 ms | 7.58 s | 331 | 870 ms | 16–97% |
| Final | Chicago | 4/10 | 58.53 | 19.90 ms | 20.20 ms | 8.76 s | 376 | 394 ms | 16–97% |
| Test load | Wabush | 0/10 | 30.17 | 58.80 ms | 46.25 ms | 20.46 s | 1682 | 8641 ms | 88–100% |
| Test load | Chicago | 0/10 | 24.88 | 54.40 ms | 54.65 ms | 20.47 s | 1698 | 4203 ms | 88–100% |

Separate instrumented profiles ran for 390 fixed ticks, with Chicago in prior → final order and Wabush in final → prior order. Timings in the table are shown prior → final. GPU queries and CPU instrumentation stay out of live qualification.

| Route | Median CPU | CPU p95 | Scene median | Host CPU |
| --- | ---: | ---: | ---: | ---: |
| Chicago | 33.6 ms → 29.0 ms | 46.3 ms → 41.3 ms | 25.8 ms → 20.8 ms | 99.7% → 100.0% |
| Wabush | 26.2 ms → 23.6 ms | 51.4 ms → 49.2 ms | 14.6 ms → 13.2 ms | 100.0% → 100.0% |

The 20/20 target remains open. The live gate measures browser callback intervals and p95 CPU. Individual CPU frames can exceed 16.67 ms on a qualifying drive. Dropped time above is the simulation counter alone. The 50 ms frame cap can exclude additional elapsed time. All 189 fixed checkpoints on the seven routes matched the recorded simulation signatures, with 0 changed RGB pixels in the game canvas. These samples cannot establish full-speed playback on a saturated host.
