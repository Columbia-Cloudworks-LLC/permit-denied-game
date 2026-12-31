# Traffic and police

Through traffic and police live in `src/vehicle/traffic.ts`. The session attaches a `TrafficState` to `town.traffic` after it builds the town (`Game.attachTraffic`). Test maps, the tower test, demos, the brick job, and headless sim tests get no traffic unless they create it.

## Life on the Street

Populated runs use the civilian traffic setting to seed ordinary pedestrians. In Sandbox the same density choice controls both. The regular sidewalk population is capped at 420. It runs off camera from a separate seed so zooming or watching a particular intersection cannot change a trip. Pedestrians add no score, vehicle impulses or dispatch calls.

- `src/world/footpaths.ts` builds curb paths and connects actual painted crossings using the same street geometry as the renderer. Walkers can use intact ground-floor walk-in doors with a clear path from the street. They fade at the threshold, spend a few seconds inside, then leave through the same entrance.
- `src/sim/pedestrians.ts` checks approaching vehicles before stepping off a curb. A walker already in the road can retreat or hurry across. Dozers and nearby destruction send people running. Rubble and failed entrances can divert a trip.
- `src/render/pedestrians.ts` animates visible walkers in street view. Overview hides them and keeps the simulation running.

### Coverage and performance

A populated destination can support walkers and patrols on local streets even when no road reaches the edge. Through traffic still needs gateways. A few solo walkers can start on free sidewalks near arrival when the opening blocks would otherwise be quiet. This uses the existing population budget and leaves parties together. On older bridge maps, paved urban junctions can have painted crossings even outside the broadleaf biome. A street without a safe painted crossing or a reachable door gets no route of that kind.

Galloping Mounties warn the next row of pedestrians and demonstrators. Large animals use the same local warning system. The rally keeps its starting positions clear of contract markers and crossing lanes. Neighbors are found through local grids. The renderer reuses unchanged pedestrian poses and skips a rally outside the view. Simulation time and encounter rolls are independent of that view.

A shared district or exact destination link can carry `mapSeed` separately from the layout seed to preserve the encounter roll. To survey every destination, run `node_modules/.bin/vite-node scripts/perf/street-life.ts`. Set `SITES=gn-4140963,gn-5888081` for a subset or split the atlas using zero-based `SLOT` and `SLOTS`. The survey generates a clear Summer town, checks the Maximum Occupancy layout and any available job, and evaluates Summer and Autumn encounter rolls separately. It reports one JSON line per destination and flags missing walking groups, empty arrival blocks, missing entrances and missing crossings for review. A successful roll still requires enough room for the encounter. If a dead end forces the bison pen onto a side street, the herd can form along that street.

### Walking groups and crowds

Up to 40% of the existing population can walk in groups. Most travel in parties of two to four. At landmarks and larger venues, up to eight people can walk together in pairs when the approach has enough room. Companions share a route and adjust pace to stay together. Each still checks traffic independently. A leader waits on the far pavement if the others miss a crossing.

At public entrances and fountains, up to three parties can share a gathering place. Visitors spread into separate standing spots, face companions, gesture, then walk on together. The town checks every approach against street, building, prop and water geometry. These paths stay separate from ordinary through routes. Towns without a suitable meeting place can still have strolling groups.

A nearby dozer or collapse breaks up an affected party. Other parties at the same gathering react together. People take different clear exits where possible and continue as individual pedestrians once calm. Damage to the destination cancels incoming trips. Crowd movement uses its own seeded random stream in `src/sim/pedestrianGroups.ts`.

### Maximum Occupancy

Choose **Maximum Occupancy** in Sandbox traffic to start beside a demonstration. Cars keep the Normal budget. Up to 2,500 additional people gather on reachable streets and open ground near the arrival point. Small or heavily obstructed sites may fit fewer. People sway, raise signs, dodge vehicles, scatter in waves from impacts and return to their places. A fast blade scatters people and loose placards without awarding cash. This preset can be expensive on slower devices.

