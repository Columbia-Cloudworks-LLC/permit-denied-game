# Geography before development

## Phase 0 · audit of 0c86335

Permit Denied dispatches a bulldozer to demolition jobs. The designer has an inspector UI. There is no simulation for walking an inspector, assigning inspection points, or entering a building as a pedestrian. The closest playable contracts are the dozer spawn, street and driveway access, objectives, exhibits, return routes and timed challenges. Preserve destructible obstructions and intentional weather, rock, rubble, response and bridge failures.

### Execution and ownership

1. Game.rebuildTown resolves level, campaign, county placement or a Sandbox study, then calls createTown. The constructor also makes an initial town before asynchronous dispatch. createTownLayout resets IDs and debris. Yard, classic and tower fixtures take early branches. Districts use generateDistrictLayout, then generateCampaignLayout or generateRuralLayout. The fixed estate instantiates its site before painting ground.
2. In rural.ts, composition retries can XOR the entire attempt seed and withCampaignSeed restores the public seed. Each attempt resolves biome and climate. It samples a one-unit SurfaceGrid before streets. Plans paint land polygons, shore, woods and rock instead. On ordinary land terrain.ts painted noise classes, erased a rectangular spawn band from potential ponds and rivers, wobbled a line near a margin independently of elevation, then smoothed, punched a corridor and enforced quotas.
3. pickSkeleton scores up to 25 translated networks on **centerline** material. Growth can fall back to an unscored expansion. The road graph, lanes, layers, spatial index and mesh belong to roads.ts. City streets can cross authored water. Austin adds explicit breakable spans, with a release, lane cut and later water stamp in sim/roadBridge.ts. Other positive decks have independent support and transitions.
4. allocateFrontage cuts street intervals, boundary and setback envelopes. Urban roles, pins and composition precede the ordinary fill. Landmarks can enlarge lots and evict candidates. placeBuildingInLot fits archetypes to setbacks and checks spacing. attachDriveway splits the frontage and updates access. Additional passes are bounded. Edge roads and final building adjustments come late.
5. Dressing runs, then a distinct 2.4-unit TerrainField was filled by applyTerrain for two topologies. Streets and buildings could clear water. Development stamps, more smoothing, biome quotas, spawn choice, crops, rock and terrain features follow. Neighborhoods and parked vehicles arrive in createTown. Some authored plans, studies and rugged counties fit Relief only after development. Session setup adds contracts, traffic, authority and the player.
6. Rendering uses Pixi and world-space x/y, positive absolute z up. At unit zoom the projection is (22(x − y), 11(x + y) − 14z). Building floors and cell heights remain local to a pad. No Relief meant a flat drawing even where terrainHeightAt returned nonzero values to props, vehicles or debris. The relief path already has triangle interpolation, ray picking, camera, normals, grade-aware motion, lazy tiles, projection of ground marks and explicit deck support.
7. terrainTraversalAt prioritizes grid cells over approximate feature polygons. dozerOnTerrain tests three pins but resolveTraversal tries the center and axis slides. Rock, core forest and liquid water block. Ice opens to the player. Bodies, props, structures, piles and broken bridges add separate constraints. Public lane routing, traffic replanning and the rock accessibility flood are distinct from a swept player path. validateTown is a diagnostic, not a dispatch admission gate.

### Evidence and risk

The matched survey rebuilt 40 d10 county towns, seeds 1–40, and independently reconstructed their pre-stamp grids. Of 400 retained lots, 36 contained at least one water-cell center before cleanup and 35 after. Building rectangles had positive-area cell intersections in 23 cases before and 10 after. Seed 1 alone retained a wet lot after clearing its building. This is a conservative lot count, since cell centers miss slivers.

