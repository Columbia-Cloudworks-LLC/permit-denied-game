# CONFLUENCE

Map generation creates opportunities for collisions. A site is only a record of where the equipment fitted. The normal dozer, structural damage, fuel, bulk goods and water systems decide what happens. Starting the map never ruptures a tank or lights a fire.

## Placement

1. **Working properties.** Use an actual storage face for bulk goods, a service yard for tanks and tools, a barn or workshop for fuel and combustible material, and a supported roof fixture for a rooftop tank. A silo's outer row takes precedence over a flat store. Cargo still follows regional stock and season.
2. **Water supplies.** The water inventory in `src/world/waterAssets.ts` is independent of splash size. A standpipe buckles and drops its load. Tanks, trailers and reservoirs discharge over time. A roof fixture empties at the nearest eave when its support gives way. Existing stock tanks, troughs and rain barrels also work outside a planned site.
3. **Access and runoff.** Sample the grade every half metre from a five-metre approach up to the receiving face. Prefer downhill flow and reject excess cumulative climb, blocked approaches, submerged or uneven pads, and equipment on road surfaces or landings. Hold back space for spawn points, vehicles and private parcels. A clear local approach does not promise a straight route from spawn.
4. **Spacing and cost.** Aim for two to four small sites and one or two medium sites where space permits. Attempt one larger group on 16% of seeds, including a 2.4% chance to try a three-system site. Existing municipal towers suppress these larger groups. Centre separation is greater than the sum of the reserved distances of 10, 17, 31 or 33 m respectively. A full map can trade generic dressing for a complete group. Leave authored fixtures and residential scenery intact. Do not create a site when it cannot fit.
5. **Verification.** The atlas audit, drive tests and production replays measure different things. Use all three when adjusting placement, timing or capacity. The per-town record is not a script and is never consulted by the live physics solver.

The player path runs after mission layout changes and before traffic. Regional town builds outside Game can use the regional placement hook. The planner is idempotent. Home, demonstrations and controlled test scenes keep their authored layouts.

## Run the checks

From the repository root with the project's Node version and dependencies installed, run the following commands.

```sh
npm run check
npm test -- src/world/confluence.test.ts src/sim/deluge.test.ts src/sim/loose.test.ts
npm run build:dist

# All atlas destinations, including default job refits
LAYOUT_ONLY=1 node scripts/audit-confluence.mjs > layouts.log

# Reproducible shuffled sample of 64 straight, blade-down approaches
DRIVE=1 node scripts/audit-confluence.mjs 0 1 64 > drives.log

# Aim between the trailer and the propane bottle on a service site
SITES=gn-4632595 ROLE=service ASSET=propane-tank STRADDLE=1 DRIVE=1 node scripts/audit-confluence.mjs

# Controlled low breach or ground flame followed by water
SITES=gn-6174844,gn-5061221 node scripts/audit-confluence.mjs
```

The optional arguments are the zero-based shard number, shard count and per-shard limit. The default environment is clear autumn. Use `WEATHER` and `SEASON` to repeat in other conditions. Results are JSON lines beginning with `@@`. Any failed validation sets a nonzero exit status. Existing scenery budget exceptions are reported separately. Additional overage is an error.

- `sites` describes the first object, paired inventory and receiver. The vector `dx, dy` points outwards from the wall. The nominal approach starts at `(x + 5 dx, y + 5 dy)` and heads in the opposite direction.
- `trial.i` identifies the selected site. A value of -1 means no eligible site matched. The default priority is storage, then service and finally fuel in drive mode.
- `trial.qty` is peak suspended bulk volume in cubic metres. `peak` counts suspended portions and `wet` counts allocated water cells including damp ground. `put` is the number of local cooling actions. A building may keep burning elsewhere.
- Probe mode deliberately prepares material or a finite fire at the receiver. Drive mode changes only the starting mark and controls. It measures what happens if the player aims for a site. Neither mode measures spontaneous encounter frequency.
- `cost` measures one-time siting CPU time. `trial.p95` is in milliseconds per fixed tick. Drive mode includes vehicle and world simulation. Probe mode measures the bulk and water solvers only. Thread CPU time can be quantized on virtual machines.

## Capture and profile

Use Playwright Chromium, FFmpeg with libx264 and drawtext, and DejaVu Sans Bold for the titles. The four default routes are Dothan, Aurelia, Rugby and Wabush.

```sh
node scripts/capture-confluence.mjs
node scripts/capture-confluence.mjs --film
node scripts/capture-confluence.mjs --edit
npm run build:dist
node scripts/capture-confluence.mjs --profile
```

The capture writes to `artifacts/confluence/`. The silent reel plays at 24 fps. Dothan and Rugby use real-time playback. Aurelia uses ¾ speed and Wabush uses ⅔ speed. Capture sets the camera and initial dozer position, drives via the input layer and hides HUD labels. It leaves buildings, equipment, inventory, weather effects and fire states in the hands of the game.

Production profiling samples the renderer every six simulation ticks. Each timing array lists median, p95, p99 and maximum milliseconds. `step` covers Game.step, `prepare` covers world drawing, `draw` also includes render submission and `completed` includes a synchronous one-pixel readback. These render measurements are cumulative. Do not add them. The default runner uses software WebGL. Test on the target GPU before claiming a frame rate.

For a live Windows GPU run, build the production bundle and use `node scripts/capture-confluence.mjs --live --edge` with Playwright and Edge installed. With a separate production server on loopback, set `LOCAL_PORT` to its port. Check the reported GPU before comparing results. The runner renders 60 stationary frames to warm the initial view, then uses display callbacks, the normal follow camera, HUD, traffic and game accumulator. No collisions occur during warmup. `fps` measures browser frame callbacks per second during the drive. `interval` measures callback spacing, `frame` measures main-thread work including submission and `step` measures a single simulation tick. The final screenshot is outside the measured interval. `clippedMs` reports time above the 50 ms input clamp, while `droppedMs` is time discarded by the game accumulator. These short runs exclude load time and are sensitive to other machine activity.
