# Road atlas field guide

The Living Atlas covers all 441 campaign districts across 50 states and 13 Canadian provinces and territories. The gazetteer anchors the place on the atlas. Streets, climate, traffic, vegetation, landmarks and weather in play are game interpretations. Campaign districts have no administrative standing.

## City index

Open **About → City index** to see every atlas destination, largest population first. Click a column heading to sort or reverse it. Use the layout totals to filter, or search by name, alias or region. A dash marks an unavailable GeoNames estimate. These entries stay last when sorting by population.

The [index](../src/render/cityIndex.ts) reads [the game catalog](../src/world/destinations.ts) when the page opens. A registered city plan counts as **Authored** in any district. Of the remaining destinations, the capitol district uses **Estate** and the others use **Procedural**. Adding a destination or registering a plan updates the list and totals with the next game build.

## Town scale

Galena is the authored Illinois district 2 map at `gn-4893384`. Both the district link and the exact destination use the same 202 buildings, two cuttable bridges and seven gateways. Other stops in that district keep their own seeds and layouts.

For a generated town, resolve the destination with `placementForRules` before calling `createTown`. The campaign count controls the civic core and skyline. The full count includes that core, one command post and surrounding streets. The population bands start at 200, 212 and 224 buildings. A stable offset of zero to eight comes from the destination seed. A sandbox reroll changes the streets and lots while keeping that town's size. These bands are gameplay choices. Real population does not map directly to a building count.

[The street generator](../src/world/townGrowth.ts) connects each row to a spine, routes secondary streets by terrain cost and allocates local shops, homes and workshops on the surveyed lots. Missing frontage triggers a bounded retry on the same geography. The same driveway and collision checks apply to every occupied parcel. The road atlas, Time Challenge and Sandbox use this path. Estates, authored plans, test districts and the Home Yard keep their own layouts.

Press **G** to switch views on desktop. The touch deck in large towns has **Town View** and **Dozer View** above the steering stick. The overview uses the same buildings, simulation and destruction as the close camera.

When at least 40 buildings are resolving at once and at least 24 have lost cells, large towns temporarily follow the dozer more closely. The previous view returns at 12 or fewer active structures. Switching views or scrolling to zoom overrides the automatic camera for that event. Damage, debris and physics continue throughout the town.

Run `node scripts/verify-destination-layouts.mjs --jsonl` to check the catalog. Add space-separated destination IDs for a smaller check. Inspect `issues` and `footprints` independently. The records include occupied home lots and street segments. Each driveway connection can split a street into several segments.

## How the index works

[places.tsv](../scripts/atlas/places.tsv) fixes the 441 primary sites. [extra.tsv](../scripts/atlas/extra.tsv) adds 559 independent destinations. Each UTF-8 line contains the decimal GeoNames feature number, source name, ISO-style region key, longitude and latitude in WGS84 degrees, population (0 if unknown), feature code, district number, then optional search terms in separate tab-delimited fields. Keep the first seven fields unchanged from the export. The player sees the authored plan's name when present. The original name remains searchable.

A site uses its own `gn-<feature number>` identity through renaming, review and plan upgrades. Preserve published IDs, including when upstream records are retired. The district key remains the save and economy unit. Primary sites inherit the existing district seed and plan. The flat list and ID lookup in [destinations.ts](../src/world/destinations.ts) are independent of the district lookup. Use `destinationFor(region, index)` for a legacy link. Pass the third argument for an exact ID. Invalid or mismatched explicit IDs return no site. An optional site's layout seed is `hashSeed(site.id)`. The compiler checks uniqueness across both ledgers. A sibling can clear the shared district without crediting the primary site individually. A legacy district-only clear maps to the primary when no identified sibling represents that clear.

The catalogue stays in the lazy overworld module. The generated array is bundled, so search works without fetching a separate gazetteer. A schematic atlas uses its own label coordinates when the detailed map is unavailable.

## Mexico and the Home Yard

Villa Porvenir uses one independent `mexico` shape in the atlas file. The builder extracts all 16 Mexican rings from the same pinned Natural Earth 1:50m country layer, including Baja California and Cozumel. It lengthens the sheet south after projecting the campaign regions and Hawaii inset. The existing site coordinates and saved district keys stay fixed. The yard dot at 26° N, 98.9° W represents a fictional workshop near the lower Río Bravo in Tamaulipas.

The continental SVG gives the country itself the Home action. Inland water sits over the hit surface. The little garage, tree, handwritten label and grease pencil pass pointer events through to the map. A read-only career snapshot adds a water tower at stage 3 and more rooftops at stage 5. Visiting the atlas never advances the town's newspaper or consumes deliveries.

One click, tap, Enter or Space uses the existing Home Yard checkout. Canceling the settlement leaves the same map mounted. Picking Mexico while dispatching from the yard resumes the parked machine. The state sheet retains its Home shortcut. An unavailable or stale geographic asset falls back to a labeled Home tile below Texas. Under All places, try `México`, `MX`, `Home Yard` or `Villa Porvenir`. The shortcut stays outside recent stops, completion totals, random jobs and the 1,000 real destinations. Future Mexican sites can use independent markers over this base without making Home into a district.

