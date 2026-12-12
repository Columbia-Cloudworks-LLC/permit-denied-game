# Living neighborhoods and established communities

A residence gets a household after the county has chosen buildings, dressed the region, stamped the surface and migrated civilian vehicles. The pass runs inside `createTown` in both playable modes. A raw d30 or d100 district also runs it. The Home Yard, test bays, classic showcase and small legacy fixtures keep their own layouts.

## How a property is built

1. `world/neighborhoods.ts` finds residence lots with an eligible house. It leaves landmarks, the command building, businesses using house-shaped shells and non-residential sites alone. Existing household slots form a small inventory to reuse. A reused slot keeps its ID and cash value. A slot that cannot fit may be dropped.
2. `world/communities.ts` sorts frontage points by stable address seed and chooses anchors at least 34 world units apart. Each remaining address picks the closest anchor with a penalty for different street directions. Water, district role and urban band influence its character. Occasionally a pair on the same side of the street has a sale or puts the bins out together.
3. `world/household.ts` retains the original interest draw, including its 36-unit era sample. Actual property age and upkeep now come from the street and an independent address roll. A changed canopy or a failed bed placement cannot reroll the household or alter the road layout.
4. `world/parcelSpace.ts` builds a local list of occupied cells, door and loading landings, spawn areas, vehicle bounds, existing props and road ribbons including shoulders. Every candidate has to clear its neighbors, fit inside the actual parcel, stay on open ground and have less than 0.16 units of corner height variation. A long panel crossing a single blocked cell fails even when its ends are clear.
5. `world/residentialParking.ts` tries the actual driveway from its arrival point toward the street, preferring a small offset for foot access. Only that driveway is exempted from road tests. It can downsize to a hatchback, park in tandem or leave the drive open. Negative vehicle IDs keep the original traffic stream intact. A sleeping driveway vehicle skips normal driving work. After contact, it uses the existing damage, detachment and traffic collision paths.
6. `world/residentialAccess.ts` reserves stoops on actual ground-floor doors, then tests complete orthogonal paths from those stoops to the driveway mesh. A single point means direct contact. A blocked route leaves only its stoop. Optional garage aprons require a compatible arrival and a clear pad. The pavement renderer uses the existing road mesh and keeps oil and wheel marks where a car first parked.
7. Rigid pieces turn in 90-degree increments. The planner tries each arrangement as a group against the frontage, drive, side yard, back or threshold, then tries smaller alternatives. Ground finishes reserve space beneath decks, patios, oil stains and gravel. The public road, driveway, house and objectives never move to make a group fit.
8. `world/foundation.ts` finds contiguous exterior bays without doors. It tries shorter strips if a porch, corner, window approach or yard activity takes space. A bed becomes one breakable body. Sill boxes, address plates, lamps and bracketed hoods belong to intact unclaimed facade cells. Cracking or removing a supporting cell removes its mounted detail. Paving remains on the ground.
9. `world/boundaries.ts` searches a connected interval around three edges with bays up to 3.32 units long. A neighboring lot can claim an edge first. Its panels remain the sole physical owner. Parallel overlap within two units and isolated panels are rejected. A side gate can shorten its street end only while touching the next panel and keeping a 1.2 by 1.02 approach clear. A blade strike can tear it free. No interactive hinge state is stored. The county budget and 12-piece maximum still apply.

`Prop.parcelAligned` means width and depth are already world-aligned, even on reused props. Only the painted model and its local-space shadow geometry need the heading. `Prop.residential` identifies additions that cannot pay cash. Parked additions also have no wreck payout. No progression fields or save migrations are needed. The pass can change which small salvage items survive placement and where contact occurs.

## Street character

| Community | Common cues |
| --- | --- |
| subdivision | Recently planted trees, small shrubs and mostly concrete approaches |
| suburb | Mixed conifers and broadleaf trees, varied paving and maintained borders |
| historic | Deep crowns, older plots, maple and brick accents |
| working | Chain link, patched asphalt and utility equipment |
| estate | More clipped borders, masonry paving and privacy fencing |
| rural | Timber, gravel or earth, rail fences and working gardens |
| lakeside | Nearby shoreline, birch or native alternatives, gravel and timber |
| mixed | New builds interspersed with established and old properties |

These are preferences. Biome, climate, house and actual parcel space take precedence. The five upkeep states are `immaculate`, `ordinary`, `weathered`, `neglected` and `renovating`. A recently paved drive can share a lot with a veteran tree. Compact or shared homes get smaller stoops and narrower walks, with space for a bench or window box when larger assemblies fail.

`world/residentialTrees.ts` records a small crown description on each eligible stem. Seed, species and stage determine fork height, girth, radius, bark and seasonal foliage. Collision uses the trunk. The root, crown and shadow use the same orientation when falling. The renderer caches trunk and crown separately, reduces detail at overview zoom and blends out just the overlapping foreground canopy near the machine. It keeps no persistent branch graph.

## Households and discoveries

