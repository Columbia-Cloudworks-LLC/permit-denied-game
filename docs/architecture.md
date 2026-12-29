# PERMIT DENIED — lot architecture

Simulation stays in world coordinates. Isometric drawing is render-only.

The introductory [brick demolition job](brick-job.md) uses the showcase town and a separate contract controller. It owns its one-time reward and earned choice; world simulation retains ownership of the existing building bonus. Camera offsets are scaled screen pixels. Local visibility fades and painter-order corrections never alter structural state.

## Frame cost and resource ownership

Use the [performance laboratory](performance-lab.md) to reproduce a frame, separate submission from preparation, exercise real traffic and compare fixed-step state before changing these paths.

- WorldRenderer still culls with the projected bounds, explicitly includes off-screen shadow casters and sorts in painter order. It caches prepared commands independently from the pixels baked into each Graphics. A moving observer can change cutaway selection without changing the paint on every visible wall. Keys name the actual wall span or fixture. Paint versions include the building visual revision, LOD, detail and interior flags, view, season, light and the piece’s exact baked opacity. Moving shade and structural motion must remain live.
- A merged group uses its ends to find a reusable Graphics. Its version also includes the ordered identities and paint of the middle pieces. A camera edge or an interleaved truck can change group membership without changing either end. Preserve this when adding chunk types. The cash and strike layers move to the top only if their order changed.
- PropPaintVersions keeps weak per-prop snapshots shared by the visible drawing and its contact and cast shadows. Extend samePaint when adding mutable appearance fields. Vehicle bounds use numeric pose, scale and revision checks. Damage and detached pose changes must advance the revision. Face classification still uses the same splitting planes and epsilon.
- The renderer owns generated landscape meshes and private Graphics contexts. Replacing terrain destroys contexts explicitly. Pixi skips its usual owned-context destruction if passed only a children option. Atlas meshes own their geometry, while the atlas texture and Texture.WHITE are shared. Never clear shared textures to retire a town. Once a new town redraws, old draw entries, order references and terrain must be releasable without waiting for a renderer idle timeout.
- [Vehicle simulation](vehicle-system.md) and [traffic](traffic.md) document stable collision ordering and local update rules. The dozer grid retains prop slots, with broken ones inert. It removes and reinserts dirty building geometry at the original owner rank. A topology edit must still invalidate membership. No authoritative update depends on the camera or the lab.

## Ambient activity

`WorldRenderer.passAmbient` reads the already culled building and prop commands. The host carries a reference to its mounted fixture, chimney or planting bed through cache hits. A separate mobile command paints just the motion in painter order. This keeps the base geometry reusable while rotors turn or fabric moves. Fan guards and blades use one layout in `rooftopDraw.ts`. A moving roof, falling machine, broken garden bed or retired property loses its attached effect. A transformer blackout stops powered fans, exhaust hoods and irrigation. Wind still moves the pennants.

`AmbientActivity` uses frame delta, seeded local phases and the weather system’s `windHeading` for pennants, steam and spray drift. Autumn and storms change gust strength. Dry, warm yards can run a three-jet sprinkler. Chimneys run in cold weather and autumn, with kitchen hoods and flues on separate schedules. Normal detail admits up to 11 attached effects. The cap applies to visible hosts, with each fan bank counted once. The `reduced` effects setting keeps up to four fan banks or flags. Turning effects off, framing the whole map, entering either yard or inspecting an isolated asset suppresses this pass.

Up to two groups of four birds rest on visible rooftop bulkheads. Machinery approaching the perch or a change to the building’s visual revision can bring takeoff forward. Airborne flocks expire after seven seconds. This leaves the simulation’s tree and bridge flushes independent. A jet silhouette follows a world path through the spawn district about once a minute in direct sunlight. It paints on the ground beneath bodies. A single Graphics between terrain and roads carries up to four expanding ripple sites on open water. Replacing the town or invalidating the renderer clears the clock, lot references, water sites and active groups. The graphics remain owned by the scene and its existing draw cache.

For diagnostics compare the same [lab scene](performance-lab.md) with `--ambient off`, `--ambient normal` and `--ambient stress`. Stress lifts limits and shortens event cycles while retaining actual hosts and weather gates. The sampled counts describe submitted effects before occlusion. Preparation timing excludes painting and GPU work, so compare total frame costs too. Reproducible fixed captures need the same seed, camera path and frame deltas. No ambient decision writes to simulation state or consumes its random stream.

## Residential lots

[Living neighborhoods](living-neighborhoods.md) documents the post-layout household pass, property clearances, parked vehicles, destructible yard assets and reproducible captures.

## Trees

Any catalog asset that is woody vegetation with the `topple` profile and a trunk as its first box is a tree (`treeOf` in `world/catalog.ts`); nothing is flagged by hand. `src/sim/trees.ts` owns how one behaves:

- **A hit it survives** sets it swaying about its roots, away from the blow, and the swing dies off (`TREE.shake`, `swing`, `damping`). As it loses health it leans (`TREE.lean`). A hit of `TREE.shed` or more drops its fruit: boxes marked `fruit` in the asset (coconuts, oranges) leave the crown and fall as loose bodies. Fruit drops once.
- **A hit that kills it** pays its cash at once and takes it out of collision, then it falls over in the direction it was pushed, taking `TREE.fall + height × TREE.fallPerHeight` seconds. When it lands it leaves one log, as long as its stem stood and as thick as its trunk, in its bark colour (debris skin `log`), a few boughs of its leaf colour where the crown came down (`leaf`), and any fruit still up (`fruit`). No sawn lumber.

The renderer draws a moving tree by slicing each box and riding the slices along the tilted stem (`drawTiltedBox` in `render/assets.ts`); a tree at rest draws as before. `town.trees.moving` lists only trees in motion, so the step never walks every prop.

## Archetypes

Building packages are discovered recursively under `src/world/data/`. Each building owns sibling layouts and explicitly references shared construction presets. `src/world/archetypes.ts` validates and expands sections/repeated floors; `createBuildingFromDefinition` compiles the resolved definition into runtime state. `buildingSites.ts` groups independently destructible buildings and exterior props for campus placement. See [construction authoring](construction-authoring.md) for the complete JSON format and validation rules.

All buildings have perimeter walls/columns, independent slabs, identifiable rooms and furnishings. Lots link to placements through `Building.lotId` and `Prop.lotId`; slab and furnishing state retains room IDs. Street props and yard experiments may be unowned. Districts select definitions through zoning weights; the classic town keeps its fixed placements. Time Challenge uses a separate opt-in `campaign` weight table; see [campaign](campaign.md).

Collision uses occupied cells only. Porch, awning, parapet, and chimney are decorative boxes and must not invent wall collision.

## Moving through a town

The camera and player still select the visible pieces every frame. Each piece keeps its normal depth and can move between two other pieces. The renderer merges stable runs only after sorting. The version includes the ordered member identities and any exceptional paint versions. A changed middle member must invalidate the run even if both ends are unchanged. Cuts and fades still follow the player. A near building can reuse its command selection only when the camera and dozer match and every fade has settled.