For a browser check, start a game server and run the following command from the repository root.

```sh
ATLAS_URL=http://localhost:5173 OUT=artifacts/atlas-home node scripts/verify-atlas-home.mjs
```

The script uses clean Chromium contexts to check geographic hits, a zoomed mainland click, a two-finger gesture and Baja tap on an emulated phone, offline keyboard entry and search aliases. It saves two screenshots and the uncut desktop recording. The coordinates in the checks belong to this projected plate. Revisit them if the geographic fit changes.

## Rebuild and check

Use Node 24 from the repository root. The atlas builder verifies the pinned Natural Earth files in `node_modules/.cache/natural-earth` and fills missing cache entries on first use. Once cached, these commands run offline.

```sh
node scripts/build-atlas-data.mjs
node scripts/build-destinations.mjs
node scripts/build-destinations.mjs --check
npx vitest run src/world/destinations.test.ts src/world/atlas.test.ts
```

The compiler reuses the atlas's actual Albers fit and Hawaii inset. It checks source ranges, IDs, duplicates, district coverage, the exact printed cell paths, land containment and generated output. If the map frame changes, review the Austin and Honolulu partitions in `dispatchCells`. Districts there share a city. Small areas of Oahu have larger companion tap areas on other islands. The seed coordinates in `cityPlanSites.ts` shape the underlying tessellation only. The printed geographic pins come from the gazetteer.

## Curation and provenance

