# Modular vehicles

The vehicle proving yard contains thirteen configurations with two paint variants each:
sedan (`car`), hatchback, pickup, panel van, box truck, bus, tractor, combine,
forklift, tracked skid steer, tracked excavator, tractor with farm trailer, and the
heavier police cruiser (a sedan body with `"lightbar": true`). Through traffic and
police driving are described in [traffic.md](traffic.md).

Five more belong to the authority response ([campaign.md](campaign.md#authority-response)):
`state-interceptor`, `tactical-van`, `guard-humvee`, `guard-troop-truck` and the parked
`dot-dump-truck` that anchors a roadblock. Their hit ratings, ram and wedge live in
`AUTHORITY_UNITS` (`src/game/authority.ts`), not in the vehicle package.

Three more are rolling stock (`freight-locomotive`, `boxcar`, `tank-car`, family `rail`): an
underframe on two trucks with a body, plate steel at three times a road vehicle's part strength,
with no driver. A city plan parks them on a rail line, where the dozer can shove them off the
track; see [city plans](city-plans.md#rail-lines). A fourth, `monorail-car`, is the same underframe under a
low glazed body: it rides a city plan's beamway as a drawn train and becomes a derailed rail car when
its beam is dropped ([monorails](city-plans.md#monorails)).

`state-ferry` (family `boat`) is a double-ended car ferry, plate steel like the rolling stock: a
hull, car deck, glazed cabin, two wheelhouses and a funnel. It has no driver either. A city plan
moors it at a berth, where the dozer can ram it loose to drift into the next pier
([ferries](city-plans.md#ferries)).

Open `?yard=1`, then **Debug → Assets → Category: vehicle**. Choose a vehicle and
use **Jump to baseline** or **View whole example**. The proving controls provide
route driving, park/stop, camera following, a staggered fleet demonstration,
damage/attachment overlays, directional impacts, and a falling overhead load.
The player continues to operate the bulldozer. Arms and forks are destructible
travel assemblies, not controllable working tools.

## Authoring

Definitions are discovered recursively from `src/world/data/vehicles/**/*.vehicle.json`.
Each source chooses a family/body assembly, dimensions, mass, reward, two paints,
speed and steering configuration. `src/vehicle/definitions.ts` expands these into
validated parts: shape, placement, parent attachment, role, material appearance,
mass share, strength, mount strength and deformation limit. Existing families can
be reused with new proportions and parameters; a genuinely different construction
requires adding an assembly recipe. Renderers and simulation do not branch on
vehicle IDs.

The registry rejects duplicate vehicle and part IDs, invalid dimensions/movement,
bad attachment references, cycles, inconsistent mass totals and more than sixteen
damage regions. New definitions appear automatically in the picker and capture
catalog. New vehicle types are yard-only until explicitly added to district
placement rules. Existing car and tractor IDs migrate into vehicle instances;
their models scale to the original reserved footprint. Their existing cash
rewards are retained.

## Runtime and integration

- `VehicleDefinition` is immutable authoring data; `VehicleState` contains motion,
  damage, attachments, route state, ownership and operational/disabled/wreck state.
- `Town.vehicles` owns all vehicle simulation. `Town.roadCar` is a compatibility
  reference for the existing road-demo and camera controls, not another simulation.
- `createVehicle`, `hitVehicle`, `stepVehicle`, `partPose` and `stepVehicleWorld`
  are the main entry points. Contact batches carry position/height, direction,
  impulse or sustained load, duration and source identity. Repeated samples from
  one source are reduced to the strongest contact before damage is applied.
- Vehicles the dozer's size and up (box truck, bus, tractor, combine, excavator,
  trailer) take part damage: it acts locally, transfers reduced load to parent
  assemblies, and persists. Engine/running-gear failure disables propulsion;
  structural failure pays the reward once and leaves the chassis in the world.
  Wheel/track damage also reduces speed, steering authority and traction.
- Smaller vehicles are `crushable` (mass 5 or under, or `"crushable"` in the
  source) and compact instead; see [Crushing](#crushing).
- Attached parts have no independent physics. Detached parents carry their still
  attached descendants; existing detached children remain separate. Assembly mass
  is partitioned by attachment ancestry without adding duplicate debris mass.
- Wheeled, rear-steered and differential-steered controllers share route following.
  The trailer uses a bounded articulated hitch. Obstacle recovery stops after three
  attempts. Road routes include a connected approach from the current position;
  damaged vehicles are not projected back onto a lane.
- Collision uses world-space oriented boxes and height intervals, a cached static
  index and a dynamic vehicle index. Motion substeps are bounded. Sources include
  the dozer/blade, vehicles, solids, moving debris, explosions and aggregate
  structural-collapse loads. This is controlled game physics, not a soft-body or
  general rigid-body solver.
- At most six detached assemblies per vehicle are integrated, sharing the existing
  active-debris budget. Overflow settles into sleeping, persistent collision. Wrecks
  retain their shape and can wake when hit. Detached parts stay owned by their
  source bay after leaving it; restoring that bay removes its entire old instance.

## Collision ownership

`FleetIndex` in `vehicle/world.ts` belongs to one town via a weak key. Each motion
substep freezes the starting part poses. Rigid assemblies occupy one spatial
envelope each. Detached parts use separate entries so a rolling wheel never
expands a chassis query across the map. Sleeping rigid bodies retain their
entries until a pose, revision or membership change. A moving rigid body can
reuse the exact part boxes from the previous substep as its initial snapshot.
Identity, position, height, orientation, suspension, steering, scale and
revision must still match. The grid entry itself is rebuilt for active bodies.
A collision can correct position after the boxes were generated, so a revision
match alone would be insufficient. Keep part changes coupled to
`VehicleState.revision`. Articulated and separated assemblies always refresh.

The runtime derives parent and driven wheel indices once from each definition.
It sums the masses of an intact assembly once in the original part order.
Separation immediately switches back to per-assembly mass accounting. Drivers
read current wheel damage on each substep, even if their route stays unchanged.

The envelope only rejects distant candidates. Exact oriented boxes, deck
heights and the existing solver determine contact. Simultaneous hits resolve
in the original first-shared grid cell order, then vehicle and part order.
Impact still wakes a parked vehicle regardless of the camera. The waypoint
follower uses its own nose probe. Drivers with direct controls already check
the swept path before integration.

The dozer and vehicle static hashes preserve their distinct floor and fixture
rules. Street edits replace changed prop slots. A broken prop becomes inert
in the dozer grid immediately and leaves the vehicle grid on the next fixed
world sync. A new break during vehicle integration already stops blocking
subsequent body contacts in the same substep. Building damage replaces the
affected owner's ground geometry. Call `invalidateWorldCollision()` after
editor topology changes. Replacing a town releases its cached indexes.

`vehicleStats` resets on each call to `stepVehicleWorld`. `indexedParts` counts
part boxes in newly indexed assemblies, `parkedParts` counts boxes reused over
all substeps, and `staticRebuilds` and `staticUpdates` distinguish complete
vehicle static grid builds from local owner changes. `candidates` counts
vehicle-versus-solid and vehicle-versus-vehicle part pairs reaching the
coarse distance test. `checks` counts those passed to the height and oriented
box test. Neither count includes blade, dozer, route-probe or rubble checks.

## Drawing moving traffic

The simulation increments a vehicle revision on every integration step, even
in a stopped queue. At zoom 1.35 and below, an intact passenger vehicle or
truck with a traffic driver, at least five world units from the dozer, can
instead keep its geometry in local coordinates. The existing DrawCache holds
the body, cast silhouette and contact patches under separate keys. All three
translate by the exact projection of the same world position. Each frame
still culls the original world bounds, including the shadow margin, and sorts
by current world depth. Leaving view releases the corresponding graphic.

The paint key includes model, paint, scale, deck height, heading and steering.
Heading resolution depends on model size, with cardinal headings exact.
At this scale the surface painter keeps the same windows, tires and materials
with plain hubcaps. A regression sweeps 100 angle and steering combinations
per road model at 1.35 zoom and checks every projected part corner for less
than half a pixel of displacement. Impact deformation, loose assemblies,
nearby vehicles, close zoom and part diagnostics use the original full pose
including the moving wheel mark. Daylight changes clear all three caches.
These are display choices only. No pose is written back to gameplay.

Measure the two paths on identical traffic with
`OUT=artifacts/paint.json npx vite-node scripts/perf/vehicle-paint.ts` after
creating the output directory. This alternates the order of the two draws
each tick on Minnesota Downtown at 1.5× demand with the dozer stationary.
Both use the same 1600 × 900 culling window at zoom .86. One forces the
close-detail paint path for every vehicle. The other uses ordinary distance
and zoom rules. After 40 warm-up ticks, 180 samples report mean graphics
rebuilds, body and command preparation time, and the separate shadow
submission time. These are Node CPU measurements. They exclude simulation,
visibility tests, other scene objects, browser submission and GPU work.
Use the [performance laboratory](performance-lab.md) for live frame pacing.

## Crushing

A crushable vehicle keeps one `Compaction` record instead of per-part damage
(`VehicleState.compact`, tuning in `CRUSH` in `runtime.ts`).

- **Where it folds:** each hit raises a target, split by the direction of the push
  in vehicle space: front, rear, either side, or the roof for a load from above.
  The body folds toward the target at `CRUSH.rate` per second rather than
  snapping. `partPose` squeezes every part toward the struck sides (up to 45% of
  the length, 40% of the width, 60% of the height), sags the roof, buckles each
  panel its own repeatable way, and breaks the glass. Collision boxes come from
  the same poses, so the wreck collides as the block it looks like.
- **What comes off:** nothing but wheels, two at most. Passing 35% and 75%
  compaction each give one chance (80%, then 40%) to shed the wheel nearest the
  blow, which rolls off sideways. The roll uses a hash of the vehicle id, so
  replays match.
- **What crushes:** the dozer body while it is driving at the vehicle, the blade
  while either is driving into the other (a parked blade is only a wall), moving
  debris, explosions and collapse loads. Knocks from other vehicles and from
  walls leave no mark below `CRUSH.bump` and count for half above it, so traffic
  survives a fender-bender.
- **Status:** past 30% the vehicle is disabled; past 65% it is a wreck and pays
  its reward once. The police cruiser is crushable but hit-rated: each counted
  hit folds the nose in by a third and the third wrecks it.
- **Weight:** a crushable hull passes on 45% of a hit's shove while it crumples.
  Once out of operation it weighs `1 + CRUSH.heft × compaction` times its mass to
  the dozer and to other vehicles (3.5× when flat) and drags harder on the ground,
  so a crushed wreck stalls the dozer far longer than the car it was.

## Verification

Use the local Node entry points on Windows:

```powershell
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vitest/vitest.mjs run
node node_modules/vite/bin/vite.js build --configLoader runner
```

Browser verification uses the development server because the test harness imports
the production TypeScript modules through Vite:

```powershell
node node_modules/vite/bin/vite.js --configLoader runner --host 127.0.0.1 --port 5178
$env:VEHICLE_TEST_URL='http://127.0.0.1:5178'
node scripts/verify-vehicles.mjs
$env:MOBILE_TEST_URL='http://127.0.0.1:5178'
node scripts/verify-mobile.mjs artifacts/vehicle-mobile
```

Vehicle tests cover locality, rotated contacts, sample deduplication, gentle
pushing, sustained damage, inherited attachments and conserved mass, disabled
propulsion, one-time rewards, crushing (a rammed car against a rammed box truck,
the two-wheel limit, wreck weight, fender-benders), all twelve route controllers, towing, sleeping and
active-body limits, height separation, direct collisions, blocked routes, overhead
loads, bay restoration and a 120-wreck/12-active scene. The full suite also runs
the existing accelerated twenty-minute simulation benchmark.

The `?capture=1` route's `vehicleScenario` stages front/side/rear/overhead
contact, travel, settling and pushing a wreck. Damage comes through the
production contact function rather than assigning health to zero.

The browser report at `artifacts/vehicle-verification/report.json` records the
test machine, browser, desktop/mobile controls, simulation and render submission
timings, body counts and heap usage over repeated restoration. Render submission
timing is not an end-to-end GPU frame-time measurement. Mobile tests emulate input
and viewport geometry; they do not establish physical-phone performance.

Generated screenshots, reports and build output stay in ignored artifact folders.
No commit or deployment is part of this implementation.
