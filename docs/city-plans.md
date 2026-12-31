# City plans

A city plan makes one region's Downtown county (County 6) a real place in miniature; a region can also author a plan for each of its seven counties. The plan is authored geography: coastline, street grid, parks, and where each landmark stands. The town generator does everything else. It cuts lots along the plan's streets, fills them with the ordinary City Downtown buildings under the usual composition rules, and dresses them. The same county always builds the same city.

| Region | City | Plan | Landmarks |
| --- | --- | --- | --- |
| `US-CA` | Los Angeles | `src/world/cityPlans/losAngeles.ts` | Enlightenment Broadcasting, the Shade Bureau, Sunburn Media, three Graffiti Towers and Palazzo di Freeway (projects), Mount Lee, Vine Street Studios, the movie palace, Wilshire Grand, U.S. Bank Tower, City Hall and Walt Disney Concert Hall |
| `US-IL` | Chicago | `src/world/cityPlans/chicago.ts` | Willis Tower (objective), Hancock Tower, the Mart, Navy Pier, Field Museum, Shedd Aquarium, Adler Planetarium |
| `US-NE` | Omaha | `src/world/cityPlans/omaha.ts` | First National Tower (objective), WoodmenLife Tower, Union Station, Joslyn Art Museum, Saint Cecilia Cathedral, the Bob Kerrey Pedestrian Bridge, a riverfront grain elevator |
| `US-NV` | Las Vegas | `src/world/cityPlans/lasVegas.ts` | The Strat (objective), the Sphere, the Venetian, Caesars Palace, the Bellagio and its fountain lake, the Eiffel Tower, the High Roller, the Luxor pyramid and its sphinx, the Welcome sign |
| `US-NY` | New York City | `src/world/cityPlans/newYorkCity.ts` | Flatiron sidewalk sheds, Madison Square Garden and 432 Park Avenue (objectives), Penn Station, Ray’s Candy Store, Grand Central, Chrysler, Empire State, One World, 375 Pearl, the BQE, the Heights Promenade and the Statue of Liberty |
| `US-TX` | Austin | `src/world/cityPlans/austin.ts` | The Independent, the consultants and both 704 wings (objectives), the Broken Spoke, Texas State Capitol, UT Tower, Frost Bank Tower, Seaholm Power Plant, the Lady Bird Lake retaining wall, four moonlight towers, and the Congress Avenue bridge with its bats |
| `US-WA` | Seattle | `src/world/cityPlans/seattle.ts` | Space Needle (objective), Smith Tower, Pike Place Market, the Seattle Great Wheel, the Pacific Science Center arches, the Garden and Glass house, Colman Dock, the aquarium on Pier 59, Pier 54 |
| `US-WI` | Milwaukee | `src/world/cityPlans/milwaukee.ts` | Milwaukee Art Museum and its wings (objective), Saint Josaphat Basilica, Milwaukee Public Library, Brewers Stadium (an open ballpark on its own superblock, with a diamond and a fan roof), Pabst Theater |

Play one with `?mode=sandbox&region=US-NY&county=6` (or `mode=challenge`). Add `&nhood=1` to see lots coloured by urban band.

## Branson, Missouri

