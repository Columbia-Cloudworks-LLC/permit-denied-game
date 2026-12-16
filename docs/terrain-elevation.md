# The Third Dimension

See [Geography before development](geography.md) for the procedural survey and its relationship to these authored studies.

The elevation studies are playable Sandbox links. Run `npm run dev` and open [Mount Lee](http://localhost:5173/?mode=sandbox&terrain=hollywood&seed=43179&weather=clear&season=summer&daylight=late-afternoon&traffic=normal). Replace the value of `terrain` in the address to change sites. Production accepts the same query. A normal atlas dispatch continues to use the county plan and its existing rules. No account, service or terrain download is required.

| Site | Query | Field exercise |
| --- | --- | --- |
| Wisconsin control | [WI4](http://localhost:5173/?mode=sandbox&region=US-WI&county=4&traffic=normal) | Drive through an established yard. Try IL6, NY6, NV6 and TX6 for the city controls. |
| Clover Run | [farmland](http://localhost:5173/?mode=sandbox&terrain=farmland&seed=43179&weather=clear&season=summer&daylight=late-afternoon&traffic=normal) | Follow the shallow crest and turn off the road into a cornfield. Look for the low swale beyond the windbreak. |
| Granite Narrows | [valley](http://localhost:5173/?mode=sandbox&terrain=valley&seed=43179&weather=clear&season=summer&daylight=late-afternoon&traffic=normal) | Climb past the lodge. Follow the road as it bends between the two spines. |
| Summit Terrace | [urban](http://localhost:5173/?mode=sandbox&terrain=urban&seed=43179&weather=clear&season=summer&daylight=late-afternoon&traffic=normal) | Cross the flatter junction, turn onto the cross street and compare the high and low sides of a row of houses. |
| Salt Point | [bluff](http://localhost:5173/?mode=sandbox&terrain=bluff&seed=43179&weather=clear&season=summer&daylight=late-afternoon&traffic=normal) | Follow the road above the beach and approach the water across the rock shelves. |
| Mount Lee | [hollywood](http://localhost:5173/?mode=sandbox&terrain=hollywood&seed=43179&weather=clear&season=summer&daylight=late-afternoon&traffic=normal) | Climb from the lower streets past the white letters. A gravel track leaves the paved bend near (70, 53) for the antenna. Canyon House sits above the cross street. |

Use **W/S** and **A/D** or the arrow keys, **Space** for the blade, the mouse wheel for study zoom (0.42–3.2), **G** for the site overview, **P** for police, **R** for the same seed, **N** for another. Seed 43179 is the reference. Add `&debug=1` in a production build to use the existing debug interface. These shortcuts in the console place a fresh dozer. Reset between experiments.

```js
window.__pd.lookAtWorld(67.3, 87, -Math.PI / 2, 1.8) // Mount Lee, drive forward into Canyon House
window.__pd.lookAtWorld(60, 60, -3 * Math.PI / 4, 1.7) // center letters
window.__pd.lookAtWorld(72, 32, Math.PI / 2, 1.1) // Summit Terrace descent
window.__pd.terrainAtScreen(800, 450) // renderer coordinates in a 1600 × 900 canvas
```

## Invariants

- **One generator.** `terrainStudies.ts` supplies a regional plan, start point and two seeded profiles. The normal town generator still owns roads, subdivision, buildings, props, traffic and destructive simulation. `gradeTown` fits the resulting site once. Only study links and study recordings import the plan module. No new career state. Unknown names and non-Sandbox dispatches use normal generation.
- **One ground datum.** World x and y are horizontal. Positive absolute z is up. Surface water is at z = 0 in the coastal study. `town.network.grade` points to the same optional `Relief` as `town.terrain`. Legacy counties retain their older coarse field for planning. Absence of a relief means flat gameplay. Keep existing flat projection and render fast paths.
- **Local quantities stay local.** `building.elev` is the level pad datum. Cell heights, floor indices, roof details and structural failure use building coordinates. Feet, contact centers and settled pieces use absolute support elevations. Convert at the boundary once. Keep the road layer as well as z for independent infrastructure. An at-grade lane samples the fitted mesh. A separate deck retains its own segment profile and transition rules. Never take the tallest surface unconditionally.
- **One lattice.** A 144 × 144 plan uses 145 × 145 vertices. The fitted and original Float32 grids plus a byte of grading flags per vertex cost 189,225 bytes together, excluding object, artwork and GPU resources. Each cell uses the same northwest to southeast diagonal for height, drawing and picking. A centered finite difference gives the normal and a footprint pitch/roll for wheels and tracks. Material and traversability still come from the surface grid. Grade distinguishes natural, road, platform, water and trail.
- **Local invalidation.** Tiles span up to 16 × 16 cells. Neighbors read common vertices. Store bounds and revisions per tile and globally. `sculpt` protects graded samples, marks both copies of seams and includes a two-unit lighting halo. This is a numeric editing primitive. A future authoring tool must revalidate grades, re-seat affected objects and refresh any dependent static art. Blading a building never sculpts the ground.

## Engineering and visibility

Natural shapes combine spines, washes, swales and broad profiles with a seeded phase. Street offsets bend the plan polyline. The second profile sets engineered road levels, with eased approaches to flatter junctions. Fit ribbons, pads, driveway approaches, water and optional gravel track in that order. Lock vertices touching water. The gravel bed holds its centerline grade while the uphill bank is cut back. The Mount Lee route test drives from spawn to the mast with normal steering, traction and collision. A free-form site still needs validation for incompatible constraints.

At unit zoom the camera projects to (22(x − y), 11(x + y) − 14z). Picking first removes the Pixi root transform. Each ray has constant x − y and rises 22/14 per diagonal cell. Walk cell intervals from the near end and solve the linear crossing, including folded test fields. A miss outside the site is allowed. The query returns the ground under an object, even when that object obscures the ground. The minimap, traffic routing and steering keep their plan view.

The terrain draw precedes the objects. Because the view ray is parallel to the mesh diagonal, limiting the rise toward the viewer on backslopes keeps a projected patch from folding over a vehicle. The fitter limits flexible samples to a 1.19 rise along that diagonal. Steep faces toward the camera remain possible. Check this invariant across hard pins when authoring. This is a compositional constraint for a fixed isometric view. Overhangs, obscuring terrain and arbitrary stacked decks will need explicit occlusion handling. Structures and trees still hide the dozer. The existing position cue remains. The painter keeps footpoint order with a small vertical tie break.

## Render and simulation boundaries

`raisedLandscape.ts` retains the landscape painter, crops guarded tile textures, shades the slopes and projects indexed triangles. `hillside.ts` and `earthworks.ts` add vegetation, stone, exposed cuts and pad edges. Drape ground marks through the scoped projection in `groundProjection.ts`. Project a rigid vehicle against a local contact plane and lift upright structures exactly once. Shadow receivers sample the surface along the light direction with a bounded correction. Full hill-to-hill shadowing, facade receivers and perfectly conforming long shadow polygons are outside this pass.

Use support differences in contact tests, bound uphill loss and downhill assistance, and keep traffic on its route. Pieces that leave a raised support resolve against the new ground. Active rubble can drift on steep grades. Sleeping piles do not start landslides. The public road graph ends at the gravel service entrance. Retaining faces and rock garnish are scenery. Individual letters can be knocked out as units. The studies have no new bridge or complete multilevel pathfinding.

## Why these choices

Analytic functions are compact and useful at authoring time. Evaluating them at runtime complicates fitted roads, local edits and picking. Bilinear interpolation can return a height visibly different from a triangle on a saddle. The deterministic lattice makes mesh and contact agree exactly. Adaptive subdivision would complicate shared edges and regeneration for a modest 41,472 triangles per complete site. The existing painter and collision primitives keep the arcade feel without rebuilding the game around a perspective camera or rigid-body engine.

See the [lab recipe](performance-lab.md#terrain-studies) and the tests in `src/world/elevation.test.ts` and `src/world/terrainStudies.test.ts`. Future elevation imports should start from a licensed bare-earth raster, crop and resample offline, fit the gameplay envelope, grade the streets and validate the diagonal limit and road access. Keep georeferencing, attribution and processing details with each authored source. No public map service participates in a game.

## Solid Ground (06A.2)

- The height field still has one value per plan position. The road graph can additionally contain explicit elevated segments. A layer-zero street fits the relief. A positive layer keeps its authored profile during grading. Do not share a node between an at-grade road and an independent crossing. A plan intersection alone grants no transition.
- A vehicle asks for its current layer. After loss of a positive-layer segment it drops from its last height. A descending search excludes segments above the body and spans with `supportLost`. Debris tracks absolute support separately from its ground-relative offset. A sleeping fragment can lose support without a pile edit. The no-deck path skips that search. Existing campaign bridge destruction retains its own rules.
- `src/world/crossing.test.ts` exercises independent passage, support loss and reappearance, parked vehicles and debris. This fixture is a simulation contract. Stacked deck rendering, path replanning through a severed edge, general floor or ceiling collisions and tunnel visibility still require work. A rigid survey pad is part of the ground. Building floors remain local structure data.
- Elevated artwork shares material inputs. A slot gets its full-resolution patch and detail on first approach. A guard band anticipates pans. Any visible slot must be ready before submission, including after a jump. A one-texel gutter samples across shared boundaries. Visited slots stay resident for the scene, up to 81 on these maps. A long tour can therefore cost more than a cold spawn. Future large maps need bounded residency with safe eviction.
- Surface marks on a relief keep row-major order in groups of 1,024 cells, beneath the glint layer. This limits high-water buffer growth in Pixi's graphics pool across map changes. A mesh explicitly unloads its grid before destroying the owned geometry and texture. A JS heap sample alone misses large external attribute and index arrays. Check backing storage, active buffers and geometry registrations as well as frame pacing.
- Static building work follows actual paint state and damage revision. Brief zoom reversals keep the richer facade until the camera settles. Distant transitions are distributed by building ID. During zoom, newly prepared or partially clipped expensive faces can stand alone for the lifetime of their cached commands. A stationary start still batches them. The camera transform, input range and simulation remain independent of this policy.
- Level pad heights take the remaining driveway run beyond the public lane into account. This bounds short approaches in the studies. It does not guarantee that every generated parcel works. Check the final mesh, including full lane width and both directions of travel.
- Dispatch props added after the survey sample their center when placed. Ground vehicles resample after the last contact push. Traffic can use a staging buffer outside the cutaway. The player's track center stays at least one dozer radius inside the fitted ground.
- Raised decals use the finite survey boundary. Joined foundation faces, track margins and sign posts sample the fitted surface. Outcrops and retaining faces remain visual. The perimeter is a cutaway, with no off-map collision or horizon extension.

## Built to Last (06A.3)

### Drawing capacity at town changes

Pixi 8 borrows a GraphicsContextRenderData from BigPool for a non-batched drawing. The batcher grows typed vertex and index storage to fit the largest drawing assigned to that slot. A LIFO slot can move from a large painting to a small shadow on the next map. Counting geometries alone misses this.

Game.reset passes the renderer texture limit to WorldRenderer.invalidate. After releasing the old drawing layers, trimIdleDrawings checks out only the free stack. Keep ordinary items, replace any with more than 64 KiB of combined vertex and index capacity and return everything in reverse order. Initialize the new shell even if the next operation is pool disposal. Unload the old geometry while the renderer can still receive its notification, then destroy it. Leave checked-out drawings and the separate scene batcher alone. There is no per-frame scan or forced collection.

In a matched ten-map replay on 136ba97, 247 of 961 registered batch geometries exceeded 64 KiB and held about 54 MiB of 75 MiB. After 90 accelerated minutes on the same ten-map rotation, browser backing storage at the County 2 checkpoint fell from 309.1 to 56.8 MiB. The last three cycle maxima were 73.6, 74.4 and 74.7 MiB. These are post-collection samples on desktop Edge, not transient peaks.

This threshold preserves the smaller majority while bounding capacity carried across the reset by those free slots. It is neither a global allocation ceiling nor an eviction rule for the live town. Check Pixi pool initialization, destruction, buffer units, renderer registrations and context recovery again on upgrade.

### Relief discovery

The initial frame keeps the existing guard band. Every later frame prepares **all** missing visible patches with 64 px of padding before submission. Only a frame with no such misses may prepare a single neighbor, prioritized by normalized distance to the view. The normal guard anticipates motion. Draws 5 through 60 with a positive delta at most 1/45 second may reach beyond it up to 20 times. Zooming out also grants five draws of lookahead. The expanded search stops at a doubling of the view or the 0.42 zoom floor. The opening reserve adds at most 1,039,680 source pixel bytes plus geometry and decoration. Movement can still reach every patch. A large jump can still exceed one frame.

Run graphicsCapacity.test.ts, terrainStudies.test.ts and crossing.test.ts. Alternate flat and raised maps, check registrations and compare used bytes with capacity after several cycles. Use the same draw cadence and collection points. Browser backing storage includes managed typed arrays. Keep this number separate from heap and driver memory. See the [performance lab](performance-lab.md) for timing conventions.
