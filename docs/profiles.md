# How a destination becomes a game

A stop has its own persistent ID, seed and district assignment. The district selects a campaign level, biome, climate, eligible building pool and objective. The map coordinate places the marker. Street geometry and businesses are game interpretations. These maps do not reconstruct surveyed roads, exact land use or local industry.

## Selecting a layout

1. Resolve the stop with `destinationFor(region, index, id)`. A missing ID selects the original district stop. Reject conflicting IDs.
2. Use `destinationPlan(site)` for authored layouts. A direct ID override can supply a new plan. Legacy region and district plans belong only to the original stop. Another place in Chicago's district therefore gets its own generated layout.
3. Keep existing primary generation profiles neutral (`original-1` through `original-7`). Their seeds and successful candidate sequence stay stable. If the original candidates fail to meet skyline composition requirements, the generator now tries more candidates with the same quotas.
4. Apply `profileFor(site)` from `src/world/placeProfiles.ts` to other stops. Each theme changes relative weights among the level's eligible buildings. Atlantic Canada and Pennsylvania have explicit themes. Landscape and latitude select desert, high country or northern forest where applicable. Otherwise the existing regional catalog picks the theme.

The nine themes are Prairie, Lakes & works, Brick & rail, Atlantic, Roadside, Desert, High country, Pacific and Northern forest. For example, Prairie favors agricultural buildings while Brick & rail favors rowhouses and industrial buildings. A level can exclude any of these building types. The weights take effect only when the corresponding archetype is eligible.

| Recorded population | Band | Traffic scale | Extra block span | Typical weight changes |
| --- | --- | ---: | ---: | --- |
| Under 2,500 | Crossroads | 0.65 | 4 | Cottages and ranches |
| 2,500–49,999 | Main street | 0.85 | 2 | Shops and storefronts |
| 50,000 or more | City blocks | 1 | 0 | Apartments and offices |
| Missing | District | 1 | 1 | Regional weights only |

The block adjustment applies to the grid layout. Band weights take precedence on shared keys. Campaign targets, deadlines and landmark rules still come from the district. A band describes a design choice and does not assert a municipality's legal type.

## Checking a change

Run `node scripts/verify-destination-layouts.mjs gn-4699066 gn-5924351 gn-4883817 gn-4898015` to generate four summer layouts, validate placement and check objectives and available value. Without arguments the command checks the whole catalog, which can take a long time. It reports capacity shortfalls even on layouts that can still be played. The browser session check is described in [Atlas saves](atlas-saves.md).
