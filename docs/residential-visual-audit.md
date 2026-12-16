# Visual review after residential · 1.0.69

The parking garage is the reference. Its ramps and ribs explain what the building does and still make sense with a corner missing. Judge buildings by silhouette, occupied depth, construction, readable rooms and the way surviving parts meet the ground. Judge small objects at their intended scale.

This pass covers 111 ordinary building packages, 14 site assemblies, 94 separately loaded landmark packages and 245 fixture, prop and vehicle entries. Installed fixtures and their standalone props are separate entries. The review uses the default test-yard variant. For structures the second frame targets the nearest 23% of ground wall cells and lets the simulation settle for 150 ticks. On tall or reinforced buildings the visible result can be slight. The residential comparisons also isolate the ground floor and check eight generated views. A test pad cannot establish in-town spacing, every seed or support strength.

## Proposed branches

The first two groups share the public entrance, roof and room renderers in the 1.0.70 civic branch. Check both groups on the civic block and school grounds. The 1.0.71 response branch covers the seven stations. The estate branch covers the five buildings and their grounds in 1.0.72. Version 1.0.73 covers the working farms and the farmstead. Farm equipment follows in 1.0.74, utilities and storage in 1.0.75 and mixed-use frontages in 1.0.76. Version 1.0.77 covers the six offices and their plaza. Version 1.0.78 covers the eight high-rises. Next are the large-span buildings and site layouts. The lists below are the assets flagged for further work, grouped by the main deficiency. Each group can ship separately. A flag on a recently updated building identifies remaining work even if its other aspects have improved.

### Civic halls · `feature/civic-halls`

Separate public steps, council chambers, roof drums and clock stages. The red clock halls share a silhouette and the small offices read like shops.

`city-hall`, `civic`, `civic-records-tower`, `clock-hall`, `community-hall`, `permit-office`, `post-office`, `township-hall`, `village-hall`.

### Libraries, schools and clinics · `feature/civic-halls`

Give each wing its own daylight, entrance, circulation and section. Deep stacks, exam rooms and classrooms should survive the loss of an outer bay.

`branch-library`, `neighborhood-clinic`, `school-classroom-wing`.

### Response buildings · `feature/response-buildings`

The response branch gives the six lower buildings individual roof sections and the headquarters a stepped crown. Check each motor bay from the ground floor and the dispatch rooms from the level above. The service wagons use existing breakable machine footprints. Outdoor vehicle courts and site circulation remain part of the environmental pass.

`county-sheriff-office`, `district-police-station`, `guard-fob`, `incident-command-post`, `police-headquarters`, `sheriff-substation`, `state-patrol-barracks`.

### Governor’s estate · `feature/governors-estate`

Version 1.0.72 gives the main residence, office wings, lodges, coach house and service conservatory a common architectural vocabulary in each region. The long view runs from the gate, across the carriage court and water, up the steps to the house. A planted perimeter leaves the centre open. The planted borders use the forest renderer and flatten visually under the tracks. Water gardens and paths are surface treatments. They add no collision, objectives or rewards. The original trees and props retain their simulation.

