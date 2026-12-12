# Traffic and police

Through traffic and police live in `src/vehicle/traffic.ts`. The session attaches a `TrafficState` to `town.traffic` after it builds the town (`Game.attachTraffic`). Test maps, the tower test, demos, the brick job, and headless sim tests get no traffic unless they create it.

## Entrances and destinations

Procedural towns use `src/world/edgeRoads.ts`. It looks for a straight extension of a public road on each side, clear of lots, buildings, open spaces and other roads. It retains the original bounds. The normal edge test looks for a terminal within 1.5 units of the boundary. Authored city plans can instead mark a continuing street at its original terminal. This leaves narrow waterfronts and bridges where the designer put them.

`trafficGateways` resolves both kinds of terminal **after** the generator splits roads to serve individual lots. It requires one public approach with an inbound and an outbound lane. A private drive attached at the terminal doesn't disqualify it. A viable entrance must reach a different destination by public lane links without a direct reversal. A lone procedural entrance can still admit police.

## Demand and circulation

The campaign caps remain County 6, Village 8, Township 12, Suburb 14, City Borough 22, Downtown 28 and Governor's Mansion 6. The session passes the configured demand to `createTraffic`. Zero civilians leaves police dispatch and ordinary parked vehicles available.

- Initial traffic samples suitable public lanes, away from the player's start. It targets about 60% of demand with an additional limit based on lane length after allowing for turns. Each car needs a clear spot and a reachable route before it can be created.
- During play, entries use a randomized interval proportional to 26 seconds divided by demand. They require a free approach clear of the dozer and outbound traffic. If at least six drivers are on the road and at least half have been stuck over three seconds, admission pauses until flow improves. Police dispatch runs independently.
- A Dijkstra search chooses a random reachable destination among routes that avoid known blockages. Route costs include travel time, recent congestion, physical obstructions and the driver's eight-second memory of a hazard. A moving driver prefers to keep their original destination. A changed route does not automatically switch back when the street reopens. New entrants can choose it immediately after the next refresh.
- Public routes exclude driveways, immediate reversals and failed spans. Rural routes favor pickups, urban routes favor hatchbacks and delivery vans. Before creating a driver, check the narrowest segment on its initial route. A street under 3.2 units wide gets a sedan in place of any model wider than 1.2 units, leaving space for opposing traffic. Less restrictive streets can still substitute vans for buses or box trucks with long wheelbases. A driver who reroutes keeps their existing vehicle. Civilian paint uses the vehicle's stock finishes and a seeded selection of additional colors. Paint does not change residential ownership, cash eligibility or the police roster.
- A trip completes only at the end of that driver's outbound lane. A long wait never removes a car. Permanent disconnection can leave vehicles queued until a way out is available.

### Sandbox selection

The county dossier is the only preference editor. It saves `pd.sandboxTraffic` separately from progress, tolerating unavailable storage. The selected demand travels in `SessionRules`, the URL and recordings, so changing the preference later cannot alter a replay. Old recordings and links without a choice use Normal. Applied on the next dispatch or explicit county restart, the setting has no effect on Resume. Both reset and new-lot workflows retain the run's choice.

| Link value | Menu | Demand relative to the county cap |
| --- | --- | ---: |
| deserted | Deserted | 0 |
| quiet | Quiet | 0.5 |
| normal | Normal | 1 |
| busy | Busy | 1.25 |
| rush | Rush Hour | 1.5 |
| gridlock | Gridlock | 3 |

Round demand to the nearest whole civilian. Traffic can remain below demand on short roads, on a blocked network or when the arrival rate is lower than the exit rate. Time Challenge always uses its original cap. Restoring authored portals also activates the county's existing traffic-dependent dispatch and garrison code. This changes real encounters on formerly empty maps even at Normal. Timers, prices, objectives and authority profiles are unchanged.

## Steering and junctions

The driver follows lane points at a variable look-ahead, keeps toward their own kerb and rounds corners by trimming samples on each side of a turn. A driver facing away after an impact cannot skip a whole street of points. Cruise varies by vehicle and initial road class. A path check accounts for the actual line swept while straightening out, a moving leader's speed and braking distance. Reversing drivers check rear clearance.

`routeCrossings` caches distance and approach geometry by path identity. Replanning replaces the path. The driver updates its own distance to these crossings each tick. A driveway cut on a straight through street no longer forces a junction decision. Sharp two-arm bends give opposing traffic separate turns. Public junctions closer than six units share claims. Movements through a junction can run together if their paths do not conflict. Followers can join from the same road for up to five seconds.

