# REDLINE

REDLINE runs through the common game renderer and fixed-step simulation. There are no destination checks in the runtime changes. These routes exercise representative situations. They cannot certify every town or hardware combination.

## What changed

1. **Visibility.** Bin the immutable forest plan into 12 m cells. Test the canopy and the full cast-shadow sweep, then keep the original tree order. Project structures, street props, vehicles, and debris against the live camera. Reject shadow bounds across the whole relief before sampling a local receiver.
2. **Draw submission.** Use the ordered instance stream for street views on WebGL 2. Keep the existing drawing path for unsupported commands. Pack the actual perimeter, rounded ends, dust lobes and shaded kernel shapes. Keep terrain and ground details in their own Pixi render groups. The fixed and mobile parts of a scene can update independently.
3. **Structures.** Keep intact silo shells, wall runs and interior pieces resident during local damage. A bin's flight updates its shadow independently of the walls behind it. Continue to invalidate on impact, support loss, landing and real building changes. Use the existing roof worker with the synchronous fallback.
4. **Simulation and memory.** Bound falling debris once per vehicle pass. Preserve the order of bodies and the full contact solver. Share sample data within a grain bank draw, constrain collision memoization to one settle or wash pass, and reuse a water sheet between 30 Hz liquid steps while the camera and reflections allow it. The world still runs at 60 Hz.
5. **Verification.** Measure one real-time drive, fixed-step CPU and GPU cost, matched game state and pixel changes, and recorded-cadence playback as separate operations. Timings include the first moving frame after stationary rendering. Retain the startup and impact hitches.

## Final frame pacing pass

Before the first drive, index the actual walls, fixtures and parked vehicles, and identify resting structures. This does not advance the simulation. An enclosed floor builds a supported roof mask only if the room flood leaves uncovered tiles. Damage wakes the structure through its dirty flags and visual revision.

For a compact water front the solver and sheet renderer use separate 128 × 128 scratch grids. Each rebuild starts from the sparse world map. There is a one-cell halo for the stencil, and a distant spill sends the entire pass through the original sparse lookups. New neighbours enter the map in exactly the original order. Grain retains its terrain-dependent corners and apron positions while the heights, moisture, mix and lighting update. Any new receiver wakes even if its source already woke its neighbours in this sweep. The ordered mesh reuses vertex storage and copies only the current live prefix.

The clock accepts a fixed boundary up to 1 ms early. It keeps the signed remainder for the next callback. At 60 Hz, consecutive timestamps rounded to 16.6 and 16.7 ms can otherwise show the same pose twice followed by a two-step jump. Step size, the simulation time budget and the step limit stay fixed. Higher refresh rates can still have several presentations per tick.

## Repeating a comparison

Use a production build for each revision. Run both versions through the same tools on one GPU host at 60 Hz. Keep browser, canvas, map seed, graphics options, season, traffic and camera unchanged. The local test server binds only to loopback. The script uses an isolated Playwright profile and instruments the served entry in that profile only.

```sh
npm run check
npm run build:dist
node scripts/perf/redline.mjs --edge --dist=dist --tag=trial --live --retries=1
node scripts/perf/redline.mjs --edge --dist=dist --tag=trial --fixed
node scripts/perf/redline.mjs --edge --dist=dist --tag=trial --check --routes=wabush,rugby,aurelia,dothan
node scripts/perf/redline.mjs --edge --dist=dist --tag=trial --film
node scripts/perf/redline.mjs --edge --dist=dist --tag=trial --stress
node scripts/perf/compare-redline.mjs reference trial wabush rugby aurelia dothan
node scripts/perf/certify-redline.mjs artifacts/redline/trial/wabush/live.json artifacts/redline/trial-retry1/wabush/live.json
```

Supply the original dist directory with a separate tag such as `reference`. The film command reads an existing live log with the same tag and build. Use a unique tag per timed run. Alternate the order of three runs per build and compare the middle result by full-route FPS. Use `--profile` or `--cpu` only on a separate diagnostic run. Without `--edge` the launcher uses software rendering for functional tests.

- The Wabush route positions the dozer relative to the generated standpipe, propane tank and elevator. The game handles input, contacts, rupture, fire, grain transport and reverse motion. The overlapping interval includes frames with a wet sheet, suspended cargo and a fire pool, hot site or burning cell. A fire pool is sufficient, so this test does not imply a spreading building fire.
- `--live` records actual browser animation callbacks, including the normal elapsed-time clamp. It measures scheduling and CPU work. It cannot directly measure display scanout. `--fixed` samples one game step per draw and records GPU queries when available. The two results are not interchangeable.
- `--retries=1` saves the entire first launch under the original tag, resets the same town in the open tab and writes the second drive under `trial-retry1`. Run `--film` with that second tag for a retry replay. Always report fresh launches separately. The threshold is the same for each drive.
- `--check` compares 21 checkpoints per town at matching simulation ticks. State fingerprints cover scalar fields of the dozer, liquid cells, grain cells, cargo, hazards, rubble and particle records. This is a regression sample. Nested objects and every field of the world are outside its scope. The image check fails if mean absolute RGB error exceeds 0.15 on a 0–255 scale or over 0.5% of pixels differ by more than eight levels on any channel. Both limits apply per frame.
- `--film` captures the game canvas separately from timing. It uses the original frame deltas and tick schedule, with repeatable camera shake. It checks the tick and effect counts on each replayed frame. The canvas omits DOM controls. Hold frames to their recorded timestamps when encoding.
- `--stress` tests rush-hour Midtown, a panning Chicago overview, a synthetic second outlet on the Wabush flood and the complete Controlled Demolition outro. CPU costs use a fixed step and include scene preparation and render submission. Only live drives are used for the steady frame-rate check.
- The proposed 60 Hz gate requires at least 59.5 callbacks per second, no gap of 25 ms or longer, exactly one physics tick per presentation on the 60 Hz test host, no reported dropped simulation time and p95 CPU work at or below 16.67 ms. It returns a failing exit status if the goal is missed. Keep these hardware-dependent measurements separate from deterministic CI checks.