The rally uses one local navigation field and a pool of positions, velocities and animation states. Perception runs at 60, 15 or 5 Hz according to proximity and danger. Movement runs on the game clock. Zoom affects drawing detail only. The local grid indexes neighbors, rejects blocked diagonals and refreshes when rubble changes. Ordinary towns without a rally or Halloween event skip this pool.

Run `node_modules/.bin/vite-node scripts/perf/occupancy.ts` for repeatable simulation timings. It measures 500 and 2,500 demonstrators, a spreading outbreak and a synthetic worst case with 2,500 already infected. The last case exists only in the benchmark. These are step costs, excluding rendering and the rest of the world.

### Hordes and creatures

The game picks at most one encounter when a populated run starts. `src/sim/encounters.ts` combines the town seed with the recorded map seed. Direct links without a separate map seed use the town seed for both. A retry or replay gets the same roll. Changing the camera, pausing and waiting never roll again.

- **Halloween** has a 1 in 64 chance per eligible Autumn seed. Only the calendar season counts, even if another season looks like Autumn. Up to 38 initial zombies move toward the dozer. A nearby collapse or blast diverts them for 3.2 seconds. The rare event adds up to 240 bystanders when there is no rally. Outdoor walkers and rallygoers can turn through close contact after a short incubation. Indoor and doorway pedestrians are protected. The horde and all infections fade out together by 48 seconds. Nothing respawns or carries into the next town. Choosing Maximum Occupancy never changes the event roll.
- A dense horde around the tracks can cut forward speed by up to 28% and add heat under throttle. The extra heat stops at 80. A blade push or active JATO clears the drag and heat penalty. Civilians and wildlife never apply it.
- **Moose** can appear only in a province or territory the atlas recognizes as Canadian. A quarter of the remaining Canadian rolls select a herd of up to four. They graze, stampede away from the dozer or loud impacts and settle once safe. Running moose can frighten nearby pedestrians.
- **Raccoons** can appear in any season on one in eight remaining rolls. A band of up to seven forages together and runs for cover when disturbed.

The simulation skips encounters without enough clear ground. A shared local navigation grid uses the town's obstacles, grade, water and rubble. Wildlife and hordes can leave the sidewalk. They stay in the arrival neighborhood. Contacts do not directly award cash, damage buildings or trigger police dispatch. The renderer in `src/render/encounters.ts` uses the street view's depth ordering and daylight.

To see the encounters in Sandbox with normal traffic and default county seeds, try Montpelier (US-VT, 7) in Autumn, Terrace (CA-BC, 3) in Winter, or Marion (US-IL, 5) in Summer via a direct county link. Changing Montpelier to Summer rules out the horde with the same seed.

### Local Legends

In an eligible county, choose **Sandbox → Local Legends** to select a 60-second job before dispatch. Free roam is the default. The clock starts with the fixed simulation after landing. The progress card shows the next step and pays the listed amount once in Sandbox cash. Regular demolition earnings are separate. Restart the county to retry a timed-out job. Deserted suppresses every encounter. Local Legends never replaces a Time Challenge objective.

| Job | Region | How to finish | Payout |
| --- | --- | --- | ---: |
| Right of Herd | CO, KS, MT, ND, NE, OK, SD, WY | Drive behind the bison until five reach the amber pen. | $650 |
| The Honk Treaty | Canadian provinces and territories | Stop in the amber ring with the blade up until all six geese cross. | $350 |
| Back It Up | AL, FL, GA, LA, MS | Approach the alligator, then reverse past the starting point to bring it into the blue pen. | $500 |
| Camera Shy | AK, ID, OR, WA | Follow the two sets of tracks in order. Stop with the blade up at a distance of 4.3–12.5 units for a 1.6-second photo. | $750 |
| The Red-Eye Shift | WV | Breach a nearby wall or cause a collapse or explosion. Stop and hold the blade down so Mothman can land. | $900 |

**Secret sighting** — Keep the blade up and stay in the ring after the Canadian crossing. A seventh bird flies in after another 1.8 seconds. The Golden Goose gives no extra cash.