Admission checks downstream room for the vehicle beyond the last of a series of closely spaced junctions. When the line is occupied, the driver stops outside the box. The oldest ready approach waiting at least one second gets priority over newer crossing traffic once existing claims clear. A side road blocked downstream does not reserve priority. Claims end after the vehicle clears the box, stops short of the approach or leaves play. Claims also expire after ten seconds.

## Obstructions and destruction

Physical perception and driving controls run at 60 Hz independently of the camera. Drivers test the dozer's body and blade, including a predicted box 0.6 seconds ahead at speed. A driver brakes for a stationary obstruction, tries a pavement-only passing line when safe and can make a three-point turn when trapped. A braced police van counts as a stationary obstruction. A vehicle pressed against another still uses the normal collision solver.

A spatial hash of public lane samples is built once per traffic state. The route cost refresh runs every half second, sooner after a road feature changes or at a nine-tick checkpoint if the pile field changed.

- Only samples in changed pile tiles read the pile height again. Heights above 0.35 add route cost. Above 0.6 they also create a braking obstacle. Logs and substantial structural remnants use their rotated footprints. Cosmetic fragments have no routing cost.
- Nearby lanes are marked from actual rectangles of props, stationary wrecks, displaced parked vehicles, police posts and a stationary dozer. A prop's edge may extend into a lane even when its centre is off the road.
- A falling or down span closes the intersecting lanes and adds a line of braking obstacles. Vehicles already on the deck remain subject to the existing bridge collapse simulation.
- Nonurgent route checks are staggered by vehicle identity across 18 ticks. A driver examines upcoming lanes and requests a new search only when relevant. Background checks defer after another civilian search that tick. Immediate braking, turning and collision checks remain active. Queues add four seconds per stopped driver to a lane's cost, capped at 20 seconds. A three-second cooldown limits repeated searches.

## Police

- **Dispatch:** `traffic.ts` only queues and spawns; who is sent and when is the authority director's call (`src/sim/authority.ts`, [campaign.md](campaign.md#authority-response)). `requestPolice(state, count)` queues units, `TrafficState.dispatch` is the county's weighted unit mix (`pickUnit`), and `policeActive(town)` counts the ones on the map. Each unit takes its hits, pace, ram multiplier and wedge drag from `AUTHORITY_UNITS`. In Sandbox, **P** queues one more, recorded as a replay action.
- **Posts:** `postUnit(v, post)` sends a unit to a line slot (`TrafficPost`: the spot, the heading to lie along, and the ring round the structure it guards) and `garrisonUnit` stands one there braced from the start; `stepPost` drives it there (lanes when far, round the ring when near), swings it broadside and sets `braced`. A unit with a post is left out of `policeActive`. `lineHolds` in `vehicle/world.ts` settles each dozer contact with a braced unit: stall (`TrafficState.stalled`, `stalls`) or breach (`breaches`, `agent.breached`). `agent.flank` is the side a flanker comes in on.
- **Wedge:** a unit whose `wedge` is at least `PIN_WEDGE` holds its nose on the dozer instead of backing off. `settleTraffic` sums the wedge of every unit in contact, caps it at `WEDGE_MAX`, and takes that share of the dozer's speed a second; Ballast & Torque refunds its `resistanceCut`.
- **Sight:** `SIGHT` is the cruiser's view for a straight charge: a 30-unit, ±55° cone from the front bumper, blocked by standing ground- and first-floor cells (`sightBlocked`).
- **Pursuit:** police always know where the dozer is. They route at 16 u/s with light penalties and pass traffic by swerving around it. They charge directly (off-road if needed) when `policeMayLeaveRoad` from `src/world/routing.ts` allows it: within 22 units, past any ram hold-off, and not blocked. Blocked means no line of sight beyond 9 units, or rubble over 0.5 high on the straight line between them (`rubbleBetween`; the last 3 units by the dozer are ignored). Otherwise they keep to the lanes, where buried lanes cost extra.
- **Bounty:** a wrecked cruiser pays `CRUISER_BOUNTY` ($150) into run escrow, counts as a wrecked vehicle for the Shaped-Charge Blade's refund, and adds to the career's `lifetimeCruisersWrecked` at settlement.
- **Hits:** the cruiser's nose is tested against the dozer's full footprint, blade included. Any touch ends the charge and sends the cruiser back to reverse. A collision with more than 2 u/s closing speed counts as one hit, from the cruiser ramming, the dozer ramming, or the blade at speed. Each hit folds the cruiser's nose in by a third; three wreck it (`wreckAfterHits`) and pay its bounty.
- **Ram cost to the dozer:** heat `10 + 1.1·force` and track `7 + 0.8·force`, with force capped at 12. Both cool quickly, so one cruiser stings and two at once hurt. The dozer also takes a small velocity jolt.
- **Push resistance:** the dozer's push mass is `8 × hit × (blade down ? hit : 1) × (1 + 0.5·speed/max)`, where `hit` is 1, or JATO's ×5 during a burn, (`dozerPushMass` in `vehicle/world.ts`). It decides how much each side gives in any dozer-vehicle contact, so the 5-mass cruiser shoves harder than a 2-mass sedan unless the dozer is under JATO, blade down, or moving. A crushed wreck counts for up to 3.5× its mass (`pushMass`), so the flattened cruiser is the hardest thing on the road to move.

