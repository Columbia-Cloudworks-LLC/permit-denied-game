# Time Challenge campaign

Time Challenge is a seven-level demolition campaign on the same town generator. The overworld wraps those seven levels as the seven counties of each state, province, and territory. Each county is a seeded variant of its level, not a new map. Sandbox, the Asset Test Yard, captures, and development scenarios stay on their own paths.

Play: **Play → atlas (season keys) → state or province → Go → sheet (mode switch) → place → Start engine**. The county clock starts when the dozer lands or you skip the arrival.

## Overworld and counties

There is no setup screen. **Play** (and, from the Home Yard, the pause menu's **Dispatch** and the Spruce Moose ramp) opens the atlas directly. **Season** (Spring, Summer, Autumn, Winter) is four round keys in the atlas's title box, out in the ocean; it defaults to Summer. **Mode** is a two-way switch in the bottom-left margin of each state sheet: **Time Challenge**, the default, clears counties off the map and banks their cash, with the capitol locked until Counties 1–6 clear; **Sandbox** opens every county with no clock or breakdowns and marks nothing. Switching mode redraws the open sheet where it lies and keeps the picked county. The continental map's county stamps always show the Time Challenge record. On a paused run's own maps (World Map, State Map) the other season keys are disabled. The season applies to every county played from that map, including later counties reached by **Next Level**.

**Macro view.** A paper road atlas lies slightly askew on a desk. It slides in from the left folded in half with its other side up: a printed cover ("Official Road Atlas · North America" over a globe). The top half then swings across on the centre fold, so the cover turns away as the map's face comes round, and lands as the right half of the sheet. The paper's folds and wrinkles are a photographed sheet (see **Paper art** below). It shows all 63 regions: 50 US states and 13 Canadian provinces and territories (`US-IL`, `CA-ON`, `CA-YT`, …) with their real outlines, capitols, lakes, and major highways. Alaska sits in its natural place; Hawaii is inset at the lower left. Wheel or pinch zooms toward the pointer, drag pans, and the corner **+**, **−**, and **Reset View** buttons step the zoom, so small states like Rhode Island or Prince Edward Island are reachable by zooming in. A press that moves 5px or more is a pan and never changes the selection. Hover and focus apply temporary yellow ink and a 128 ms red loop. Leaving cancels either mark immediately. Selecting a region keeps a separate dashed ring and displays seven district stamps. Double-click, Enter on the selected shape or Go opens the sheet. Search opens a place directly. The manifest is `src/world/regions.ts`.

**Micro view.** **Go** slides the region's atlas sheet in from the right, folded the other way with a plain title block on its back, and opens it leftward over the continental map, tilted the other way. The continental map which stays mounted and dimmed underneath with its left edge showing. The sheet splits the region into seven counties: a deterministic Voronoi tessellation clipped to the real outline, with County 7 seeded at the actual capitol (marked with a bullseye) and six more cells spread over the interior. Where a region's Downtown is an authored city ([city plans](city-plans.md)), County 6 is seeded at that city's real location instead and takes its name (*Chicago*, *Las Vegas*, *New York City*, *Milwaukee*, *Omaha*), and the other five cells are ranked. The six cells are ranked by highway density (expressways count fully, secondary highways at 0.6, ties go to the cell nearer the capitol): the busiest becomes Downtown (6), then Suburban (4), Industrial (3), Main Street (5), Roadside (2), and the quietest Rural (1). County numbers keep their archetype, level, seed, and saved clears; only their place on the sheet follows the roads. The sheet pans and zooms like the macro view. Hover highlights a county and one click circles it in grease pencil, as on the macro view; a double-click on an open county deploys it. Once a county is picked, a dossier card pinned to the sheet's top-right corner shows its name and status, then icon rows for the objective or landmark, the dollar target and county clock in Time Challenge, the regional flavor, and buildings to watch for. The bottom bar shows the county's stamp, its Weather and Weather effects, and a short **Go to *Highway County*** (or **Go to *Springfield*** for the capitol). **Back** closes the sheet and keeps the macro zoom and selection. While the sheet is open, the continental map behind it is only dimmed paper: its title box, bar, and zoom buttons hide.

| County | Archetype | Level generator |
| ---: | --- | --- |
| 1 | Rural / Agricultural | `county` |
| 2 | Roadside / Highway | `village` |
| 3 | Industrial / Works | `township` |
| 4 | Suburban | `suburb` |
| 5 | Main Street / Town | `city-borough` |
| 6 | Downtown / Commercial | `city-downtown` |
| 7 | Capitol: Governor's Mansion | `governors-mansion` |

County 7 is named for the real capitol, for example *Springfield Capitol District — Governor's Mansion*. Each county's layout seed is `hashSeed("<region>#<index>")` (`src/world/counties.ts`), so the same county always builds the same town.

**Unlocks.** Sandbox opens every county. In Time Challenge, Counties 1–6 are open in any order and County 7 opens once all six are cleared. Clears are stored per browser under `permit-denied.county-progress.v1` (`src/game/countyProgress.ts`). Without storage they last for the page session. **Next Level** goes to the next uncleared county in the region, then the capitol. Clearing the capitol ends the run (**COUNTY CLOSED**). **New Campaign** restarts that region from County 1.

**Map from pause.** The pause menu has **State Map** (for an overworld county) and **World Map**. It has no New Game during a run: a run is replaced only by deploying another county from these maps, where the county card warns first. **State Map** skips the atlas's unfold: the atlas slides up from the bottom already open (`.atlas-macro.risen`, about a quarter second) and the state sheet unfolds over it a beat later (`.atlas-sheet.late`). **World Map** unfolds the atlas as usual. They open the map over the paused run: the clock stays stopped, the season and weather roll stay the run's, and the county you are playing is outlined in green and preselected. The bar offers **Resume *County***, and its dossier card **Restart County N** with the weather shown. Any other county's card warns that deploying ends the current run. Nothing changes until you deploy. Back and Esc step from state map to world map to the pause menu.

**Weather.** Weather is a county condition, separate from the season. Each county sits in a climate zone derived from its geography (`src/world/regionClimate.ts`; see [architecture](architecture.md#climate)), and the zone decides which skies it can roll: Clear, Overcast, Rain, Storm, Fog, Blowing Dust and Extreme Heat, weighted by season. Rain is Snow only where the zone allows snow, and a zone's odds can be zero: a low-desert or Gulf-coast winter has no Snow, Blizzard or ice, and a low-desert winter rolls mostly Clear, Overcast, Rain, a little dust or rare Fog. Some skies become named hazards: Haboob (dust in desert and canyon country), Blowing Dust (dust elsewhere), Monsoon (a summer or autumn storm in desert and canyon country), Squall (a storm on a subtropical coast outside winter), Extreme Heat, and Blizzard (a storm in a snowy winter). Each county rolls a legal condition when the map opens, seeded from the map load and the county. The continental map never changes weather. Only the selected county on the state sheet can, from the bottom bar's Weather select or its cycle button, which lists only what that county's climate can roll this season, right before **Go**. The Weather effects setting (On, Reduced, Off) sits beside it in the same bar. In Sandbox, weather is presentation only: tint, particles (dust sheets, downpour, heat shimmer), and a haze veil for fog, storms and dust. A `?weather=` link outside a county's legal set is still honored for that run.

**Weather stakes and Hazard Pay (Time Challenge only).** `src/game/weatherRisk.ts` gives a county's chosen weather light mechanical teeth, and pays for them. Grip loss comes from the ground footing (`groundState`) and the other effects from the hazard or sky:

| Weather | Effect | Hazard Pay |
| --- | --- | ---: |
| Clear in Summer | +8% engine heat gain under load | none |
| Clear (other seasons), Overcast | none | none |
| Rain / Snow | 9% less lateral grip off the pavement | +10% |
| Storm | 15% less lateral grip; +12% track stress gained while on rubble | +20% |
| Fog | none beyond the haze veil | +10% |
| Blowing Dust | +5% engine heat, +4% track stress | +10% |
| Haboob | +10% engine heat, +8% track stress | +20% |
| Monsoon | 24% less lateral grip (mud wash); +12% track stress | +25% |
| Squall | 18% less lateral grip; +12% track stress | +20% |
| Extreme Heat | +24% engine heat gain under load | +15% |
| Blizzard | 15% less lateral grip; +12% track stress | +20% |

Track stress and heat are shares of the step's own gain. Haboob, Blowing Dust and Extreme Heat do not change grip. Roads keep full grip. Snow footing needs snow on the ground, so a snowless zone's winter rain is plain wet ground. Hazard Pay is a bonus on the run's escrow on a completed contract (`settleRun`), and the state sheet shows it as a badge (`+25% HAZARD PAY`) beside the Weather select while the mode switch is on Time Challenge. The HUD shows a short advisory while a hazard is active, and the briefing names it. Sandbox, the Home Yard, test maps, the brick job, and legacy links whose weather is rolled from the seed get neither the effects nor the pay.

**Regional flavor.** `src/world/regionalCatalog.ts` maps each region to a flavor (Grain Belt, Great Lakes Works, Northeast Rowhouse, Southern Roadside, Southwest Travel Plaza, Mountain West, Pacific Coast, Northern Timber). A flavor sets the biome and multiplies the campaign weight of buildings the level already allows. County archetypes add their own boosts. A boost never makes an ineligible building eligible, so `campaign.levels` stays the opt-in gate. Up to two placed buildings per county are tagged as **regional signatures**, region picks first and then archetype picks. They pay an extra $600 on collapse, and the HUD calls them out on first hit and when they fall. The Southwest flavor (Arizona, Nevada, New Mexico, Oklahoma, Texas) plays on the `arid-scrub` biome: dirt and scrub ground, saguaro, yucca and palm instead of oak and pine, dry-brush thickets instead of woods, little water and almost no crop fields. Seed-rolled biomes never pick it. A county's climate zone also steers its biome: desert, canyon, coastal, alpine and boreal counties take their zone's biome over the region's flavor biome (`countyBiome`), so a plateau county in a desert state can be canyon country and a Sierra county alpine.

**Regional establishments (brand skins).** `BRANDS` in `regionalCatalog.ts` lists parody chains (`BrandSpec` in `regionalPlacement.ts`): a slug, a display label, sign lettering, host building IDs, four colours, and optional `countries` and `regionIds`. No brand has geometry of its own. Each flavor lists its brands; a brand that names a region joins that region's list and leads it, and a brand limited to the other country is dropped, so provinces lead with Timmy's Coffee and Canuck Tire, Texas with Buccee's Travel Plaza and Whatabeef, and Illinois, Iowa and Missouri with Kasey's General Store and Mennard's. After signatures are tagged, `stampRegionalBrands` (`src/world/regionalBrands.ts`) paints the county: tagged signatures that can host a brand first, then a seeded 60% of the other eligible hosts, at most two buildings per brand. Stamping renames the building, sets `fasciaColor`, recolours and reletters its existing sign or mounts a `rooftop-sign` (flat roofs) or `signboard` on an exposed south or east span, and bumps `visualRevision`; a host with no valid mount stays unbranded. A branded `service-station-canopy` carries its brand to the nearest unbranded `storefront` within 24 m, which covers the `service-station` site. Sign text must match `/^[A-Z0-9 ]{1,16}$/`. Knocking a branded building down shows a salvage notice and, in a paying run, records the brand in the career profile for the Trophy Lot.

**Regional landmarks.** A flavor's `landmarks` list (optionally narrowed by `regionIds`, which then win) replaces a county's civic landmark with a regional one. The county keeps `campaignLandmark`, the 90% settled rule, its dollar target and its clock; only the building and its name change, and County 7 is named for it (*Boston Capitol District — Granite Statehouse*). The dossier card and HUD show the resolved name.

| Landmark | Package | Where |
| --- | --- | --- |
| Terminal Grain Co-op | `terminal-grain-coop` | Grain Belt County 1; County 3 in KS, NE, ND, SD, SK, MB |
| Giant Roadside Water Tower | `giant-water-tower` | Southern Roadside and Mountain West County 2 |
| Mega Beaver Travel Plaza | `mega-beaver-travel-plaza` | Southwest County 2, with 8–12 fuel pumps under the canopy |
| Blast Furnace & Auto Works | `blast-furnace-works` | Great Lakes County 3 |
| Frank Grimes Bowl | `frank-grimes-bowling` | Great Lakes County 4 |
| Riverboat / Lakeside Brewery Brickworks | `brewery-brickworks` | County 5 in MO, IA, IL, MN, LA, MS, KY, TN, WI |
| Granite Statehouse / Sandstone Statehouse / Granite Legislature | `granite-statehouse` | County 7 in the Northeast, Pacific and Northern Timber flavors; it stands on the mansion's pad in `governors-estate` |

**Region boosts.** `REGION_BOOSTS` in `regionalCatalog.ts` reweights buildings for one region on top of its flavor. Wisconsin triples the two brew pubs (`corner-taproom`, `brick-brewpub`), which are ordinary buildings of the Roadside, Suburban, Main Street and Downtown levels everywhere.

**County plans.** Hawaiʻi authors all seven of its counties as island places, each on its own level, with Honolulu as County 6: Hanalei Valley, Kalapana, Kahului Harbor & Puʻunēnē Mill, Kailua & Lanikai, Waikīkī & Diamond Head, Honolulu, and Washington Place & ʻIolani Palace ([city plans](city-plans.md#county-plans)). They share the Tropical Island climate: no snow or ice, trade-wind skies, and two hazards of its own, Flash Flood (a winter storm: mud-wash footing, track stress, 25% Hazard Pay) and Vog (volcanic haze: engine heat, 10% Hazard Pay).

**City plans.** Illinois, Nebraska, Nevada, New York, Texas, Washington and Wisconsin play County 6 as Chicago, Omaha, Las Vegas, New York City, Austin, Seattle and Milwaukee: authored coastline, streets, parks and pinned landmarks, filled by the Downtown generator. See [city-plans](city-plans.md).

These packages live in `src/world/landmarkData/`, outside the eager `src/world/data/` glob. `src/world/landmarkPack.ts` parses them with the shared constructions and registers them by ID when the lazy overworld chunk loads, so they cost the startup bundle nothing. They are `landmarkOnly` with zero zone weights and are not in `ARCHETYPES`. To add one: author the package there, list its level in `campaign.levels`, add a `landmarks` entry, and run `npm test` (`landmarkPack.test.ts`, `regionalBrands.test.ts`).

**Links and bundle.** `?region=US-IL&county=3` opens that county: its level, seed, and biome unless the link names them. `&weather=storm` sets the condition. The overworld (manifest, flavor data, map markup, pan/zoom) is a lazy chunk (`src/game/overworld.ts`). It loads when the pointer or focus reaches Play (or on the click itself), or when a link names a region. Legacy `?level=` and `?district=` links, the test yard, and job links do not load it. The atlas geometry is a separate static file, `public/atlas/north-america-atlas.json` (about 245 KB), fetched once when setup opens and precached by the service worker. If the fetch fails, the map falls back to a schematic grid of squares built from each region's `tile`.

**Rebuilding the atlas.** `node scripts/build-atlas-data.mjs` regenerates the JSON from public-domain Natural Earth v5.1.2 (1:50m admin-1, lakes and countries; 1:10m roads). Sources are pinned by SHA-256 and cached in `node_modules/.cache/natural-earth`, so the output is byte-for-byte reproducible. It projects with an Albers equal-area conic, stores coordinates to 0.1 unit as compact relative SVG paths, four-colors neighbors, and precomputes each region's label anchor, capitol point, and seven county cells (ranked by highway density) with `src/world/atlasGeometry.ts`.

**Compositor rule.** Nothing in the atlas stack uses CSS or SVG filters (`drop-shadow`, `blur`, `feTurbulence`), `mix-blend-mode`, or `will-change`. Over two stacked full-viewport SVGs they made Chromium's GPU compositor bleed tiles of the continental map through the state sheet. Paper grain, creases, the dim, the highlighter, and the grease-pencil circle are plain gradients and strokes; the paper relief is an `<image>` inside each map's SVG. The fold is a short-lived 3D flap (`transform` and `backface-visibility` only) that is removed when it lands.

**Leaving for a county.** Deploying (Go, a double-click, or Restart County) sweeps both maps off the desk and leaves a loading card (`.atlas-splash`: the county, mode, season and weather over crawling hazard tape) until the level takes over the screen. `AtlasView.depart` starts the level about half a second later, once the card has painted, because building the level can hold the page; the tape is a transform animation so it keeps moving meanwhile. While leaving, the maps ignore clicks and Back. If the level never takes over, the maps return after 20 seconds.

**Clearing progress.** The main menu has a small **Clear progress…** link, and nowhere else does. It opens a confirmation page that lists what is erased (every county clear, so the atlas is unmarked and capitols lock again; the career profile, so the wallet, Heavy Shop upgrades, attachments, liveries and range tiers go back to stock) and what is kept (sound and privacy settings). Nothing is erased until **Erase Everything**; **Keep My Progress**, Back and Escape all leave it untouched. `CountyProgress.clearAll` and `CareerStore.reset` do the work.

**One sheet under the camera.** The relief is the top layer of the map's SVG, in map units, so pan and zoom move the creases with the roads and borders; nothing textured is left fixed to the window for the map to slide under. For the same reason the map bleeds to the paper's edge, and the titles (the atlas's title box, a sheet's title strip) are boxes laid on top rather than margins. `AtlasView.fitPaper` stretches the relief over exactly what the unzoomed map shows, refits it when the window resizes, and turns it on its side on a tall window. Pan and zoom never leave that area, so no view reaches past the paper's edge. The relief's opacity eases off as the map zooms in (it follows `--label-scale`, down to a floor of 0.2), so a crease does not swell into a dark band across a county. The copy of the paper on a folding flap must match the real sheet to the pixel when it lands; its rule (`.atlas .atlas-flap .atlas-flap-front > .atlas-paper`) deliberately outranks every rule that positions a real sheet.

**The fold.** `AtlasView.unfold` (`src/render/atlasView.ts`) builds the flap: its back face is `coverHtml()`, its front face a throwaway copy of the paper stripped of ids, `data-*`, ARIA and tab stops, inert and hidden from assistive tech. While it swings, the real paper is clipped to the half that lies on the desk. The flap lands on `animationend` (or a 1.8 s fallback) and is removed, leaving one real sheet. Reduced motion skips it. Anything that queries the map right after it opens should wait for `.atlas-flap` to be gone, as the verify scripts do.

**Paper art.** `public/atlas/paper-atlas.webp`, `paper-sheet-a.webp` and `paper-sheet-b.webp` are shading overlays, translucent black for shadow and white for highlight, each derived from a different photograph of folded paper; `globe.webp` is the cover globe cut to a disc. The continental atlas uses the first. Every state and province picks one of the two sheet papers and one of four mirrorings from its region id (`sheetPaper` in `src/render/overworldMap.ts`), so opening another state unfolds a differently creased sheet, and the same state always unfolds the same one. `node scripts/build-atlas-paper.mjs <atlas-paper> <sheet-paper-a> <sheet-paper-b> <globe>` rebuilds all four from source images, which are not kept in the repository. The service worker precaches them with the atlas JSON. `scripts/verify-menu-usability.mjs` asserts this with the sheet open.

## How a level works

Each destination has one checklist. Pause to see every required task, bonus and reward. The HUD points to the next task. Work done early counts toward later items.

On ordinary maps, flatten the local permit office where one is available, demolish the landmark and meet the salvage quota. A building counts once 90% of its original structural members are down and the debris settles. Bonus cash does not pay the quota. Finishing the permit office pushes the next dispatch back 18 seconds.

Chicago requires the permit office, Hancock, Merchandise Mart and Willis Tower in 350 seconds. Austin and New York City each have three required projects and eight bonuses. Salvage is optional in all three cities. In New York, clear all 18 Flatiron shed bays, Madison Square Garden and 432 Park Avenue in 240 seconds. Featured maps have their own tasks and clocks. The fair and mall include the district landmark after the four stops.

A streak of six hits in the first three districts or ten in the others adds 12 seconds once. Other bonuses pay cash. Only required tasks gate a clear.

The run ends if the clock hits zero (**COUNTY CLOCK**), the engine overheats (**ENGINE COOKED**), or track stress maxes out (**TRACK THROWN**). After the clock expires, finishing the objectives later does not count as a win.

A gold pin marks the current checklist building. Off-screen, its arrow gives the bearing to the building at street level. Choose your own route around obstructions. The red HQ marker yields to the gold one when they overlap. Both sit above the weather veil. In Chicago the radio stays active, and each landmark gets its pin when it becomes the next task.

### Authority response

Every county fields a response that runs out of one **Command HQ**, a second civic building apart from the landmark. The ladder is keyed on the county index (`src/game/authority.ts`); the director that runs it is `src/sim/authority.ts`.

| Counties | Threat tier | Command HQ | Units | Roadblocks | HQ leveled |
| --- | --- | --- | --- | --- | --- |
| 1–2 | Local Law Enforcement | County Sheriff Substation & Dispatch Garage | patrol cruisers | none | dispatch halts |
| 3–4 | State Troopers & DOT | State Patrol Barracks & DOT Motor Pool | interceptors, cruisers | 2–3 (Jersey barriers and a parked DOT dump truck) | roadblocks stop; one straggler at a time |
| 5–6 | Tactical Response | Forward Incident Command Post | tactical vans, interceptors | 3–4 | two stragglers at most; a spotter helicopter flies until its ground station is crushed |
| 7 | National Guard | National Guard FOB & Motor Pool (beside the capitol estate) | Humvees in the waves, troop trucks on the lines | 2, plus sandbag checkpoints from the start | two stragglers at most |

- **Waves.** The first wave is dispatched 12–20 s into the run and another every 15–26 s, capped at 2 units on the map in County 1 and 8 in County 7 (`LADDER`). An authored city (a region's Downtown county with a city plan) fields one more unit and a 15% shorter interval.
- **Response level.** `FULL ALERT` until 35% of the HQ's cells are gone, then `DEGRADED` (waves 1.5× slower), then `OFFLINE` once it is fully down. What Offline means is the table's last column.
- **The HQ.** Placed by the town generator on the lot farthest from the landmark (`placeCommandHq` in `rural.ts`; `placeEstateFob` for the capitol estate), flagged `Building.commandHq`, with comms masts on the roof and a perimeter of barriers, a gate and sandbags. It pays escrow like any building but is not the landmark and does not count toward clearing the county. A red pin and edge arrow mark it; the HUD reads `<HQ> · FULL ALERT | DEGRADED | OFFLINE`.
- **Units.** All are ground vehicles the dozer wrecks by hitting them: cruiser 3 hits, interceptor 3, tactical van 6, Humvee 6, troop truck 9, paying $300, $200, $300, $350 and $450 into escrow. Interceptors hold their nose on the dozer and drag off up to 60% of its speed a second; vans and Guard vehicles drag less and ram harder (a troop truck's ram costs nearly twice a cruiser's heat and track). Vans, Humvees and troop trucks are also heavy to the dozer's push (`heft` 1.6, 2 and 3 times their own mass). Ballast & Torque gives its share of that drag back, and its ram resistance still applies.
- **Roles.** Tactical vans and troop trucks hold lines; Humvees hunt. Guard waves are Humvees only: a troop truck enters the map only to man a line, ordered one at a time for an open slot (`orderUnit`, every 6 s, 12 s once the FOB is Degraded, never once it is Offline). A Humvee is the fastest unit on the ladder (`pace` 1.3 against a cruiser's 1), backs off for half a second between rams instead of a cruiser's 0.9, and comes in on the dozer's rear quarters or dead astern (`FLANKS`) rather than at the blade, so a pack boxes it in.
- **Bullying.** A Humvee's ram (`bullyRam` in `vehicle/traffic.ts`) takes up to 40% of the dozer's forward speed (`shove`), and the part of the hit that lands across the hull comes back as sideways drift, so the dozer is pushed off its line rather than simply slowed. A hit on a front or rear corner also swings the heading by up to 0.06 rad, about 3.5° (`twist`): the nose away from a front-corner hit, the tail away from a rear-corner one, and nothing at all dead ahead, dead astern or square on the side. Ballast & Torque gives its share of the lost speed back and steadies the swing.
- **Defensive lines.** Counties 5–6 start with two lines of two vans and County 7 with four lines of two troop trucks, dealt between the Command HQ and the landmark and parked broadside on the nearest road approaches (`garrison` in `sim/authority.ts`). Garrison units do not count against the wave cap. Once a second the director looks at them: a line re-forms on the dozer's side when it comes within 45 m from a bearing no line faces (at most every 8 s); inside 32 m the other structure sends a line over to the open flank (every 15 s; the Guard always keeps one line at each); a line whose structure is down joins the hunt; and while dispatch is not Offline, open slots are refilled from loose vans or trucks, and a unit of the line's kind is ordered in when none is loose. A unit moving to a slot drives round the structure's perimeter, swings broadside and braces; one that cannot reach its slot in 16 s digs in where it is.
- **Breaking a line.** A braced unit does not move for a shove. The charge is `chargeForce`: the dozer's push mass times its closing speed, as a share of a stock machine flat out, ×1.25 with the blade down, ×(1 + Ballast's resistance cut), and scaled by run-up, because the dozer is at top speed within two metres: a charge from a standing start carries 45% of its weight and a full one needs 1.2 s above 60% of top speed (`TrafficState.runUp`, lost within half a second of slowing). Under the unit's `brace` (van 0.5, troop truck 0.72) the dozer stops dead, takes 10 track stress a second while it keeps pushing, and Ballast does not hand the speed back; the advisory reads `LINE HOLDING · HIT IT FASTER`. At or over it the unit is knocked off the line, takes its counted hit, hunts until the dozer is 14 m off and then regroups to a slot, and the dozer keeps 60% of its speed. In practice a stock dozer needs roughly 7 m of run for a van and 10 m or more for a troop truck, less with the blade down.
- **Spotter.** In Counties 5–6 a helicopter orbits the dozer and shortens the wave interval to 60%. It cannot be hit. Crushing its ground station, beside the Command Post, sends it home.
- **Guard relief (Time Challenge capitol only).** A 150 s relief clock runs beside the HQ readout. Level the FOB first and settlement adds a relief bonus (`GUARD_RELIEF_BONUS`); miss it and the relief convoy arrives, lifting the cap to 12 units until the FOB falls. The county clock stays the only hard fail.
- **Modes.** Time Challenge and Sandbox both run the response; Sandbox has no relief clock, and **P** still queues one extra unit. The Home Yard, the Asset Test Yard, demos and the brick job never dispatch.

Pursuit is unchanged: units drive lanes toward the dozer, route around lanes buried in rubble or wrecks, and leave the road to ram only within close range with a clear line (buildings block it beyond 9 m; rubble heaped over half a metre between them blocks it at any range). The director runs on simulation time, world state and a generator seeded from the town inside the fixed step, so replays match. Radio traffic (waves, roadblocks, HQ damage, dispatch offline, the spotter, relief) arrives as a one-line advisory with a short synth cue.

### Demolition Front

The atlas reads each region's clears as a front (`frontState`): **Untouched** (nothing cleared), **Active Front** (some of Counties 1–6 cleared; dashed red border), **Capitol Holdout Ready** (all six cleared, capitol standing; heavy red border) and **Cleared** (all seven; rubble grey). The world map carries a key, the selected region's state rides in the bottom bar and the sheet header, the county card lists the Threat tier and Command HQ, and an unlocked, uncleared capitol is stamped **Final Holdout**.

## HUD

The HUD tracks the county clock and current task. Pause for the full checklist, including completed items, progress and rewards.

## Retry and advance

The clock never pauses for upgrades; the Heavy Shop in the Home Yard is the only way to improve the dozer (see [Career, Home Yard, and the Heavy Shop](#career-home-yard-and-the-heavy-shop)). Permit resubmission spends only the cash you can still spend this level, not the campaign total.

**LEVEL CLEARED** offers **Next Level**. Level cash resets; the campaign total does not.

Fail or quit the level and **Retry Level** (or **R**) rebuilds the same layout and seed. **N** does the same retry during a campaign; it does not roll a new lot.

Clear **Governor's Mansion** and the campaign is over (**COUNTY CLOSED**). **New Campaign** starts over from County.

## Levels

Density rises from County through City Downtown by tightening lots and setbacks, then by placing buildings into **urban bands** derived from world-space geometry (distance to center, road class, corner/frontage). City Borough and City Downtown also use **composition rules**: height-band quotas, variant caps, street-wall parcels, and named plazas/parks so later maps read as urban fabric instead of leftover vacant blocks. Governor's Mansion is a smaller estate with a site-placed landmark. The exact mid-rise and skyscraper roster is in [urban-variant-roster](urban-variant-roster.md). The band model and numeric thresholds are in [city-map-fabric](city-map-fabric.md).

| # | Level | Landmark | Target | Clock | Buildings | Roads |
| --- | --- | --- | ---: | ---: | ---: | --- |
| 1 | County | County Sheriff's Office | $4,200 | 2:20 | 12 | County road |
| 2 | Village | Village Hall | $3,600 | 1:30 | 16 | Loop |
| 3 | Township | Township Hall | $4,500 | 2:00 | 22 | Crossroads |
| 4 | Suburb | District Police Station | $4,800 | 2:15 | 28 | Frontage |
| 5 | City Borough | Police Headquarters | $12,500 | 2:10 | 32 | T-junction |
| 6 | City Downtown | City Hall | $9,500 | 2:35 | 36 | Crossroads |
| 7 | Governor's Mansion | Governor's Mansion | $5,600 | 3:45 on US approaches, 1:45 on the compact estate | Varies by state | Regional estate |

Settings live in `src/game/campaign.ts`. Sandbox and Time Challenge both play these seven levels through the same generator. A shared level and seed produce the same town. Sandbox leaves the clock, heat, and track failures off. Older `district=d10` / `d30` / `d100` links open County, Suburb, and City Downtown.

### Stock playtests

Run `node scripts/stock-trials.mjs --workers=4 > stock.jsonl` from the repository root. Each row records a summer, clear-weather Time Challenge at stock settings. Use `--ids=gn-4887398` for Chicago or pass several IDs separated by commas. The default driver follows the checklist. Use `--policy=careful` for finer pathfinding and less blade use, `--policy=gentle` for smoother steering, or `--policy=landmark` to try the landmark first.

The headless driver issues throttle, steering and blade inputs at 10 Hz while the simulation runs at 60 Hz. It knows the map geometry. These runs check feasibility and timing. They cannot measure how easily a new player finds a target or handles the controls.

In the 1,000-map balance pass, 980 initial runs cleared. After route and objective revisions, 985 maps had a direct clear, 14 used careful driving and Beatty used gentle steering. We reran maps with changed targets and checked the finish times against the final clocks. Every recorded clear fits inside the base clock even without the streak award.

#### Severe weather

Run `node scripts/stock-trials.mjs --weather=worst --workers=4 > weather.jsonl`. Each destination gets its strongest legal storm by grip loss and track stress. Winter wins equal ties to exercise snow and frozen crossings. Extreme heat and dust get separate runs wherever the climate allows them. Use `--weather=storm`, `--weather=heat` or `--weather=dust` to repeat a single category. The default remains clear summer weather.

The weather pass covered 1,000 storms, 424 extreme heat events and 246 dust events. Of those, 1,645 cleared on the first approach. Retrying failures and close finishes with different controls produced a clear for every case with at least ten seconds of base time remaining. The tightest was El Dorado in extreme heat at 109.58 seconds on a 120-second clock. No weather-specific extension was needed. The driver sees geometry even in low visibility, so use live player sessions to judge sightlines and navigation.

#### Visibility checks

After building the game, run `node scripts/capture-visibility.mjs` for the desktop views or `VIS_TOUCH=1 node scripts/capture-visibility.mjs artifacts/touch dust,flood` for both phone orientations. These checks look for the gold marker in the final browser screenshot, including the HUD. The driving probes in Beatty and Chicago read the bearing from rendered pixels and send steering and blade inputs. They sample the approach to the first objective. The full stock runs above measure mechanical feasibility separately.

### Landmark roster

| Level | Building ID | Package |
| --- | --- | --- |
| County | `county-sheriff-office` | `src/world/data/buildings/civic/county-sheriff-office/` |
| Village | `village-hall` | `src/world/data/buildings/civic/village-hall/` |
| Township | `township-hall` | `src/world/data/buildings/civic/township-hall/` |
| Suburb | `district-police-station` | `src/world/data/buildings/civic/district-police-station/` |
| City Borough | `police-headquarters` | `src/world/data/buildings/civic/police-headquarters/` |
| City Downtown | `city-hall` | `src/world/data/buildings/civic/city-hall/` |
| Governor's Mansion | `governors-mansion` | `src/world/data/buildings/civic/governors-mansion/` |

The mansion sits in site `governors-estate` (`src/world/data/sites/neighborhoods/governors-estate/`). The marked residence or statehouse is the landmark. On the standard routes, one administrative wing serves as the permit office. Hawaiʻi uses a separate office in the Capitol district. Keep both targets beyond the checkpoint so players can finish without driving back to town.

On regional capitol maps the dozer arrives outside one or two fictional resort communities. Each has local streets around the Guard line, shops, landscaped homes and a guarded exit. The standard challenge allows 225 seconds for the approach, permit office and expanded landmark. The Springfield offices contract gives 190 seconds and the authored Hawaiʻi district uses 165. The forward operating base stands beside a two-stage checkpoint. Beyond it a single private road climbs to the grounds or crosses the water. The guard trucks come from the existing garrison. Destroying the base still cuts off reinforcements.

[State surveys](../src/world/estateRegions.ts) set the landscape, road bends, and the names and positions of the communities. Each [village plan](../src/world/estateVillages.ts) traces the main road and side streets along a ridge or waterfront. The planner sets homes, shops and the tennis court back from the curves and leaves room for driveways. It uses the community name as a stable seed. The [terrain](../src/world/estateTerrain.ts) follows those streets and gardens, leaving coves or wooded slopes between them. In Hawaiʻi the [Honolulu plan](../src/world/cityPlans/hawaii.ts) curves around two tidal ponds at Orchid Lagoon, connects the community to King Street and retains the Capitol reflecting pools, ʻIolani Palace and Washington Place. Canadian districts without authored plans [reuse matching state designs](../src/world/estateTemplate.ts), including the resort names, storefronts, checkpoint and road. Each keeps its own district seed, climate, gatehouse initials and campaign landmark. St. John’s, Vancouver and Ottawa keep their authored plans and clocks. The standalone level uses a compact estate with frontage for the neighboring homes and an open rear garden.

The [residence plans](../src/render/estate/residences.ts) select the house, garden, and materials for each US state. Colorado pairs its glazed timber lodge with a rock cascade. Arizona has a tiled hacienda, arcades, and an octagonal fountain court. The offices, gatehouses, garage, and utility building share the residence finishes. Existing statehouse objectives keep their towers. Washington Place keeps its own grounds and the street frontage on Beretania.

The [site plans](../src/world/estatePlans.ts) define 49 distinct ground floors. Each plan combines an eight-by-seven-cell hall with one-story wings, a drive, two offices and a set of service and garden buildings. The wing rectangles meet along walls. Their offsets determine rooms, connections and roof sections. Open courtyards have no floor or roof cells. The [estate grounds](../src/world/estateGround.ts) share a single entrance. The main drive terminates at the forecourt. Each outbuilding connects to one existing drive, keeping the lanes together and leaving the back of the house open. The walls, lawn, banks, and tree line share the same outline. It follows the buildings, garden, and private lanes, with tighter turns around the spurs of a mountain or headland.

The [neighborhood houses](../src/render/estate/villas.ts) use each state’s materials and follow the door bays and upper stories of the original structures. The [yard planner](../src/render/estate/villaGardens.ts) checks the parcel, street, grade, drive and household objects before fitting flower beds and pool terraces. Existing pools and spas remain breakable. Additional pools and [private docks](../src/render/estate/waterfront.ts) are scenery. The docks extend over the solid bank and need clear water around the slip. They disappear on frozen water and leave the travel rules unchanged.

The [exterior](../src/render/estate/architecture.ts) uses the intact landmark renderer. A breach or a cutaway returns the building to its individual wall and roof sections. The [gardens](../src/render/estate/gardens.ts) are surface decoration. Their water features do not change traction or add collision. The Capitol's breakable pools in Honolulu keep their existing behavior.

Landmark demolition uses the same 90% settled rule as the brick job. Visual debris is garnish; rubble still collides.

## Adding a building, site, or prop to selected levels

Campaign placement is **opt-in**. Missing `campaign` metadata means the asset never appears on a campaign level, including Sandbox on that level. Landmarks keep all zoning weights at zero so they stay the marked objective.

### Buildings

Add a `campaign` object on the `*.building.json`:

```json
"campaign": {
  "levels": {
    "county": 3,
    "village": 2,
    "township": 1,
    "suburb": 2
  }
}
```

Weights are relative odds among eligible buildings on that level. Use only these level IDs: `county`, `village`, `township`, `suburb`, `city-borough`, `city-downtown`, `governors-mansion`. Invalid IDs or negative weights fail discovery.

Optional `family` groups visually related variants for diversity caps. Optional `exception` marks a deliberate low-rise that may appear in a city pool without counting as the default fabric (Borough/Downtown: `parking-garage` only). Optional `urbanBands` lists the map roles the building may occupy (`rural`, `village-main-street`, `suburban`, `borough-mixed`, `downtown-core`, `downtown-transition`, `service-industrial`, `estate`). Optional `streetRole` is `corner`, `run`, or `standard`. Missing `campaign` is still opt-out. Sandbox on a campaign level uses the same placement rules as Time Challenge.

City composition is configured on the level in `src/game/campaign.ts`, not hoped-for from weights:

| Level | Ordinary buildings | Height / band rule | Variant / family caps |
| --- | ---: | --- | --- |
| City Borough | 31 | ≥65% 2–8 stories, ≥45% mid-rise (5–12). No skyscrapers. Low-rise service only at the industrial-service edge. | ≥6 IDs, none >20%, family ≤40% |
| City Downtown | 35 | ≥70% four stories or taller, 22–45% skyscrapers (20+). Core has no one-story buildings. One-story shops/service only in transition, borough edge, or service edge. | ≥6 IDs, none >20%, family ≤40% |

Generation plans those slots, reserves larger lots for taller footprints, expands a lot when needed, and retries the seed a bounded number of times. If the map still cannot meet the rule, layout throws instead of filling with leftover bakeries.

Ranch, cottage, colonial, storefront, and the rest of the catalog already list the levels they belong on. Copy a nearby package’s `campaign` block when you add a new house or shop.

Landmarks also set `"landmarkOnly": true` and a weight on their own level only. Do not scatter a landmark into ordinary lots.

### Sites

Sites use the same `campaign` object. Every constituent building (unless the site is `landmarkOnly`) and every equipment prop must itself be eligible for those levels. A site cannot sneak an ineligible building onto County.

```json
"campaign": {
  "levels": { "village": 1, "township": 1 },
  "maxRepeats": 1
}
```

`maxRepeats` caps how many times that site may appear on one map. `governors-estate` is `landmarkOnly` and only listed on `governors-mansion`.

### Props

Yard props get campaign weights from the table in `src/world/catalog.ts` (`PROP_CAMPAIGN`). Generic street furniture is eligible on every level. Rural props (hay, tractor, trough, grain bin) stay on County, Village, and the estate. Add a new `AssetDef` to `ASSET_CATALOG` and a matching `PROP_CAMPAIGN` entry, or set `campaign` on the definition itself.

Optional `campaign.zones` further limits a prop or building to listed lot zones.

Lot dressing identity is resolved from the placed building (`src/world/lotUse.ts`). Fuel pumps only appear on a service profile (service-station canopy). Crop fields only attach to an agricultural profile (barns, farmhouses, grain, livestock). Ordinary houses, apartments, shops, and civic buildings do not inherit a random farm or fuel yard from their street index.


### Checklist

1. Discover the package in the Asset Test Yard and demolish it there first. See [construction authoring](construction-authoring.md) and [asset test yard](asset-test-yard.md).
2. Add `campaign.levels` for the levels that should use it and `campaign.urbanBands` for the map roles it may occupy. Leave `zones` at zero until Sandbox should pick it too.
3. If it belongs to a site, give the site the same levels and make sure every member is eligible.
4. Run `npm test`. Campaign generation checks eligibility, landmarks, urban-band fabric, and that available demolition value exceeds the dollar target.

## Career, Home Yard, and the Heavy Shop

Between county runs the dozer lives in the **Home Yard** (**Return to Yard** on results; **Home Yard** on the world or state map; **Bail Out to Yard** from pause; `?home=1`). It is the one hand-built lot, generated by `src/world/homeYard.ts` and loaded lazily with the Heavy Shop (`src/game/homeBase.ts`). It runs as a free sandbox with no clock, traffic, police, or pay.

| Zone | Trigger | What it does |
| --- | --- | --- |
| Heavy Shop apron (yellow) | Stop on it (< 0.75 m/s) | Opens the Heavy Shop overlay and washes off stage grime. **Roll Out** puts the dozer back on the yard, facing out, with purchases installed. |
| Proving ground lanes A–D | — | Respawning test targets: timber shed, masonry shop, concrete pump house, junked tractor-trailer and combine. Range tiers add a water tower + grain elevator lane and an eight-story office slab pad. Wrecks pay $0. |
| Reset pad (blue) / **T** | Drive over it | Rebuilds every lane the dozer is not standing in, with its debris, marks, and pile. |
| Spruce Moose ramp (orange) | Halt on it (< 1.5 m/s) | Unfolds the atlas to deploy a county. |
| Trophy lot | — | Fills with crushed cruisers (one per three counties cleared), salvaged signs and caps as lifetime cash grows, and one branded signboard rack for each regional establishment demolished in a paying run (the newest eight). |

**Escrow and settlement** (`settleRun` in `src/game/career.ts`). Salvage Magnetics and the combo multiply gross earnings. In Chicago Standard, the first $15,000 goes to escrow in full, the next $150,000 at 10%, and further earnings at 1% up to $45,000 total salvage. The $1,500 objective bonus, clock bonus and hazard pay are separate. This does not reduce in-run spending money. A run settles exactly once, however it ends:

- Time Challenge clear: escrow + $50 × seconds left, halved on a county cleared before; a first capitol (County 7) clear adds a $50,000 bounty.
- Failure, restart or departure before the last required objective forfeits every pending dollar. Previously banked money stays in the wallet.
- Sandbox is untimed. Its score stays in that session.
- Time Challenge weather adds Hazard Pay to escrow first (+10% rain, snow, fog or blowing dust; +15% extreme heat; +20% storm, blizzard, squall or haboob; +25% monsoon) for a completed contract.
- The yard, test maps, the brick job, and replays never pay.

Settlement also records the run's wrecked cruisers and demolished brand IDs (`lifetimeCruisersWrecked`, `brandTrophies`). Both fields were added to `permit_denied_profile_v1` without a version bump: an older record loads with zero and none.

**Economy scale.** The design tables are written against a $25,000 standard county. Live counties pay about a fifth of that, so every price and bounty is the design figure × `ECONOMY_SCALE` (0.2): Drivetrain level 1 costs $2,000, the full eight-track set $1,227,100, all Skunkworks Mk III $291,000. Cash targets and in-run values are unchanged.

**Core tracks** (levels 0–10): Twin-Turbo Drivetrain (top speed `max(stock, k × police cruise)`, k from 0.45 to 2.00, acceleration kept within 2.2 s), Ballast & Torque (pile and mass drag ignored, 22% to a 98% cap; solid walls still stop the hull), Hydraulic Overdrive (+12% turn and +4% blade width per level), Salvage Magnetics (1.12× to 2.50× cash; combo window 2–7 s adds 0.01× per 10 chained cells, up to +0.50×). Fixed steps faster than 0.45 of a cell per tick are split into sub-steps so the blade never skips a wall.

**Spruce Moose airlift.** Stop on the orange ramp at the back of the flying boat to open the atlas. The plane's shadow crosses the landing spot before the dozer comes down. As the three parachutes settle into a heap, the instruments fade in and the camera settles over the dozer. The county clock and response wait until you have control. Press Escape, Enter, Space or **Skip** to skip the arrival.

**Victory recovery.** The win settles once before the skippable celebration. The Fulton sling carries the dozer in its current heading. A roof at least three stories tall loses its crown from the entry side, followed by the supports. All damage belongs to an isolated copy of the city. The spectacle cannot affect the payout or the recorded run. Reduced motion leaves the view steady and omits the flight. Jordan Valley keeps its quiet traffic signal ending.

**Survival and recovery** (`src/sim/survival.ts`). County runs start at 100 armor and 100 engine health. Wrecking a responding vehicle cancels even a pending attack. Moving out of its warning circle avoids the hit. Damage depletes armor first and the remainder carries into the engine. Sandbox keeps its open-ended rules. In Time Challenge, losing the engine or overheating cooks the dozer.

- Modular Plating adds 10 armor and reduces incoming damage by 2% per level. Engine Reinforcement adds 10 health and reduces heat gain by 3% per level. Its final level grants one emergency restart.
- SCRAP flies out to retrieve nearby salvage when armor is missing. The repair lands on delivery. Every level adds 2 m of reach, 10% flight speed and 5% repair yield. Levels 3–5 unlock grouped pickups, faster recovery at zero armor and carried reserves. Levels 6 and 10 add a quadcopter each.
- The Heavy Shop refunds retired Overtime Insurance tiers at their original prices once per saved career. The refund leaves lifetime earnings unchanged.

**Completion and Full Clear.** All required objectives must be complete. Optional bonuses earned by then count toward the payout. Having every eligible property down at that moment awards a flat $10,000 and plays Full Clear. The player can revisit the county in Sandbox. The separately timed Overtime job is still available. Old recordings can play their extra actions without touching the wallet. See [the victory sequence guide](victory-sequences.md) for timing, art direction and roof overrides.

**Skunkworks** (opens at any track level 3; one blade slot, one aux slot): Shaped-Charge Blade (charges over 22/18/14 s, faster for each cell and vehicle wrecked; **Q** with the blade down arms a 4/5/6.5 s window of detonations every 0.65/0.35/0.28 s, radius 2.5/4.5/6 m, up to 3/9/23 blasts), JATO Thrusters (2.5/2.85/3.2× cruiser speed for 1.5/2/2.5 s, five times the hit, 30% steering), Seismic Ripper (−15/10/5% speed, a trench, and pulses that pre-crack foundations to up to 25/50/70% within 4/7/9 m), Wrecking Harpoon (18/24/30 m cable at 400/800/1200 kN of tension that tears out the support it hits). Hydraulic Overdrive scales blast damage against steel and concrete from 40% to 100% of the tier rating. Ballast & Torque scales the ripper’s maximum crack depth over the same range.

**Prestige.** Liveries (Hazard-Stripe, Black-Ops Matte, Polished Chrome, 24K Municipal Nightmare Gold) and three range tiers, the last paving the yard into a floodlit concrete depot.

The profile is stored per browser under `permit_denied_profile_v1`; a corrupt or foreign record starts clean. Recorded playthroughs keep the loadout they were recorded with, and ability presses are recorded actions, so a replay is unaffected by later purchases.

## Direct links

Time Challenge still starts from the Play menu. Diagnostic links (`?sandbox=1`, `?yard=1`, `?job=brick`) do not enter the campaign. `?mode=challenge` skips the title and starts County on the current seed. `?mode=challenge&level=city-downtown&nhood=1` jumps to that level for map inspection.
