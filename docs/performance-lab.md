# Performance laboratory

Run from a clean checkout with the repository's Node version and Playwright browsers. Nothing in `scripts/perf/` is imported by the game. Keep the server in one terminal and run the lab in another. Results and optional PNGs land in the ignored `artifacts/` tree.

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
- Minnesota Downtown has four functional exits. Test 1, 1.5, 2, 3 and 4 separately and compare moving populations. The lab attaches traffic before the regular garrison using the same profile. Authored Chicago and Manhattan currently lack qualifying edge exits. A higher cap does not guarantee higher throughput.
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