- lotWaterShare sampled at envelope-relative offsets, missing fractional edges and narrow strips. lotEnvelopeRejected accepted up to 45% water. Planned city fill has an additional 8% lot filter. expandLotToFit and access need the new shape checked before committing graph changes.
- A center test with 0.35 clearance can miss up to 0.15 unit of a building edge. enforceOpenCorridors removed parts of water under pavement or buildings. stampDeveloped explicitly skips water. Covers can still paint over it. validateFeatureLayout returned before checking wet lot cells. The raster used warped, interpolated shoreline distance to decide liquid pixels while collision used floor(x), floor(y). These are reproducible ways to get concealed blockers. No specific inspection incident or seed was supplied.
- The unrelated coarse height, optional late fits, synthetic channel, corridor cutting and permissive placement explain why attractive relief alone cannot enforce consistency. Visual feature outlines are lossy blob summaries. Never use them as collision masks.
- Time risks include repeated generation on composition retries, per-cell scans of lots, buildings and roads, smoothing passes, initial texture baking, mesh uploads and resident tiles. Reuse the existing indexed road queries, triangle mesh, cached materials and local bridge invalidation. Measure generation separately from first draw, steady simulation and GPU readback.

## Target order and migration

| Stage | Contract |
| --- | --- |
| 1 | Resolve the site, bounds, regional climate, immutable generation version and root seed. |
| 2 | Sample natural elevations including ridges, valley floors and depressions. |
| 3 | Resolve connected water, levels, bed depth, drainage and banks. |
| 4 | Classify land. Expose slope, wet areas, clearance and reservations before siting. |
| 5 | Route the major graph on distance, grade, excavation, crossings and connectivity. |
| 6 | Reserve crossings, approach grades, culverts, deck clearances and support transitions. |
| 7 | Allocate district roles and neighborhoods from reachable land. |
| 8 | Connect local streets, junctions and gateways. |
| 9 | Cut blocks and parcels against the whole reserved geography. |
| 10 | Fit envelopes, weld adjoining pads and recheck locally modified samples. |
| 11 | Connect drives, walks, services and drains. |
| 12 | Dress remaining clear ground using isolated streams. |
| 13 | Prove spawns, objectives, access and egress with final collision shapes. |
| 14 | Publish the validated town, seed, diagnostics and runtime indexes. |

This is a migration contract. Phase 1 replaces the base of the existing generator. The old builder still combines streets at different scales and attaches drives while placing buildings. Phase 2 owns final collision consistency and admission. Phase 3 moves routing and structural crossings ahead of local development. Phase 4 separates block formation, subdivision, grading and service reservations. Phase 5 tunes regional settlement patterns. Phase 6 can resample licensed offline elevation and hydrography into the same local units, with source metadata and coordinate transforms kept outside simulation. No network is required.

### Persistence

Links carry seed and configuration. Progress stores clears, destination IDs and career state, not terrain buffers. Keep these records and the existing playthrough format. Geometry changes across generator versions can move structures and cause old input replays to drift. Preserve same-build replay and identify the generator in diagnostics. A persistent town will need versioned regeneration, imported-source identity and a migration policy for deltas before loading edits on a new base.

## Phase 1 · generator v3

### One survey, two sampling domains

