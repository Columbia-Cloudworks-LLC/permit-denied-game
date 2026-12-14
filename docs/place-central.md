# Four river cities

Session 1 field notes for Chicago, Milwaukee, Omaha and Austin. Coordinates below are in playable map units with north at the top. Grades are hand-authored sections for the arcade map. They compress distances, exaggerate vertical relief and leave space at junctions for a fully equipped dozer. No survey elevations, map tiles, photos or external models ship with these plans. The linked maps, plans, historic material and contemporary photographs served as design references. The cities mix eras and retain the original campaign landmarks.

## Chicago · gn-4887398

Follow x48 north across the river, turn east at y28 and return south on x112. Turn west at y70. The road drops in each bay and climbs to the next bridge before the turn back into the Loop. Compare the raised grid at (32,101) to the low road at (32,70). Look north across the water for the Mart.

* The [city history](https://chicago.gov/city/en/sites/chicagoriverwalk/home/site-history.html), [Sasaki photographs](https://www.sasaki.com/projects/chicago-riverwalk/) and [river sections](https://www.rudybruneraward.org/wp-content/uploads/2017/06/Chicago_Riverwalk_FULL.pdf#page=56) suggested contrasting edges. The north bank gets a continuous stone lip. The south side gets terraced seating, mooring irons and a low service street at the water. This is one connected grade, compressing the levels of Wacker into a drive with four at-grade crossings.
* Look for the divided leaves, dark red lattice and stone housings adapted from [DuSable Bridge](https://www.architecture.org/online-resources/buildings-of-chicago/michigan-avenue-bridge-dusable-bridge/). The crossings remain fixed. Their low roadside trim is painted into the ground pass and has no collision.
* The [Chicago Architecture Center](https://www.architecture.org/online-resources/buildings-of-chicago/merchandise-mart/) and the [Mart's own photographs](https://www.themart.com/wp-content/uploads/2023/05/MART-ShowroomResidential.pdf#page=3) informed the broad stepped warehouse, corner piers and central crown. The scaled Mart is an ordinary destructible structure with its own floor plates. The [Chicago window](https://www.architecture.org/online-resources/architecture-encyclopedia/chicago-window) supplies the three-part sash on other blocks. SOM's [Willis](https://www.som.com/projects/willis-tower-formerly-sears-tower/) and [Hancock](https://www.som.com/projects/875-north-michigan-avenue-formerly-john-hancock-center/) photographs guided the two distinct structural rhythms.
* Two frontage bands draw taller office stock toward the river and small businesses onto the low blocks. Formal paths and open lawn along the lake contrast with the service courts behind those fronts. The hardstands fill visual gaps only. They leave the underlying terrain categories intact.

## Milwaukee · gn-5263045

From the library in Westown take Wisconsin Avenue east at y78 and turn south onto the new bank street at x71. Cut east at y136, north on Water at x84 and east again on Wisconsin. The road rises to Prospect at x112, drops through Juneau Park and ends next to the pavilion on its low spit.

* [Juneau Park's path map](https://county.milwaukee.gov/files/county/parks-department/Park-Maps/Juneau.pdf) and the [county lakefront guide](https://county.milwaukee.gov/EN/Parks/Explore/Lakefront) informed the high bank and staggered steps above the museum. Both river valleys interrupt the high ground. The [RiverWalk](https://city.milwaukee.gov/dcd/projects/riverwalk) informed the timber walk along the East Town side and the breaks at bridge landings.
* The [Brewery district](https://thebrewery.org/the-district/) and [Third Ward plan](https://city.milwaukee.gov/dcd/planning/plansstudies/areaplans/thirdward) suggested two scales of reuse. Pale malt-house masonry and brewpubs occupy the northwest. A second band of warehouses, lofts and smaller shop buildings occupies the southeast.
* The [museum's structural description](https://mam.org/info/architecture/quadracci-pavilion/) gives the count and graduated lengths for the brise soleil. Two banks of 36 fins pivot over the ribbed glass vault. The daily movement is compressed into 52 seconds. The museum still uses its existing collapse behavior.

## Omaha · gn-5074472

Take Dodge at y88 east from x20 toward the Missouri. Follow the service leg at x134 south to y118, then head west and turn south at x98. Look for the brick paving at y148 and Union Station beyond y172.

* The Durham Museum's [archive of street regrading](https://durhammuseum.org/lowering-street/) and [city maps](https://planning.omaha.gov/gis-tools-maps/) informed a pair of western benches descending toward the river. The northeast corner runs down into the oxbow. The southern railway stays level through the station district.
* The [Old Market map](https://oldmarket.com/pdfs/Old-Market-Map-July-2018.pdf) and [street photographs](https://oldmarket.com/) guided the market lane, brick courses, low red warehouse walls and canopied fronts. The [RiverFront](https://theriverfrontomaha.com/visit-the-riverfront/) guided the open path connections east of the core.
* The [National Park Service record](https://www.nps.gov/places/omaha-union-station.htm) informed the station's vertical hall detailing. The platform and warning strip stop short of the freight alignment. The existing train encounter remains on its original line.

## Austin · gn-4671654

Face south down Congress from x98, y60. The Capitol and university are uphill behind the dozer. Follow the tree line south across the bat bridge and turn west on Riverside at y176. Cross back on the west side for the creek and generating station, or turn toward the shop fronts east of Congress at y112.

* The [Capitol grounds](https://tspb.texas.gov/prop/tcg/tcg/grounds.html) and [UT tower history](https://tower.utexas.edu/history/) informed the axis of lawns and processional walks. The [Shoal Creek corridor](https://shoalcreekconservancy.org/about/) cuts its own shallow valley west of that spine. A second uphill grade begins on the south bank of Lady Bird Lake.
* The [city's Seaholm record](https://services.austintexas.gov/edims/document.cfm?id=127245#page=18) informed the five stacks and concrete pier rhythm at the generating hall. Its creek bend leaves the entire foundation on dry ground.
* [Historic Sixth Street elevations](https://services.austintexas.gov/edims/document.cfm?id=315230#page=1) informed the contrasting limestone and brick bays along the lower east blocks. A short service lane behind the main street, a second retail band south of the lake and a higher cluster nearer the civic axis give the corridor distinct sections.

## Verification notes

The four place-specific checks in `src/world/cityPlan.test.ts` reuse the campaign towns to compare uphill and low points. The shared checks exercise building clearances, dry land, street reachability, repeatability and campaign composition. The Austin landmark check counts the five stacks. During visual review, compare the river approaches as well as the skyline. Small railings, paving, shade and facade trim are visual details. The buildings, street network and graded approaches carry the simulation.