The county link records `legends=1` for an explicit job. A job reserves the local encounter slot. Otherwise, the original Halloween, moose and raccoon rolls have priority. Eligible inhabited maps with a free slot have a separate deterministic chance of a sighting, one in eight for bison, geese or alligators and one in 32 for Bigfoot or Mothman. These encounters have no payout. A visitor still needs tracks or nearby damage to reveal it. Jobs and sightings need a usable route or, for Mothman, a building.

`src/game/legendJobs.ts` defines the regions and jobs. `src/sim/legends.ts` shares the street encounter navigation field. Moving large animals startle nearby pedestrians. Demolition can drive a herd, interrupt a crossing, wake an alligator, spook Bigfoot or call Mothman. The simulation counts one tick after all blade substeps so faster dozers cannot advance the timer or reward twice. See `src/sim/legends.test.ts` and `src/render/operatorMenu.test.ts`.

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
| maximum | Maximum Occupancy | 1 plus street rally |

Round demand to the nearest whole civilian. Traffic can remain below demand on short roads, on a blocked network or when the arrival rate is lower than the exit rate. Time Challenge always uses its original cap. Restoring authored portals also activates the county's existing traffic-dependent dispatch and garrison code. This changes real encounters on formerly empty maps even at Normal. Timers, prices, objectives and authority profiles are unchanged.

## Steering and junctions

The driver follows lane points at a variable look-ahead, keeps toward their own kerb and rounds corners by trimming samples on each side of a turn. A driver facing away after an impact cannot skip a whole street of points. Cruise varies by vehicle and initial road class. A path check accounts for the actual line swept while straightening out, a moving leader's speed and braking distance. Reversing drivers check rear clearance.

A new route can change a straight crossing into a turn after a civilian has already reached the corner. Trimming the new route may then leave every approach sample behind the driver. In that case the car resumes at the last point of the approach and the normal steering logic advances into the turn. The previous fallback aimed back at the start of the lane. On the Austin pier fixture this sent two cars straight to the broken edge despite valid detours. The regression test changes the route at the corner and follows the original car onto the bypass under vehicle physics.

`routeCrossings` caches distance and approach geometry by path identity. Replanning replaces the path. The driver updates its own distance to these crossings each tick. A driveway cut on a straight through street no longer forces a junction decision. Sharp two-arm bends give opposing traffic separate turns. Public junctions closer than six units share claims. Movements through a junction can run together if their paths do not conflict. Followers can join from the same road for up to five seconds.

Two opposing drivers turning across the road centre need room to rotate. The clearance test for that pair uses the sum of their scaled body half-diagonals. Each corner lies within this radius throughout a turn. The same test applies when comparing queued movements and active claims. A pair of through movements still uses the 1.2-unit line gap, and widely separated turns can run together. A driver negotiating a close pass retains the existing low-speed manoeuvre and collision checks.

Admission checks downstream room for the vehicle beyond the last of a series of closely spaced junctions. When the line is occupied, the driver stops outside the box. The oldest ready approach waiting at least one second gets priority over newer crossing traffic once existing claims clear. A side road blocked downstream does not reserve priority. Claims end after the vehicle clears the box, stops short of the approach or leaves play. A driver backing away or changing the intended movement relinquishes the old claim when safely outside the box. Claims also expire after ten seconds. An unreserved vehicle still physically occupying the junction blocks crossing paths.

#### Seattle diagnosis

The 120-second 05B replay of WA6, seed 2216384328, recorded a 48.75-second wait at n47 (162, 134). Sedans 4 and 43 entered a tick apart at 21.17 and 21.18 seconds, turning from l148 to l84 and l151 to l555. Both had downstream clearance, yet their turn lines passed only 1.312 units apart. They cleared the old 1.2-unit line test, met nose to nose and physically obstructed the box. Van 14 travelling from l85 to l555 first saw 7.66 units of room where it needed 17. It waited at the line from 24.53 to 73.28 seconds. The two cars remained in the way after reservations expired. In 74 of 97 half-second waiting samples there were no active claims. The revised fixed-step run at Normal recorded 111 completed trips and a maximum wait of 3.88 seconds, compared with 72 completions in that replay.

