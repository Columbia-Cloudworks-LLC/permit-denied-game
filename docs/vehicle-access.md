# Building and driving on the survey

Phase 2A and 2B diagnostics use the final town. Run them before traffic, response, player damage or weather changes. Opening the panel later inspects the current geometry and the original spawn. Neither path changes the placement seed, retries a town, removes props or changes a grade.

## Land and support

The old validator skipped every wet road check if the network object matched. The movement sampler also granted support to a lone driveway. A wet cell now needs a live, public ground ribbon at the sample for temporary travel. Queries consider all overlapping ribbons so a nearer private entrance cannot hide a legitimate crossing. Independent positive layers support their riders only. A cut or lost span supplies no support. Authored breakable bridges retain their own simulation and flood stamps. Ice changes movement only.

A cell center missed thin positive-area contacts. The surface lattice bounds each search. Rectangles use strict inequalities and simple polygons use signed area after clipping to each candidate cell. The test includes rotated and concave parcels without holes, final cell-scaled building bounds, and polylines with shoulders and round ends. The natural triangle bed recovers lost water for inspection without mutating the grid. Ground fixtures and props use the simulation hash for vertical contact. Their water candidates use conservative boxes and include possible moorings and bridge hardware.

Read both fields from validateTown. Existing layout errors stay in issues. New road and authored parcel contacts are in footprintIssues so legacy admission checks remain usable during review. The destination tool reports both and exits nonzero for findings. A listed edge is a sample of contact, not a count of wet square units. Several edges may share a cell. Construction remains restricted on ice.

## What the driver can do

| System | Gameplay and diagnostic interpretation |
| --- | --- |
| Movement | Fixed 60 Hz. Stock forward and reverse limits are 8.6 and 4.6 units/s. Track steering permits a pivot at rest at 2.85 radians/s. Speed attenuates yaw, lateral grip damps slide, and hard turns scrub speed. |
| Hull | Nominal length 2.35 and width 1.55. The structure solver uses a radius 0.92 circle against solid ground cells, fixtures and prop boxes, with separate round pool and trampoline radii. Landings use an oriented tread box. |
| Blade | Five samples across half-width 1.08 times hydraulics, reach 1.42 plus 0.12 when down plus 20% of depth 0.38. A reachable ground cell must actually contain a lowered blade sample. Grade differences over 1.15 prevent grinding. |
| Vehicles | Contact uses an oriented square of side 1.472 and height 0.65 against part boxes with a 0.25 lower threshold. Parked vehicles can move on impact. The initial scan holds them still. |
| Ground | Center, front and rear pin offsets are 0, +0.92 and -0.552. Rock, forest core and liquid water stop free travel. The simulation can slide or retain an open center when an outer pin is blocked. The scan conservatively checks all three. The triangle height field and contact plane set elevation and pitch. Squared gradient above 1.1 removes uphill motion. |
| Roads | Traffic lanes and the terrain flood alone cannot certify hull clearance. Ground routes use public ribbons. Interchange acquisition, rails, falling and landing are separate runtime states. The scan does not search upper layers. |

The lazy inspector and offline tool share scanAccess. It samples quarter-unit translations and pivots up to 0.27 radians per sample, backing up when that reduces the turn. It reuses the contact index, terrain pins, scarp, vehicle SAT, circle tests, blade points and vertical cutoff. It retains one heading per lattice site and stops after 18,000 expansions. This can miss alternate turns, diagonal gaps and routes through breakable clutter. There is no search in the gameplay tick. A witness is a sampled geometric approach. Only the regression fixture replays the blade contact through stepWorld. A route can still require inertia management, damage, heat, track wear or recovery from a fall.

## Orders

- Standard needs landmark settlement at 90% loss and the dollar goal. The scan sums collapse, rooftop and bonus potential once per contacted building. It excludes unverified prop income. Potential does not guarantee payout.
- Clean Sweep and Springfield need all designated properties. The Big One needs its selected property. Local exhibits refit geometry before the corresponding scan. The cow still requires three supports and a settled landing. Grain discovery and the push alternative remain runtime conditions.
- Wrecking Run needs multiple properties and timed hits. Overtime requires the actual four or six demolitions. Chain Reaction needs one eligible source and a distinct receiving frontage. The job director supplies candidates and counts. Collapse direction, Chicago points, timing and consecutive scores need playtesting.
- Sandbox free driving has no imposed landmark or cash requirement. A return menu does not require a physical exit. Yard shopping, special study interactions and expeditions are outside the named-destination sweep.

