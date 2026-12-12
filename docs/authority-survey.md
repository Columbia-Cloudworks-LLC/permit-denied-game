# Time Challenge access survey

Run `scripts/perf/authority-survey.ts` with the project's vite-node. It uses the real county layout, traffic, dispatch, vehicle physics, structure and debris simulation, and campaign outcome checks. The Node driver supplies steering and runs the stock machine path through the same fixed-step routines as the game. It skips rendering, audio, menus, career settlement and persistence. It does not modify player settings.

## Reproduction

From the repository root with dependencies installed, run the main sample and two optional follow-ups.

```sh
mkdir -p artifacts/refine/campaign
REVISION=$(git rev-parse --short HEAD) OUT=artifacts/refine/campaign/routes.json \
  ./node_modules/.bin/vite-node scripts/perf/authority-survey.ts
HQ_FIRST=1 MAPS=WI6,WA6 DURATION=44 REVISION=$(git rev-parse --short HEAD) \
  OUT=artifacts/refine/campaign/alternate.json \
  ./node_modules/.bin/vite-node scripts/perf/authority-survey.ts
RECOVER=1 MAPS=WI6 DURATION=48 REVISION=$(git rev-parse --short HEAD) \
  OUT=artifacts/refine/campaign/recovery.json \
  ./node_modules/.bin/vite-node scripts/perf/authority-survey.ts
```

For historic comparisons, copy the same script to the same relative path in an isolated checkout or source archive, use that revision's dependencies, and run there. Supply the archived revision in `REVISION` and use a separate output path per run. Without `OUT` the JSON goes to standard output. Progress goes to standard error. Map codes combine a US state and its one-based county index.

The default 40-second matrix covers Chicago, Manhattan, Seattle, Las Vegas, Milwaukee, Austin, Honolulu, Hanalei Valley, Kailua and Lanikai, Waikīkī and Diamond Head, two generated downtowns (MN, OH) and two generated suburbs (WI, MN). Each run uses the normal county seed, clear summer weather, a stock dozer, no attachments, and ordinary campaign demand. The baseline keeps running when a map has no traffic gateways.

## Driving policy

The dozer starts at its real spawn. A field of travel costs leads toward the nearest landmark's footprint across the original open terrain, leaving clearance around buildings. The driver looks up to 5.5 world units ahead, turns toward that point, applies forward throttle when aligned, and holds the blade input. Within four units it aims toward the building centre. A visit means the dozer centre came within 2.5 units of the footprint. One second after each arrival it changes destination between the landmark and Command HQ. `HQ_FIRST=1` reverses the order. The HQ is an optional tactical target.

The same steering rule runs in each version. Collisions can change subsequent inputs. The default driver never reverses, upgrades, relocates, deletes obstacles or steers specially around police. A held line can defeat it.

`RECOVER=1` tests one escape without moving the player or changing the simulation. After at least 0.75 seconds stopped on forward throttle with a line still holding, the controller releases blade input, reverses at full left steering for 0.75 seconds, then drives straight for 1.1 seconds. It resumes the original policy. The trigger time appears in `mobility.backAt`. This variant can test whether the machine can leave the exact position where the default route got stuck.

Approach time measures access, while the separate campaign fields measure demolition, earnings and outcomes. A visit can occur on the first tick if the player starts close enough.

## Reading the data

Each row contains the map, seed, active rules, elapsed simulation seconds, outcome and one-second samples. The other fields carry event-level measurements taken during fixed steps.

- `response.waves` records actual dispatch times. `firstEntry` is the first new authority unit inserted after the initial garrison. An order to refill a post can also cause entry. `nearAt` is the first operational unit within five units of the dozer centre. `maxNear` counts the busiest such group.
- `maxPolice` and `meanPolice` include posted defenders. `maxHunting` excludes posts. The dispatch cap applies when sending waves. A defender leaving its post can increase the hunting count between dispatches. A spotter shortens the nominal interval.
- `spawns` records original positions, player clearance, bounds, centre terrain, road coverage and intersections between vehicle part boxes and live ground-floor structural cells. Posted units can occupy unpaved ground. `longestStationary` is the longest continuous time under 0.5 units per second for an operational unit without a post. These checks do not establish clearance from every decorative prop.
- `events` records dozer body, blade and ram contact episodes with traffic. An episode restarts after at least one second without contact with that vehicle. A held blade can also stall against a braced line before a contact counter increments. `lineStalls` counts simulation steps on which a line holds the machine. The probe observes contact and payout writes before the game clears them.
- `mobility.stopped` counts seconds with forward throttle and speed below 0.5. `policeStop` counts the subset overlapping police contact or a line stall. `civilianStop` counts overlap with civilian contact. These can coincide. Peak heat and track wear include all causes. `travel` sums actual displacement.
- `objectives.transfer` is the time between first and second visits including the one-second push. A missing visit or contact is null or absent. `landmarkProgress` and `hqProgress` are fractions from the simulation. `breaches` counts breach events across all buildings.
- `earnings.total` is run credit before settlement. Police, civilian and parked wreck credits are listed separately from the additional cruiser bounty. Vehicle earnings are their sum, already included in total credit. Wreck payouts can result from offscreen collisions. `duplicatePayouts` checks repeated wreck cash by vehicle ID.
- A win, engine failure, track failure or clock expiry ends the sample. `horizon` means the observation window ended during play. A single scripted route cannot estimate human win rates, prove permanent blockage or certify that every approach is viable.

## Existing rules worth checking

The game tests for city decoration when selecting the metro dispatch profile. Chicago, New York and Milwaukee use the ordinary downtown cap of seven. Seattle, Las Vegas, Austin and Honolulu use eight. This distinction comes from `Game.attachTraffic` and `planDecor`.

The live clock in `Game.resetRun` comes from the base campaign level. The campaign HUD receives the regional limit from `Game.campaignHud`. For Chicago those values are 240 and 350 seconds respectively. The probe records both as `rules.clock` and `rules.regionalTimeLimit` and uses the live clock for outcome checks. Neither clock can expire during the default window. Changing the actual timer or the set of cities that receive the metro profile would affect balance.