## Public Works and blade contact

The [Public Works crossing](../src/game/publicWorks.ts) is a standalone order on a four-way commercial road. It runs the usual dozer, vehicle contacts, structural simulation and settlement. The order has two local drivers. Each reads the moving vehicle footprints on its approach and exit. The selection on the starting line only moves the dozer before launch. Recordings retain the line selection as a fixed-step action.

| Approach | Stock test | What to look for |
| --- | --- | --- |
| Cab | 1, then hold W and Space to contact | Release the controls. The truck pivots around the rear axle. The crawler brakes while the patrol turns in. |
| Center | 2, then hold W and Space through the junction | The brake breaks. The truck carries the wreck up the road. A short approach stalls. |
| Tail | 3, then hold W and Space to contact | Release as the tail swings. The patrol stops. No. 14 turns north and its angled blade throws the inspection car toward the permit booth. |

The $1,200 order pays once after the booth has lost at least 90% of its original members and the roof, walls and floor have settled. An undamaged bakery adds $350. County Expense adds $900 for a player-assisted county strike without dozer contact on the booth. The job uses local score and leaves the career wallet alone. The receipt keeps up to three frames in memory during the job.

### The county fights back

[Countermeasures](county-response.md) run inside CountyWorks. A new [case file](../src/sim/countyRoster.ts) ranks four types of incident. The [specialist](../src/sim/countyDetail.ts) locks a fixed aim point, checks cover again at discharge and leaves up to five [road hazards](../src/sim/countyStrips.ts). The responder occupies a real vehicle. Reserve selection, handoff, flanking and alert decay use simulation time. The field camera and map read the same state. Old recordings without the countyDetail flag skip this layer.

### County dispatch

The [crew survey](../src/game/worksSites.ts) runs in the county's normal town after the checklist and the authority garrison are known. It gives priority to the first objective, dispatch HQ and the landmark, then looks for additional frontages. A site needs an uncut ground road, a straight approach, an open shoulder and two fixture positions outside buildings. The existing occupants and terrain stay in place. Counties 1–4 get up to four sites and two radio orders. Counties 5–7 get up to five and three. Sandbox can use each machine and fixture once. A site that doesn't fit drops out without changing any required tasks.

Open the [board](../src/render/worksDesk.ts) with C. The street plan shows the red load, the plow, live fixtures and the selected bearing. The county sheet shows the driver, crews, patrols, roads and properties. A projected line only promises an initial direction. Traffic, rubble, uneven ground and a changing load can invalidate a clear line. Steering, driving or operating the blade leaves the crew camera. C or the return button also leaves it.

| Equipment | Radio order | On the street |
| --- | --- | --- |
| Orange plow | Sweep left, square or right. The plow sounds a warning and drives down its stripe. | A lowered blade against the rear of a ready plow starts a square sweep without spending an order. Put another car in front of the load to change what flies. |
| Blue main | Flush immediately or arm the blue stripe. A live police vehicle entering the stripe opens an armed main. | Break the hydrant with the blade or a moving load. Pressure moves cars, unseats a defensive unit and nudges the dozer. Off-site hydrants provide a smaller jet along the strike. |
| Amber feeder | Trip the circuit. Surrounding lights and buildings go dark. New wave and roadblock timers hold for 12 seconds. | A strike on the same feeder has the same effect. Ordinary transformers around command also interrupt dispatch. Active pursuers and the Guard relief clock continue. |
| Recovery winch | The winch uses no radio order. | E hooks a visible vehicle within 14 m, favoring the direction of travel and police. Reel, turn, then press E again. Weight pulls against the tracks. A wall, broken sightline, overstretched cable or seven-second limit ends the pull. The drum cools for 2.5 seconds. |