## Reproduce

Run the following from the checkout. The last command writes video, stills and poses using the isolated Playwright boot hook and FFmpeg.

```sh
npm run build
node scripts/verify-destination-layouts.mjs --access --jsonl --seasonal >artifacts/access.jsonl
node scripts/perf/access-scenes.mjs
```

Pass destination IDs after the flags for a subset. For parallel runs set ACCESS_SHARDS and zero-based ACCESS_INDEX. Each worker selects alternate profiles independently. Add debug=1&geo=access to the game query. Green marks sampled poses, amber unknown space, purple solids, navy vehicle parts, coral rejected steps, gold targets and cyan successful approaches. Red paths lead to a nearby failed step. The nearest obstacle is a lead for inspection. Save survey details for replay. For a specialty use the development lab with lab=1 and contract=big or the chosen order.

## Phase 2C

Start by distinguishing shared public junction caps from private pavement beyond the supporting ribbon. Clip approaches at real public boundaries and recheck support on the original survey. Review authored pin and shore conflicts with plan owners. For unresolved searches retain multiple headings near bottlenecks and replay candidate controls against disposable copies, including actual prop damage, deck transitions and objective triggers. Retry frontage, setback or orientation locally only after confirming a defect. Keep original drainage and seeds. Recheck all orders after refits and delay hard dispatch rejection until false positives are resolved.

## Review run on geography v3

Source baseline f5c2f1c, release 1.0.81. Four workers ran the destination harness with clear summer and the stock blade. Each selected its own profile alternates for winter precipitation, autumn fog and spring storms with a 1.4 blade. The first pass conservatively asked for every candidate. A targeted follow-up applied the actual order counts to misses and checked flagged layouts and exhibit refits. All 181 matched replay signatures agreed. The timings below are from the first pass.

| Group | Placed | Sites with footprint findings | Road edge contacts | Wet lots | Standard approaches | Other inconclusive orders | Median scan |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Authored default | 21 | 10 | 163 | 12 | 21 | 0 | 368 ms |
| Procedural default | 979 | 81 | 97 | 0 | 979 | 4 | 426 ms |
| Authored alternate | 21 | 10 | 163 | 12 | 21 | 1 | 394 ms |
| Procedural alternate | 143 | 12 | 16 | 0 | 143 | 0 | 461 ms |

All 1,000 default sites and 164 alternates generated. No unsupported spawn, wet building rectangle, proven impossible objective or confirmed invisible wall surfaced. The strict harness returned findings at 91 default sites and 22 alternates. The default pass stopped at its search budget on 570 sites even though it found Standard witnesses. The 164 alternate runs comprise 55 winter, 55 autumn and 54 spring cases.

The 97 procedural contacts are driveway candidates. On 32 early reports a 50 by 50 sample of each reported cell found no point losing support after excluding driveways. These are suspected shared-junction false positives for travel. Miramichi (gn-6075081, seed 30458199) illustrates the mismatch. The rectangular placement margin starts at y 8.1456 while s53 has a 1.075-radius end at x 81.7567. Its cap reaches cell (82, 7), where a public road also provides support. The old network exemption reported nothing. The new report names s53. Authored contacts include shoreline slivers along streets with dry centers. A separate attachment and prop screen on the follow-up subset found candidates in seven default towns including bridge piers. These need individual owner review.

The remaining Clean Sweep approaches are Brinkley (gn-4103042), Longview (gn-4707814) and Chamberlain (gn-5226824). The Big One missed St. Stephen (gn-6158349) and winter Pittsburgh (gn-5206379). In St. Stephen, seed 2370723978, a local replay facing pi/2 at (59, 24.83859) passed the trash can near the boarding house. The spawn-to-target route remains unresolved. The blocked video is a negative control that moves a vending machine onto the Northwest Territories spawn, not a natural generation defect.

First-pass scans took 451.863 worker seconds for defaults and 79.191 for alternates. Peak sampled worker RSS was 967 MiB including Vite, game code and generation. This does not isolate incremental heap use. Matched d10 seeds 1 through 40 measured 644.7 ms median before and 399.5 ms after with varying host load. Do not infer a speedup. Both recorded 243,741 survey bytes, 25,191 wet cells and zero wet lots or buildings in that sample. Initial production JS rose from 1,874,288 to 1,875,990 bytes under the unchanged 1,880,000 limit. The lazy geography chunk grew from 6.32 to 11.62 kB. No loading screen was added.

See [default destination findings](access-findings.md) for replay IDs and example cells.