| Household key | First choice or identifying detail |
| --- | --- |
| ordinary | Open lawn, sometimes a shed or a dining set |
| family | Playhouse, sandbox, trampoline or pool, sometimes a bike |
| gardener | Greenhouse paired with a raised bed, or a smaller planting |
| mechanic | Project car, bench, chest and tires alongside the drive |
| angler | Boat on its trailer and cooler, or a rack of kayaks |
| camper | Fire pit, chairs, kayaks and stacked wood |
| host | Pergola and grill or table, umbrella and seats |
| manicured | Matched plantings, borders and a clipped hedge |
| neglected | Worn fence, old sofa, tires and weeds |
| renovator | Lumber, ladder, wheelbarrow and outdoor work area |
| newcomer | Boxes at the door, young planting, sometimes a sold sign |
| sports | Basketball hoop beside the drive and a goal on the lawn |
| luxury | Pool with a lounger where it fits, or a hot tub |
| homestead | Shed, vegetables, woodpile and laundry on a large lot |
| minimalist | Open space and an occasional tree or mailbox |
| collector | Small groups of lawn ornaments |

The discovery roll is 1.7% before shared housing, garages and fit checks. The thirteen selectable keys are `flock`, `gnome-council`, `historic-lawn`, `paperwork`, `future-shed`, `stop-work`, `spare-wheels`, `cook-off`, `temporary`, `mercy`, `model-town`, `duck-club` and `legal-shed`. A discovery takes the first choice of space. The rest of the lot still follows normal clearance and density rules.

The region changes weights. Lakes favor boats, the Pacific coast favors camping equipment, the plains favor working yards, Texas favors trucks and outdoor cooking, and colder regions favor outdoor gear. The climate and biome choose native plants and the county's effective paint season. Spring buds, autumn colors, winter covers, snow on cars and packed-away furniture use that local look. A Florida winter can keep its outdoor table.

## Authoring and interaction

Add catalog definitions in `world/residentialAssets.ts`, local-space geometry in `render/residentialDraw.ts` and any custom collision response in `sim/yardBreaks.ts`. The test yard reads these catalog entries automatically. The catalog footprint includes clearance for details such as the pool ladder. The round pool, trampoline and paddling pool use circular blade contact. Fence length follows the placed panel. Contact shade, directional casters, depth sorting and draw caching reuse the normal renderer.

The existing debris system handles knocked-down panels, framing, a thrown life ring, parasol, trampoline mat and loose contents. Loose pool ladders, tools, scattered chairs and uprooted borders divide the original mass among at most four bodies. A second crest and a fading wet margin follow the first surge. Temporary spills, snapped posts, disturbed soil and shed floors share a limit of 12 effects per town. A pushed driveway vehicle uses the existing impact path to damage added household props. Solid debris uses the usual body caps and pile fallback. A wet footprint is a visual effect. Small sheds break as props and have no occupiable interior.

## Inspection and repeatable captures

In a development server open the following query. Change the household or discovery key to direct one address. Omit both controls to see the generated property. Only a debug Sandbox query can direct the pass.

```text
?mode=sandbox&debug=1&region=US-WI&county=3&season=summer&weather=clear&daylight=midday&lot=lot15&household=collector&discovery=flock
```

For the same cottage with several occupants use US-WI county 4, lot19. Try family, gardener, mechanic and host. The attached [asset test yard](asset-test-yard.md) is useful for isolated collisions.

```sh
node_modules/.bin/vite-node scripts/survey-neighborhoods.ts
EXPAND=1 node_modules/.bin/vite-node scripts/survey-neighborhoods.ts
node scripts/capture-neighborhoods.mjs . 0 artifacts/established/after compare
node scripts/capture-neighborhoods.mjs . 0 artifacts/established/studies studies
node scripts/capture-neighborhoods.mjs . 0 artifacts/established/motion motion
node scripts/capture-neighborhoods.mjs . 0 artifacts/established/live live
```

The optional `community=historic` query applies to the street study across all eligible addresses. `maintenance=weathered` targets the specified lot, or all eligible homes when no lot is supplied. The same debug Sandbox restriction applies. Use `years-0` through `years-4` to compare street conditions, `life-` to compare owners, and `calendar-` to compare seasons.

The first argument filters IDs by regular expression. A zero port starts a temporary Vite server. To compare two revisions, start the base game on a separate port, run the same capture script against that port writing to a before directory, then pass that directory as the last argument after `compare` on the new revision. The JSON alongside each PNG records the query, seed, camera, lot and inventory. Playwright hides the HUD and captures the actual 1600 × 900 canvas. No gallery or capture ships with the game.

Motion uses a controlled approach and three fixed 60 Hz simulation steps between PNGs. Play at 20 frames per second. The `three-yards` route keeps a locked camera for before and after comparisons. Use `live` separately for performance. It warms up for 25 frames, drives for 20 seconds on real display intervals, alternates four seconds forward with six in reverse, and records frame time, simulation, draw preparation and any available WebGL timer queries. Overview cameras pan without throttle. The `canopy` route requests a historic profile. Revisions without this control show their original street.

The default survey repeats the two-county sample per region. `EXPAND=1` attempts six original counties and eight additional seeded layouts per region. Set `SHARDS=4` and run once per `SHARD=0` through `SHARD=3` for disjoint region groups, or set `REGION=US-MT,US-NY` to isolate regressions. The output records campaign composition rejections separately. No rejected layout contributes to placement totals. The checks cover full bounds, sampled ground, street access, paved parking, doors, walks, gate clearances, duplicate parallel ownership, connected panels, spawn protection and extra salvage. A three-sided return is a proxy for enclosure. It does not establish a sealed perimeter or reachability from every road.