[County Works](../src/game/countyWorks.ts) keeps the impulse source on the moving hull for a limited time. An energetic collision can hand the remaining time to a second vehicle. Vehicle substeps shear weak fittings and record the strongest actual wall contact per hull. Only nearby standing ground-floor cells receive that blow. The standard support and collapse solver handles the rest.

**County Expense** pays $900 for a municipal load breaching a wall. **Full service** adds 12 seconds if a single plow shot also gets the water and power effects. **Repossession** pays $600 for towing through a utility or wall. Each reward is issued once by the existing checklist. Bonus cash is separate from the required salvage goal. The campaign keeps its normal clearance and settlement rules.

Orders and winch actions are recorded at the current simulation tick. The planner, camera and keyboard navigation do not advance recorded time. Older recordings without the fleet flag omit the service sites. The [field tests](../src/game/countyWorks.test.ts) cover both curbs, interception, misses, disabled equipment, grid timing and the cable. [Game replay tests](../src/game/GameReplay.test.ts) exercise the board, shot, timing and escrow in a real county.

### What carries into county runs

- [Blade contacts](../src/vehicle/world.ts) collect the covered points across attached parts before applying the shove. The average contact position supplies the moment arm. A real point on the struck body supplies local damage.
- A lowered blade can pivot a braked DOT roadblock or a braced defensive unit. The [axle calculation](../src/vehicle/bladeDynamics.ts) samples footing and rubble at the loose end. The far axle holds while the swept body has clearance. A displaced wheel, failed chassis, obstruction or exhausted momentum ends the turn. Square hits on authority lines use the existing charge and run-up test.
- A lowered blade shares forward speed with the load. Compaction adds resistance. Lifting after the powered stroke lets a moving wreck skid free. Reversing releases the load. A raised blade against a high roadblock costs a single heat pulse per distinct hit.
- No. 14 and the county assist are local to this crossing. The ambient fleet and campaign director retain their existing dispatch rules.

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

### Canadian mounted patrols

Canadian counties with active authority and traffic can field two Mounties on horseback, even at Deserted civilian density. `MountedPatrol.forTown` uses the country in the region registry. California, unregistered regions and standalone maps have no mounted patrol. Season and wildlife rolls are independent.

The lead rider screens the road and the second covers a flank. Riders predict the blade path from heading, yaw, current speed and blade width. They check both shoulders for walls, deep debris, water and steep drops before committing. Horses can jump low rubble. A driver can beat the sidestep with a direct pass at 24 units/s or more, or at 16 units/s with level 8 or higher hydraulics. The blade must still touch the rider. A beaten rider breaks away and a later dispatch wave can replace them. Taking headquarters offline sends both riders away.

Watch for a rope circling above a rider on the flank. After a 0.92 s windup and throw, a clear throw within 6.6 units cuts top speed by 28% for up to 1.5 s. Pull beyond 8.4 units, break line of sight, or force another dodge to break the tether. The pair shares an 8.5 s cooldown. The radio reports a snare or a successful breakthrough. Neither awards cash nor deals damage.

For a repeatable drive, use Ontario county 4 in summer and accelerate straight down the opening road. Compare a stock machine with level 10 drivetrain and hydraulics. `src/sim/mounted.test.ts` covers dispatch eligibility, sidesteps, blocked shoulders, blade overlap, release and withdrawal.

### CIA surveillance in Washington, DC

Two plainclothes agents patrol the sidewalks in Washington, DC (`US-DC`, destination `gn-4140963`). The District's authority director runs them independently of civilian traffic, even on Deserted streets. They can return on a later dispatch wave when the driver has left the block. Taking headquarters offline ends surveillance.

Watch for an agent stopping and raising a hand to their earpiece. Once the dozer moves, a single agent needs a clear view within 14 units for 2.4 seconds. Buildings, piled rubble, leaving visual range or forcing the agent to run will interrupt the report. A completed report advances the next scheduled police wave by up to three seconds. The usual dispatch caps still apply. Both agents share a 16-second cooldown.