| Family | County 7 example | Real-world reference | Look for in the game |
| --- | --- | --- | --- |
| Atlantic | West Virginia | [Castle Hill, Massachusetts](https://thetrustees.org/place/castle-hill-on-the-crane-estate/) | A formal approach, paired gardens, slate mansard, dormers and two chimneys |
| Southern | Georgia | [Georgia Governor’s Mansion](https://gov.georgia.gov/governors-mansion) | Three-storey colonnade, stacked side galleries and an oval court framed by flowering beds |
| Prairie | Illinois | [Robie House, Chicago](https://www.flwright.org/explore/frederick-c-robie-house) | Wide eaves, brick bands, clerestory and a rectangular basin |
| Mountain | Colorado | [Vikingsholm, Lake Tahoe](https://www.parks.ca.gov/?page_id=1158) | Stone base, timber gables, conifers and irregular pools |
| Villa | Arizona | [Hearst Castle, California](https://hearstcastle.org/tour/cottages-kitchen-tour/) | Terraces, arched openings, tile roofs, an upper lookout and long water channels |

These are original designs. Existing capitol substitutions, including the granite statehouse, keep their own architecture. In the test yard, use the `temperate`, `humid-south`, `great-plains`, `alpine` and `sonoran-desert` climates respectively. Verify each model with the roof hidden and a corner missing. Regional identity follows the county even if its climate differs from the example.

`governors-mansion`, `mansion-admin-wing`, `mansion-garage`, `mansion-gatehouse`, `mansion-service`, `governors-estate`.

### Working farms · `feature/working-farms`

Version 1.0.73 gives the ten buildings separate roof sections, openings and equipment. These are original interpretations of American working buildings. In the asset yard, hide the roof to see the rafters or upper stockroom. Limit the view to the ground floor for the floor plan. On the barn, compare the rear cupola and hay storage before and after breaking the front corner. On the grain elevator, check the two independent bin bases and the common chute mount.

| Reference | Design choices | Generated Sandbox example |
| --- | --- | --- |
| [Puhlman Farm, South Dakota, Wisconsin dairy barn](https://npgallery.nps.gov/GetAsset/941f1330-8d71-4c01-8565-03de23cd64bb/#page=10) | Gambrel section, projecting hay hood, vertical boards, centre aisle and timber haylofts | [Washington County 1](https://permitdenied.app/?mode=sandbox&region=US-WA&county=1&season=summer&weather=clear) |
| [Penn State stable ventilation](https://extension.psu.edu/horse-stable-ventilation) and [stall fronts](https://extension.psu.edu/horse-stall-design) | Four split doors, open upper grilles, troughs, bedding, ventilated ridge | [Iowa County 1](https://permitdenied.app/?mode=sandbox&region=US-IA&county=1&season=summer&weather=clear) |
| [North Carolina milkhouse](https://www.nps.gov/places/milkhouse.htm) | Separate lower cold room, processing vats and pipes, floor drain and bottling line | [California County 1](https://permitdenied.app/?mode=sandbox&region=US-CA&county=1&season=summer&weather=clear) |
| [Northeast agricultural post framing](https://blog.uvm.edu/cwcallah/files/2019/04/NRAES-Pole-and-Post-Buildings-Design-and-Construction-Handbook-NRAES-1.pdf#page=5) | Two broad equipment doors, clear-span trusses, roof lights and machines on the original breakable bases | Iowa County 1 |
| [North Dakota grain elevators](https://www.history.nd.gov/pdf/ND-Studies-Project-Fall-2012.pdf#page=9) | Cooperative headhouse, wall-mounted elevator legs and service walk, metal bin stiffeners and flanged spouts. The smaller feed merchant has a sheltered counter frontage, loading platform and upstairs sack racks. | [Nebraska County 1](https://permitdenied.app/?mode=sandbox&region=US-NE&county=1&season=summer&weather=clear) |
| [NC State greenhouse guidance](https://content.ces.ncsu.edu/extension-gardener-handbook/appendix-e-season-extenders-and-greenhouses) | Side louvers, ribbed panes, raised ridge and growing benches. The garden shop pairs a glazed bay with an opaque sales bay and shaded displays. | Washington County 1 and [Suburb seed 2](https://permitdenied.app/?mode=sandbox&level=suburb&seed=2&season=summer&weather=clear) |
| [Pacific Northwest apple handling](https://ageconsearch.umn.edu/record/309961/files/mrr49.pdf) | Daylit grading shed, roller beds, bins, loading platform and stacked fruit crates | Washington County 1 |
| [Mississippi State broiler houses](https://accessibility.extension.msstate.edu/publications/prepare-broiler-houses-for-summer-weather) | Inlet pads, exhaust fan bank, low partitions, feeder pans and lengthwise feed routes | [County seed 108](https://permitdenied.app/?mode=sandbox&level=county&seed=108&season=summer&weather=clear) |

The separate farmstead assembly connects the existing house, barn, equipment shed and machinery with turning lanes, garden rows, an orchard and a windbreak. Individual generated farm lots get worn approaches and planting where space permits. In v1.0.73, paths and crop marks were surface paint. The additional canopy uses the crushable forest layer. It awards no cash and does not create obstacles. The existing fields, trees, vehicles and props keep their own behaviour.

**Original v1.0.73 review.** The mow initially followed the roof. The [farm equipment update](#farm-equipment--featurefarm-equipment) separates the deck, loads, working parts and planting rows. Machinery, bins and doors break with the original fixtures, staves and cells. The extra pieces share those owners and the existing rubble shapes. G retains the silhouettes and drops fine seams and hardware. The yard site remains widely spaced. Regional planting, frontage circulation and unsupported slabs still need the separate passes below. The matched yard review uses variant 0, seed 65 and the nearest 30% of ground wall cells with 150 settling ticks. County views are intact examples at street and G scale.

`dairy-building`, `farm-equipment-shed`, `feed-store`, `gable-barn`, `garden-center-shop`, `grain-elevator`, `greenhouse`, `orchard-packing-shed`, `poultry-house`, `stable-block`.

### Utilities and storage · `feature/utilities-storage`

Version 1.0.75 follows the equipment through the building. Read the silhouette from G, uncover one floor at a time and cut the near corner away. The garage remains the control.

| Building | American reference | What survives a breach |
| --- | --- | --- |
| Elevated water tower | [Martinsville, Illinois, HAER drawing](https://tile.loc.gov/storage-services/master/pnp/habshaer/il/il1000/il1077/data/il1077data.pdf#page=30) | Four braced legs, access ladder, riser, perimeter walk and riveted bowl. Take one leg, then a second. The bowl tips with the simulated tank. |
| Pump house | [Milwaukee River Flushing Tunnel Station](https://sah-archipedia.org/buildings/WI-01-MI152) | Arched glazing and a vented metal roof over pump and motor sets, valve wheels and a floor trench. |
| Telephone exchange | [New York telephone building](https://www.nyc.gov/html/records/pdf/govpub/2504at%26t_exterior_7-31-06.pdf#page=4) | Paired lights and stepped piers around successive floors of switching frames. Trace rooftop aerials to their bearing sheets. |
| Data hall | [Prineville, Oregon](https://engineering.fb.com/2011/04/14/core-infra/designing-a-very-efficient-data-center/) | Air intakes and fan banks over rows of rack cabinets and service aisles. The nearest bank can go while the next stays up. |
| Public works and campus offices | [Cornelius, Oregon public works](https://www.seallp.com/work/civic/cornelius-public-works) | A public counter and dispatch desks under the stepped office. A lower glazed office changes its colors and entrance identity across the motel, plant, rental yard and data campus. |
| Self-storage | [Middle America Steel construction details](https://middleamericasteel.com/storage-technical-info/) | Four roll-up bays per row, metal dividing walls and different stored loads. Compare the partition and door lines with the standing seams above. |

**Review setup.** Use asset variant 0 and seed 65. For the cutaway breach, remove the nearest 12% of ground cells and advance 24 ticks. For the settled view, use 30% and 150 ticks, or one support for the tower. These structural studies omit loose rubble. The drive through the tower uses the active simulation. In sandbox, check township seeds 1 and 46, county seed 2 and suburb seed 1 at street and G scales.

**Limits.** The new doors, cooling assemblies, handrails and other small parts share existing wall, panel, fixture or tank damage. Fine detail drops away in overview. Surface markings and wheel wear add no collision, salvage or payouts. Service yard spacing, campaign weights, floor support, debris design and the remaining catalog and map passes below are unchanged.

`campus-office`, `data-hall`, `elevated-water-tower`, `public-works-office`, `pump-house`, `self-storage-row`, `telephone-exchange`.

### Mixed-use frontages · `feature/mixed-use`

Version 1.0.76 covers the nine buildings below and the tenant approaches in both `main-street` and `service-station`. The parking garage sets the standard for what remains intelligible with a corner missing. The garage shows its ramps at a glance. Here the equivalent clues are the stairs behind the bread counter, the different floor materials on each side of the brewing room, and the hotel runner ending at the lifts.

| Building | What to look for | Reference and interpretation |
| --- | --- | --- |
| Bakery walk-up | Twin deck ovens and flues, bread case, workbench and flour at the back. A separate entrance, alternating bays, a fire stair and a planted roof mark the flats. | The pale opening surrounds and narrow upstairs entrance in the [Benjamin Greenberg Store and Flats survey, Chicago](https://dnrhistoric.illinois.gov/content/dam/soi/en/web/dnrhistoric/preserve/recordation/il-habs-ck-2019-2.pdf#page=17) informed the division between masonry and green shop joinery. |
| Brick brewpub | The low bar and booths meet a taller production range. Copper kettles, steel vessels, connecting fittings, a bottling line and a floor drain sit below a run of rooflights. | [Milwaukee's Pabst brewery district](https://city.milwaukee.gov/ImageLibrary/Groups/cityDCD/projects/TheBrewery/hdpabst.pdf) suggested adjoining volumes of different heights, a brick stack and the date on a raised parapet. |
| Corner shop | Cut-in door under a copper lantern, red fascia, cold cases, bottle crates, produce and quarry tiles. Follow the room division into the stock area. | The angled door and later alterations in the [Greenberg survey photographs](https://dnrhistoric.illinois.gov/content/dam/soi/en/web/dnrhistoric/preserve/recordation/il-habs-ck-2019-2.pdf#page=22) suggested letting the upper masonry overhang a corner entrance. The diagonal is a visual recess within the existing square collision cell. |
| Corner taproom | A single-storey corner bar, stepped sign band, projecting pint sign, back bar shelves, paired booths, keg area and street tables. | The [Chicago tied houses report](https://www.chicago.gov/content/dam/city/depts/zlup/Historic_Preservation/Publications/Five_Brewery_Tied_Houses_and_One_Brewery_Stable.pdf) inspired the emphasis on the corner and skyline. This version keeps the original low building. |
| Hotel podium | A gold-edged canopy and blade sign lead to patterned stone, a runner, a key rack and lounge chairs. Follow the stair and lift bank to guest rooms, then compare the smaller crown with the ordinary floors. | The first and typical floor plans in the [Detroit Tuller Hotel record](https://tile.loc.gov/storage-services/master/pnp/habshaer/mi/mi0200/mi0247/data/mi0247data.pdf#page=22) guided the grouping of reception, vertical circulation and rooms on either side of a corridor. |
| Laundry lofts | Closely divided mill windows, dark ties, roof monitor and a stave tank above rows of round-front machines, supply risers, drains and a folding table. | [Wisconsin Wagon Company Factory, Madison](https://npgallery.nps.gov/GetAsset/1468b7e6-e5f8-414f-8313-4ee8c8c6d60f#page=13) informed the repeated industrial bays and the distinction between old structural piers and newer fittings. |
| Market apartments | Striped fronts, boxed produce, pantry shelves, a double checkout and delivery stock. Compare the balconies, window treatments and stair landings above. | The [National Park Service storefront diagrams](https://www.nps.gov/orgs/1739/upload/preservation-brief-11-storefronts.pdf#page=2) show how the transom, shopfront framing, bulkhead and signboard sit beneath the lintel. These layers also explain what stays up after glazing fails. |
| Rivertown | Iron gallery, dated red parapet, timber floor, service shutters, shelves, cooler and back stock. Open the near corner to see the frame against the old wall. | The gallery over a remodeled commercial frontage in [Maylie's Restaurant, New Orleans](https://npgallery.nps.gov/GetAsset/d36dbf20-63e1-46aa-8cd7-0e212f2abf66#page=5) informed the deep shade, fine uprights and arched upper openings. |
| Storefront | The address selects books, a deli, flowers or a small market. Inspect the fittings and front doors as well as the fascias. Station shops keep the market fit-out. | The inventory in the [Forest Downtown Historic District, Mississippi](https://npgallery.nps.gov/GetAsset/6a4c71fe-93db-4ee7-b5c0-685ae33758db#page=13) suggested mixing replacement metalwork and awnings with older masonry and parapets. |

These are original procedural drawings. Dates on the fronts are fictional. The references informed proportions, circulation and materials. No photographic assets ship in the game.

**Ownership and limits**

- The response kit and asset camera install the same drawing functions. Finishes and tenant variations derive from address and floor. Distinct wall runs and roof panels retain the existing visibility, fading and damage paths. The distant view simplifies small fittings. Warm panes go dark with the building's power.
- A damaged shop bay drops the display glass and shade before the lintel. Each fire stair flight requires intact mounting cells on two landings. The sign, bay window, outdoor furniture and service fittings share their wall's lifetime. Copings, rooflights, the loft tank and stacks follow a single moving roof panel. Existing mechanical units retain their own mounts. None of the applied ornament grants a second salvage award.
- Fixtures on the three detailed storeys retain their collision, damage, salvage and fragment paths. Higher cutaways draw the authored plan on demand and lose fittings when supporting tiles disappear. These upper furnishings, decorative lift doors and posts have no independent physics. A missing slab or roof releases the posts. The floor finish on the ground may remain as a foundation scar.
- Retail glass suggests depth using merchandise and translucent glints. It does not provide a live view through the whole shop. The smallest shops share their aisle footprint. The brewery upper volume is a production hall. The fixed camera reveals service faces most clearly in section. Long cantilevers, simultaneous floor drops, repeated guest rooms, coarse debris and the abrupt transition to a moving shell on core buildings remain visible. Revisit them in the destruction and fixture passes.
- Street contacts here cover entrances, paving, drains and the two site approaches. Repeated setbacks, isolated parking pads and gaps between buildings remain for the density and environmental passes.

**Review recipe**

Compare the 1.0.75 production renderer at `190f2eb` and the branch with yard seed 65, variant 0, clear summer midday. Match the camera between builds. For sections, hide the roofs and near walls of the selected storey and reveal the rooms. For destruction, strike roughly 11%, 32%, 78% and finally all near ground cells in order, opening an upper wedge at the second stop. Advance the simulation by 34, 42, 22 and 530 ticks, using 151 ticks at the third stop on a core. Clear transient particles for the stills. Inspect the garage with the same sequence. The film uses actual blade input on a directed approach, with a moving camera and an original effects mix.

Compare village 1, township 4, suburb 1, borough 4 and downtown 2 at street scale and G. Also inspect Chicago and Philadelphia, a snowy Seattle and borough 1, and evening studies of Slidell and downtown 1. The evening studies use the game's village lamp layer over an overcast scene for both versions. The sandbox link reproduces the overcast map. The lamp overlay is specific to the comparison. Check individual destinations by their own links, since a region's default downtown can be a different city. The dense-city test now loads this artwork on seed 19, which has eight relevant buildings. Its draw timings measure CPU work in the test harness, not GPU frame rate.

`bakery-walkup`, `brick-brewpub`, `corner-shop`, `corner-taproom`, `hotel-podium`, `laundry-lofts`, `market-apartments`, `rivertown`, `storefront`.

### Offices · `feature/office-blocks`

Version 1.0.77 covers all six offices, the three buildings of `office-pair-plaza` and the test slab on Home Yard Pad F. Begin on Downtown seed 1, where all six silhouettes appear together. In the plaza, follow one paving joint from the west tower to the operations wing. The east and west towers have **separate foundations**. Each has a low entrance canopy. The court between them is paving, with the existing shrubs, transformer and table.

| Building | What to look for | Reference and decision |
| --- | --- | --- |
| Twin office building | Graphite fins, bronze bands, a recessed door pair and the grid carried through to the lobby. Check the dispatch screens, racks and executive conference tables. | The projecting steel and granite plaza at the [Chicago Federal Center](https://www.gsa.gov/real-estate/explore-historic-buildings/find-a-historic-federal-building/federal-center-chicago-il) informed the vertical shadow lines and the continuous entrance paving. [Seagram construction photographs](https://archeyes.com/seagram-building-new-york-mies-van-der-rohe/) helped separate the perimeter frame from the glass as the tower opens. |
| Office slab eight | The horizontal green strips cover the floor edges. Pale mullions turn the corner. Follow the transition from reception to the service corridor and the quieter workstations upstairs. | [SOM's Lever House restoration](https://www.som.com/story/lever-house-restoration/) and [lobby photographs](https://arquitecturaviva.com/works/renovacion-de-la-lever-house-de-nueva-york) suggested metal-clad columns, low seating and contrasting floor strips. [Curtain wall section M4.03](https://www.floridabuilding.org/upload/PR_Instl_Docs/FL20149_R6_II_FL20149%20AD17-32%20REV04.28.2022%20_SS.pdf#page=25) distinguishes the opaque spandrel, clear glass and projecting cap. |
| Office compact twelve | Slender rust-colored piers, diamonds under the sashes, arched heads and round attic openings beneath a deep cornice. Ledger shelves occupy the side room. | The [1965 HABS south cornice photograph, Guaranty Building, Buffalo](https://npgallery.nps.gov/GetAsset/79fdf08a-24a8-41c8-88fe-73c86c1056b4/#page=8) guided the shift from repeated windows to circular openings and a strong top edge. |
| Office stepped ten | Fluted pale piers, green spandrels, two setbacks and higher fins at the crown. The lift and stair stack continues through the smallest floor plate. | The [Long Distance Building designation, New York](https://s-media.nyc.gov/agencies/lpc/lp/1747.pdf#page=13) informed the linear ornament on the receding wings. The light masonry and green metal are a new palette. |
| Stepped office block | Deep horizontal sunshades, warm soffits, long runs of planting and a coffee counter on the first level of each setback. | [Weyerhaeuser headquarters in Federal Way](https://www.som.com/projects/weyerhaeuser-corporate-headquarters/) suggested making the terrace edge a planted line visible above the glazing even from the district camera. |
| Mid-rise office slab | Pale concrete brows, orange blinds and a narrow slot at the service end. Look for the rooflights, plan drawers, blue drawing sheets and straightedges. | The [GSA study of Breuer's HUD headquarters](https://www.gsa.gov/cdnstatic/PerimeterSecurity_Revised_Report_060209.pdf#page=20) prompted a deeper shadow beneath each precast projection. |

**Plans and construction**

The [Ralston Purina headquarters plan and cutaway](https://www.usmodernist.org/AF/AF-1971-01-02.pdf#page=54) show a work floor, service spaces and ceiling distribution. The [230 Park Avenue survey plan](https://www.nyc.gov/assets/lpc/downloads/pdf/presentation-materials/20220719/230-Park-Avenue.pdf#page=13) helped in reading the elevator bank as an organizing element. These are references for the drawings. The six existing packages still determine the cell grid, setbacks and fixture footprints.

The occupied-storey renderer loads with the response kit and the asset camera. It selects the mixed-use or office artwork for an address. Office glass uses the existing daylight and outage state. The mullion spacing and reflection pattern stay registered to the original bay when the wall splits around the machine. The overview omits the smallest details. Roof membranes, drains, screen panels, cornices and terrace planting use the individual roof panel's moving coordinates. Existing mechanical units retain their own supports and drop paths.

**Destruction and limitations**

- The street visibility check used to fade a whole tower when just the blade entered the front facade. It now looks ahead only for a blade passing behind a building. A hidden driver still triggers the usual visibility check. This applies to all tall buildings.
- A cracked cell sheds its glass and canopy, leaving the frame. Breaching that cell clears the bay. Tie ends and a hanging ceiling channel follow a surviving slab above a lost wall. Stair flights check the next landing or their roof. The edge posts need a surviving wall and ceiling. These applied parts share their hosts and have no extra salvage.
- Three storeys retain simulated desks, cabinets and partitions with the original hit boxes, damage, fragments and scoring. The visible arrangement changes with the building, room and floor. Higher suites come from a cached plan for one exposed floor. A missing supporting tile suppresses its fittings. The high furniture, elevator surround and stairs are visual and do not collide or pay separately.
- The garage still explains its ramp better than an office explains the route behind an opaque core. The floor plate retains four principal furniture positions and a service strip. The reflection is a drawn layer. The glass opening does not create a new collision path before the wall fails. Wide overhangs, unbroken lower slabs and the abrupt change to one translating shell per floor during the core drop need the dedicated structural pass. The plaza could use more activity at its edges in the site and density passes.

**Review recipe**

Use the 1.0.76 baseline at e1f6426, seed 65, variant 0 and clear summer midday for each isolated asset and the plaza. The section camera hides the roof and the near walls of one storey. Compare every storey, including the twelfth. Four ordered strikes remove about 11%, 32%, 78% and then all of the ground perimeter, with a shallow upper corner cut at the second stop. Advance 34, 42, 151 and 530 ticks, using 22 ticks at the third stop for the garage. Clear transient particles only for the staged stills. The three extra corner frames first crack three bays, then show the opening and the slab edges. The paired drives keep blade, throttle, camera and particle effects.

Check the garage and the 1.0.76 hotel as controls. Use Home Yard range tiers 2 and 3 for Pad F, Borough 4 and snowy Borough 1, Downtown 1 and the evening study of Downtown 19. The latter uses village lighting over overcast weather. The direct sandbox link opens the overcast scene. Compare the ten regional downtowns at street scale and G. Use the Pittsburgh and Vancouver destination links for the named office sites. The films use two directed drives. The final tower approach follows previous bulldozer passes at the service faces. No property of a saved career is changed by these tests.

`mid-rise-office-slab`, `office-compact-twelve`, `office-slab-eight`, `office-stepped-ten`, `stepped-office-block`, `twin-office-building`.

### High-rises · `feature/skyline`

`apartment-tower`, `crown-apartments`, `needle-office`, `plaza-office-tower`, `residence-tower`, `setback-office-tower`, `twin-residence`, `union-tower`.

Version 1.0.78 covers all eight types below. The comparison starts with 1.0.77 at `5d8b86f`. The old towers shared a small window grid or repeated an apartment balcony up a blank side wall. The design test is to identify the tower from the roof, the middle of the shaft or the first two floors. A fourth test removes a single corner bay.

| Building | What to inspect | Architectural reference and adaptation |
| --- | --- | --- |
| Apartment Tower | Brick panels between buff corner piers. Casements have deep lintels, projecting sills, occasional air conditioners and two balcony stacks. Open floor seven for a furnished apartment and the original stair. | The [240 Central Park South survey, photographs on pp. 24–29](https://s-media.nyc.gov/agencies/lpc/lp/2116.pdf#page=29) guided the meeting of a continuous masonry corner, horizontal steel windows and inset residential terraces. The game block keeps its own red brick and square plan. |
| Crown Apartments | A shop podium, arched balcony edges, a broad open terrace and a short screened lantern. Compare the retail floor with the paired flats above floor three. | The [Marina City tower study and plans](https://static1.squarespace.com/static/5a66103cf14aa1a6716a93e6/t/5a70a78be2c483f31994658e/1517332373223/Marina_City_Final_Report.pdf#page=18) and [Goldberg drawings](https://archive.artic.edu/ryerson/goldberg/4) show a ring of deep outdoor rooms. Here each scallop spans two bays of a rectangular building. |
| Needle Office | A blue 26-storey shaft over a low hall. Four crosses on each visible face, screened transfer floors and two striped aerials. The steel behind a cracked pane differs from the broken bay next door. | The [exterior frame of 875 North Michigan Avenue](https://www.som.com/projects/875-north-michigan-avenue-formerly-john-hancock-center/) informed the six-storey diagonals. Each flange ends at a cell boundary so a missing panel cuts the line. |
| Plaza Office Tower | White piers stand off the green curtain wall. A deep lip casts a second line over the entrance. The paving joints carry the column spacing to the court. | The [One Chase Manhattan Plaza survey, pp. 19–20](https://s-media.nyc.gov/agencies/lpc/lp/2294.pdf#page=20) shows a glazed lobby behind the rows of columns and stone paving at the approach. The game keeps the court shallow to leave room for the street. |
| Residence Tower | Blue glazing, curtains and pale freeform concrete balcony edges with metal pickets, planting and a small roof pool. Compare successive storeys at the same corner. | [Studio Gang's Aqua construction photographs and diagrams, pp. 10–18](https://www.studiogang.com/wp-content/uploads/reveal-aqua-tower-lr.pdf#page=15) show the variations in slab projection and the fine dark rails. The game samples the edge by storey and bay, keeping both sides of a joint aligned. |
| Setback Office Tower | A fluted entrance, warm stone piers, dark punched windows and chevrons above the shoulders. The plate narrows after floors four and fourteen. A green pavilion and finial occupy a free roof panel. | The [Cities Service Building photographs, pp. 16–17](https://s-media.nyc.gov/agencies/lpc/lp/2441.pdf#page=16) informed the tall narrow crown and the concentration of relief at the entrance and setbacks. |
| Twin Residence | Two green roof pavilions rise above a central glazed reveal. Compare the three suites with the paired crown and the full-width plate exposed during collapse. | The [Eldorado survey, pp. 8 and 10](https://s-media.nyc.gov/agencies/lpc/lp/1521.pdf#page=8) shows the rhythm of paired tops over one body. These remain parts of a single destructible building. |
| Union Tower | Cobalt glazing, a metallic service band, shop awnings, shared tables and workstations above the broad podium. Compare the last floor with the equipment below the roof screen. | The projecting mullions and separate service volume at the [Inland Steel Building](https://www.som.com/projects/inland-steel-building/) suggested a contrasting vertical strip. The strip sits within the existing footprint. |

**Where to look**

The standard building yard takes `?testAsset=building:needle-office&seed=65`. The `?tower=1` shortcut selects Union Tower, a yard and catalog original with zero zone weights. The eight IDs have no separate packaged site assembly. The other seven appeared across 183 tower placements in 17 captured map scenarios, including downtown, borough and regional variants. Austin, Seattle, Omaha and Honolulu use high-rises in their fill zones. Pittsburgh places Fifth Avenue Place, Gulf Tower and BNY Mellon Center. Vancouver includes the Burrard tower. Local wall treatments still draw over intact upper bays. Compare neighbouring buildings and full-map edges in G, particularly on the Seattle slopes and around the Vancouver waterfront.

**Construction and loss**

The response kit, test camera and benchmark register the same drawing code. Each bay uses the authored rectangle for its level. The shaft profile, blinds and highlights stay registered when a run splits. A crack tears the glass away from the frame. A breach removes the local canopy, balcony strip, guard and brace. The cut shows slab returns, ties and ceiling channels. The actual core piers use their collision boxes. A crown chooses its mounting site around existing rooftop fixtures once. It never jumps to another panel when the supporting piece falls.

Floors one through three keep their simulated fixtures, collision, damage, movement and salvage. On an exposed higher level the renderer derives a room plan, checks every support tile and skips a missing landing. The extra fittings are visual. The shared section renderer reserves fixture space before adding seating, counters, service lockers and mechanical plant. A planned staircase takes precedence over a second flight. No floor plan, support threshold, replay input, economy or generation rule changes.

**Comparison and remaining work**

The review set contains 473 matched pairs. All 174 tower floors, eight exteriors, shaft and roof details, entrances, ordered damage stages, close and low-angle corner cuts, four six-frame blade runs and 17 map scenarios are included. The 53 unchanged control pairs cover the parking garage, hotel podium, compact terracotta office and three-building office plaza. The directed stills clear transient particles. The low angle uses a shallower projection in the capture harness. The game and both films use the normal isometric view. The evening study uses overcast light and the village lamps. The drives keep actual blade contact and debris.

The simulation can hold long slab edges after a corner opens. During final failure the core still lowers whole storeys together. The moving shell shows broken glazing, interrupted bracing, slab edges and exposed roof seams. Individual bolts, planter boxes and rail segments share their hosts. They do not produce separate salvage. The skyline shadow still represents the main volume. Narrow aerials and individual railings have no independent shadows. At street scale some large neighbours hide the approach. Keep these limits in the structural integrity, density, continuity and final lighting passes.

### Large-span buildings · `feature/large-span-interiors`

Version 1.0.79 covers the seven buildings below. Start with the change from a long, low cross-dock to three brick loft floors. The roof, loading edge and contents should each identify the building even when the other two are missing.

#### Plans and photographs

These references informed the proportions and arrangement of the new procedural artwork. The game keeps its existing footprints and collision volumes.

| Building | Study | Adaptation |
| --- | --- | --- |
| `cold-storage-depot` | [Cold Creek, San Antonio, floor plan](https://coldcreeklp.com/wp-content/uploads/2022/03/Cold-Creek-Solutions-San-Antonio.pdf#page=5) | The continuous dock and adjoining cold rooms suggested the insulated loading line, blue thresholds and parallel runs of glazed cases. Reserve the original chiller and condenser sites before laying out the pipe runs. |
| `freight-transfer-depot` | [Air Commerce, Vandalia, cross-dock plan](https://www.icpllc.com/wp-content/uploads/2014/05/Air-Commerce-cross-dock-Brochure.pdf#page=2) | Keep the narrow transfer floor open between the receiving shutters and the four road doors. Put the rollers, parcel groups and guards on the two existing machine bodies. |
| `furniture-showroom` | [San Francisco Planning, storefront survey, Leeds Shoes photograph](https://default.sfplanning.org/Preservation/nbh_comm_building_hrs/hp_NCD_Storefronts_HCS.pdf#page=98) | Turn the canopy and low display plinth around the glazed corner. Use the strip of reflected light above the merchandise to separate it from the transom. Group the four room displays on a timber floor. Mucho Torque uses a tire display and workshop stock on the same plan. |
| `logistics-hub` | [Frampton, Anderson terminal and office](https://www.frampton.construction/uploads/pdfs/Frampton-LTL-Brochure-Reduced.pdf#page=9) and [Louisville dock interior](https://www.frampton.construction/uploads/pdfs/Frampton-LTL-Brochure-Reduced.pdf#page=18) | Break the rhythm of the six loading bays with the raised glazed office. The dispatch wall carries route boards, paired screens and filing drawers. The fitted benches and consoles disappear when their wall or floor tile goes. |
| `recycling-shed` | [Sunset Park, tipping floor and processing sections](https://www.selldorf.com/wp-content/uploads/2015/04/3_14-Architectural-Record.pdf#page=4) and [Selldorf site photographs](https://www.selldorf.com/projects/sunset-park-material-recovery-facility) | Use the high light, exposed end bracing and separation of tipped and sorted material to distinguish the feed hoppers, roller beds, strapped bales and storage. |
| `steel-warehouse` | [Library of Congress, HAER HI-79-A, Kahului Cannery storage photographs](https://www.loc.gov/resource/hhh.hi0854.photos/?st=gallery) | Carry a glazed monitor over the workshop, with small exhausts behind it. Red web members line up across the section above the press and metal racks. |
| `warehouse` | [New York City Landmarks Preservation Commission, Eberhard Faber historic district photograph](https://s-media.nyc.gov/agencies/lpc/lp/2264.pdf#page=22) | Light piers, multi-light industrial sash, inset brick panels and sill bands make it possible to count the floors through a partial breach. A raised flue and green roof light mark the stock loft. |

#### Attachments and failure

- The renderer reads the actual loading cells, shutter spans and sign mounts, including resized legacy lots. Each door panel carries its own part of the seal, bumper, leveler and visor. Brick loses courses, a metal skin folds back and a damaged shutter leaves a twisted rail. Display reflections disappear with the pane. Ground stripes and tire wear stay on the apron.
- Each sheet carries one length of web, its purlins, roof skin and local additions. The roof plane comes from the clipped vertices. Its pitch, sag and fall transform apply to the attachments. A missing bearing loses its shoe. A wide sign requires all of its original mounts. Gear paints after the supporting sheet even where the depth of a long case moves that sheet forward.
- The cases, racks, rollers, sorting machines, partitions, desks and room displays use their original movable fixtures and supports. Losing the last supporting tile removes the contact shadow as well. No new collision, salvage, generation, progression or replay state. No independent stress calculation for the web members.
- The simulation can still hold a sheet or a long fixture at one end. Wide floor remnants can look too thin, and tipped sheets flatten as they land. The largest hall looks shallow beside the scale of its roof. Follow these cases in the structural integrity and destruction readability pass. Preserve the work on density, environmental detail, map edges and final polish below.

#### Repeat the comparison

Use 1.0.78 at `5c7d403` as the baseline. Match variant 0, seed 65, clear summer midday, camera position and zoom. Lift the roof skin to inspect the frame. Lift the near walls for the ten floor views. Compare the first opening, deeper cut, advanced failure and settled debris in order. The close studies add a lighter initial hit. The alternate low camera compresses ground depth equally on both sides for inspection only. Staged stills clear temporary particles. Six physical drives keep the driver, particles and identical timed inputs.

- Check `contractor-yard` around the freight terminal and `factory-works` around the steel workshop. The parking garage, sawtooth factory, compact twelve-storey office and Needle Office supply 71 unchanged control views.
- Check Brick, the steel demo, all five home village stages, Township 27, 52, 56 and 61, Borough 1 and 4, and Downtown 2. Include golden hour, winter snow and the overcast lamp study. Check Kahului, Milwaukee, Las Vegas, Los Angeles, Omaha, Duluth, Pittsburgh and St. John's at street scale and in G. The western lots in Borough and Township show the existing edge condition.
- The 22 map and progression selections contain 57 occurrences across four types. Repeated lots count once per stage. Cold storage, logistics and recycling have zero ordinary zone weights and were inspected in the test yard. The Duluth county alias and the second stage-five profile reproduced their originals and are omitted from the 307 pairs.
- Run the usual Downtown 19 benchmark and the second Downtown layout at seed 2, with two loft warehouses. Inspect the 160 roof sections in the logistics yard separately. Keep the initial game and individual bundle limits intact.

### Site layouts · `feature/site-frontages`

Test in a generated street. Separate buildings on the test pad leave long gaps. Connect entrances, lot edges, parking, shade and service paths without blocking the dozer.

`civic-block`, `contractor-yard`, `edge-campus`, `factory-works`, `farmstead`, `governors-estate`, `main-street`, `office-pair-plaza`, `roadside-motel`, `rowhouse-court`, `school-grounds`, `service-station`, `storage-business`, `suburban-block`.

## Regional landmarks

Check the real county placement as well as the yard. Reuse the strong independent silhouettes where they exist. Several distinctive monuments still sit on generic, empty foundations.

### Landmark halls and churches · `feature/landmark-halls`

Build the missing drums, spires, arcades and lit entrance sequences. Several domes still read as stepped rectangular roofs. Carry structure through the interior.

`adler-planetarium-dome`, `bisbee-library`, `cabildo-arcade`, `cecilia-twin-spire-cathedral`, `duluth-central`, `field-museum-hall`, `grand-concert-hall`, `granite-statehouse`, `iolani-palace`, `josaphat-dome-basilica`, `joslyn-marble-museum`, `milwaukee-central-library`, `mission-hall`, `nl-government-house`, `painted-church`, `presbytere-hall`, `shedd-aquarium-rotunda`, `spring-city-hall`, `st-louis-cathedral`, `sunset-granite-capitol`, `university-main-tower`, `volcano-capitol`, `washington-place`.

### Historic streets and hospitality · `feature/landmark-streets`

Recover courtyard galleries, marquee profiles, street stairs and differentiated hotel wings. Break up long elevations and partition empty shells.

`bellagio-crescent-resort`, `cabot-tower`, `caesars-forum-palace`, `copper-queen-hotel`, `creole-court`, `duluth-market`, `frank-grimes-bowling`, `gower-terrace`, `hollywood-movie-palace`, `market-hillclimb`, `mega-beaver-travel-plaza`, `muheim-block`, `pabst-theater-hall`, `pink-palace-hotel`, `pontalba-house`, `public-market-arcade`, `river-mart`, `southcott-row`, `venetian-campanile-resort`, `vine-record-studios`.

### Waterfront and production landmarks · `feature/landmark-waterfront`

Give each shed, pier, furnace or terminal its own frame, roof section and service edge. Separate tanks and rails from the building at failure.

`aquarium-pier-shed`, `beach-pavilion`, `blast-furnace-works`, `bluff-retaining-wall`, `brewery-brickworks`, `colman-ferry-terminal`, `crater-rim-bunker`, `curiosity-pier-shed`, `deco-power-plant`, `garden-glasshouse`, `giant-water-tower`, `mill-smokestack`, `navy-pier-hall`, `pittsburgh-freight`, `riverfront-grain-elevator`, `sugar-mill`, `terminal-grain-coop`, `union-station-terminal`, `valley-rice-mill`, `vancouver-sails`, `vancouver-station`.

### Landmark towers · `feature/landmark-towers`

Build recognizable crowns, setbacks and bases at city scale. Check the wedge, lattice and tapered forms at both zoom extremes and after sequential base loss.

`aloha-tower`, `bunker-hill-tower`, `chrysler-spire-tower`, `empire-state-tower`, `first-national-step-tower`, `flatiron-wedge`, `folded-crown-tower`, `hancock-taper-tower`, `one-world-tower`, `pittsburgh-glass`, `smith-pyramid-tower`, `strat-needle-tower`, `vancouver-lookout`, `willis-bundle-tower`, `wilshire-sail`, `woodmen-grid-tower`.

### Special structures · `feature/special-structures`

Keep distinctive mechanisms. Improve the plain plinths, anchor joints, entry scale and transitions into ground or water. Check toppling and support loss separately.

`desert-orb-arena`, `fan-roof-ballpark`, `kerrey-cable-footbridge`, `lakefront-wing-museum`, `liberty-statue`, `linq-observation-wheel`, `luxor-glass-pyramid`, `luxor-sphinx`, `moonlight-tower`, `paris-lattice-tower`, `saucer-needle-tower`, `science-center-arches`, `vegas-welcome-sign`, `waterfront-great-wheel`.

## Supporting assets

### Farm equipment · `feature/farm-equipment`

The v1.0.74 follow-up to [working farms](#working-farms--featureworking-farms) covers the eight yard props below and both farm vehicles. The tine implement rides on a braced drawbar, the bin has a ladder and sheet seams, and the pump has a trussed tower and multi-vane rotor. The trough and tank show their water level. The hay roll has a wound end and the square stack has exposed ties. Cab fittings, lugged tires and the tractor stack or combine reel, hopper and unloading auger follow the existing deformable vehicle parts.

- **Prop damage.** Test a glancing hit before the final push. A pump vane section, bin ladder, implement lid or solar section leaves at half strength. Each uses a piece from the existing breakup recipe, including on a single fatal hit. Other small fittings and vehicle details still share their parent's damage and collision shape. Bales from the loft and fragments on the ground are pushable debris.
- **Hayloft.** The 8 × 10 gambrel barn carries twenty three-cell wood bays, each bearing on its side wall. A peeled roof leaves the deck standing. Break the supports and look for the load to slide free, then the joists to land. A loaded bay releases one hay bundle for its stacks. This partial deck shields the stalls below and leaves a two-cell aisle. It does not introduce a drivable upper storey or change collapse rules elsewhere.
- **Site.** The three farmstead beds and two traffic lanes record track marks and blade cuts without entering the field objective list or paying out. The existing orchard and windbreak use the flattenable cover layer. Wider farm placement, regional planting and roadside circulation remain for the density and environment passes.
- **Review.** Use seed 65 and variant 0 in the yard. Compare intact, turned and hit machines, a single swath through the beds, both floor cuts and the same settled wall breach as above. Check Washington and Iowa county 1 at street and G zoom.

`prop:farm-implement`, `prop:grain-bin`, `prop:hay-bale-round`, `prop:hay-bale-square`, `prop:solar-panel`, `prop:stock-tank`, `prop:water-trough`, `prop:windpump`, `vehicle:combine`, `vehicle:tractor`.

### Back-of-house equipment · `feature/service-equipment`

Show doors, feet, vents and service lines at the scale of neighboring docks. Make tanks and racks distinct in silhouette.

`prop:backup-generator`, `prop:bollard`, `prop:crate-stack`, `prop:dumpster`, `prop:dumpster-corral`, `prop:fuel-pump`, `prop:grease-trap`, `prop:hvac`, `prop:ice-merchandiser`, `prop:loading-dock-bumpers`, `prop:pallet-stack`, `prop:propane-exchange-cage`, `prop:propane-tank`, `prop:transformer-pad`, `prop:utility-cabinet`, `prop:vending`.

### Interior fixtures · `feature/fixture-depth`

Give the basic furnishings support legs, use surfaces, recesses and distinct materials. Check both the freestanding prop and its installed counterpart.

`fixture:interior-bed`, `fixture:interior-cabinet`, `fixture:interior-checkout-register`, `fixture:interior-commercial-oven`, `fixture:interior-counter`, `fixture:interior-dairy-vat`, `fixture:interior-diner-booth`, `fixture:interior-display-fridge`, `fixture:interior-examination-table`, `fixture:interior-filing-cabinet`, `fixture:interior-fridge`, `fixture:interior-machine`, `fixture:interior-office-desk`, `fixture:interior-pallet`, `fixture:interior-partition`, `fixture:interior-pinsetter`, `fixture:interior-rack`, `fixture:interior-radiator`, `fixture:interior-school-desks`, `fixture:interior-shelf`, `fixture:interior-sofa`, `fixture:interior-staircase`, `fixture:interior-table`, `fixture:interior-theater-screen`, `fixture:interior-theater-seats`, `fixture:interior-toilet`, `fixture:interior-vehicle-ramp`, `fixture:interior-washer-dryer`, `prop:interior-bed`, `prop:interior-cabinet`, `prop:interior-checkout-register`, `prop:interior-commercial-oven`, `prop:interior-counter`, `prop:interior-dairy-vat`, `prop:interior-diner-booth`, `prop:interior-display-fridge`, `prop:interior-examination-table`, `prop:interior-filing-cabinet`, `prop:interior-fridge`, `prop:interior-machine`, `prop:interior-office-desk`, `prop:interior-pallet`, `prop:interior-partition`, `prop:interior-pinsetter`, `prop:interior-rack`, `prop:interior-radiator`, `prop:interior-school-desks`, `prop:interior-shelf`, `prop:interior-sofa`, `prop:interior-staircase`, `prop:interior-table`, `prop:interior-theater-screen`, `prop:interior-theater-seats`, `prop:interior-toilet`, `prop:interior-vehicle-ramp`, `prop:interior-washer-dryer`.

### Yards and leisure · `feature/yard-props`

Improve ground contact, material splits and thin supports. Test at lot scale before repeating in rows. Several bins, seats and sheds still read as single blocks.

`prop:bicycle`, `prop:birdbath`, `prop:boat-trailer`, `prop:boxes`, `prop:chain-fence`, `prop:clothesline`, `prop:condenser`, `prop:cooler`, `prop:fence`, `prop:fire-pit`, `prop:flamingo`, `prop:flower-border`, `prop:garden-bench`, `prop:gnome`, `prop:goal`, `prop:grill`, `prop:hedge`, `prop:hoop`, `prop:hot-tub`, `prop:ladder`, `prop:lounger`, `prop:lumber`, `prop:mailbox`, `prop:paddling-pool`, `prop:patio-chair`, `prop:picnic-table`, `prop:planter`, `prop:rail-fence`, `prop:rain-barrel`, `prop:raised-bed`, `prop:recycling-bin`, `prop:sandbox`, `prop:shed`, `prop:smoker`, `prop:sofa`, `prop:tires`, `prop:tool-chest`, `prop:topiary`, `prop:trash-can`, `prop:wheelbarrow`, `prop:woodpile`, `prop:workbench`, `prop:yard-sale`, `prop:yard-sign`.

### Street and harbor furniture · `feature/street-utilities`

Resolve posts, curbs, joins and bases. Break up flat utility solids and large uninterrupted screens, then place along real service edges.

`prop:barricade`, `prop:billboard`, `prop:bridge-pier`, `prop:camera`, `prop:canal-wall`, `prop:chain-link-gate`, `prop:fire-hydrant`, `prop:fruit-stand`, `prop:fuel-bladder`, `prop:fuel-bowser`, `prop:guardrail`, `prop:harbor-fuel-tank`, `prop:jersey-barrier`, `prop:light`, `prop:loi-dike-gate`, `prop:molasses-tank`, `prop:monorail-pylon`, `prop:mooring-bollard`, `prop:outrigger-canoe`, `prop:pier-crane`, `prop:pool-coping`, `prop:power-pole`, `prop:sandbag-wall`, `prop:sawhorse`, `prop:shave-ice-stand`, `prop:spotter-station`, `prop:stop-sign`, `prop:surfboard-rack`, `prop:tiki-torch`, `prop:traffic-barrel`, `prop:transformer`.

### Vegetation and terrain · `feature/regional-landscape`

Vary canopy tiers, trunk lean, shrub spread, geology and ground contact. Preserve clear space around roads and writable lots.

`prop:basalt-boulder`, `prop:basalt-crag`, `prop:basalt-rock`, `prop:granite-boulder`, `prop:granite-rock`, `prop:lava-boulder`, `prop:lava-crust`, `prop:sandstone-boulder`, `prop:sandstone-rock`, `prop:agave`, `prop:banana-plant`, `prop:banyan`, `prop:citrus-tree`, `prop:coconut-palm`, `prop:coffee-shrub`, `prop:creosote-bush`, `prop:desert-palm`, `prop:hibiscus`, `prop:joshua-tree`, `prop:macadamia-tree`, `prop:mango-tree`, `prop:mature-tree`, `prop:mesquite`, `prop:naupaka`, `prop:oak`, `prop:oak-sapling`, `prop:oak-shrub`, `prop:palmetto-scrub`, `prop:papaya-tree`, `prop:pine`, `prop:pine-sapling`, `prop:pine-shrub`, `prop:plumeria`, `prop:prickly-pear`, `prop:sabal-palm`, `prop:sagebrush`, `prop:saguaro-cactus`, `prop:sapling`, `prop:shrub`, `prop:ti-plant`, `prop:yucca-scrub`.

### Vehicles and transport · `feature/traffic-silhouettes`

Replace block bodies with cabs, inset windows, axles and distinct bed profiles. Preserve simulation dimensions and wheel contact.

`vehicle:box-truck`, `vehicle:boxcar`, `vehicle:bus`, `vehicle:car`, `vehicle:combine`, `vehicle:dot-dump-truck`, `vehicle:excavator`, `vehicle:forklift`, `vehicle:freight-locomotive`, `vehicle:guard-humvee`, `vehicle:guard-troop-truck`, `vehicle:hatchback`, `vehicle:monorail-car`, `vehicle:panel-van`, `vehicle:pickup`, `vehicle:police-cruiser`, `vehicle:skid-steer`, `vehicle:state-ferry`, `vehicle:state-interceptor`, `vehicle:tactical-van`, `vehicle:tank-car`, `vehicle:tractor`, `vehicle:tractor-trailer`.

## Keep as references

- Benchmark — `parking-garage`.
- Residential work to retain — `avenue-apartments`, `boarding-house`, `colonial`, `corner-apartments`, `cottage`, `courtyard-apartment`, `courtyard-midrise`, `detached-garage`, `farmhouse-rear-wing`, `fourplex`, `garden-apartment-block`, `manufactured-home`, `motel-room-block`, `porch-house`, `ranch`, `rowhouse-unit`, `side-by-side-duplex`, `stepped-apartments`, `stepped-house`, `terrace-apartments`, `walkup`, `walkup-block`. The four tallest models are included in the skyline work above for their distant profiles. The porch-house garage face uses the original low wing. A functioning vehicle bay would require a separate floor plan and collision review.
- Other assets with no standalone rebuild scheduled — `auto-repair-shop`, `bakery`, `bowling-alley`, `contractor-workshop`, `department-store`, `fire-station`, `hardware-store`, `laundromat`, `neighborhood-theater`, `printing-works`, `roadside-diner`, `sawtooth-factory`, `service-station-canopy`, `small-grocery`, `strip-retail-block`, `textile-mill`, `vehicle-service-depot`, `fixture:interior-bottling-line`, `fixture:interior-bowling-pins`, `fixture:interior-nursery-bench`, `fixture:interior-printing-press`, `fixture:interior-repair-lift`, `prop:doghouse`, `prop:foundation-bed`, `prop:garden-shed`, `prop:greenhouse`, `prop:interior-bottling-line`, `prop:interior-bowling-pins`, `prop:interior-nursery-bench`, `prop:interior-printing-press`, `prop:interior-repair-lift`, `prop:kayak-rack`, `prop:model-town`, `prop:patio-table`, `prop:pergola`, `prop:picket-fence`, `prop:playhouse`, `prop:privacy-fence`, `prop:stone-wall`, `prop:swing-set`, `prop:trampoline`, `prop:weathered-fence`, `prop:yard-pool`. Check these again in context during the passes below.

## Dedicated passes

1. **Destruction readability and structural integrity** · `feature/destruction-readability`. Start with a rowhouse, the garage, a warehouse and a tower. Remove a corner, a central span, then nearly all supports. Check remaining load paths and reject broad slabs held by one or two disconnected stubs. Verify the supported control case. Separate floors with contact shadows, exposed material layers, jagged breaks and settled rubble. Verify the last destructible target remains legible. Treat support rule changes as simulation work with seeded replay and scoring checks.
2. **City density** · `feature/city-density`. Compare occupied frontage, setbacks, empty pad area and access across neighborhoods. Vary yards, infill, shop spillout and industrial service lots. Measure infill, shared walls and gaps against street and lot widths. Preserve spawn, navigation and clearance checks.
3. **Environmental detail** · `feature/environmental-detail-overhaul`. Align driveways and entrances with curbs, walks and alleys. Connect utilities and landscaping to occupied lots. Place street furniture and refuse storage with room for service access and damage.
4. **World continuity** · `feature/world-continuity`. Extend connected roads, land use, buildings, water, terrain and vegetation through all four edges and corners. Test each boundary at normal zoom and G, with panning and resizing, on rural, urban, coastal, desert and winter maps. Repeat at 1280×720, 1920×1080, 3440×1440 and portrait 390×844. Reject voids, seams, repeating strips and abrupt dead ends.
5. **Final visual polish** · `feature/visual-polish`. Match atmospheric depth, light direction, contact, scale, material response and palette. Check cutaways, camera easing and zoom transitions during play, then dust, secondary movement, debris and vegetation reactions during collapse. Compare gameplay and overview frames with dense-city benchmarks and the existing bundle checks.

For each pass compare fixed seeds and matched cameras, capture intact, interior and damaged views wherever applicable, play a real run and keep the existing performance and bundle limits.
