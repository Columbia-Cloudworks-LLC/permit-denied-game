# Washington, D.C. · Local Experience Required

Open the D.C. star in the North America atlas or search for Washington DC. The deep link is `/?mode=challenge&destination=gn-4140963`. Press Start engine to see your progress if the district is still locked. A locked link opens the permit application directly.

The world atlas pins one symbol at each county’s interior label point. A city means no visit, a fire means at least one stop was played, and rubble means that county is clear. On each state sheet the symbols describe individual stops. The game remembers visits to secondary cities and accepts existing clears even without a visit log.

The four colors follow the [U.S. Department of Transportation standard time boundaries](https://catalog.data.gov/dataset/time-zones). Rebuild them with `node scripts/build-time-zones.mjs`. The schematic fallback groups tiles by credit. A green border and a check in the key mark a completed zone.

## Four references

Complete one of the 48 contiguous U.S. states in each of four time zones (Eastern, Central, Mountain and Pacific). Clear all seven counties in the same state in Time Challenge. Counties from different states never add up to a completed state. A state signs once, using the time zone of its capital throughout the year. Existing district clears count. If states tie, the first one alphabetically appears on the paper. D.C., Alaska, Hawaii and Canada cannot sign.

The fourth reference opens Time Challenge and Sandbox. Sandbox never awards a clear. The federal district has one site of its own. Its internal #6 is a downtown template, independent of the seven districts in each of Maryland and Virginia.

## How big is the District?

One world unit represents two metres. The stock machine’s body is 4.70 m long and 3.10 m wide, excluding the projecting blade. A 4.50 m sedan gives a second point of reference. The game uses the same isometric projection for the rig and the city.

The 1,120 by 868 unit playfield covers 2.24 by 1.736 km at this scale. Street lengths between destinations are compressed. The map uses a simplified shoreline, a selection of blocks from all four quadrants and wider driving lanes. It contains 710 buildings and destructible site pieces in the summer challenge, including the delivery vans and speakers. The standard local shops and incident command post keep their original game dimensions.

| Exterior | Dimension | Approximate dozer body lengths |
| --- | --- | ---: |
| Executive Residence | 51.21 m across the south façade | 10.9 |
| White House ensemble | 212 m across both wings | 45.1 |
| Smithsonian Castle | 136.3 m long | 29.0 |
| U.S. Capitol | 229 m along the north–south axis | 48.7 |
| Washington Monument | 169.29 m to the tip | 36.0 |

The White House shows the historic composition before the 2025 changes. Look for the curved Oval Office bay on the West Wing nearest the Rose Garden. The two colonnades flank the Executive Residence and connect it to the West and East Wings. Each of those five sections is a separate playable structure. The central curved balcony belongs to the South Portico.

The exterior model dimensions are in `src/world/cityPlans/districtScale.ts`. Published measurements set the major axes and skyline. Other widths and depths use approximate oriented envelopes from Open Data DC building polygons in metres. Unpublished heights, surrounding housing, storefronts, fictional jobs and the exact location of each architectural detail are estimates. Porticoes, steps, awnings, flagpoles and roof equipment can extend past the main wall or roof.

The engine snaps destructible walls to a square grid. The two footprint dimensions on each D.C. asset are within 2% of its design dimensions. The damage simulation uses the game’s structural storeys. When a façade breaks, it gives way to the visible wall and roof pieces underneath. Those pieces simplify the architectural details and heights. All views depict exteriors.

## Blocks, waterfront and Reflecting Pool

The density pass adds 518 destructible buildings to the summer challenge, on the existing footprint. Courtyard offices, apartment houses and terraces follow the street grid. Each terrace groups six homes into one destructible structure. The [Capitol Hill Historic District](https://planning.dc.gov/publication/capitol-hill-historic-district) and [the piers and public spaces at The Wharf](https://www.wharfdc.com/wharf/locales/) informed the new scenery. Housing, building heights and the positions of individual docks are representative. Boats, market canopies, promenade scenery and the Virginia shore are decorative.

The [National Park Service site guide](https://home.nps.gov/nama/planyourvisit/upload/20241129_LINC-Event-Operations-Guidelines-FINAL-2.pdf#page=20) gives a 2,029 by 167 foot pool. The game basin measures 618 by 50.9 metres. Its water plane sits 45 cm above the lining, a fixed gameplay depth. You can drive through from either side. The tracks make a wake. A lowered blade exposes the bed in a strip the width of the blade, including upgrades. Scrapes last until reset and never change the water level.

The Washington Monument still rises 169.29 metres. Taking out the west side of the base tips the shaft towards the pool. The water responds only along the portion of the shaft that lands inside the basin. The Tidal Basin and the rivers retain their separate traversal rules.

## Twelve minutes on the clock

Start at 7th and Florida NW. A suggested loop follows Florida Avenue, H Street NE, the 11th Street crossing, the Frederick Douglass Memorial Bridge and Maine Avenue. Jobs count in any order. The last required structure must finish collapsing. This ends the run immediately, so take detours before finishing.

| Quadrant | Required | Optional |
| --- | --- | --- |
| NW · Unmute the Block | Remove the empty leasing office in Shaw. | Protect Central Communications and both speakers for $1,800. |
| NE · Just a Minute | Clear five empty delivery vans along H Street. | Save the Atlas Performing Arts Center and its marquee for $1,500. Watch the glass as the fifth van falls. |
| SE · A Seat at the Table | Clear three display apartments in Anacostia. | Keep the Big Chair intact and finish within 42 seconds of the first hit on a model for $2,400. |
| SW · You Have Arrived | Take down the parking information annex. | Protect the Municipal Fish Market and L’Enfant Promenade for $2,000. |

The empty sales units, vans and annex are fictional. Real landmarks keep their names. The elevated promenade has separate supports. The two Anacostia crossings use the game’s road surface with custom bridge details.

## Six more bonuses

* Keep Ben’s Chili Bowl, Eastern Market and the Smithsonian Castle intact for $1,500.
* Net Positive pays $2,500 for the J. Edgar Hoover Building. Look for the slab in the net.
* Generator Jam pays $1,450 for all three MARKET PRICE boards if the lunch cart survives.
* The Ghost of Dave Thomas pays $1,100 for driving through Mamie “Peanut” Johnson Plaza and sparing the greens.
* Wrong Quadrant pays $900 for visiting both 7th & H intersections, in either order.
* Salvage pays $1,500 for earning $14,000 before bonuses.

All ten pay $16,650 together. The **J ST NW** plate goes to Home Yard for winning with the protected sites intact. The 42-second limit and optional demolition work affect money only. The permit’s pickup address is a joke, so there is no fifth errand.

Look for state references on the bid and listen for the ones on this route. Watch the speakers, the reversed fifth van, the identical folding beds, the gray V Street addition, the matching Navy Yard banners and the contradictory directions in Southwest. Dispatch also comments on the Weaver and Forrestal buildings. Try spring at the Tidal Basin or a winter start for the telework notice.

## Reproducing the checks

With dependencies and Playwright Chromium installed, run `npm run dev -- --host 127.0.0.1 --port 5297` and use a second shell for the browser scripts. They use fresh browser contexts with test records. They never write to a player's profile.

```sh
npm test -- src/world/washingtonDC.test.ts
node scripts/verify-destination-layouts.mjs --seasonal gn-4140963
node scripts/check-district.mjs
node scripts/drive-washington-dc.mjs
node scripts/drive-washington-dc.mjs --sweep
node scripts/capture-washington-dc.mjs
node scripts/check-reflecting-pool.mjs
```

The layout audit reports water near lot edges, roads and bridge shoulders for visual review. Check the Lincoln Memorial, Municipal Fish Market and both approaches to the river. The drive records stock controls at 60 Hz from spawn through settlement. Refresh the atlas print after visual changes with `PHOTO_FORCE=1 PHOTO_IDS=gn-4140963 node scripts/atlas-prints.mjs`.

## References

The scale pass uses [DC building footprints](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Facility_and_Structure/MapServer/1), the White House Historical Association’s [residence dimensions](https://www.whitehousehistory.org/press-room/press-backgrounders/white-house-dimensions) and [Oval Office dimensions](https://www.whitehousehistory.org/questions/what-are-the-dimensions-of-the-oval-office), the [U.S. Capitol](https://www.aoc.gov/explore-capitol-campus/buildings-grounds/capitol-building) and the National Park Service’s [Lincoln Memorial measurements](https://www.nps.gov/linc/learn/historyculture/lincoln-memorial-building-statistics.htm). Nationals Park uses a 27.432 m base path and a 122.53 m distance to center field, following [MLB field dimensions](https://www.mlb.com/official-information/basics/field) and the [Nationals Park guide](https://www.mlb.com/nationals/news/featured/nationals-park-guide-capacity-seating-chart-parking-and-more).

Adapted from [Open Data DC](https://opendata.dc.gov/) in December 2026. The [road network](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Transportation_WebMercator/MapServer/48), [intersections](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Transportation_WebMercator/MapServer/35), [places](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Location_WebMercator/MapServer/3), [addresses](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Location_WebMercator/MapServer/0), [water](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Environment_Water/MapServer/24), [parks](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Recreation_WebMercator/MapServer/9) and [national park lands](https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Recreation_WebMercator/MapServer/10) inform the in-game layout. [District data terms](https://dc.gov/page/terms-and-conditions-use-district-data).

The [Architect of the Capitol](https://www.aoc.gov/explore-capitol-campus/buildings-grounds/capitol-building/capitol-dome) informed the dome and drum. The [Library of Congress](https://blogs.loc.gov/law/2021/12/the-new-frederick-douglass-memorial-bridge-pics-of-the-week/) informed the bridge arches. See also the [Atlas](https://www.atlasarts.org/about/), the [Big Chair story](https://boundarystones.weta.org/2012/11/26/meet-woman-who-lived-atop-big-chair-anacostia), the [Shaw music dispute](https://thekojonnamdishow.org/shows/2019-04-11/gentrification-and-the-debate-over-go-go-music-in-the-heart-of-shaw/), [NoMa’s description of the plaza](https://nomabid.org/noma-parks-public-spaces/florida-new-york-avenue-ne-intersection/) and [Banneker Park](https://www.ncpc.gov/news/item/64/). All building art is drawn in the game.