The trip lighting controls the visual effect. Night adds a mint outline and a pool of light on the pavement. Sunrise and Sunset use 4% of the night opacity. Day and all other presets have no emission. Weather, season and camera zoom never trigger the glow or alter detection. Agents have no marker. The radio announces a successful report.

Compare the same corner on the opening street in all four lighting settings. `src/sim/cia.test.ts` covers the region gate, surveillance and dispatch. `src/render/cia.test.ts` checks the trip presets, view culling and lighting changes on a cached pose.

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

`traffic.stats` keeps several bounded counters. `seeded` records initial placements. `entries` and `exits` count subsequent admissions and actual completions. `reroutes` counts changes of the remaining lane sequence. `recoveries` counts drivers that were delayed for over two seconds and then regained speed above three units per second after their stuck timer drained.

The original `failedRoutes` counted both rejected starts with no clear trip and unsuccessful replans by existing drivers. These counts include attempts during initial seeding, before a car exists. Now `failedAdmissions` and `failedRecoveries` sum to `failedRoutes`. So do the reason counts in `failures`. Up to eight examples retain the lane, simulation time, driver ID when applicable and up to six lanes at the edge of a blocked search.

| Reason | Interpretation |
| --- | --- |
| `deadEnd` | This direction cannot reach any gateway. The reverse direction can. |
| `disconnected` | Neither direction can reach a gateway on the public lane graph. |
| `returnOnly` | The only route would leave by the same entrance. |
| `bridge` | A route exists on intact roads but every obstruction at the search frontier is a closed span. |
| `blocked` | A route exists on intact roads but at least one lane on the blocked frontier has a non-bridge obstruction. |
| `invalid`, `unexpected` | Missing lane ID, or a failed search with neither a topological explanation nor an obstructed frontier. Investigate either one. |

Admissions exclude blocked lanes during the search. This lets a long clear detour qualify even when a blocked shortcut would cost less after penalties. Replanning allows soft obstructions and returns to the original entrance. Drivers can still turn back when a hard closure leaves no exit. Congestion adds cost and cannot disconnect a route by itself.

A rejected start on a blocked lane increments `blockedOrigins` without launching a search. A cached negative result increments `skippedRetries` separately. Each town remembers at most one failed admission and one failed recovery per origin lane. A permanent miss lasts for the town's fixed lane graph. A temporary miss records the lanes at the blocked frontier. Reopening any of those lanes allows a fresh search on the next request. Unrelated changes to props or traffic do not flush these results.

`waiting` counts drivers nearly stopped at a junction limit on the current tick. `waits` counts starts of such episodes, including any still in progress. `waitSeconds` is cumulative across those episodes. `maxWait` tracks the longest continuous stop-line wait and `junctionSeconds` groups vehicle-seconds by junction. These counters exclude ordinary following delays further back in the queue. Use the separate stalled-driver samples for those. Vehicle physics contacts count part-level tests that made contact, so repeated touching may produce many contacts without damage.

### Regional fixed-step survey

Run the following from the repository root with dependencies installed.

```sh
OUT=/tmp/regional.json npx vite-node scripts/perf/circulation.ts
CODES=WA6,NE6,HI6,CA-ON5 SECONDS_RUN=240 OUT=/tmp/long.json npx vite-node scripts/perf/circulation.ts
CODES=MN6 MULT=1,1.25,1.5,2,3,4 OUT=/tmp/density.json npx vite-node scripts/perf/circulation.ts
CODES=MN6,WI4,IL5,CA-ON5,OH4,MN1,NE3 SEEDS=43179,57223 OUT=/tmp/seeds.json npx vite-node scripts/perf/circulation.ts
```

The default covers all authored plans and nine procedural counties for 120 seconds each. Each run starts fresh at summer, clear weather and an idle player. It runs traffic decisions, vehicle physics and settlement at 60 Hz with the initial garrison. It excludes rendering, structure simulation and additional authority waves. Average population, movement above 0.5 units per second, distance and speed use 4 Hz sampling. `stats.exits` counts actual route completions. `completed` and `removed` independently check whether departing civilians were near an exit.