1. Resolve the climate, biome, seed and survey extent once per configuration. A bounded placement retry may change its local random stream. It keeps the original geography seed, climate and parcel demand. An explicit biome also reaches standalone districts. The rectangular street skeleton still precedes subdivision. On a shortage, ordinary procedural districts try up to six layouts, varying street offsets and opening a row in the reserved survey margins. Campaign composition keeps its own bounded search. A missing objective or HQ invalidates a procedural campaign candidate. Exhaustion reports a generation error before play.
2. `world/geography.ts` samples one bare-earth vertex lattice. Its own mixed seed selects valley orientation, meanders, confluence, channel width, a possible lake depression and hill phases. Channels can occupy either margin or an interior valley with an oblique reach. Lakes can change sides and have irregular shores. These new shapes deliberately change some seeds from v2. Local amplitude uses climate and regional elevation. Aridity and biome water likelihood influence basin and channel occurrence. The optional sampler passed to `survey` is a local, synchronous elevation adapter. It accepts finite heights within the existing Relief limits.
3. Flood cells whose preconstruction bed lies below local datum zero. The cell mean integrates both NW–SE triangles. The two shared vertices each receive twice the weight of the other vertices. Store occupancy directly in `SurfaceGrid.surface`. Temporary flood buffers are released. Clamp exposed terrain and pin the four corners of every water cell before grading. Each connected body is level.
4. A component flood finds the lowest boundary cell, or the deepest interior bed of an enclosed lake. A second breadth-first traversal assigns a parent to each wet cell. Discovery order breaks ties and guarantees termination even on flats. A multi-source bank flood produces the cardinal distance field on both sides. These linear passes run during generation. No river search runs in the simulation tick.
5. Apply cover with independent randomness. Road scoring includes terrain gradient. Forest clearance, smoothing, crop and development passes preserve surveyed water. Check every cell overlapped by the rectangular lot and access bounds, including fractional slivers. Preview both driveway snaps and check the shoulder footprint and neighboring lots before changing the road graph or remapping frontage. The late forest ring and sidewalk vegetation also check solid footprints. These conservative tests can discard valid diagonal placements. The road graph remains the source for crossing support. Ground-level road ribbons can cross water, with terrain contact at the water surface. This compatibility behavior does not simulate an elevated deck or culvert.
6. `gradeSurvey` fits ribbons, driveways and pads against the original heights, welds adjoining pads and propagates bounded cuts. For a road with maximum grade G, each adjacent cardinal step is capped at G/√2 minus a numerical margin. This bounds the slope on both triangles, including diagonal roads. The tighter limit wins on overlaps. Highway and arterial limits are 8%, ramps 18%, and other roads including drives 14%. Elsewhere the cardinal cap is 0.52 and the NW–SE diagonal cap is 0.8. Road validation samples final ground spans at intervals of at most a quarter unit as well as checking endpoints. Surveyed town reports include grade and clearance issues. These limits constrain the mesh, without proving a particular vehicle can climb or turn. Recompute tile bounds, sample road points and nodes, and seat props and vehicles. Refit changed exhibition pads from the same bare earth before play. Grade changes leave the original bed, drainage and wet cells intact. Evaluating slope and land restrictions uses the resulting mesh.
7. The exact same object is available through `town.surface.geography.relief`, `town.terrain` and `town.network.grade`. Rendering, picking, wheel contact and landform collision use this field. The landscape texture takes liquid membership from the owning material cell at every texel. Bed depth influences color. Ice alters movement and finish while retaining occupancy. Surveyed water remains present beneath street paint.

A separate `Float32Array` inside Relief retains the original bed for depth, refits and diagnostics. It cannot be used as a second contact surface. Each cell stores a signed 32-bit downstream index and unsigned 16-bit bank distance. Terrain and material coordinates share the same origin. Cells are one world unit square, with inclusive minima and exclusive maxima. The terminal row and column of vertices are legal mesh and road endpoints.

### Query and debugging

Import `geographyAt` from `src/world/geographyQuery.ts`. Pass a surface, world x, world y, and optionally the frozen state and intended lot identity. The default use is residential. Out-of-survey, non-finite and compatibility-plan requests return `undefined`. `heightAt` still clamps for physics at the boundary.

| Result | Interpretation |
| --- | --- |
| elevation, slope | World z on the projected triangles and magnitude of the centered contact gradient, expressed as rise over run |
| surface, water, waterLevel, depth | Current material, persistent water membership, level and positive mean bed depth in world units |
| shorelineDistance, downstream | Cardinal steps to opposite material minus half a cell, or infinity if no interface exists. Next wet cell center if one exists |
| wetland, floodplain | Near-bank screening bands based on final elevation and distance. No weather or inundation simulation |
| infrastructure, traversal, traversable | Current pavement reservation and terrain support at the point, including crossing and freeze rules |
| use, status, suitable, restriction | Advisory cell screen for the requested use. Reserved cells carry a road or development. Restricted cells fail a material, traversal, water, bank or slope check. Provisional cells are candidates for later footprint evaluation. The first exclusion is reported. |