- `DrawCache` keeps live entries separately from an insertion-ordered reserve of detached graphics. Only opted-in, versioned geometry qualifies. A matching key and version restores the same object, including its Pixi context. This also lets two detail versions alternate. The reserve holds at most 900 objects and 24,000 paint instructions for 150 draws. Each of the two shadow reserves holds at most 360 objects and 12,000 instructions for 180 draws. The oldest entries leave first. Both an explicit clear and root destruction release the reserves. Counts bound work and ownership, not driver bytes.
- Stable world panels with more than 16 instructions use Pixi's separate geometry buffers. This costs draw calls and managed buffers but saves repeated uploads when depth order changes. Moving paint retains automatic batching. A solid projected parallelogram uses an affine unit quad with a per-instruction tint and opacity. A clipped panel or a dent that breaks the parallelogram keeps its polygon. Car orientation, lighting, damage, wheel steering, shadow translation and physical simulation retain their independent inputs.
- The renderer holds a detail change through a reversal of up to 0.03 zoom. The 17 stable building groups cross between 0.486 and 0.55. Their projected shadows use the same decision. The camera follows input immediately and normal street detail returns by 0.55. Debug overview and the near-building rules still apply.
- [The lab](performance-lab.md) separates following, isolated panning, scripted damage and fixed-step appearance tests. See the [capacity](capacity.md) and [authority](authority-survey.md) fixtures for the limits of those measurements.

Production retains eager path-based discovery of the authored JSON. The build plugin chooses the first sorted file for each identical compacted string and shares that immutable export. Each path still has its own identity and validation. The game has no new fetch, asynchronous content boundary or service worker dependency.

## Structural cells vs facade surfaces

`Building.grid` / `Cell` own wall/column HP, support, collapse, debris material, and collision. Every building has `floorTiles` for slabs; an empty structural cell can contain usable floor space and furnishings. Steel columns carry sacrificial cladding with its own HP. Rendering does not draw one isometric box per intact cell.

`src/render/buildingSurfaces.ts` extracts exterior south/east wall spans from live cells, merges compatible spans, and caches by a render-only signature (never reads or clears `structureDirty`). Slabs and interior walls use the common interior renderer; the old cavity and filled-cell top-cap renderers have been removed.

`Cell.material` is structural. `Cell.facadeMaterial` comes from the construction skin. Structural HP comes from the shared material defaults in `src/structure/materials.ts`. Frame-column cladding has separate health.

### Daylight and receivers

The normal camera uses a 39° sun in summer. Append `?daylight=golden-hour` to the game URL (or `&daylight=golden-hour` after existing parameters) and reload. The choices are `early-morning`, `morning`, `midday`, `late-afternoon`, `golden-hour`, `overcast` and `default`. An unknown value selects the default. This selects illumination independently of weather, requires no debug access and changes no seed, input, save or simulation state.

`src/render/lighting.ts` combines that sky with county climate, weather and seasonal appearance. The horizontal vector points toward the light. A point at height *z* casts onto a surface at *h* by moving *(z − h) × (dx, dy)* in the ground plane before isometric projection. Wall normals, slopes, trim, vehicles, landscape highlights and the shadow pass share that direction. The renderer invalidates baked geometry when the light key changes.

`ShadowLayer` sits above terrain and marks and below the depth-sorted scene. It culls the swept bounds, including offscreen casters. A single reduced-resolution alpha filter applies opacity to the combined silhouettes so overlapping buildings do not multiply the darkness. Contact patches draw separately, even under diffuse light. Two `DrawCache` instances keep only submitted graphics. Moving parts use their current poses. Stable buildings reuse merged structural columns and roof geometry until a revision or view change. Core drops project continuously onto the ground. Settled structures leave the pass.

Equipment shadows clip to surviving flat decks. `Skyline` approximates nearby core towers by their upper envelopes and clips the largest projected area to each receiving flat deck or sun-facing wall run. A tower entering a receiver's height interval switches that receiver to a separate shadow drawing at the same painter depth. The moving drawing reads the exact fractional drop, while the wall, glass and roof geometry stay cached. Once the projection leaves the interval it folds back into the static drawing. Arbitrary inter-object shadows on pitched roofs remain outside this approximation.

Short wall sweeps retain a narrow two-step penumbra at the tip. Beyond 32 ground units, the penumbra also widens along the sides by one unit per hundred units of additional travel. The tip extends farther at low sun angles. These nested translucent sweeps share the existing mask and culling includes the outer band. This approximates a finite sun across narrow gaps between distant towers without blurring local contact shadows. The contact pass uses nested patches scaled to footprint width, a cached sample of the foundation cover and a snow override. Ground-level recessed corners check surviving adjacent cells. Interior shade follows surviving overhead structure.

`glazing.ts` samples reflected sky, low-angle sun and room groups from face orientation, height and local bay coordinates. This keeps reflections aligned through span splits, camera movement and falling shells. Power loss and broken glazing suppress highlights. The glass is procedural, with no reflection cameras or copied scene textures.

Water uses a warped band along the daylight vector in the existing terrain bake. Three sets of small highlights animate at different phases under bridges, shadows and world objects. Ice skips that path. Foliage separates the crown tips from the cooler lower tiers without changing the tree's shape.

**Regional walls and procedural trim.** Both are render-time dress; neither touches cell material, HP or collision. `src/render/wallPaint.ts` picks a finish and sunlit tone for each wall material of a building from the palette of its `WallRegion` (`southwest`, `gulf`, `brick-belt`, `mountain`, `pacific`): brick, stucco, adobe, sandstone, limestone, clapboard, CMU, timber, shingle or plain, with civic masonry taking the region's dressed stone. Ribbed steel and industrial tilt-up read the same everywhere, each material rolls independently from the building's regional seed, and glass, yards and maps without a climate keep the stock colours. `src/structure/facadeTrim.ts` derives a `FacadeTrimPlan` per building from its archetype traits, theme, construction and seed: stringcourses, cornice or corbelling, plinth, quoins or pilasters, lintels, sills, shutters, awning style, and mounted gear on single wall cells (meters, conduit, downspouts, louvers, service doors, wall packs, blade signs, window units on older walk-ups). `stampStreetFaces` records which visible face fronts the lot's street; the other is the service face and carries the utility gear. Authored `facadeDetails` always win: trim stays off the cells they cover. See [facade detail authoring](facade-detail-authoring.md#procedural-trim-and-regional-walls).

## Roofs

`src/structure/roof.ts` builds locally supported roof bays over exposed floor footprints, including lower extensions. Each roof records its bearing floor. Wall spans stop at story height (`floors * FLOOR_Z`) unless that face carries a gable: then the top-floor span is one house-shaped polygon (rectangle plus peak) so there is no triangle seam on the story top. Flat roofs sit on that same story top with a small overhang. Shed roofs keep their slope: the top-floor south/east spans rise as trapezoids to the live shed plane so the lot does not show through under the high eave. Roof planes paint after those walls and own the eave. Do not draw a separate gable triangle or a post-roof fascia.

- Rectangular gable: paired sloped bays with local ridge segments, ridge along the chosen axis.
- Shed and flat: the roof plane is divided into local structural bays.
- Irregular top floors: deterministic strips over occupied cells only.

Authored construction determines which perimeter cells or columns support each roof bay. Floor coverage and bearing cells are separate. Lost local support sags, then drops that section. If most top-floor support is gone, remaining sections fail together. Roof debris is wood beams and panels (or metal panels) and follows the same mass budget as wall debris. Roof fall does not pay a second building bonus.

