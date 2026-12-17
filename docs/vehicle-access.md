# Building and driving on the survey

Phase 2A and 2B diagnostics use the final town. Run them before traffic, response, player damage or weather changes. Opening the panel later inspects the current geometry and the original spawn. Neither path changes the placement seed, retries a town, removes props or changes a grade.

## Land and support

The movement sampler and inspector require live public ground support. For a wet point, project onto the road and check both ends of the candidate edge. Continue along each submerged approach until it reaches dry ground, including through split junctions. Private entrances, missing spans and upper decks cannot complete that path. The search excludes the incoming span on the return side. This is a temporary geometric rule. It cannot establish engineering capacity or prove that the two dry points are on opposite shores of an entire lake.

The renderer marks supported wet edges with curbs. At unsupported road ends it shows flooded pavement, using the movement query at cell centers to preserve other crossings. Authored breakable spans keep their own simulation and flood stamps. Ice permits travel without changing construction suitability.

Rectangles use strict intersection. Simple polygons use signed area after clipping to candidate cells, including concave parcels without holes. Test final building bounds, the clipped private pavement and authored shoulders separately. A driveway has no private shoulder mesh. A missing private mesh falls back to the conservative round-capped ribbon. Reconstruct lost survey water for inspection on a copy. Authored setbacks can shrink along dry building edges without moving the occupant. Record remaining parcel margins. Ground fixtures use conservative contact boxes, with registered bridge piers identified separately.

Read diagnosticStatus on validateTown for pass, review or fail. The legacy ok field only covers generation admission. The offline harness also checks refits, spawns, wet solids and approaches. Exit 1 means a failed acceptance check. Exit 2 in access mode means evidence needs review. A pass only covers the checks performed.

## What the driver can do

| System | Gameplay and diagnostic interpretation |
| --- | --- |
| Movement | Fixed 60 Hz. Stock forward and reverse limits are 8.6 and 4.6 units/s. Track steering permits a pivot at rest at 2.85 radians/s. Speed attenuates yaw, lateral grip damps slide, and hard turns scrub speed. |
| Hull | Nominal length 2.35 and width 1.55. The structure solver uses a radius 0.92 circle against solid ground cells, fixtures and prop boxes, with separate round pool and trampoline radii. Landings use an oriented tread box. |
| Blade | Five samples across half-width 1.08 times hydraulics, reach 1.42 plus 0.12 when down plus 20% of depth 0.38. A reachable ground cell must actually contain a lowered blade sample. Grade differences over 1.15 prevent grinding. |
| Vehicles | Contact uses an oriented square of side 1.472 and height 0.65 against part boxes with a 0.25 lower threshold. Parked vehicles can move on impact. The initial scan holds them still. |
| Ground | Center, front and rear pin offsets are 0, +0.92 and -0.552. Rock, forest core and liquid water stop free travel. The simulation can slide or retain an open center when an outer pin is blocked. The scan conservatively checks all three. The triangle height field and contact plane set elevation and pitch. Squared gradient above 1.1 removes uphill motion. |
| Roads | Traffic lanes and the terrain flood alone cannot certify hull clearance. Ground routes use public ribbons. Interchange acquisition, rails, falling and landing are separate runtime states. The scan does not search upper layers. |

The inspector and offline tool share scanAccess. The broad search uses integer offsets from spawn with a budget of 18,000 expansions. It samples quarter-unit translations and pivots no larger than 0.27 radians. For unresolved required targets it checks up to 64 nearby poses, pivots in both directions through 144 heading bins and samples forward and reverse rays at eighth-unit intervals up to 24 units. Each probe reuses the contact index, terrain pins, scarp, vehicle SAT, circle tests, blade points and vertical cutoff. Optional targets may remain unsampled once the count is met.

Each failed target gets its own nearest recorded rejection, obstacle ID when available and path back to spawn. The first 2,500 rejected broad steps supply candidates. They can miss the true obstruction. Street and property paths share a spawn. The search does not drive an uninterrupted street-to-target sequence. Static checks cannot establish a win. The live panel recomputes after run setup with the active blade width.

## Orders

- Standard needs landmark settlement at 90% loss and the dollar goal. The scan sums breach prices once per distinct contacted cell, excluding bonuses, collapse, salvage and prop income. The approach flag is independent of the cash screen. Low sampled value triggers review. A high value still does not establish that a player collected the money.
- Clean Sweep and Springfield need all designated properties. The Big One needs its selected property. Local exhibits refit geometry before the corresponding scan. The cow still requires three supports and a settled landing. Grain discovery and the push alternative remain runtime conditions.
- Wrecking Run needs multiple properties and timed hits. Overtime requires the actual four or six demolitions. Chain Reaction needs one eligible source and a distinct receiving frontage. The job director supplies candidates and counts. Collapse direction, Chicago points, timing and consecutive scores need playtesting.
- Sandbox free driving has no imposed landmark or cash requirement. A return menu does not require a physical exit. Yard shopping, special study interactions and expeditions are outside the named-destination sweep.

