# Road atlas field guide

The first edition covers all 441 campaign districts in 50 states and 13 Canadian provinces and territories. Fifteen destinations run authored plans. The other 426 use the existing deterministic generator. The gazetteer anchors the place on the atlas. Streets, climate, traffic, vegetation, landmarks and weather in play are game interpretations. The seven campaign districts have no administrative standing.

## How the index works

The compact source of record is [places.tsv](../scripts/atlas/places.tsv). Each UTF-8 line contains the decimal GeoNames feature number, source name, ISO-style region key, longitude and latitude in WGS84 degrees, population (0 if unknown), feature code, district number, then optional search terms in separate tab-delimited fields. Keep the first seven fields unchanged from the export. The player sees the authored plan's name when present. The original name remains searchable.

A site uses its own `gn-<feature number>` identity through renaming, review and plan upgrades. Preserve published IDs, including when upstream records are retired. The district key remains the save and economy unit. Primary sites inherit the existing district seed and plan. The flat list and ID lookup in [destinations.ts](../src/world/destinations.ts) are independent of the district lookup. The current importer checks one primary site per district. Before adding secondary sites, use a separate primary assignment, give new sites independent seeds and plans, and preserve completed primary IDs. Never rerank an existing ID into another save slot automatically.

The catalogue stays in the lazy overworld module. The generated array is bundled, so search works without fetching a separate gazetteer. A schematic atlas uses its own label coordinates when the detailed map is unavailable.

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

The audit checks all selected source fields. An audit on a newer extract may flag real upstream changes. Review them individually. To curate a place, find its record in the candidates, check the country, region, feature type and intended local context, then append its district index and any search terms. Prefer a range of settlement sizes. We used district-scale population targets and proximity to a printable label to shortlist localities. The national files add small settlements absent from the cities list. Population estimates have different vintages and never determine career payouts.

Reserve district 7 for the seat of government. In Austin the Capitol building and downtown have separate source IDs. In Honolulu the Capitol plan uses Washington Place. The Kalapana site represents a named area. To promote a generated site, follow [city plan authoring](city-plans.md), retaining its gazetteer row, ID, seed and district. Update the plan mapping test and review the label and leader line on a phone as well as desktop.

## Shoreline exceptions

All 441 sites match the source jurisdiction and their assigned printed district polygon. At this scale the generalized land mask contains 431 of them. The ten sites below retain their actual coordinates just outside the simplified shoreline. They remain selectable through their inland district labels. The compiler limits deviations to less than one atlas unit, requires an explicit feature ID for each exception, and rejects obsolete entries.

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

The first edition has one playable stop per district. Existing deep links, challenges, seeds and the career economy still use the district. Search normalizes accents, matches aliases and region codes, then pages the results. Surprise me draws from unlocked matches and prefers uncleared stops. Only entering a run writes a bookmark. The title page reads a compact recent-stop record and resolves the latest ID when the overworld loads.

The v1 county record keeps its original cleared array. On a legacy read, each known cleared district credits its inaugural destination in memory. The next progress write includes the separate places array. Unknown district and place keys survive round trips. The profile is untouched. Before adding a second stop in a district, carry the chosen ID through deployment, replay, deep links and settlement and give it a distinct seed. Keep the original district lookup for old saves and links.

To refresh the photographs, build the game, start a local preview and run `ATLAS_URL=http://localhost:4173 node scripts/atlas-prints.mjs`. The script renders seven representative district samples and a location-specific frame for each authored plan. Review the WebPs before committing. Add a matching plate when promoting a plan. Missing images leave the paper label and objectives operable. The PWA caches these small prints and the credits with the atlas.

For camera measurements run `DEBUG_TEST_URL=http://localhost:4173 node scripts/measure-atlas.mjs after` against the preview. Repeat on the baseline checkout with the same script and dimensions. The benchmark uses synthetic wheel and pointer sequences with CDP throttling. Compare frame intervals on the same machine and report other load.

### Regional interaction checks

Regional sheets project each point into CSS pixels. Native buttons remain targetable beyond generalized shores. Nearby targets spread into free space with a line back to the source point. Labels yield before markers, with first choice of free space for the selection. During a gesture the whole overlay follows the paper, then resolves collisions on settle or resize.

Run scripts/verify-atlas-pins.mjs against a served game to check real screen hits. Run ATLAS_URL=http://localhost:4173 ATLAS_RUNS=3 node scripts/bench-atlas.mjs production-quiet after building and starting preview on a quiet host. Keep development, production and concurrent reports separate. The benchmark uses synthetic browser inputs and a CPU throttle. It cannot measure real device touch latency.