Intact districts do not scan every roof every frame. Roof stepping runs only on dirty or unsettled buildings.

**Flat decks.** The renderer merges contiguous intact, level flat-roof cells of one floor into rectangular decks (`flatRoofDecks` / `mergeFlatRoofDecks` in `buildingSurfaces.ts`, cached on the render signature), so a flat roof draws no seams between cells. A section that is sagging, falling or beside an open cell stays loose and draws as its own panel, so seams appear only at breaches and sags. A deck never wraps around a taller wing or rooftop equipment. Open canopies draw panel by panel.

**Membranes, parapets and regional forms.** `roofFinishFor` (`src/render/roofFinish.ts`) fixes one membrane per building: bright TPO (cold-chain and retail kits, metal industrial, non-civic concrete), dark EPDM (towers and office kits, other industrial), tar-and-gravel BUR (brick and timber walls, low civic) or troweled adobe. Each has its own surface wear: weld seams, aggregate and mastic patches, service pavers to heavy plant, or sun-bleached washes. Buildings with `features.parapet`, and adobe roofs, get parapets with coping. The north and west runs paint with the deck; the south and east runs paint after the gear behind them, with scuppers at the quarter points where the facade's downspouts hang (adobe roofs show viga ends and one spout instead). Snow caps the deck and coping. `src/structure/regionalExterior.ts` swaps the roofs of a few host archetypes (`ranch`, `cottage`, `porch-house`, `community-hall`; flat `motel-room-block`, `neighborhood-clinic`) for a regional `RoofForm` by weighted roll per `RoofRegion`: barrel-tile gable, adobe flat, hip metal, hip tile or cool flat. Temperate zones, retired buildings, core-collapse towers and roofs with roof-mounted facade details keep what was built. Roofs are regenerated; footprints, cells and collision do not change. It runs once on the finished layout, before brand stamping, and stamps `Building.region` for the wall and trim code.

**Rooftop equipment.** `src/structure/rooftop.ts` generates `RooftopFixture`s for each building at construction, deterministically from `rooftopSeed`. `rooftopKit` picks an equipment family by occupancy (`food`, `cold`, `retail`, `office`, `walkup`, `service`; canopies, open decks and tank frames get none), `ROOFTOP_KINDS` defines each unit's footprint, height, dead-load mass, debris material and break effect, and southwest houses and low civic roofs add swamp coolers and tilted solar. A fixture stands on one or two roof-covered cells and is anchored to those roof sections (`rooftopSupports`). Heavy plant takes the highest deck on towers and the largest deck elsewhere. Placement is generated, not authored; see [construction authoring](construction-authoring.md#generated-roof-equipment).

Rooftop equipment follows its roof. While any roof section under a fixture is standing it rides that panel's hinge and sag. When one starts to fall or is gone, light gear (hoods, vents, masts, split condensers, panels) tears off as sheet metal and glass through the roof debris path. Heavy plant (RTUs, chillers, condenser banks, cooling towers, bulkheads) falls as a dead load: 0.34 s for the first storey, 0.2 s for each later one. On each storey it crushes the furnishings and weak walls beneath it, punches through a slab whose resistance (material HP / 12) is less than its mass times storeys fallen, and otherwise bursts into scrap at rest. Units with a salvage class pay a one-time scrap value, `salvageCash`: copper coils 20 + 24 per unit of scrap, mixed mechanical 18 + 14, rounded to $5. The popup is labelled `COPPER` or `SCRAP` (`cashPopups.ts`) and merges only with the same kind. A core tower (`coreCollapse`) takes its roof plant down inside the falling stack: `collapseRooftop` adds the units' mass to the aggregate and pays their salvage there, never again through the roof path. Roof fall still pays no second building bonus.

Fine fittings (vents, hatches, split condensers, skylight curbs) draw only at street zoom with the details layer on; plant, hoods, ducts, masts and arrays keep their silhouette in overview. The Debug **Rooftop equipment** (`gear`) layer hides the lot. Culling boxes include `rooftopClearance`. Rendering reads fixture state and never mutates it.

## Debris layers

The town keeps five layers of destruction.

| Layer | Owner | Role |
| --- | --- | --- |
| `Rubble[]` | Town | Pushable rigid bodies. Soft-capped. |
| `PileField` | Town | Compacted loose mass and the real heap height. |
| `LooseField` | Town | Pushable crops, feed, powders, pellets and aggregate, allocated on first use. |
| `GroundMark[]` | Town | Temporary chips, scrapes, dust. Cosmetic. |
| `CollapsedSite` | Town | Permanent foundation scar for one demolished building. |

Cleanup never deletes a collapsed site. Absorbing a body moves its mass into the pile field.

## Debris cleanup

Caps live in `DEBRIS`: remnant/fragment soft caps, `hardOverflow`, `protectRadius`, `interactGrace`, `retireDelay`, `roadLinger`.

`addDebrisBody` does not absorb. Collapse can overflow for a moment. `stepDebris` then ranks eligible bodies by squared distance from the dozer (farther first, higher id on ties), prefers sleeping bodies, skips anything near the dozer or recently moved/spawned/awake, and never absorbs a body touching the dozer or blade. If the hard cap is still exceeded, the farthest unprotected bodies go regardless of sleep.