## Measuring capacity

Each fixed decision step takes a snapshot of the vehicle, dozer and road-prop
obstacles. Below 96 obstacles a short array scan rejects distant centres before
the exact distance test. Larger snapshots query a 16-unit grid and restore
snapshot order for ties. The current and predicted dozer boxes remain separate.
The pass manoeuvre still considers distant oncoming traffic. Moving the camera
has no effect on decisions.

For a repeatable Node-only cost breakdown run the following from the game root
with dependencies installed. The JSON goes to stdout unless `OUT` names a file.

```sh
OUT=/tmp/vehicle-cost.json npx vite-node scripts/perf/vehicle-cost.ts
```

The fixture uses Minnesota county 6, seed 72531141, summer and clear skies.
Its four road exits support real traffic. Authored downtown plans use their
own continuing streets as gateways. Each case starts a fresh
town, seeds civilian drivers through `createTraffic`, then attaches authority.
It measures 1×, 1.5×, 2×, 3× and 4× the usual cap of 28. The final case adds
350 household cars on a synthetic grid at 1×. That grid can obstruct roads,
so use it to study contact and wake-up cost separately from traffic flow.

After 150 warm-up steps, each case measures 900 fixed steps. The machine
drives forward for four seconds and reverses for six in a loop. The fixture
times `stepTraffic` and `stepVehicleWorld` separately in milliseconds. The
`stat` array also includes traffic settlement. Rendering, later authority
waves and the rest of the world step are excluded. These are CPU timings.
Use the browser lab to measure frame pacing.

Compare the sampled SHA-256 `hash` across revisions before comparing time.
It covers the machine, cash, contact and event counts, ordered vehicle identity,
motion, compaction, revision, status and selected driver state, structural
revisions, broken props and rubble counts once per simulated second and at
the end. Every 30 measured steps the fixture samples operational civilians.
`civ` and `moving` are average populations, with `moving` requiring speed
above 0.5 world units per second. `speed` averages all those civilians,
including stopped cars. `stalled` averages those with `stuckT` above five
seconds. `unique` counts distinct observed civilians and does not imply
completed trips. Keep default density independent of the stress multipliers.

## Reading the counters

`traffic.stats` keeps several bounded counters. `seeded` records initial placements. `entries` and `exits` count subsequent admissions and actual completions. `reroutes` counts changes of the remaining lane sequence. `failedRoutes` includes searches that find no clear destination, including candidate admissions. `recoveries` counts drivers that were delayed for over two seconds and then regained speed above three units per second after their stuck timer drained.

`waiting` counts drivers nearly stopped at a junction limit on the current tick. `waits` counts starts of such episodes, including any still in progress. `waitSeconds` is cumulative across those episodes. `maxWait` tracks the longest continuous stop-line wait and `junctionSeconds` groups vehicle-seconds by junction. These counters exclude ordinary following delays further back in the queue. Use the separate stalled-driver samples for those. Vehicle physics contacts count part-level tests that made contact, so repeated touching may produce many contacts without damage.

## Tests

`src/vehicle/circulation.test.ts` checks crossing priority, simultaneous opposing movements, occupied-box recovery, rerouting after a wreck, reopened streets, changed pile tiles, multiple obstructions and failed bridges with and without a detour.

`src/vehicle/traffic.test.ts` covers density by map, free flow through exits without traffic crashes, a busy suburb draining for 90 s with nobody stuck or wrecked, braking for a parked dozer and going around it or turning back without touching it, ignoring a dozer behind or off to the side, the police sight cone and building occlusion, police pursuit and the three-hit wreck, dispatch queueing a whole wave, per-unit hit ratings, and the sandbox request. `src/sim/authority.test.ts` covers the director: one Command HQ per county, waves under the cap, dispatch halting or thinning when the HQ is leveled, roadblocks, the spotter, the Guard relief clock, Sandbox, and replay determinism. `src/world/edgeRoads.test.ts` checks that every campaign level has at least two exits and that every entrance reaches another exit.