The screen treats non-finite `lotCostAt` as an exclusion. For instance, a field admits a farm and excludes a residence. Talus permits physical movement and excludes construction. A supported water crossing remains water, as does ice. A passable road, crossing or frozen cell cannot become a buildable site through traversal alone. Unknown terrain outside the half-open survey has no returned rights.

Run `npm run dev` and [inspect seed 19](http://localhost:5173/?mode=sandbox&district=d10&topology=county&seed=19&season=summer&weather=clear&debug=1&geo=drainage). With `debug=1`, `geo` opens a collapsible plan view. Choose elevation, slope, water, drainage, constraints, collision, access or rejected. Pink marks spawn. Hover for coordinates, grade, depth and land status. Use R to retry or N for the next Sandbox layout. County links retain their campaign rules. The panel follows the HUD height. **Save survey details** exports the active seed, input options, generator version, layer, spawn, placement diagnostics and recorded rejections. A fixed site identifies itself in the panel.

Constraints show advisory buildability. Rejected outlines cover the placement failures the current builder records. Collision colors represent cell-center terrain classification. Access is a four-neighbor flood from spawn. The panel samples the town on demand and refreshes when it is replaced. It does not model dynamic obstacles, or guarantee vehicle clearance. This module loads only when explicitly requested.

### Boundaries of the migration

- Authoritative coverage includes procedural districts and their ordinary campaign and regional variants. Authored plans keep their own materials, relief fits, designed shorelines, bridge collapses and landmark exceptions. Classic and the estate keep their placed sites and skip random hydrology. Regional estate approaches shape terrain and shorelines around the public streets and private drive in `estateTerrain.ts`. Hawaiʻi uses the Honolulu plan. Home Yard, tower fixtures, named studies and test maps retain their dedicated paths.
- Hydrology models static water at one datum with bed-driven occupancy. A valley can fork, a lake can close, or an arid region can have no open water. There is no rainfall accumulation, variable river surface, perched lake, seasonal flooding, erosion or coupled groundwater model. The cell boundary is visible at close range. A centerline can cross a body on a shallow road with no structural supports yet.
- The renderer omits both sidewalk layers when a slab overlaps water. Ground-level crossings mark the supported edge. Bank color follows the natural bed without changing collision. A short dry part of a conservative slab can disappear. At close zoom the water boundary still follows cells.
- Exhibit refits stay inside the buildable rectangle and retain landmark identity. If the replacement cannot fit, the existing host carries the exhibit.
- Larger surveys and extra candidate streets change composition, camera-relative landmarks and the initial memory cost. Timings and coverage below are sampled results. Do not infer universal district capacity, an intact save replay across versions or completion of every job.
- The current footprint guard targets wet overlaps. It does not reserve a whole route through a building, clear every prop, or prove every event spawn and exit. Authored plans still use their legacy tolerances. The debug flood can miss narrow paths and cannot guarantee a drivable route.

## Proposed Phase 2 work

1. Introduce a single footprint query using broad-phase cell ranges followed by positive-area polygon tests. Include setbacks, structure attachments, drive and approach widths, wet cells, vertical clearance, rock, forest and static solids. Test thin strips, rotated lots, tangent boundaries and grade transitions. Validate the snapped driveway endpoint before committing a street split.
2. Define the contract of each playable job in terms of spawn pose, objectives, permitted demolition, public access, interaction area and return path. Keep weather and intended destructible gates explicit. Require authored scenarios and campaign variants to supply the same objective data.
3. Build a spatial index after final dressing. Test a swept dozer footprint and turning envelope against the same narrow-phase collisions and grade transitions as the simulation. Check both directions. Emit the first blocking shape and a reproducible failing pose. Extend the overlay with collision shapes and verified routes.
4. Try bounded local repairs in order of cost. Shift a nonessential prop, choose another approach, relocate the objective, then retry a placement on the same survey. Regrade affected pads, invalidate changed tiles and repeat the verification after each repair. Reject or withhold the job with a visible diagnostic if the budget is exhausted.
5. Add a seed and climate matrix for full dispatch and exit, including frozen water, crossings, damaged bridges, depth-separated decks, and exhibition refits. Capture timing separately for survey, grading, placement, retries, collision and first paint. If startup cost warrants it, expose progress between stages and evaluate transferring the immutable arrays from a worker. Preserve deterministic ordering and test worker and synchronous results against identical inputs.

## Evidence from the running game

### Historical comparison through the reviewed v2 build

Baseline is `0c86335` (1.0.79). The survey uses Node 24.17 on Linux under WSL, an i7-8700K, three warm-ups, then one d10 county per seed 1–40. Times include construction of the town but exclude reconstruction of the raw grid and measurement. Counts below compare pre-stamp water to the final retained geometry, then repeat against the finished map.

| Measure | Baseline | v2 |
| --- | ---: | ---: |
| Retained lots | 400 | 400 |
| Lots with a water-cell center, raw / final | 36 / 35 | 0 / 0 |
| Buildings intersecting wet cell area, raw / final | 23 / 10 | 0 / 0 |
| Water cells, raw / final | 18,147 / 15,351 | 25,137 / 25,137 |
| Median construction time | 116.1 ms | 160.6 ms |
| Direct typed-array buffers per d10 town | 26,208 B | 243,741 B |
| Initial production JS | 1,877,103 B | 1,879,165 B |

The v2 survey also asserts per-cell wet identity before and after development. The larger boundary margin and the original and graded one-unit fields raise buffer cost. This is a count of distinct surface, geography and elevation buffers. It excludes object overhead, renderer textures and temporary allocations. The reviewed v2 build had 835 bytes left on startup.

The four production views use Chromium 153 with SwiftShader at 1600 × 900, clear summer weather, late-afternoon light and normal traffic. Each camera uses the same world x, y and zoom on both builds. The Sandbox links resolve to d30 in the game. Chicago is the authored control. Its PNG files match byte for byte. Browser medians use five resets after one warm-up, six warm-up draws and 24 measured draws. There are four simulation ticks per draw. One WebGL pixel read forces synchronization. Heap and backing storage are separate CDP observations after garbage collection. All pairs read baseline → v2.

| Site and camera | Reset ms | Tick ms | Draw and readback ms | Heap MiB | Backing MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| County 19 · (46,28) ×0.85 | 124.9 → 191.4 | 0.88 → 0.65 | 185.2 → 239.8 | 45.0 → 56.8 | 14.2 → 19.6 |
| County 600 · (23,21) ×1.12 | 131.8 → 171.9 | 0.77 → 0.62 | 156.7 → 114.1 | 36.8 → 40.2 | 12.3 → 15.4 |
| US-MN 1 · (41,27) ×0.86 | 204.8 → 180.0 | 0.74 → 0.70 | 184.0 → 238.9 | 48.0 → 61.1 | 14.2 → 20.2 |
| US-IL 6 · (49,33) ×1.25 | 2,142.2 → 2,118.7 | 2.31 → 2.62 | 453.6 → 644.6 | 135.6 → 135.6 | 28.9 → 28.9 |

Software rasterization, initial cache work, the amount visible and other machine activity all affect these samples. The testing host was especially busy on an intermediate run. The identical Chicago control rose from 2.14 s to 7.15 s per reset then. The table uses a separate final capture. It should not be interpreted as hardware frame rate. A supplementary interleaved comparison of the original and v2 implementations on the same host measured 115.7 → 152.8 ms for d10 generation. Profile the larger grid and first texture upload before expanding the survey further.

The invariant suite builds 128 random seeds from a reproducible stream, then regenerates with field painting disabled. It checks all cells for finite samples, wet occupancy, positive depth, level pins, bank consistency, adjacent receivers, termination and outlet selection. A synthetic elevation fixture checks a closed lake and a through valley. A boundary fixture exercises ice traversal. Four complete districts also exercise pad and road samples, mesh triangles, picking and material depth. The running crossing test drives from x=79 through a wet, road-supported sample near x=92 at z=0 to dry land beyond x=109. A visual review found stray roadside furniture in wet cells, including a guardrail by this crossing. Seeds 42 and 600 now cover that regression.

### Complete district sweep

The full d10 district sweep uses the same 128 pseudorandom seeds across all six topology families. The v3 run retained 1,280 lots and 75,338 wet cells. All 128 spawns had terrain support. There were zero mask changes, wet lot boxes, building rectangles or driveway control points, and zero town validation issues.

### Regional review rerun

The sweep starts with 63 regions at county indices 1–6 and selects the default destination at each index. Removing 15 authored plans, including all six Hawaiian sites, leaves 363 procedural cases in 62 regions. Each receives its own destination seed, campaign, regional profile, biome and climate in clear summer weather. The matched rows use the same region, county and seed. The required count includes the command building.

| Regional test | Reviewed v2 | Revised v3 |
| --- | ---: | ---: |
| Buildings | 9,103 | 9,105 of 9,105 |
| Towns with grade warnings | 242 | 0 |
| Grade warnings | 1,025 | 0 |
| Wet prop footprints | 18 | 0 |
| Wet cells | 270,720 | 270,784 |
| Wet lots or buildings | 0 | 0 |

Every revised town retained one objective and one HQ, shared a single relief field and had zero reported placement, road or town issues. All five probes on each building pad matched its floor. No sampled driveway control or unsupported vehicle center was wet. Every final wet cell matched the original bed for **its own version** and had level contact at zero. The generator change can alter the initial survey between versions.

Northwest Territories 1, seed 2974009361, yielded 13 buildings in summer and frozen winter. Two production passes reproduced all nine scene PNGs byte for byte. At Alabama 4 the dozer stopped at y=86.44 on the supported side of the new edge marking. Seed 42 crossed a supported road at z=0 and reached dry land at x=109.54. The specialty tests exercise the cow, grain, fair, mall and office jobs with town validation before and after refitting. These checks cover the selected configurations and point samples. Full destination and season coverage, final collision sweeps and job admission remain outside this phase.

### Exhibit elevation and visual checks

An attached figure uses the refitted building elevation plus one floor. Once loose, its simulation height is the clearance above the graded contact mesh at its current position. Rendering adds that height once to the local ground sample for both projection and depth ordering. Shadows stay at the contact surface. The grain surface samples the local grade at every vertex. The stream starts at the bin opening and ends at the rising bank. A walkway connects its two wall elevations with a continuous slope. The feet use the ground beneath each support. As the link falls, the deck panels share the same height at each joint and approach the local surface.

The [rendering tests](../src/render/exhibit.test.ts) exercise the exhibit callbacks, the grain surface and the moving stream at both detail levels. The [capture script](../scripts/perf/geography-exhibits.mjs) drives the five specialty jobs on the local production build. It uses an upgraded dozer at Marshall and a disposable profile with the Illinois capital unlocked for Springfield. It records 13 views and the associated simulation ticks, camera settings and heights. Use separate output directories for comparisons.

| Contract | Matched observation against `bdf8b8e` |
| --- | --- |
| Marshall and Watseka | The cow and wheel mount 2.318 and 1.344 units higher. The unzoomed vertical corrections are 32.45 and 18.82 pixels. Both are shown attached, in flight and after landing. |
| Clay City | The earlier elevation comparison counted 90 of 96 heaps settled at tick 540. AFTERMATH replaces these individual heaps with a continuous bank. The capture now reports active outlets and occupied samples. |
| Belleville | The first walkway runs between pads at 0.593 and 2.708. Its deck joins the walls at 3.093 and 5.208. The sequence includes the high mount, partial drop and removal. |
| Springfield | The original and revised flat office images match byte for byte. |

The recorded positions, flight heights, collapse progress and heap counts matched in the original elevation comparison. The twelve views on raised sites changed. The gameplay [clip](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/blob/61f1d8affc88ab578c4bf448b8bd3fe906484b9b/marketing/social/geography/exhibits-gameplay.mp4) shows both figures detaching. The new render checks complement the placement and gameplay tests. They make no claim about universal route clearance.

### Revised performance measurements

The revised 40-seed sample retained all 400 parcels, preserved all 25,191 water cells and had zero overlaps using both measures above. Each town used 243,741 direct buffer bytes. In a separate paired generation run on the same host, alternating which build ran first for each seed, the median rose from 252.6 ms on main to 307.6 ms on v3 (+22%). After the exhibit fix, startup JavaScript was 1,873,900 bytes and the town chunk was 664,391 bytes. The limits remain 1,880,000 and 665,600 bytes respectively.

The v3 production rerun used the same four cameras, sample counts and software renderer. The authored Chicago PNG still matched main byte for byte. Host load differed considerably from the historical run above, including on main. Treat these as observed times and use a paired run for cost attribution. No target hardware frame rate was measured.

| Site | Reset ms | Tick ms | Draw and readback ms | Heap MiB | Backing MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| County 19 | 429.2 | 1.23 | 461.8 | 57.3 | 19.9 |
| County 600 | 342.8 | 1.04 | 231.4 | 40.4 | 15.4 |
| US-MN 1 | 357.6 | 0.94 | 390.9 | 64.6 | 20.6 |
| US-IL 6 | 2,665.6 | 3.72 | 803.7 | 135.7 | 28.9 |

### Reproduce

Run the capture scripts from this branch after installing dependencies. Use `OUT` to keep different runs separate. To repeat the baseline, build the base revision in a separate checkout and run the first two capture scripts from that working directory using the paths to the scripts and launch helper on this branch. The scripts instrument only the local Playwright response. The shipping entry never exposes the benchmark instance.

```sh
npm run build
OUT=artifacts/geography/after node scripts/perf/geography.mjs
OUT=artifacts/geography/after node scripts/perf/geography-survey.mjs
OUT=artifacts/geography/check node scripts/perf/geography-check.mjs
OUT=artifacts/geography/check node scripts/perf/geography-towns.mjs
OUT=artifacts/geography/check node scripts/perf/geography-counties.mjs
OUT=artifacts/geography/scenes node scripts/perf/geography-scenes.mjs
OUT=artifacts/geography/exhibits node scripts/perf/geography-exhibits.mjs
npx vitest run src/world/geography.test.ts src/world/geographyReview.test.ts src/world/exhibit.test.ts src/render/exhibit.test.ts src/render/drawPaths.test.ts
```

The first script writes PNGs and sample JSON. The second writes the 40-seed data. The panel smoke verifies all eight layers, retry and new-seed controls, HUD placement, a saved survey and the live dozer crossing. The county check writes a row per launch to `counties.json` and fails on incomplete coverage or violations. The scene script captures matched cameras, both northern seasons, an Alabama bank approach and a HUD screenshot. The complete district sweep writes `128-towns.json` and fails on invalid or incomplete placement. Full-size comparisons are review artifacts outside Git. Watch [the archived crossing gameplay](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/blob/61f1d8affc88ab578c4bf448b8bd3fe906484b9b/marketing/social/geography/crossing-gameplay.mp4).

## Phase 2 diagnostics

See [Building and driving on the survey](vehicle-access.md) for final footprints, crossing support, the dozer scan and replay instructions. The access panel now samples vehicle poses.