An optional `onWait` observer receives a record for each stopped tick. Live games need no per-tick history. The survey records seconds by primary reason, reporting downstream queue or physical obstruction first, then older priority, conflicting reservation or an unreserved occupant. For the eight longest waits it saves the first and last denials, initial reservation owners, directions, node and duration. A null clearance gap in JSON denotes no finite obstacle ahead. Junction cluster coordinates refer to the representative network node. The active wait count at the end is `censored`. The independent `stalls` distribution measures consecutive seconds at speed at or below 0.5 for at least one second, including ordinary stops. Both distributions include episodes still underway when sampling ends and use nearest-rank percentiles. The old `stalled` population still samples the driver's five-second stuck timer.

#### Matched observations and remaining limits

The 23 normal regional runs at 120 seconds each had 1,691 completions against 1,663 in the 05B measurements. No civilian disappeared away from an exit. Twenty-one runs had junction P95 below five seconds. The exceptions were the second Hawaiian county (6.02 seconds) and the fifth Ontario county (7.28 seconds). The 240-second Seattle run had 232 completions with a 4.65-second maximum.

The 16 failed searches in those 23 controls were all candidate admissions. Ten initial selections faced down dead ends, including Chicago, Omaha and the first two Hawaiian counties. The six clear-route misses were two in Milwaukee and one each in Las Vegas, Omaha, the fifth Hawaiian county and Ontario. The cache avoided 127 repeat searches. The previous 141 failures included retries. Route and admission choices can change subsequent opportunities, so the totals need not reconcile one to one.

A tight two-arm bend gives only one direction a reservation, even when the two paths are separate. The same exclusivity now applies to ready drivers in the priority queue after one second. Live reservations, physical occupants and lack of downstream space still block entry. At n8 in Ontario, driver 42 originally waited 17.25 consecutive seconds behind fresh claims. Matching priority to the reservation rule brought the network P95 down from 15.10 to 7.28 seconds. A ten-second priority threshold had left P95 at 11.50 seconds.

Ontario completed 63 trips against 64 on 05B. Its two longest denials were 16.10 and 15.10 seconds, including 13.02 and 14.67 seconds behind real traffic. The original maximum included interrupted episodes. The observer now ends an episode on reversal. In a four-minute repeat, 114 drivers completed their trips but one spent 27.38 of 27.83 seconds behind a downstream queue at n0. Compare movement, completions and causes as well as maximum waits.

Minnesota Normal and Busy retained their previous motion and completions. Rush Hour recorded 115 exits against 104. At 3× demand, movement fell from 50.24 to 45.87 and exits from 119 to 117. Car 45 spent 72.45 seconds denied downstream room by queued traffic during a 73.58-second wait. At 4× the same driver was still waiting at the end even though 116 other trips had completed. High aggregate flow does not guarantee every approach drains.

## Tests

`src/vehicle/circulation.test.ts` checks crossing priority, compatible through traffic, conflicting turns, expiration, cancellation, cached disconnections and reopened cuts, occupied-box recovery, rerouting after a wreck, reopened streets, changed pile tiles, multiple obstructions and failed bridges with and without a detour.

`src/vehicle/traffic.test.ts` covers density by map, free flow through exits without traffic crashes, a busy suburb draining for 90 s with nobody stuck or wrecked, braking for a parked dozer and going around it or turning back without touching it, ignoring a dozer behind or off to the side, the police sight cone and building occlusion, police pursuit and the three-hit wreck, dispatch queueing a whole wave, per-unit hit ratings, and the sandbox request. `src/sim/authority.test.ts` covers the director: one Command HQ per county, waves under the cap, dispatch halting or thinning when the HQ is leveled, roadblocks, the spotter, the Guard relief clock, Sandbox, and replay determinism. `src/world/edgeRoads.test.ts` checks that every campaign level has at least two exits and that every entrance reaches another exit.