The technical overlay (`?perf=1` or `` ` ``) splits `far` (distance cleanup) from `emerg` (hard-cap cleanup).

## Debris motion and contact

A collapse spawn drops its bodies from the storey they broke off, capped at 1.6 units above the heap (`MAX_AIR` in `src/sim/debris.ts`); fragments are also kicked upward. In the air a body keeps its throw. On touchdown the ground grips it by its material's friction and it bounces by its restitution (`BOUNCE`): steel hops and slides on, masonry thuds and stops. On the ground, drag scales with friction, static friction stops a piece that is nearly at rest, and fragments hold on pile slopes below the angle of repose. Lighter material is thrown further (`throwScale`), and fragments take their material's proportions (`FRAGMENT_SIZE`). Unsupported cells let go at 0.85 to 1.3 of the construction's `failureDelay`, fixed per cell by `failureStagger`, so a span sheds as a ragged run.

Body contacts exchange an equal and opposite impulse with friction; the normal points from the first body to the second, and only a closing pair is resolved. The broad phase runs once per step from the awake bodies, and the solver passes relax that pair list. A sleeping body is a fixed obstacle until something strikes it above `DEBRIS.wakeImpulse`; resting overlap does not wake it, so a settled heap leaves the solver. Vehicle and blade contact always wake what they touch.

When the blade cuts a pile, about half the lifted mass is pushed ahead as a berm and the rest becomes live debris moving with the blade. Once the berm stands above `SPILL_HEIGHT`, a growing share rolls off the blade ends into windrows and the berm adds to the push load.

## Loose materials and silo inventories

[`LooseField`](../src/sim/loose.ts) holds ground height and track compression at half-metre intervals. Each straight-sided silo gets an independent [inventory](../src/sim/stores.ts) on first damage, determined by map seed, bin coordinates, season and region. The Clay City objective keeps its corn reserve. A break in the headhouse can open the apron side even if the bin is still standing.

A chute failure, cracked sheet or missing support can open a seam. The available volume at an opening is the remaining stock minus the capacity below its lip. All outlets debit the same balance at departure. In-flight material arrives even after a second rupture or collapse. The interior uses a horizontal fill line so the stop height is predictable. [Real side discharges](https://agri-systems.com/lets-talk-side-discharges/) leave a sloping surface inside.

A newly failed support can split a loaded shell. The seeded chance is proportional to remaining fill above a 38% threshold. Compact three-cell bins also split when their support ring fails with over 26% of capacity left. A split drains the balance into the centre and eight outward flows. Twelve corrugated sections drop onto the evolving surface. Compact bins group them into six pairs. The loose ground wakes sleeping sheets, accelerates them downhill and cushions landings. An ordinary tip drains the heel in the direction of fall. The dust flash is reserved for ordinary dry-grain collapses.

[Bulk sites](../src/world/bulkSites.ts) register nine building packages in the regional loader. The generator requests a site through the normal community parcel fitter. Fixed plans and estates retain their own layouts. In generated Saskatchewan towns south of 54° N, Prairie Pool puts wheat, green peas, barley, red lentils, canola and yellow peas in six numbered bins. Each definition may pin a material with `contents`. An unassigned farm bin uses the region, season and map seed. A feed store, rice mill, sugar mill, brewery or brewpub can also spill through its first failed exterior wall.

A pure sample stores one material and its height. Where loads overlap, `mix` records the individual heights, each worth its height times 0.25 m² in volume. Blade, track and rear contacts move a proportional slice and combine the resistance of the constituents by volume. Gravity tests each constituent's slope, roll and moisture separately. Peas spread beyond the edge of damp forage. Small contributions stay in the mixture even when they disappear from the surface drawing. A separate credit follows the objective's share of corn through the mixture.

Outside the bin, terrain elevation and the material's resting slope govern flow. Steep faces relax at 30 Hz. Standing walls interrupt transfers, and a later breach wakes nearby samples. The lowered blade carries material forward and spills it around the corners. Only moving reserve stock with that blade satisfies the push objective. Both tracks press material sideways. In reverse, the guard and idlers push a ridge backward and divert excess around the shoulders. The six track samples also determine ride height, pitch and roll. Decks and falls bypass the bed. Gravel and sand contribute a shallow layer on the first blade pass over each sample.

[`looseDraw.ts`](../src/render/looseDraw.ts) paints the stream separately from the bank. Four-metre patches share edge heights. Changes to a border sample invalidate both sides. The [bulk table](../src/sim/stores.ts) sets the colours, slope and resistance of each material. The bed blends nearby colours and draws individual fragments from the local proportions. A moving crest at the blade and lips at the tracks use the same composition. A pool of up to 96 rolling samples uses gravity, restitution and track contact. Fines drift with the prevailing wind and can coat nearby wreckage. The 42 dust puffs and the rollers are visual samples whose volume already belongs to the field. [Mixture tests](../src/sim/bulk.test.ts) exercise all material profiles, including tall mixed banks, wet clumps, blade slices, separate reserves and one-time releases. [Tests](../src/sim/loose.test.ts) cover volume in flight, successive holes, simultaneous flows, reverse contact, burst panels, packing sheds and sleeping banks.

### Harvest calendar

The [USDA quarterly grain stocks series](https://esmis.nal.usda.gov/sites/default/release-files/xg94hp534/1v53mw90b/r494xm22x/grst0925.pdf#page=4) informs the earlier wheat refill and the fall corn and soybean refill. Some bins change crops at harvest. [December](https://www.nass.usda.gov/Statistics_by_State/Idaho/Publications/Census_Press_Releases/2024/PTSTK12.pdf#page=1) and [June](https://www.nass.usda.gov/Statistics_by_State/Oregon/Publications/Field_Crop_Report/potatoes/2024/PTSTK06.pdf#page=1) potato stocks inform the Idaho drawdown. The fill curves and failure odds are gameplay settings. They do not estimate any particular farm.

[Idaho Potato Commission storage guidance](https://idahopotato.com/uploads/media/23-0823%20FS%20Toolkit%20Update-f_r4.pdf#page=21) describes ventilated buildings. Generated Idaho towns reserve space for a packing shed and an elevator. Putting russets in the first cylindrical bin is a fictional regional detail. A shed releases its load through the first ground-floor wall failure.

## Debris appearance

[`drawDebris`](../src/render/debrisDraw.ts) uses each body's seed to keep the same fractures, paint and wear as it moves. Masonry carries mortar and rebar. Timber exposes pale split ends. Steel sheets fold and glass shows a bright edge. [Falling panels](../src/render/fractureDraw.ts) keep their openings and trim through the fall. The pile surface and tower mounds take the mass-weighted colour of the materials in each cell (`pileTint`). Dust takes the colour of what broke.

## Climate

A county's geography decides what its weather, ground and buildings may be. `src/world/climate.ts` takes a `ClimateGeography` (latitude, elevation, aridity, maritime influence, bedrock), derives the coldest-month mean (`winterMeanC`), and `classifyClimate` maps it by thresholds to one of 17 zones (Sonoran, Mojave and Chihuahuan deserts, Canyonlands, Great Basin, Mediterranean coast, Gulf subtropical, Tropical Island, Humid South, Upland South, Southern Plains, Temperate, Great Plains, Alpine, Pacific maritime, Boreal, Subarctic). Nothing there names a place. The zone's `ClimateEnvelope` then says: whether snow falls and lies (`allowsSnow`) and whether ponds freeze (`allowsFreeze`; dry air needs a colder winter before anything sticks), the `landscape`, default biome, `soil`, the `winterLook` a snowless winter borrows, the roof and wall regions, a `sun` profile, and per-season odds for each sky (`clear`, `overcast`, `precip`, `storm`, `fog`, `dust`, `heat`; zero means the zone never rolls it).

`src/world/regionClimate.ts` holds the geography table: one row per region plus overrides for individual counties (a plateau county in a low-desert state, a desert county in a coastal one). `countyClimate` classifies it, `countyBiome` lets desert, canyon, coast, alpine and boreal zones override a region's flavor biome, and `countyEnvironment` in `counties.ts` returns the county's biome and climate id. A map without a county takes its biome's home climate (`climateForBiome`), and `?climate=<id>` names a zone directly. **Bundle rule:** `climate.ts` is plain data and pure functions in the startup bundle and must not import the region manifest; `regionClimate.ts` lives in the lazy overworld chunk with the region data.

`townSeasonState` (`groundCondition.ts`) is the only place the four season fields of a `Town` are set, so they cannot disagree:

| Field | Meaning | Read by |
| --- | --- | --- |
| `Town.season` | Calendar season | Weather odds, field states, briefings, `weatherRisk` |
| `Town.look` | Season to paint in; a snowless winter shows the zone's `winterLook` | Palettes, terrain chunks, forest garnish, `sunlightFor` |
| `Town.frozen` | Ponds and rivers are ice the dozer can cross | Traversal (`movementBlocked`), spawn checks, ground tone |
| `Town.groundCondition` | `clear` or `snow` cover | Terrain and cover tints, snow-capped roofs, backdrop, footing |

**Skies and hazards.** `rollWeatherCondition` rolls a county's sky from the zone's odds, seeded, so it is always legal for the season and zone; the state sheet's Weather select lists only `legalConditions`. `climateHazard` turns a rolled sky into a named hazard: `dust` is a haboob in arid country and blowing dust elsewhere, `heat` is extreme heat, a `storm` is a blizzard in a snowy winter, and otherwise a monsoon in arid country (not in spring) or a squall on subtropical coasts. On a tropical island a storm is a squall, or a flash flood in winter, and fog is vog; the blizzard and freeze rules never apply there. Any other storm is ordinary weather. `weatherPresetFor` builds the light, haze and particle kind (dust sheets, downpour, heat shimmer). `groundState` turns the sky and cover into footing (`dry`, `wet`, `mud-wash`, `snow`) and the one traction number, lateral `slip`, which `weatherRisk` carries into the fixed step; stakes and pay are in [campaign](campaign.md#overworld-and-counties). `src/render/weatherBadge.ts` is the single source for a sky's label, icon and HUD advisory, so a snowless county never shows a snowflake in one place and rain in another.

**Ground, sun and sky.** `SOILS` gives each zone's dust, compacted track, mud and verge colours; they tint tread marks, dust plumes, bare lots and road verges, and `groundTone` (`coverPalette.ts`) keys the ground cache on ice, arid and soil. `sunlightFor` (`lighting.ts`) is a pure function of climate, sky and paint season: it warms or cools the light, widens the lit/shaded face spread in desert sun and narrows it in the north, and diffuses it under cloud, dust and fog. `backdropColor` colours the space past the map edge: a snowfield under snow, the zone's darkened verge soil in arid country, meadow green elsewhere. A tropical island sets `GroundTone.island`: covers stay emerald all year, bare ground is the red volcanic soil, and `paintIslandWash` (`terrainTiles.ts`) tints the tile sheet: coral sand, near-black basalt on rock and talus, and water that pales to turquoise over the last four cells to the shore with a surf line on it.

## Destructible asset catalog

`src/world/catalog.ts` is the immutable data table. Each `AssetDef` carries id, family, tags, footprint, collision, material, HP, mass, resistance, blade multiplier, track hazard, cash, destruction profile, debris recipe, render boxes, placement zones, and optional spark / bird / explosion fields. `salvage` (`copper` or `mechanical`) makes a destroyed asset's cash pay as a labelled scrap popup; `breakFx` (`refrigerant`, `soot`, `arc`) names the burst and sound it makes. `immovable` marks fixed scenery such as house-sized boulders: hits never wear it down. The HVAC unit and transformer use `salvage` and `breakFx`.

Runtime `Prop` instances store only identity, variant, transform, HP, pose, and velocities. Generation, simulation, scoring, and rendering look up the definition by `assetId`. Do not add kind-specific switches in those systems.

### Adding a future asset

Add one `AssetDef` to `ASSET_CATALOG` with a unique id, a destruction profile that already exists, a box recipe, debris numbers, and compatible lot zones. Lot templates in `src/world/dressing.ts` can reference the new id. No generation, collision, or scoring code needs a new branch.

### Destruction profiles

Shared damage response and fragment recipes live in `src/sim/objectBehavior.ts`; `src/sim/assets.ts` handles outdoor world effects such as explosions and bird events:

| Profile | Use |
| --- | --- |
| `brittle` | Fast shatter into fragments (trash cans, crates) |
| `bend-snap` | Lean, then snap (mailboxes, poles, signs) |
| `crush` | Compact under the blade; leftover mass can enter the pile field |
| `topple` | Fall away from impact; leave a pushable remnant (trees) |
| `roll` | Become a movable remnant (round hay, barrels) |
| `panel-collapse` | Drop large panels (billboards, sheds, grain bins) |
| `explosive` | One arcade blast that pushes debris and damages neighbors; chain depth is capped (`EXPLODE.maxGeneration`) |

Traffic cameras still use the bird-escape gag (`birdGag`). Light poles and power poles keep track hazard.

**Machine breaks.** A wrecked rooftop unit or `breakFx` prop calls `machineBreak` (`src/structure/rooftop.ts`): a refrigerant puff, soot plume or arc sparks in `ParticlePool`, plus a `machine-break` world event that the game turns into a hiss, duct crunch or electric snap. `CueGate` in `src/audio/synth.ts` keeps a collapsing plant room from clipping: each cue has its own cooldown and at most `MACHINE_VOICES` (3) ring at once.

### Lot dressing and ground

`src/world/dressing.ts` templates (rural residence, family yard, farmstead, roadside service, contractor yard, utility lot, small commercial) place assets relative to lot + building, test occupancy, and keep a driveway corridor. Campaign eligibility is applied before chance rolls, prop budget, and occupancy, so disallowed props never consume a slot or block a neighbor. After a building is placed, `src/world/lotUse.ts` assigns the lot profile from building traits: fuel equipment needs a service use, crop fields need an agricultural use, houses stay residential, civic/commercial buildings take the shop profile, and industrial yards take contractor or utility. Same seed reproduces selection, variants, headings, and ground patches.

Procedural districts use [geography v2](geography.md). The natural vertex survey determines which material cells flood before routing. One graded Relief supports contact, terrain projection, road grade and picking. The material grid supplies water, forest, rock and surface costs. Forest core blocks movement. Forest floor slows it. Street and parcel clearances may thin woodland. Surveyed water persists under crossings. Ordinary lots and their driveway bounds reject any overlap with water. Authored places and the [elevation studies](terrain-elevation.md) have dedicated compatibility paths.

Overlay precedence, later wins:

1. Base classified cell (`grass` / `scrub` / `dirt` / `prairie` / `duff` / `leaf-litter` / `gravel`)
2. `field` blob overlay
3. `wet-edge`
4. `water`
5. Lot dressing pads
6. Driveway / parking patches
7. Road mesh

The flat playfield uses a single isometric quad with a CPU-painted RGBA texture (`src/render/landscape.ts`). It samples the simulation grid at 4–7 texels per cell, capped at 2048 per axis (16 MiB of RGBA data). A global invalidation replaces it and frees its texture and buffers. A bridge landing updates a bounded water patch above the original surface. [Terrain invalidation](terrain-invalidation.md) describes deck release, road cuts, water depth, shoreline sampling, collision and the fallback for other edits. Panning and zooming reuse it. The terrain counters still report logical grid chunks and cells. The atlas tooling remains available for tile fixtures.

World coordinates drive color variation and grain. On surveyed land the wet cell controls liquid coverage and bed depth controls shading. Legacy plans retain distance-based shallow rims and softened boundaries. Ice follows the town freeze flag.

Density budgets live in `DRESSING`: per-lot caps and per-district maxima (`classic` / `d10` / `d30` / `d100`). New debris uses the existing distance-prioritized cleanup; broken props leave the collision hash.

**Service yards.** `SERVICE_YARDS` (`src/world/serviceYards.ts`) is data: each rule names the occupancies it serves (archetype ids or `traits.use` tags) and slots for props placed behind the building, beside it, or at its loading bays: food service (dumpster corral, grease trap), convenience (ice merchandiser, propane exchange cage), critical power (backup generator, transformer pad), loading dock (bumpers, bollards, pallets). A slot can supersede a generic template prop (`replaces`). Props come from `serviceYardAssets.ts`. Yards use their own per-lot seed so adding one never reshuffles a town, take at most `SERVICE_YARD_MAX` (5) from the lot's budget, and go through `dressing.ts` occupancy, corridor and campaign-eligibility tests.

**Arid dressing.** In desert and canyon zones, lot covers turn to `xeriscape`, `gravel` and `caliche` (`lotCover`), driveway patches for residence, farm, contractor and utility lots take gravel or caliche covers (`drivewayStyle`; widths and collision unchanged), and `dressAridRoads` (`edgeRoads.ts`) bleaches asphalt, tints soft shoulders in the zone's soil, cracks the roads out to the map edge and pours concrete low-water crossings where a road fords a wash. These are colour and garnish only.

### Landforms

`placeLandforms` (`src/world/landforms.ts`) runs once after roads, lots and buildings exist, so ground features never decide where development goes. It does nothing for forest and boreal landscapes. Each landscape has a plan: buttes (desert), mesas (canyonlands) and outcrops (prairie, alpine), sized by map area and clamped; subtropical coasts get flora only. Tropical islands get low basalt outcrops, island flora (coconut palm, banyan, plumeria, hibiscus, ti, naupaka) and beach dressing (surfboard racks, tiki torches, canoes, fruit and shave-ice stands).

- **Formations.** A lobed blob of solid `rock` cells ringed by drivable `talus`, terraced by distance from the cliff edge. `traversalAt` reports `rock` as impassable; talus and dry `wash` ground stay open. They keep a setback of open ground from anything developed, wet, wooded, farmed or already rock, and from both spawns. A formation is kept only if the dozer can still reach every cell it could before. The renderer (`landformDraw.ts`) draws stepped cliffs in banded strata under a caprock, tinted by bedrock, as cached slices.
- **Boulders.** Clusters (one fixed boulder with loose rock around it) and loners, granite or sandstone by bedrock. Large boulders are `immovable`: a solid the dozer and traffic deflect off. Smaller rocks are ordinary remnants.
- **Washes and water.** Dry washes are surface cells, not blockers. Mesquite pockets and the occasional palm stand along washes and real shorelines; they are the only desert trees.
- **Flora.** Tables per zone (saguaro only in the Sonoran, Joshua trees only in the Mojave, sagebrush in the high deserts, sabal palm and palmetto on the coast), placed in groups after rock and boulders. `biome.accents` lets a biome admit these species.
- **Land use.** Field blocks in desert zones never plant row crops. Each becomes scrub rangeland with a windpump and stock tank, an irrigated citrus orchard with furrows, or a ground-mount solar array, weighted by zone (`aridLandUse`).

`validateTown` calls `landformIssues`: every formation must be solid on the grid, and rock may not cut off a lot, the road spawn or developed ground that the same map without its rock could reach. The terrain atlas builder (`scripts/build-terrain-atlas.mjs`) appends `rock`, `talus`, `wash` and `sand` solids, with snow variants, after the legacy frames so existing frames keep their atlas cells.

## Road graph (foundation)

`src/world/roads.ts` owns the graph. The district builder scores skeletons on cover and terrain gradient before allocating frontage. It checks envelopes, rejects wet access on surveyed land, clears forest near accepted sites and stamps developed land. Features derive from the stamped grid. The existing road boxes in `town.roads` are a compatibility view. Classic Rivertown and the fixed estate retain authored positions.

Types: `RoadNode`, `RoadSegment` (polyline + class + width + layer + elevation), `Lane`, `RoadAccess`, `TerrainField`. Queries: `roadSurfaceAt`, `terrainHeightAt`, `projectPointToRoad`, `canTransitionBetweenSurfaces`, `findRoadRoute`, `publicStreetsReachable`. A spatial hash indexes segments so vehicles do not scan the whole graph each step.

`RoadBuilder.joinAt` / `splitSegment` / `normalizeJunctions` make same-layer T-junctions and crossings share real nodes. Connecting to a segment interior splits it and remaps lanes and accesses. Different layers do not join just because X/Y overlap. Graph mutations finish before `finish()` builds lane wiring and `network.mesh`.

This branch generates and renders `rural`, `residential`, `service`, and `driveway`. `commercial`, `arterial`, `highway`, and `ramp` exist as classes; full highway / bridge / police behavior is not implemented. Elevation is a controlled surface height (not 3D physics). Terrain is a base height field; roads can occupy additional layers at the same X/Y. `makeRaisedRoadFixture` proves a ground road and a raised deck that do not connect without a ramp.

Road mesh is tessellated once into `network.mesh` and cached with static ground. Do not rebuild the whole network every frame. Mesh quads use center coordinates (`drawOrientedGround` convention). Driveway graph edges still meet the street centerline; visible driveway pavement stops at the public pavement edge and cuts a shoulder entrance. Junction pavement is a centered cap; shoulders run only on exterior sides and stop at driveway gaps.

### Neighborhood parcels

`src/world/parcels.ts` allocates lots from distance along public street polylines. Each developed lot stores `frontage` (segment, side, t interval), a world-space `boundary`, a buildable envelope after setbacks, and a driveway arrival. Intersection clearance and road/shoulder width are reserved before slots are cut. Parcel interiors may not overlap or occupy public corridors. When a surface grid is present, candidates that put water or forest-core in the buildable envelope shrink along depth or are recorded as `terrain` rejects instead of filling those cells. Primary lot covers store the parcel `boundary` polygon; developed stamping and cover speckles use that ring so rotated or tapered lots do not paint their axis-aligned box onto the neighbor or shoreline.

For D10 and larger, the capacity skeleton is an orthogonal connected block grid (`buildBlockGrid`) so public streets share real nodes. Grid size tracks district targets instead of overbuilding unused streets. Topology families (`county`, `crossroads`, `tjunction`, `curve-farm`, `loop`, `frontage`) add flavor on that grid: a loop with a chord (two routes), a curved spur, a T / dead-end, or a service stub. A seed-picked connected street cluster is developed; remaining streets stay as open space. If estimated frontage is still short, bounded `expandStreets` adds local streets and normalizes junctions before any lots are cut. After lots exist, generation does not add new public streets (that would cut parcels). Driveway splits remap remaining lot `frontage.segmentId` values. `finish({ normalize: false })` then builds lane wiring and the mesh without a second junction pass that would stale those IDs.

Failed candidates are recorded on `town.nhood.rejected` with reasons on every placement pass; their access records are dropped. If the target still cannot be met, `town.diagnostic` reports `capacity` instead of keeping invalid lots. `validateTown` checks full containment and corridor intersection independently of placement.

Buildings stay axis-aligned in world space (no structural rotation). The full footprint and decorative boxes must sit in the buildable envelope, and that envelope must sit in the parcel. Parcel interiors may not overlap actual street/shoulder corridor polygons. A continuous driveway segment then joins the frontage street at a real node and runs to an explicit arrival point. Dressing treats that corridor polygon as reserved occupancy; yard props whose centers fall in the lot boundary and outside the corridor are kept.

`validateTown` checks lane reachability from the road spawn, full parcel/building/corridor geometry, and that every access belongs to a retained lot. Legacy AABB road-box connectivity is not an escape hatch for generated districts.

Developer overlay: `?nhood=1` or press `G` to draw nodes, segment IDs, parcel rings, frontage edges, buildable envelopes, driveway corridors, and rejected candidates. While the overlay is on, the camera frames the whole town so junctions and parcels stay readable.

### Traffic and police contracts

Civilian traffic must stay on road or driveway. The V-key test car follows lane connectivity on a generated route (curve + intersection), not a hard-coded east-west path. Full civilian traffic sim is out of scope.

`src/world/routing.ts` holds the police navigation contract. Ordinary pursuit prefers roads. Police may leave the road only when the dozer is nearby, a valid off-road approach exists, and pursuit rules allow it. Routes report their `RouteMode` (`road`, `offroad-pursuit`, `blocked`, `inaccessible`); no off-road travel cost is modelled yet. Routing distinguishes a blocked road from an inaccessible destination. The Code Enforcement cruisers in `src/vehicle/traffic.ts` use `policeMayLeaveRoad` for their ram decision and are dispatched by campaign events, not a timer; see [traffic.md](traffic.md).

### Regional data and the startup bundle

The title in `src/game/title.ts` opens the road atlas through `src/game/mapMenu.ts`. The atlas reads regional data and lightweight county cards. The `atlas-plan-cards` Vite plugin evaluates `src/world/planCards.ts` from the same primary and optional plans the game uses, then sends the browser only the display fields. The destination suite checks those fields against the playable levels.

Regional content reaches town generation through `RegionalPlacement` (`src/world/regionalPlacement.ts`). It supplies boosts, signatures, an optional landmark override, the county's brand list and a `finish` callback that runs once on the finished layout. The data and the code behind them (`regionalCatalog.ts`, `regionalBrands.ts`, `landmarkPack.ts` and the packages in `src/world/landmarkData/`) sit in a lazy chunk shared by the overworld and the Home Yard. `landmarkPack.ts` registers its archetypes with `registerArchetypes`, so `archetypeById` finds them while `ARCHETYPES` stays the eager roster. County towns are only built after the overworld has loaded. Nothing in the startup graph may import those modules.

Brand stamping is post-creation visual state: it replaces `building.facadeDetails`, sets `fasciaColor` and bumps `visualRevision`; rendering stays read-only. Weather stakes (`src/game/weatherRisk.ts`) enter the fixed step as a grip input to `stepDozer` and as scaling of that step's heat and track gain, so they are recorded-replay safe.

## IGNITION

### Blast and fire rendering

`src/render/ignition.ts` builds projected sources from the live hazard state. `fireMesh.ts` draws the rising flames and rolling smoke in one WebGL instance pass. Each fuel pool has a stable layout of smaller flames with separate heights, phases and start delays. Carried fire uses the moving body's ID to keep its appearance steady as the position changes. The shape follows simulation time, so a pause freezes it and slow motion slows it. There is a Graphics fallback for other renderers. The visible source limit is 112 in full detail and 36 in reduced detail. Separate budgets cap the moving chips and embers. Ground stains sit under solids, and in close gameplay the existing dozer painter can sit between the fire and sparks.

`src/render/blast.ts` builds the explosion separately from a standing fire. It projects debris trails, lifting pockets of gas and low sheets of dust from the source age and vent direction. Grain dust burns out faster than liquid fuel. Engine failures vent upwards and omit the ground sheet. Gameplay and the closing sequences use the same trajectories, including the non-WebGL fallback. The four newest blasts can use up to 32 patches each. Older and reduced-detail blasts use at most nine. `src/render/blast.test.ts` checks these limits and the differences in shape and timing.

`src/render/structureFire.ts` projects heat onto the actual openings of a burning wall. Flames clear the sill and then turn up. Eaves shed rolls of smoke with independent ages. The barn shares its window layout, roof pitch, and cupola positions with `src/render/farms/barn.ts`. The upper vents take heat from the nearest burning bays. The edge flames move with the roof hinges and the exposed galleries burn down to the floor as panels fall. Both renderers use the same source positions.

### Heat and materials

`src/sim/fuse.ts` owns the burn state. The regular hazard step handles pressure, direct damage and timber spread. `src/sim/ignition.ts` also samples hot contacts, drifts liquid fuel downhill, follows moving wreckage, and records scorch marks. Dry suspended crop dust can flash once near a pool. Whole grain at rest retains its volume. Damp forage gives off steam and hot resin stiffens. Timber can carry a fire to a new contact. Metal and concrete need prolonged contact before they start to buckle or spall. Dousing removes affected heat and produces steam. The renderer reads these effects without paying damage or advancing the random stream.

An intact hayloft above adjacent burning walls increases spread and damage in dry weather. A lost bearing stops that contribution. The regular structural solver releases the roof and loft sections. The original fire lifetime limits new heat. Each failed wall can leave a short record of its last emission for up to 3.2 seconds. The heat sampler checks for nearby released hay and joists during the first 1.45 seconds, then follows their debris IDs. Dousing clears the records in range. The outro takes an independent copy of the same data.

### Closing sequences

`Encore` schedules the action, sound and camera. `EncoreWorld` simulates the local cast on a private copy. Loose banks copy their active cells, rollers and streams. Multiple active holes in one silo rebind to one cloned stock. Gameplay and encore use the same rupture and panel spawning code. Reduced motion skips the destructive copy. `survivalDraw.ts` handles the individual gags and lead-ins, and the shared fire renderer handles the thermal effects.

### Local capture

Run `node scripts/capture-ignition.mjs` to save selected frames of the Swift Current farm in `artifacts/ignition/keyframes`. Use `node scripts/capture-ignition.mjs --film` for a 30 fps film with game audio in `artifacts/ignition/sunset`. This mode needs FFmpeg. The harness arranges the six-bin elevator, barn, farmhouse and crops in a temporary sandbox town, triggers fuel and wood fires, and drives via the normal controls. The game determines when the bins rupture and where the grain goes. It uses 60 Hz simulation with three half-speed passages. The capture fails if the initial fire is missing or the six bins have not fallen by the last frame. No saved town or map layout changes.

Run `node scripts/capture-ignition.mjs --barn` for matched stages of the barn fire in `artifacts/ignition/barn-keys`. Add `--film` for the real-time take with audio in `artifacts/ignition/hayloft/hayloft.mp4`. One 15-second ground fire begins at the front corner after 36 ticks. The capture checks for spread, roof loss, complete collapse, and WebGL errors.

### DELUGE

A water tower spills its load where the tilted shell lands. The footprint at impact can immediately quench a fire. Beyond the lip, water must travel to the fire. Uncovered pools, tubs and broken hydrants use the same system. A hydrant loses pressure over nine seconds. A winter pool cover keeps its contents sealed.

`src/sim/deluge.ts` runs at 30 Hz inside the fixed world step. Each active sample stores depth, horizontal velocity, foam and a drying trace. An outlet integrates its discharge curve over each tick. Transport moves depth and momentum together, tests both faces on a diagonal and leaves blocked water on its original side. The local bed includes relief, debris piles and loose goods. Standing ground-floor walls block the flow, with openings for doors and loading bays. Mobile vehicles leave space underneath. Tracks displace water in either direction, and a lowered blade pushes a wider front. Light fragments drift with that current.

A ground fire goes out when a sample over 0.032 units deep reaches its seat or an exposed wall face. A passing wash can also cut a burning fuel trail. Airborne smoke keeps rising after the last flames die. Scorched pallets and soot on loading doors persist. The gameplay solver has a limit of 16 simultaneous outlets and 4,800 active or drying samples. Once dry it releases the field. The outro takes a private copy of the water, outlets and simulation clock.

`src/render/deluge.ts` and `src/render/waterSurface.ts` render a shallow sheet under vehicles, a separate spray layer, and depth-sorted droplets. Foam follows incoming water and moving tracks. Fire and police lights reflect in the wet surface. The Graphics fallback uses the same samples and source timing.

Run `node scripts/capture-ignition.mjs --deluge` for the Swift Current freight yard. The capture stages the buildings, stock, ground fires and driver inputs. It checks the remaining supports, the advancing front, fire counts and WebGL errors. Add `--film` for a 30 fps recording with game audio in `artifacts/ignition/Deluge/Deluge.mp4`. The camera plays the impact at half speed by showing each 60 Hz tick.

### CASCADE

A county, a sandbox run and an outro use the same interactions. The fixed-step world loads with the county response module. No map flag enables the effects. A level needs a functional source and something within reach of the event. A static water texture does not discharge a reservoir.

**Washout and saturation.** After each 30 Hz flux update, `LooseField.wash` samples the actual water depth and horizontal velocity over each bank. It lifts a bounded fraction of each constituent separately. Up to 2,048 parcels can be in flight. A full queue leaves the rest on the bed. Each parcel stores height on the original half-metre grain grid, so the total spilled volume is 0.25 times the sum of cell heights and parcel heights. Include undischarged stock and unfinished jets separately when auditing a whole silo. A flood transfers contract provenance without advancing the blade objective.

Light chips and husks ride the current, tubers roll and fine meal clumps. Stone and fused stock resist scour. The moving water loses momentum to the load, follows the changing bed and deposits stock at obstacles or as the flow subsides. Wet surfaces darken, take deeper tracks, suppress dust and resist the dozer in either direction. Exposed banks dry gradually. The water grid retains a damp barrier for 10 seconds after the last substantial flow.

**Propagation and firebrands.** `src/sim/spread.ts` samples contact four times a second, independently of visual quality. A hot remnant needs one second of contact with wood. Two connected burning sections can heat exposed timber across a clear gap up to 1.5 m for three seconds. A burning section at least three seconds old with two burning neighbours can cast an ember up to 6 m within 25 degrees of the prevailing wind onto an exposed fuel source. The landing is rechecked. Breaking contact resets heating. Direct fuel pools, explosions and connected timber retain their own ignition rules.

A grass fire advances through adjacent dry metre samples, leaving a spent strip. A field's rotated mask, growth stage and existing blade cuts determine fuel. Bare ground, pavement and water interrupt this path. Harvested fields and autumn litter can burn, and summer heat and dust speed ignition. Rain doubles exposure times and stops new grass fires. Snow cover, flurries and downpours stop new firebrands and ground fronts. Each transfer inherits a deadline, so a chain cannot renew itself forever. The lowered blade cuts firebreaks on a forward pass. Firebrands can land on exposed bales, wood stores or dry vegetation.

**Reproduction.** Run `node scripts/capture-cascade.mjs` for keyframes or add `--film` for the silent 24 fps capture, including slow motion at impact. The staged Swift Current farm breaches three bins, lights one barn wall and drives the dozer through the supports. It checks the spreading wall fire, bale ignition, flood arrival, quenching, inventory by crop, final deposition and WebGL state. Output goes to `artifacts/cascade/`.

## Wreckage lifecycle and performance

Broken furnishings transfer into the same debris stream as outdoor objects. Their old fixture visuals are not retained beside the emitted debris. Each world step removes their inactive fixture records.

Debris continuously more than 28 world units from the dozer retires after eight unattended seconds and interaction grace, even below the normal caps. Chunks lying on road pavement wait `DEBRIS.roadLinger` times as long, so a rampage leaves visible evidence on the streets. This deadline also retires numerical contact jitter that would otherwise keep a remote pile awake indefinitely. Nearby road vehicles protect their surroundings. Retirement preserves material mass and test-yard ownership in the editable pile. Normal budget and emergency cleanup still apply independently.

Fully demolished buildings retain their identity and one-time reward status. After eight seconds more than 28 units from their footprint, their cells, structural grid, floors, roofs, fixtures and decoration arrays are released. A persistent site and editable pile represent the aftermath. Returning does not respawn the building; restoration constructs a fresh instance.

Building geometry and floor-coverage caches use `visualRevision`. Code that changes visual or structural state must advance that revision; direct state mutation is not an authoring API. The renderer reuses submitted graphics by identity and visual state, preserves painter order and detaches offscreen graphics. See [Moving through a town](#moving-through-a-town) for ownership limits. Interior floor and wall caches are released when a building retires. The body hash rebuilds only when a pose or membership changes. A sleeping fragment keeps its support height until the pile tile under it or the set of remnants changes; fragments churning nearby do not disturb it.

Ground marks are drawn in 24-mark buckets by age (`src/render/markLayer.ts`), so a new chip repaints one bucket. Pile hints are one Graphics per 8-cell pile tile; a tile repaints only when its revision moved and it is on screen, and at most eight repaint per frame, which spreads a tower pulse over a few frames.

A frame runs at most `SIM_MAX_STEPS` fixed steps, and after the first step starts no further one once `SIM_STEP_BUDGET_MS` has gone to simulation; time still owed is dropped and shows as `drop` in the overlay.

Enable the performance overlay with `?perf=1` or DEBUG. It reports simulation CPU time, drawing preparation time, live runtime-record counts, retired buildings, retained drawing objects and geometry rebuilds. Browser heap usage is shown only when available; it is a sampled JavaScript heap estimate, not GPU memory. Compare object counts after repeated demolition/restoration and heap trends across garbage-collection cycles, rather than treating a single heap reading as a leak.

## Environmental finishes

The town generator keeps its existing lot templates, prop slots and random stream. The lot cover carries the parcel heading and family-yard flag into the cached ground pass. The patch seed chooses a patio, worn parking strips, border planting or path. Sample the corners in world coordinates before painting on a clipped parcel. Snow hides parcel paint, and xeriscapes use stone in place of turf. These flat marks remain on the ground like paving after demolition.

Road finish follows short mesh ribbons before lane markings. Clipped shoulder pieces retain the original ribbon dimensions, so check the polygon before placing joints. Junction polygons and bridge decks skip the pass. The full ground layer rebuilds only when its existing cache key changes.

Use catalog render boxes for small fittings that should move and break with a prop. Crown boxes follow the tree tilt and winter branch substitution. Roof courses use intact, unsagged planes at detail zoom. Deck drains use the existing clipped strip painter. Neither adds independent bodies or salvage.

After a production build, run `node scripts/capture-environment.mjs` for 1080p spawn views at 1x and 1.8x. Use `CAPTURE_OUT=artifacts/before` and `CAPTURE_OUT=artifacts/after` to retain both sets. The forest and pond detail views move the dozer to a deterministic feature point. The optional filename filter (for example `FL4`) selects a subset. Compare the same filenames under `artifacts/environment/` across builds and check the reported climate, season and weather. Traffic and airborne effects can move between captures.