Branson (`gn-4378219`) shares Missouri Main Street progress with Republic and Springfield.
The plan uses a north-up local grid. The [municipal street map](https://www.bransonmo.gov/DocumentCenter/View/178/City-Street-Map-Large-PDF)
and [alternate routes](https://www.branson.com/map/) guide the layout. West 76 bends
east toward Main across US 65. The Red, Blue and Yellow alternatives are compressed
into parallel roads with colored shoulder marks. The plan shortens the drive to
Lake Taneycomo, straightens the railroad and enlarges downtown, the Landing
and the level crossing for the stock blade. The ridge descends east to the shore.

The fictional driveway refusal starts a five-part checklist. The [76 project](https://www.bransonmo.gov/1013/76-Entertainment-District-Project)
inspired the roadworks. [Travel club offers](https://traveloffice.org/branson/beyond-the-lens/)
inspired the ticket booths. The Velvet Palace combines fictional architecture with
a cutaway billiard room inspired by [Shoji Tabuchi's theater](https://shoji.com/bathroom.html).
The restroom wing stands separately so the auditorium can fall without taking
the preservation bonus. The attractions are original roadside caricatures.
The converted [police headquarters](https://www.bransonmo.gov/m/NewsFlash/Home/Detail/1959)
and [Landing fountain](https://www.explorebranson.com/listing/branson-landing-fountain-show/5350/)
anchor the north and east. The sales pitches, business names and demolition targets are fictional.

Run `npm test -- branson` and, with Vite on port 5293, `node scripts/capture-branson.mjs`.
The latter drives the opening straight from spawn and repositions the stock dozer for
independent approaches to the remaining targets.

For the continuous challenge, run `node scripts/drive-branson.mjs` against the same
server. It records from spawn, uses only driving controls and exits unsuccessfully
if any job remains, the clock runs out or the restroom bonus is lost. Leave the
Palace through the north lot to avoid clipping the wing on the way to the liner.
The replay and run log go to `artifacts/branson-run/`.

## Houston

Open `?mode=challenge&destination=gn-4699066` for **Pending Further Study** or change the mode to `sandbox`. The atlas keeps Houston’s GeoNames ID, coordinates, seed and Texas district 6 credit. The default district link still selects Austin.

The dozer starts on the Katy Freeway facing a fictional generator rental yard. Clear the yard, the vacant hotel at 801 St. Joseph Parkway and the Astrodome in any order within 330 seconds. Cut through a ground floor to start a structural collapse. Optional jobs pay for both Houston Avenue supports and the West Loop flyover. Preservation pays when the last required target falls. The orange burger shop, Beer Can House, Magic Island and NRG Stadium must each remain undamaged to earn their respective bonuses.

### Map sources and scale

The 324 by 286 plan covers the Inner Loop and short approaches, roughly 95.480–95.248° W and 29.666–29.830° N. North is up in plan space. The camera projects that plane isometrically. Downtown, freeway junctions and the two stadium footprints take extra space. The grade falls gently toward the southeast. Houston uses the Gulf climate with inland oak and pine cover to keep the engine’s beach effect off the coastal plain.

- The [US Census Bureau’s 2025 TIGER/Line files](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.2025.html) for Harris County (48201) supply the channel traces, McGovern Lake and road references. The water script joins and simplifies the named reaches and widens them for the terrain grid. White Oak meets Buffalo at [Allen’s Landing](https://buffalobayou.org/location/buffalo-bayou-downtown/). Brays joins the Ship Channel downstream of the Turning Basin.
- The [city’s neighborhood map](https://mycity.houstontx.gov/MYCITYDOCS/documents/map-SNB2023_pj25939_MAP.pdf) and [bikeway and bayou map](https://houstontx.gov/planning/houston_bike_plan/docs-pdfs/North-Main-Street-4-22-21.Final.pdf#page=2) guide the placement of parks and districts. The street graph follows the projected I-610, I-10, I-45, I-69, SH 288 and Main Street corridors. It combines paired freeway lanes, snaps local streets to playable blocks and uses at-grade junctions. The overhead Houston Avenue span is scenery supported by two destructible abutments. Traffic uses the road below. Waugh Drive carries a working bridge over Buffalo Bayou.
- [RodeoHouston’s NRG Park guide](https://www.rodeohouston.com/wp-content/uploads/2026/02/2026_Visitors-Guide_outlined.pdf#page=25) puts the stadium between Kirby and the Dome. The permit dispute, utility yard, diner and job dialogue are fictional. The generator supplies ordinary buildings and their lots.

### Rebuilding the water layer

Run from the repository root with Python 3, NumPy, pyshp 3.2 and Shapely 2.2. The script selects feature parts by order within the filtered 2025 release. Check joins against the new source before changing vintage. The game ships only the resulting polygons. The ROADS file is a reference for editing the street graph manually.

```sh
for layer in LINEARWATER AREAWATER ROADS; do
  curl -fL "https://www2.census.gov/geo/tiger/TIGER2025/$layer/tl_2025_48201_${layer,,}.zip" -o "/tmp/$layer.zip"
done
python3 scripts/houston-water.py /tmp/LINEARWATER.zip /tmp/AREAWATER.zip
```

Run `npm run dev -- --port 5237` and then `node scripts/capture-houston.mjs` for the map, local views and a stock blade check. Refresh the atlas postcard with `PHOTO_IDS=gn-4699066 node scripts/atlas-prints.mjs`.

## New York City

Open `?mode=challenge&destination=gn-5128581` to play **Special Permit Expired**. The dozer faces the Flatiron block. Clear all 18 bays across three green sidewalk sheds, drop Madison Square Garden and bring down 432 Park Avenue within 240 seconds. Work counts in any order. The pin follows the first unfinished section of the sheds.

The map compresses Manhattan and the Brooklyn waterfront. Penn Station has a separate street entrance beside the arena. The two elevated BQE decks share a structure across the river, beside a separately destructible Brooklyn Heights Promenade. This lets the player spare each neighbour for a bonus. Preservation pays when the last required project falls, so take any detours before then.

`src/game/newYorkMission.ts` defines the projects, bonuses and neighbourhood radio cues. It shares tracking and dispatch logic with Austin in `src/game/cityProjects.ts`. Run `node scripts/capture-nyc.mjs` against the local game for views of the map, projects and checklist.

## What a plan holds

`CityPlan` is defined in `src/world/cityPlan.ts`. Coordinates are world units with the origin at the map's north-west corner: +x is east, +y is south.

| Field | Meaning |
| --- | --- |
| `width`, `depth` | Map size. Everything outside `land` is open water. |
| `land` | Rings of dry ground: the mainland or island, piers, causeways. |
| `water` | Rings cut back out of the land: rivers, ponds. |
| `ground` | Dry covers for the open land (`scrub`, `dirt`, `gravel`, `sand`), mixed in drifts with the middle of the list commonest. Absent is turf. With it set, only the parks are lawn. |
| `streets` | Straight streets. `axis: 'x'` runs east-west along `y = at`; `'y'` runs north-south along `x = at`. A node is made wherever two cross or one ends. A street that crosses water is a bridge. A street that reaches the map edge is a traffic exit; plans get no generated edge roads. |
| `parks` | Named lawns. No lot may overlap one. `trees` scatters trees over it, of the catalog asset `tree` (default `mature-tree`). `cover` makes it a plaza of that ground instead of lawn. |
| `landmarks` | Pinned buildings, by package id and north-west corner. The first is the default landmark objective. City checklists can define their own targets and rewards. `clear` keeps ordinary lots that far from the footprint, for a drawn figure wider than its plinth. `view` keeps them that much further off on the camera side only (south and east), so fill does not stand in front of it. |
| `fountains` | Rows of jets on the plan's water. Drawn only. |
| `ballfields` | A baseball diamond painted on the ground as cover patches: a square with home plate in the `home` corner. It goes in the open middle of a ballpark package. |
| `rails` | Freight lines: a straight track along `y = at` or `x = at`, with `consists` of rail cars parked on it. See [Rail lines](#rail-lines). |
| `monorails` | Elevated beamways on pylons the dozer can break, each with a train parked on it. See [Monorails](#monorails). |
| `bridges` | Road bridges the dozer can drop: a stretch of one of the plan's streets over water, with `piers` along it. `bats: true` roosts a colony under the deck. See [Road bridges](#road-bridges). |
| `bluffs` | Rock bluffs: whole-unit boxes of standing rock in `tiers` terraces, with a talus foot. See [Bluffs](#bluffs). |
| `woods` | Stands of woods: whole-unit boxes of forest ground, drawn in the biome's canopy (jungle on a tropical island). The outer ring is open understory and the rest is forest core, which nothing drives through. Parks, bluffs, water and rail beds inside a box keep their own ground, and the generator clears the trees back from streets, kept lots and buildings. Keep props and set pieces out of them. |
| `farms` | Farmed blocks of the open ground. Each grows one row crop the dozer mows for cash (`crop`: `pineapple`, `sugarcane` or `taro` on a tropical island) or an orchard of one catalog tree in rows (`orchard`: `banana-plant`, `papaya-tree`, `mango-tree`, `coffee-shrub`, `macadamia-tree`). A block is stamped after the streets and lots, on ground that is still open, so it never moves a building; parks, woods, bluffs, sand, water and rail beds inside it keep their own ground. Orchard trees stand on top of the dressing budget, up to 40 a block. Keep blocks two units apart and off the plan's props. |
| `ferries` | Ferries moored on the plan's water, each lying along `axis` with its middle at (`x`, `y`). See [Ferries](#ferries). |
| `canopies` | A vaulted canopy over one stretch of a street. Drawn only: nothing collides with it, and it thins out over the dozer. |
| `cores` | Circles that are `downtown-core`. Roles fall off with distance from the nearest core, to `borough-edge` at worst. |
| `fillCount` | Ordinary buildings between the landmarks. |
| `spawn` | Optional starting position and heading for the dozer. The generated start is used if the spot is blocked. |
| `dollarTarget`, `timeLimit` | Time Challenge target and clock for this county. |
| `block` | Nominal block size, for lot sizing. |

The county's level is City Downtown with the plan's objective, building count (`fillCount + 1`), target and clock (`regionalLevel` in `src/world/regionalPlacement.ts`). The county is named for the city on the atlas and the HUD.

## How generation uses it

In `generateRuralLayoutInner` (`src/world/rural.ts`), a plan replaces four steps and leaves the rest alone:

1. **Surface.** `paintSurfaceGrid` paints water and ground from the plan instead of generating ponds, woods and fields. The biome quota pass is skipped, so parks and vacant blocks stay as authored.
2. **Streets.** `buildPlanStreets` builds the plan's grid instead of a topology skeleton. Streets are never trimmed.
3. **Landmarks.** `placePlanLandmarks` stands each pinned building on a lot cut to its footprint, with a driveway from the nearest street, before any other lot exists.
4. **Lots.** `planLotPool` cuts frontage along every street, then drops lots that overlap a park or sit more than 8% over water. Roles come from the plan's cores.

Ordinary fill, composition checks, driveways, dressing, traffic and spawns are the generic code. So are the county's climate dressing and landforms: Nevada's Downtown resolves to the Mojave, so Las Vegas gets Joshua trees, creosote, boulders and the odd butte on its open ground with no help from the plan. If the fill cannot meet the Downtown composition rules the layout throws, as it does for any city level, so a plan must leave enough buildable frontage for its `fillCount`.

## Traffic portals

The coordinates in a street definition refer to the unpadded plan. A public road reaching zero or its own axis limit marks that end as a continuation. The world adds at least six units of margin around nodes for simulation and drawing. The ordinary generated-town edge test is therefore insufficient for these streets.

An optional `gateways` field on a street accepts `from`, `to`, `both` or `none`. This replaces automatic marking, so an author can set a continuation back from the boundary or keep a decorative end closed. Mark only public approaches that make sense for traffic. The generator never draws a connector to the nearest boundary. Private access, pier ends, island landings and park edges have no implied continuation. Water crossings already on the plan are paved decks. A failed span overrides connectivity at runtime.

The lane graph is checked after driveway splitting. Each two-way gateway needs a public route to a different gateway. The current plans have one connected public component each. Chicago has eleven gateways and Manhattan has six, including the Hudson and East River bridges. The seven Hawaiʻi counties are checked separately, including Hanalei with just two entrances on the same rural highway. Run the [regional survey](performance-lab.md#circulation-survey) after changing a street or a landmark.

## Desert ground

A plan in a desert climate needs `ground`. Without it the plan's land is all `grass`: the renderer already draws turf as bare soil under a snowless desert climate, so the map would look dry, but the simulation would still call it lawn and the parks could never be green. With `ground` set, the open land is the listed covers and each park lawn is marked watered on the surface grid (`SurfaceGrid.irrigated`), which exempts it from the bare-soil rule and the soil wash. Las Vegas uses `['scrub', 'dirt', 'dirt', 'sand']`, a palm-planted golf course as its one lawn, and `gravel` plazas round the fountain lake and beside the Fremont canopy.

## Rail lines

A plan's `rails` lay a freight line on the ground: a gravel bed painted on the surface, ties and rails drawn over it (`render/cityDecor.ts`), and no lot within 1.7 units of the centre line. A street that crosses the line is a level crossing. Each consist lists vehicle ids (`freight-locomotive`, `boxcar`, `tank-car`) from the low end of the line up, starting at its `at`; keep consists clear of the crossings, which the city test checks. The town parks the cars when it is built (`placeRailCars` in `src/vehicle/rail.ts`).

A car on the rails rolls along its line and nothing else. Its flanges pull it back to the centre line, so a slow push from the side only leans on it. Pushed more than 0.42 units off the line (the dozer at about half speed or better) it derails: it is thrown clear at 6.5 units/s, lies over, pays a $100 bonus once, and drags off the cars coupled either side of it. A derailed car that slides into a wall at over 1.5 units/s breaks the ground-floor cells round the strike (`src/sim/railImpact.ts`), so a street of warehouses backing onto the line is worth the frontage. After that it is an ordinary heavy wreck. Tuning is `RAIL` in `src/vehicle/runtime.ts`; `src/vehicle/rail.test.ts` covers it.

## Monorails

A plan's `monorails` each run a concrete beam along `y = at` or `x = at`, 3.6 units up, from the first of its `pylons` to the last. Each pylon is a `monorail-pylon` prop, a solid the dozer has to grind through (70 hp). Author them down the middle of an arterial, at least 4 units from every cross street, and no more than 12 apart; off a street the line keeps lots 1.3 units clear either side. `train` parks a train of `monorail-car`s on the beam from `at` toward the high end.

Each beam rests on the pylon at either end. Break a pylon and both beams it carried let go: each hangs from the pylon it still has for a moment, then lands after 0.8 seconds. A landing beam pays $120, breaks into lengths of concrete rubble, flattens the props under it, loads the traffic it lands on, and strikes the dozer if it is underneath (the same heat and track stress as a landing monument, `src/sim/monumentImpact.ts`). A car whose middle was on that beam is pitched off the side away from the dozer (toward the camera when the dozer is dead under the line). It pays $400 and lands as a derailed rail car thrown at 15 units/s, so it slides across the avenue and breaks the ground-floor cells of the wall it hits, exactly as a derailed freight car does. Beams and cars either side of the gap stay up. State is `town.monorails`; tuning is `MONORAIL` in `src/sim/monorail.ts`, and drawing is `monorailPieces` in `render/cityDecor.ts`. Riding cars are drawn only: nothing collides with the beam or the train until they come down.

## Ferries

A plan's `ferries` float a `state-ferry` at each berth. A moored hull holds its berth: a slow push only leans on it and the lines haul it back. Pushed 0.4 units off the berth (a ram at about half speed), the lines part. It pays $500 once, leaves at 5.5 units/s or better in the direction it was pushed, and drifts with little drag. It stays on the water: when the side it is moving toward touches a shore at over 0.8 units/s it stops there, breaks every ground-floor cell within 3.4 units of that side of the hull and the props along it, throws up a line of spray, and rebounds a little. A drifting hull draws a wash astern and a bow wave. Nothing ashore moves a moored hull, and on a frozen bay it cannot be cast loose at all.

Berth a ferry with one rail half a unit over the edge of a pier the dozer can drive on, so the blade reaches it, and open water on its other side as far as the shore it should hit. Keep the water's edge on whole units: the surface grid is one unit square. Seattle moors one against the south side of three finger piers, 13 units across a slip from the next pier down, so a ferry rammed from Pier 59 takes the Great Wheel's plinth out from under it. Tuning is `FERRY` in `src/vehicle/runtime.ts`; the berth and grounding rules are `src/vehicle/ferry.ts`, the damage is `applyRailHits` (`src/sim/railImpact.ts`), and `src/world/seattle.test.ts` covers both mechanics on the real map.

The fifteen authored destinations use the shared terrain fitter. The [terrain studies](terrain-elevation.md) also remain available separately. Follow the [field guide](place.md) for routes, reference sources and the treatment of steep blocks.

## Road bridges

A street that crosses water is already a bridge, and an ordinary one cannot be broken. A plan's `bridges` name the ones that can: each takes the street on `at` between `from` and `to` and stands a pier at every entry of `piers`, which cuts the deck into one more span than there are piers. A pier is two `bridge-pier` props (90 hp), one at each kerb half a unit off the pavement, so traffic and the dozer cross freely and the blade reaches a head by grinding along the parapet.

Break either head and the whole pier goes. The span on each side of it lets go: its pavement comes off the road map at once, so traffic stops routing over it, and the deck hangs for 0.9 seconds and then lands. A landed span pays $350 and its cells become open water for good. Props on it are destroyed, vehicles on it are lost at $150 each, lanes over the gap are blocked, and a dozer that rode it down is hauled back onto the nearer standing end at a cost of 18 heat and 24 track. A pier between two fallen spans goes with them. The plan's other crossings are untouched, so the far bank stays reachable.

With `bats`, the first span to let go puts 56 bats to flight from under the whole deck (they weave up and away east, drawn as dark flickering birds) and startles every vehicle within 24 units into a recoil. They fly once.

Austin's Congress Avenue bridge has four piers and five spans. Keep `from` and `to` on the water's edge and on whole units. Tuning is `ROAD_BRIDGE` in `src/sim/roadBridge.ts`; the bats are `src/fx/bats.ts`; parapets and falling decks are drawn by `bridgePieces` (`src/render/cityDecor.ts`); `src/world/austin.test.ts` covers it on the real map.

## Bluffs

A plan's `bluffs` put standing rock on the map: each box becomes a mesa landform of the county's bedrock, `tiers` terraces high (default 2) at 1.1 units a tier, stepping in one cell per tier from a one-cell talus foot. The rock cells are `rock` on the surface grid and block the dozer; the talus is drivable. No lot is cut over a bluff, so keep streets, parks and pins off them, and keep the box on whole units. Austin has three: Shoal Creek and Zilker facing each other across the lake on the west side, and Travis Heights in the south-east.

The original Austin plan represents the bluff as a solid obstruction. Austin's lakefront retaining wall (`bluff-retaining-wall`) is an ordinary two-floor limestone building pinned along the north shore: grinding it down drops its masonry on the lakefront street as rubble.

## County plans

`COUNTY_PLANS` in `cityPlans/index.ts` maps a region to a plan per county index, and `cityPlanFor` reads it before `CITY_PLANS`. Hawaiʻi authors all seven (`cityPlans/hawaii.ts`):

| County | Level | Place | Set pieces |
| --- | --- | --- | --- |
| 1 | County | Hanalei Valley, Kauaʻi | Loʻi dike gates flood Loʻi Lane with mud; the Hanalei Bridge (a road bridge) cuts the valley crossing |
| 2 | Village | Kalapana, Hawaiʻi Island | Lava crusts and basalt crags vent steam and drop boulders on the coast road |
| 3 | Township | Kahului Harbor & Puʻunēnē Mill, Maui | The mill stack (a monument) topples; molasses tanks slick the yard and street; fuel tanks explode |
| 4 | Suburb | Kailua & Lanikai, Oʻahu | Deep beach sand drags off the pavement; a fallen pavilion scatters burning torches |
| 5 | City Borough | Waikīkī & Diamond Head, Oʻahu | The Ala Wai canal wall and a pool deck flood two avenues; the crater-rim station drops scree |
| 6 | City Downtown | Honolulu, Oʻahu | Aloha Tower (a monument) topples; a broken mooring sends the barge into the seawall |
| 7 | Governor's Mansion | Washington Place & ʻIolani Palace | The Capitol's reflecting pools flood the mall; Washington Place's roof rides on its lanai columns |

A county plan plays on that county's own campaign level: lots take the level's parcel sizes and roles, the fill is the level's ordinary buildings, and pinned lots and parks take the level's civic band (`PLAN_HEART` in `rural.ts`). A capitol with a plan goes through the same generator as the others in place of the estate site, so its first landmark is the mansion. The county is named for its plan; the capitol's atlas button keeps the capitol city's name. Only a Downtown plan counts as a metropolis for the authority response (`metroPlanFor`). Landmark packages for a county plan list that county's level in `campaign.levels`.

## Plan props

`props` stands catalog assets at fixed points (the point is the prop's centre): beach racks, canoes, cranes, a fuel farm, a seawall. The town adds them after generation, so they are not subject to the lot dressing budget, and lots stay `1.2` units off each one (`boxOnPlanFixture`). Keep them off the pavement and out of the water.

## Set pieces

`gimmicks` are one-shot set pieces (`CityPlanGimmick`, `src/sim/planGimmick.ts`). Each fires the first time any of its `triggers` (plan props stood for it) is broken, or when the pinned landmark at index `landmark` comes down, and pays `PLAN_GIMMICK.bonus`. Its effects, each optional:

- `flood`: a fluid (`mud`, `water`, `molasses`) spreads over a box of ground in `PLAN_GIMMICK.rise` seconds and stays. It adds drag to the dozer and to every ground vehicle in it (`PLAN_GIMMICK.drag`, per second at full depth), so it slows response units as well. The renderer draws it as a sheet on the ground (`floodCommand`).
- `boulders`: a `lava-boulder` lands at each point, breaks the props under it, and stays as an obstacle.
- `fires`: burning fuel on the ground at each point (`lightGroundFire`), which lights timber like any other pool fire.
- `steam`: a vent at the trigger, with a short fire and engine heat for a dozer within `PLAN_GIMMICK.scald`.
- `castOff`: parts the lines of the plan's ferry at that index and sends it along a direction, to ground on whatever shore is that way.

The same module holds ground drag for a beach biome's deep sand: `BiomeProfile.softSand` (0 to 1) times `PLAN_GIMMICK.sand`, on `sand` cells off the pavement. `talus` is a plan ground: drivable dark rock, used for lava fields and black sand.

## Moonlight towers

The `moonlight-tower` package is a [monument](monument-authoring.md): a 24-unit lattice mast on a two-cell footing. While the mast stands (`moonlightLit`), the renderer lays a pool of light 9 units across the ground round it, faint in clear weather and strong under overcast, fog, rain or a storm (`moonlightStrength`), with a flicker once the footing starts to go. Take out 40% of the footing and the lamp goes dark as the mast topples toward the lost wall; it pays $900 on landing, and its `crush` (180) is dealt to every prop, vehicle and ground-floor cell along the line it lands on. A plan may pin the package any number of times; Austin pins four.

## Landmark packages

City landmarks are ordinary landmark packages in `src/world/landmarkData/`, loaded with the lazy overworld chunk (`landmarkPack.ts`). They are `landmarkOnly`, carry zero zone weights, and list `city-downtown` in `campaign.levels`. A package may set `wallColor` to give the whole building one wall colour in place of the regional paint (the statue's copper green, the Willis Tower's black steel). Tapered and stepped towers are stacked `sections`; a mast or spire is a one-cell section. A section marked `cantilever` may project past the floor below it (the Strat's pod); see [construction authoring](construction-authoring.md#flat-layouts-and-sections). Shapes that cells cannot make are [monuments](monument-authoring.md): a drawn figure on a destructible foundation that comes down when half the foundation's wall is gone. The Statue of Liberty, the Eiffel Tower, the High Roller, the Welcome sign, the Milwaukee Art Museum's wings, the Space Needle, the Great Wheel, the Science Center arches and Austin's moonlight towers topple; the Bob Kerrey bridge's mast topples and its span then drops into the river pier by pier; the sphinx crumbles, and so does the fan roof of Brewers Stadium; the Sphere rolls.

Names are descriptive rather than trademarks where the real one is a brand (`willis-bundle-tower`, `one-world-tower`).

## Adding a city

1. Write the plan in `src/world/cityPlans/<city>.ts` and list it in `CITY_PLANS` (`cityPlans/index.ts`) under its region id.
2. Author its landmark packages in `src/world/landmarkData/<id>/` and pin them in the plan. Leave 0.6 units between a pinned footprint and the pavement.
3. Add the city's longitude and latitude to `src/world/cityPlanSites.ts`, then rebuild the atlas (`node scripts/build-atlas-data.mjs`) so the state sheet seeds County 6 at the real place.
4. Run `npx vitest run src/world/cityPlan.test.ts src/world/landmarkPack.test.ts src/world/atlas.test.ts`. The city test builds every planned county and checks that each landmark stands exactly where pinned, the fill is a legal Downtown mix, nothing stands in water, on a street or in a park, and the spawn can reach every street.
5. Play it. A map that reads half empty needs a higher `fillCount` or less land; a generation error naming the composition needs a lower one or more street frontage. Downtown fill runs to twenty floors and more, so a landmark hotel shorter than that disappears among it, and a drawn figure with fill on its south-east side is hidden from the camera: give it `clear`, and `view` if the fill is across a street.

One city per region in `CITY_PLANS`, on County 6. A region that authors more than its Downtown lists a plan per county index in `COUNTY_PLANS` (see [County plans](#county-plans)); every other region's Counties 1 to 5 and capitol are unchanged.

## Jordan Valley, Oregon

Open `?mode=challenge&destination=gn-5734089` for **Turn Left at the Blinking Light**.
The site keeps the US-OR#1 seed, rural campaign level and 140-second clock.
Sandbox uses the same streets and beacon without the checklist.

Start southbound on Main. Drop Onion Reload east of the highway, Scenic
Enforcement under Pharmacy Hill and Traffic Management at Yturri in any order.
The controller can go first. The independently suspended amber signal keeps
its one-second period. The closing shot returns to the intersection without
triggering more destruction. Reduced motion keeps the player's camera.

Take both detours before the last required demolition. Rope Check east of the
Big Loop arena pays $1,250 with the grandstand intact. Rec Plans just west of
the fronton pays $2,000 with both walls untouched. These settle independently
on the last required tick. The pizza shop is a local favorite, with no payout
attached. There is no cash threshold or third salvage bonus.

### Map and local references

The [ODOT city map](https://www.oregon.gov/ODOT/Data/Documents/City_Jordan_Valley.pdf)
and [BLM byway guide](https://www.blm.gov/sites/blm.gov/files/documents/files/OwyBywayGuide_2016_web.pdf#page=22)
inform a north-up local grid, east positive x and south positive y.
Main is x=76. The mile-zero junction is (76,112). The Yturri road leaves
east and US 95 turns southwest over a shortened reach of Jordan Creek.
The three-way junction, approach and crossing take priority over scale.
Residential blocks are condensed to the east and the pasture and rock face
are enlarged. This is a schematic projection into game units.

The [fronton](https://www.oregonencyclopedia.org/articles/pelota_fronton/),
[rodeo](https://www.jordanvalleyor.com/events/) and
[Pharmacy Hill story](https://dirtyfreehub.org/routes/oregon/jordan-valley-tour/)
inspired the stone return wall, dirt ring and painted lettering. The sign
denial, four offices, local demonstration depot and storefront names are
fictional. The [county shipping project](https://www.opb.org/article/2022/06/14/construction-on-malheur-county-shipping-depot-pauses/)
is a regional reference. Its actual warehouse is not a Jordan Valley landmark.

## Uranium City, Saskatchewan

Search for **Uranium City** in Saskatchewan, choose a contract on the
Time Challenge card, then press **Start engine**. Season, time of day and
weather apply to the selected job. All four share one district stamp.
Sandbox opens the town without the checklist.

### The Three-Year Warranty

Open `?mode=challenge&destination=gn-6172763` for the default job.
The dozer starts north of the abandoned CANDU campus. Completely bring down
the classroom block, art studio, wood shop and both gyms in four and a half minutes.
Any order works. The pin moves to the next outstanding wing. Salvage
the CANDU HIGH sign by breaking its mounts before half the classroom wall
cells are gone. Spare Ben McIntyre School and Parkes General Store.
Finish any detours before the last collapse. The $3,000 salvage goal
and the Permanent Temporary Office are optional.

Cross the Fredette to the east bank and drive past the model headframe to
hear the mining history. Visit and leave the exhibit undamaged for $1,250.
The exhibit is fictional. Dates follow the [Canadian Nuclear Safety Commission
history of Beaverlodge, Gunnar and Lorado](https://www.cnsc-ccsn.gc.ca/eng/resources/maps-of-nuclear-facilities/iemp/beaverlodge/).

The campus layout and northwest lot are interpretations for play.
[MBC Radio](https://www.mbcradio.com/photoessay-uranium-citys-40-years-later)
reports the $11 million cost and two graduating classes.
[Steve Schwarz](https://www.steveschwarz.com/index.php/nggallery/slideshow?p=6588)
dates the reopening to 1979 and closure to 1983. The warranty is a joke.
The gym radio cue recalls [Ryan Meili's account of the warped floor](https://www.ominocity.com/2013/09/04/ghost-town-saskatchewan-uranium-city-photo-essay/).

The north-up plan follows the [townsite on OpenStreetMap](https://www.openstreetmap.org/#map=15/59.569/-108.612)
(© OpenStreetMap contributors, [ODbL](https://www.openstreetmap.org/copyright)).
From west to east, Fission Avenue, Nuclear Avenue and Fredette Road span the
numbered streets north of Uranium Road. The Fredette River bends southeast
below the bridge toward the water aerodrome. Ben McIntyre sits southwest of
the shops. The downtown blocks are widened and squared up for play. The
school approach, southern loop and road to the float base are shortened.
Grades and shorelines are illustrative. The mine exhibits sit east of the river. The full regional mine sites, land airport
and winter road are outside the playable area.

The Dixie Diner is a historical nod to [The Neon Sign](https://uraniumcity-history.com/writing/the-neon-sign/).
The diner, old rink footprint and store use approximate lots. Both agencies
and their grievances are fictional. The atlas population of 73 is the
game's gazetteer value.

### The $200 Basement Deposit

Choose **$200 Basement Deposit** on the Uranium City challenge card or
open `?mode=challenge&destination=gn-6172763&contract=deposit`. The six-minute
contract draws on an anecdote about refundable salvage deposits. The policy,
house numbers and vacant lots are fictional. Stacked firewood marks occupied homes south of First Street.

Three split-level houses face each avenue north of First Street. After a
house collapses, approach from the avenue with the blade down and push east
along the gold arrows. Each foundation accepts only its own ten loads.
Nine buried loads turn the arrows green and return $200. All six foundations
must qualify. The loads represent equal shares of demolition volume and stay
in play after the engine cleans up loose debris. The pit is a recessed
drawing with a drop zone for loads. Vehicles can drive over it.

For $1,200, touch the front spruce racks with the blade while the homes are
intact. Bring four beams to the yellow flatbed between the avenues just north
of Second Street. Leave occupied homes south of First Street untouched for
another $2,000. Finish deliveries before earning the last refund.

### Boil Notice Expired

Choose **Boil Notice Expired** on the Uranium City challenge card or open
`?mode=challenge&destination=gn-6172763&contract=water`. The five-minute
clock starts on Fredette Road facing the retired annex. Bring the annex
completely down and knock over all 15 yellow notices. Early sign hits
count. Once the annex falls, the pin follows the remaining notices and marks the approaches to the Fredette bridge when you need to cross.

Drive east into the empty rust-coloured tank to tip it onto the inspection
binders for $1,500. Keep the settlement shop jug filler untouched for $2,000
and the blue 1,000-litre reserve intact for $1,250. Finish the binder shot
before the last required demolition. Salvaging $3,000 is optional.

The [Water Security Agency rescission notice](https://www.planningforgrowthnorthsk.com/uploads/7/9/7/4/7974185/20251230_ww_uraniumcity_pdwa_rescind.pdf)
describes a reverse-osmosis jug fill in the settlement shop and the
reclassification of the existing waterworks as non-potable. The playable
riverbank layout, retired annex, equipment, signs and inspection paperwork
are fictional. The contract targets only obsolete equipment and notices.

### The Shutdown Tower

Choose **The Shutdown Tower** on the Uranium City challenge card or open
`?mode=challenge&destination=gn-6172763&contract=shutdown`. The four-minute
run starts across the Fredette. Level the striped TV repeater and the
Lifetime Careers pavilion in either order. Both must come completely down.

Crush the pink 1981 mortgage flyers west of the pavilion before finishing
for $1,982. Preserve the Fay hoist and mill for $2,000 and leave the blue
emergency relay beside the town office untouched for $1,250.

The [December 1981 announcement](https://www.upi.com/Archives/1981/12/03/This-isolated-northern-Saskatchewan-community-was-reeling-today-with/6589376203600/)
preceded the [1982 end of operations at Beaverlodge](https://www.nuclearsafety.gc.ca/eng/waste/uranium-mines-and-millswaste/index.cfm).
The eastward drive is compressed. The reunion exhibit reconstructs the mill
and hoist, and pairs a parody recruitment booth with a much later TV closure.
The TV mast did not transmit the original radio announcement.

## Dubuque, Iowa

[One Minute Late](dubuque.md) covers the Dodge Street descent, both Mississippi crossings, the five required jobs and the Town Clock appeal.

## City Index release history

About → City Index shows the first playable version, the first authored layout (beside Authored), and the latest city-specific change. Sort Added or Updated numerically. Shared engine and catalog-wide changes leave those dates alone. An unchanged city shows its introduction version in both columns.

The history in `src/world/cityHistory.ts` uses GeoNames IDs. For the initial backfill, the 441 primary sites appeared in 1.0.59 (6c63580) and 559 more in 1.0.60 (d2fd764). Earlier named maps use their original builds. The expedition wave (bdcb3ae), Galena (d62d0ed), plan timer revisions (5896846), Chicago and Austin (4d6feff), New York (7f20adf), Uranium City (5178a4d) and Los Angeles (3441ee7) use each commit's actual package version. Several historical commits shared a version. Starting with Houston in 1.1.0, follow the production milestones in AGENTS.md and update the history in the release PR.