## Reproduce

Run the following from the checkout. The capture commands write video, stills and poses using the isolated Playwright boot hook and FFmpeg.

```sh
npm run build
node scripts/verify-destination-layouts.mjs --access --jsonl --seasonal >artifacts/access.jsonl
npm test -- src/debug/driving.test.ts
node scripts/perf/access-drives.mjs
node scripts/perf/access-scenes.mjs
```

Pass destination IDs after the flags for a subset. For parallel runs set ACCESS_SHARDS and zero-based ACCESS_INDEX. Each worker selects alternate profiles independently. Add debug=1&geo=access to the game query. Green marks sampled poses, amber unknown space, purple solids, navy vehicle parts, coral rejected steps, gold targets and cyan successful approaches. Red paths lead to a nearby failed step. The nearest obstacle is a lead for inspection. Save survey details for replay. For a specialty use the development lab with lab=1 and contract=big or the chosen order.

## Driving evidence

The five recorded 60 Hz control sequences in src/debug/driving.json begin at the generated spawn. Each integration with stepDozer and stepWorld must reduce HP on the named order target. The production browser replay independently feeds the same controls to the isolated Sandbox game with the order selected. It checks the target HP and the Brinkley retry panel. The four-second videos accelerate the drives. Separate scene clips use local starting poses. The blocked spawn is a deliberately moved prop in a disposable town.

| Site | Order | Target | Blade |
| --- | --- | --- | ---: |
| Brinkley | Sweep | Lot 5 Detached Garage | 1 |
| Longview | Sweep | Lot 4 Corner Taproom | 1 |
| Chamberlain | Sweep | Lot 3 Side by Side Duplex | 1 |
| St. Stephen | Big | Lot 110 Bakery Walkup | 1 |
| Pittsburgh | Big | Gulf Tower | 1.4 |

Pittsburgh used winter precipitation. The others used clear summer weather. The four generated stops have new 60 Hz recordings for their expanded street networks. Each trace ends at a damaging contact. Completing a timed contract needs a separate check.

## Phase 2C

Inspect the unsupported terminal roads and authored shoreline seams in [the advisory list](access-findings.md). Recheck the actual bases of wet props before moving them. Resolve low cash screens with input-driven demolition, including piles, progressive clearance and settlement. Exercise the special interactions, scoring, consecutive hits, response pressure and deck transitions in full runs. Recheck every offered job on any repaired layout before considering hard dispatch rejection.

## Revised sweep on geography v3

Four shards tested 1,000 summer sites with stock blades and 164 alternates with 1.4x blades. Alternates included 55 winter precipitation, 55 autumn fog and 54 spring storm runs. Each worker picks the first occurrence of each profile in its shard. Reproduce with ACCESS_SHARDS=4 and ACCESS_INDEX from 0 to 3. Five exhibit destinations were retested after correcting instance identity and restricting exhibit membership checks to the exhibit's own job. The results below include those replacements.

| Diagnostic | Default | Alternate |
| --- | ---: | ---: |
| Generated, clear spawn, escaped and found street | 1,000 | 164 |
| Standard landmark approach | 1,000 | 164 |
| Specialty approach counts met | 4,294 | 687 |
| Independent exhibit refits | 17 | 0 |
| Diagnostic pass | 838 | 149 |
| Review | 162 | 15 |
| Fail | 0 | 0 |
| Low sampled breach value | 75 | 2 |
| Sites with footprint findings | 87 | 13 |
| Sites with public edges lacking two proven approaches | 77 | 3 |
| Broad search reached budget | 306 | 58 |
| Median measured scan time | 418 ms | 478 ms |

These categories overlap. None of the five previously missed approaches remains unresolved. No surveyed building conflict, wet buildable envelope, isolated spawn or proven impossible order surfaced. The remaining 13 non-pier wet boxes, 12 parcel margins, 275 shoulder reports and two pavement reports per season set need inspection. The separate 0.02-unit sampling check retained public support for all 239,425 road samples across the original 97 private entrance reports. Sub-sample slivers remain possible.

Eight layout signatures changed from the previous build. Fernie changed in summer and winter. Fermont, Meads, Menomonie, North Port, Thomasville and Ludington changed in summer. Replaying those cases with only the former crossing predicate restored all eight previous signatures. Building counts and dozer starts were stable. North Port gained one prop. The signature covers building placement, props, road geometry, lot boundaries and starts. It excludes setbacks and mutable state.

Measured scan time includes the baseline and order assessments. Generation, refit construction and separate refit scans are outside that timer. Peak sampled worker RSS was 982 MiB including generation and Vite. Concurrent tests and captures affect timings. Initial JS moved from 1,875,990 to 1,877,643 bytes. The town chunk is 665,254 bytes. Limits remain 1,880,000 and 665,600 bytes.
