# Ottawa and Gatineau

The national challenge **Right of Passage** uses the existing GeoNames stop `gn-6094817`. Toronto remains Ontario's default seventh stop. London and Toronto keep their existing Ontario rules. The Canadian and US time zone checklists are independent. All six Canadian credits apply in both modes.

| Campaign zone | Provinces and territories |
| --- | --- |
| Pacific | British Columbia, Yukon |
| Mountain | Alberta, Northwest Territories |
| Central | Saskatchewan, Manitoba |
| Eastern | Ontario, Quebec, Nunavut |
| Atlantic | New Brunswick, Nova Scotia, Prince Edward Island |
| Newfoundland | Newfoundland and Labrador |

A credit requires all seven distinct counties of one eligible region in Time Challenge. The checklist shows the most advanced region the player actually visited in each group. Ties sort alphabetically. The atlas shows local zone boundaries. For progress, provinces spanning more than one zone count once, in the group above. Yukon counts with British Columbia throughout the year.

The new `ottawa` flag lives in the existing county progress record. It tracks national wins separately from province totals, first-clear payouts and the Ontario marker. Existing district clears and old visits survive the map change. The city must still be unlocked before a direct link or replay can launch it.

## Scale and geometry

The street survey occupies 1,040 by 1,000 game units, or approximately 2.08 by 2 km. World scale is 2 metres per unit on all three axes. The stock dozer measures 4.7 by 3.1 metres. Structure cells and storeys are discrete. The exterior model uses the design envelope in metres, centred on the collision grid. The renderer applies site elevation once, after drawing the building.

| Site | Reference or modelling decision |
| --- | --- |
| Centre Block | Combined 150 × 79 m plan with projecting pavilions, entrance and courtyard. The Peace Tower and Library are independent structures. |
| Peace Tower | [Public Services and Procurement Canada](https://www.canada.ca/en/public-services-procurement/services/infrastructure-buildings/parliamentary-precinct/discover/peace-tower.html) gives the tower height as 92.2 m. The flag projects above it. |
| East and West Blocks | Separate wings and a glazed inner court on [West Block](https://www.canada.ca/en/public-services-procurement/services/infrastructure-buildings/parliamentary-precinct/discover/west-block.html). |
| Ottawa Locks | [Parks Canada](https://parks.canada.ca/lhn-nhs/on/rideau/visit/posteeclusage-lockstation/ecluse-lock-ottawa) gives 49.9 × 9.7 m chambers. The game divides the total 24.1 m lift equally between eight chambers. |
| ByWard Market | The [market building](https://www.byward-market.com/heritage-hall/) has a 30 × 97.1 m envelope and the measured roof height of 13.9 m. |
| Alexandra Bridge | Approximate 563 m steelwork length. The [bridge](https://www.canada.ca/en/public-services-procurement/services/infrastructure-buildings/bridges-docks-dams/alexandra-bridge/about.html) and road approaches run parallel to the game grid. |

The City of Ottawa [3D Buildings LOD1](https://www.arcgis.com/home/item.html?id=3c737857fb174e748b51669cde5e5906) DXFs for [Centretown](https://arcg.is/1rKmW10) and [Lowertown West](https://arcg.is/0Gn9TK) supply the ordinary Ottawa-side envelopes and the starting dimensions for custom landmarks. To reproduce the 703 placement candidates from the archived tiles, use the following command with Python, Shapely 2 and pyproj.

```sh
python3 scripts/ottawa-survey.py lowertown-west.zip centretown.zip > ottawaBlocks.json
cmp ottawaBlocks.json src/world/cityPlans/ottawaBlocks.json
```

The projection uses MTM zone 9, EPSG 32189, centred on longitude −75.695 and latitude 45.42472222. The survey is rotated 31.75 degrees to align with the downtown grid. Each compact row stores the centre in game coordinates, followed by frontage, depth and height in metres. Generation rejects footprints that conflict with a road, props, water or another building. It fills remaining blocks with full-size neighbourhood modules.

Road junctions, the shore, towpath, slopes and approach curves are simplified for driving. The Ottawa survey ends at the river. Dimensions on the Québec bank, some composite buildings and individual architectural features are estimates. The custom structures use simplified collision envelopes. Damage reveals the structural grid. Seasonal foliage and market stalls are scenery. The Centennial Flame, the spider at the National Gallery, the Bytown Museum and the two ends of the bridge have local radio or visual details.

## Operating the locks

Start on Wellington Street. Knock down the barricades there, on York Street in ByWard Market and on rue Laurier across the river. Each of the eight yellow west-bank winches trips with a lowered blade. Direct blade contact with a gate can also trip it. The order is free. An operated winch turns green. The water lowers, the timber leaves swing in and the HUD counts the gate once it has opened.

This is a simplified, accelerated water model. A chamber can pass water downhill into available space. Excess leaves via a modelled overflow to the river. Each pool retains water to its sill, and the top stop gates hold back the canal. The decorative canal continuation south of Plaza Bridge is outside the lock simulation. Preservation bonuses cover the Peace Tower, Bytown Museum and Heritage Hall. The additional salvage bonus uses the normal city cash target.

## Atlas and checks

Canadian outlines use [Natural Resources Canada time zones](https://open.canada.ca/data/en/dataset/cb2400fb-aee0-4b58-a88e-e6de32c43c16) projected onto the existing Albers atlas. The generator checks the alignment against Canadian place coordinates.

```sh
curl -fsSL 'https://maps-cartes.services.geo.ca/server_serveur/rest/services/NRCan/Time_Zones_Canada_en/MapServer/0/query?where=1%3D1&outFields=*&outSR=4326&maxAllowableOffset=0.035&f=geojson' -o zones.geojson
node scripts/ottawa-zones.mjs zones.geojson
npm test -- src/world/ottawa.test.ts src/render/atlasZones.test.ts
PHOTO_IDS=gn-6094817 node scripts/atlas-prints.mjs
```

With a local development server on port 5360, `node scripts/drive-ottawa.mjs` runs the stock challenge using normal touch controls from the actual start. It records the route and a replay in `artifacts/ottawa`. The browser profile is disposable and contains six completed regions. `node scripts/capture-ottawa.mjs` photographs the map, with optional camera names such as `Hill`, `Canal` and `Overview`. Capture cameras reposition the rig. The timed drive uses the unmodified stock spawn.

Contains information licensed under the [Open Government Licence – City of Ottawa](https://ottawa.ca/en/city-hall/get-know-your-city/open-data/open-data-licence-version-20) and the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).