The [GeoNames exports](https://download.geonames.org/export/dump/) are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [field definitions](https://download.geonames.org/export/dump/readme.txt), [usage terms](https://www.geonames.org/export/) and [in-game credit](../public/atlas/credits.txt). [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) supplies public domain basemap data. No API key or geographic service is used by the client.

The first edition uses the 2026-12-13 extracts. Keep any archives outside Git. The selected rows are committed so future daily changes cannot alter the shipped version.

| Archive | SHA-256 |
| --- | --- |
| cities500.zip | 577bb1bd2265a50a6b032f80a1b688eff86ee90bc5af9227fba178f046299b46 |
| US.zip | 4e0ec09778416bcfc58c287e02e7027d23238f3dc3f41f34a51fe9794c6649f3 |
| CA.zip | 7b412afa1e38dd2201b10c1764e1f765080b135dce736e01de17c3d5836988c3 |

Place the three archives in `artifacts/`. Python's standard library is sufficient.

```sh
python3 scripts/atlas/import.py artifacts --audit
python3 scripts/atlas/import.py artifacts > artifacts/candidates.tsv
```

The audit checks all selected source fields. An audit on a newer extract may flag real upstream changes. Review them individually. Population estimates have different vintages and never determine career payouts.

## Adding a locality

1. Run the extractor above. Check the region, feature type and named locality against the GeoNames entry. Prefer settlements outside existing clusters. Where the source has no population, retain 0 and allow the unknown-size profile.
2. Copy its seven source fields into [extra.tsv](../scripts/atlas/extra.tsv). Append the intended district number, then optional search terms, separated by tabs. Use the same feature ID exactly once. Preserve the primary ledger and every previously published assignment.
3. Run the compiler. A district mismatch reports the actual containing district. Find another site if that district already has three stops. Never move coordinates to silence a check. Investigate coastal rejections against the source and shoreline before considering the narrow, explicit exception mechanism.
4. Review the profile in [placeProfiles.ts](../src/world/placeProfiles.ts). The default combines regional conditions, latitude and population bands to bias the existing generator. For a researched exception, key the change to the stable ID and verify two identical runs, an adjacent site and both modes. Existing primary sites keep their original generation settings.
5. Update the expected catalogue count in the destination test and any coverage reports. Run the checks above, including the archive audit. The primary assignment checksum should stay unchanged.

We curated the expansion using places inside the printed district, first emphasizing geographic separation and representation across regions, then combining regional landmarks and different population bands. There are 61 districts with one site, 201 with two and 179 with three. Rural districts and northern territories can have few suitable candidates. All districts remain playable. The 28 optional sites in district 7 share that district's unlock. They include Montréal, Vancouver, Detroit and San Francisco. Only the primary seat stands for the region's legacy Capitol stop.

## Promoting a site to an authored plan

Follow [city plan authoring](city-plans.md) for the actual layout. Import your plan into the lazy destinations module and add the stable GeoNames ID to `sitePlans`. The resolver checks this registry first. The original district plan is available only to the primary site. Keep the site's original ledger row, alias history, seed rule and district. For example, promoting Aurora would use `'gn-4883817': AURORA` and would leave Chicago and Joliet unchanged. Never register a sibling as its district's default plan.

Update the plan mapping assertion, check its objective and landmark package, and verify the exact site ID in every placement and replay path. Test overrides with both a primary and an optional sibling. Check that a historic clear and a recent-stop bookmark still resolve to that same ID. The original Austin and Capitol sites have separate source IDs, the Honolulu Capitol plan uses Washington Place, and Kalapana represents a named area.

## Photographs and map review

For a generated or authored site, run the photographer from the repository root. This example limits the work to one place.

```sh
PHOTO_IDS=gn-4883817 PHOTO_WORKERS=1 node scripts/atlas-prints.mjs
```

The photographer uses the game's Sandbox dispatch. Check the resulting WebP and [photo index](../src/render/photoIndex.ts) together. Adjust the camera in the script's `overrides` table if the view is obstructed and rerun. Its version includes the seed, profile and camera override. Change the revision when the rendering recipe changes. The [photography guide](photography.md) covers automatic plan capture, versioning, review sheets and incremental batches. An authored promotion keeps the optional site's unique file path and uses the new plan until it changes. Verify [postcard selection](../src/render/postcard.ts) and the visibly labeled fallback with the image unavailable.

Start the local game with `npm run dev`. In another terminal run the browser checks. The default address is http://127.0.0.1:5173 and `DEBUG_TEST_URL` overrides it.

```sh
node scripts/verify-atlas-pins.mjs
node scripts/verify-atlas-pins.mjs --touch
REGIONS=US-IL node scripts/verify-atlas-pins.mjs --launch-all
```

These checks open each geographic sheet by keyboard and click actual marker centers. The touch pass uses Chromium phone emulation. The last example dispatches every Illinois stop in Sandbox and verifies its link and running seed. Use `--launch` for the ten coastal regression cases. Use `--before` exclusively against the original 441-dot build. Check the same places through search, keyboard, pause and restart. Verify the capital lock, a sibling clear and the absence of duplicate district rewards. Inspect crowded coastlines on portrait and landscape screens. Refine candidate label positions in [stopLayer.ts](../src/render/stopLayer.ts) while preserving the geographic anchor.

Before publishing, review the ledger diff, compiled rows, photographs, index, attribution and save compatibility together. Run `npm test`, `npm run build` and the applicable integration matrices. Check the pull request preview and CI. Keep review screenshots and downloaded archives out of Git.

## Shoreline exceptions

All 1,000 sites match the source jurisdiction and their assigned printed district polygon. At this scale the generalized land mask contains 990 of them. The ten sites below retain their actual coordinates just outside the simplified shoreline. They remain selectable through independent button targets. The compiler limits deviations to less than one atlas unit, requires an explicit feature ID for each exception, and rejects obsolete entries.

| Place | District | Distance to printed coast in atlas units |
| --- | --- | ---: |
| Churchill | CA-MB#2 | 0.548 |
| Nain | CA-NL#1 | 0.410 |
| Halifax | CA-NS#7 | 0.021 |
| Grise Fiord | CA-NU#2 | 0.453 |
| Charlottetown | CA-PE#7 | 0.216 |
| Québec | CA-QC#7 | 0.292 |
| Juneau | US-AK#7 | 0.043 |
| Kalapana | US-HI#2 | 0.218 |
| Annapolis | US-MD#7 | 0.196 |
| New York City | US-NY#6 | 0.312 |

## Dispatch, progress and postcards

Each of the 441 districts has an established stop and up to two alternatives. A new dispatch carries a stable ID. Regional unlocks and first-win rewards count districts. See [procedural profiles](profiles.md). Search normalizes accents, matches aliases and region codes, then pages the results. Surprise me draws from unlocked matches and prefers unvisited stops. Only entering a run writes a bookmark. Choose **Play → Search** to find recent stops first. The atlas resolves each saved ID against the current list of places.

A link such as `/?region=US-IL&county=6&destination=gn-4883817&mode=sandbox` names Aurora. Omitting the destination preserves Chicago. See [save compatibility](atlas-saves.md). Run `ATLAS_URL=http://localhost:4173 node scripts/verify-living-atlas.mjs` against preview for three neighboring sites, including pause, favorites, mode selection and actual running seed checks.

See [photography](photography.md) for incremental renders. The seven representative district prints remain offline fallbacks. Enlarge the card to review the photograph. A missing image falls back to a labeled sample, leaving controls operable.

When reviewing labels, adjust the candidate offsets and collision bounds in `src/render/stopLayer.ts`. Keep the source position intact. Zoom and resize before and after selecting neighboring names. Check each label center against its owning stop in the browser. Do not change geography to resolve a collision.

For camera measurements run `DEBUG_TEST_URL=http://localhost:4173 node scripts/measure-atlas.mjs after` against the preview. Repeat on the baseline checkout with the same script and dimensions. The benchmark uses synthetic wheel and pointer sequences with CDP throttling. Compare frame intervals on the same machine and report other load.

### Regional interaction checks

Regional sheets project each point into CSS pixels. Native buttons remain targetable beyond generalized shores. Nearby targets spread into free space with a line back to the source point. Labels yield before markers, with first choice of free space for the selection. During a gesture the whole overlay follows the paper, then resolves collisions on settle or resize.

Run scripts/verify-atlas-pins.mjs against a served game to check real screen hits. Run ATLAS_URL=http://localhost:4173 ATLAS_RUNS=3 node scripts/bench-atlas.mjs production-quiet after building and starting preview on a quiet host. Keep development, production and concurrent reports separate. The benchmark uses synthetic browser inputs and a CPU throttle. It cannot measure real device touch latency.
