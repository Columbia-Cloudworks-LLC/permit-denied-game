# Dubuque, Iowa · One Minute Late

Dubuque is the secondary Suburb destination `gn-4854529` in `US-IA#4`, seed `1456454715`. Iowa City remains the district default. Append `?mode=challenge&destination=gn-4854529&season=summer&weather=clear` to the local game URL. Use `mode=sandbox` for free roam. Only the standard challenge gets the five jobs. The eight-minute clock leaves room for a return through Wisconsin.

## Map

The 430 × 350 plan is north up, with east along +x and south along +y. The reference window runs from 90.689° W to 90.63837° W and 42.48485° N to 42.518° N. The layout interprets roughly ten metres per unit at the boundary. Compressing long runs and opening individual corners leaves room for the stock blade, sight lines and the shared theater canopy. One unit of height on the Dodge profile corresponds to about eight metres. Buildings and vehicles use the game's own readable scale.

The alignment follows [Dubuque GIS](https://maps.cityofdubuque.org/arcgisweb2/rest/services/Base_Map_Layers/Accela_Base_Map/MapServer) and [Census TIGERweb transportation](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer). The game constructs its own simplified blocks and banks. [USGS 3DEP](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) ground samples guided the descent. They are approximate elevations near the centerline. The bridge deck is a separate playable surface.

| Dodge station | Ground, m | Plan x, y | Fitted z |
| --- | ---: | --- | ---: |
| Western crest | 258.5 | 12, 290 | 9.18 |
| Hill Street | 230.6 | 96, 306 | 5.77 |
| Locust Street | 186.3 | 207, 291 | 0.28 |

Downtown streets run about 17° west of north, eased from roughly 22°. Ninth crosses Locust at (175, 185). Elm bends at the Millwork District. White and Central use ordinary two-way game traffic. The route keeps the [Bee Branch](https://www.cityofdubuque.org/1546/Upper-Bee-Branch-Creek-Restoration) channel, Ice Harbor, the Port and Schmitt Island. The Wisconsin approach is folded inside the northeast edge. The uncut US 61/151 crossing reaches the Illinois side even after the Julien drops. The string of freight cars is a stationary consist. Repeated side streets, the rail swing bridge, much of the West End and the airport are outside the playable interpretation.

## Driver's list

The denial, the late fee, the displays, test panels and permit booth are fictional. The bridge joke draws on the [summer detour](https://iowadot.gov/news/2025-10-21/detour-and-improvements-us-20-bridge-julien-dubuque-over-mississippi-river-dubuque) and the four witnesses are the faces of the [Town Clock](https://www.cityofdubuque.org/1596/Town-Clock).

| Stop | Action | Preservation bonus |
| --- | --- | --- |
| Julien Dubuque Bridge | Hit either yellow pier head and reverse. Both adjacent spans must land. The shorter outside span puts the Iowa approach within reach. | Paul’s Tavern · $1,250 |
| Five Flags | Enter from Locust or Fourth. Run parallel to the red theater. The glass canopy covers a gap between independent structures. | Theater · $2,500 |
| [Intermodal](https://www.cityofdubuque.org/2496/Facilities) | Take the mock Chicago board and ribbon platform in either order. The next marker follows the remaining prop. | Jule shelter · $1,500 |
| Green alley | Turn west at Eighteenth and sweep both staggered rows. Each panel counts only after its half-turn exposes the pavers. | Eagle Country Market · $1,500 |
| Seventh and Main | Drop the red booth. Leave the plaza clock standing to appeal. | Clock · $2,500 |

A building clears with 90% of its cells gone and the collapse settled. The project counters also follow damage from indirect hits. Both [Fourth Street Elevator](https://www.fenelonplaceelevator.com/) stations together earn $1,000. Any structural damage forfeits the affected preservation bonus. Salvaging $4,800 earns $1,500 once. Full optional escrow is $11,750.

The last required clear freezes the clock decision and preservation checks together. At 11:59 the late fee is reversed and the driveway permit stays denied. At 12:01 the appeal is dismissed. The Fourth Street camera runs after settlement. Skipping the shot or enabling reduced motion leaves the same receipt.

## Checks

`src/world/dubuque.test.ts` covers the atlas pin, saved district credit, summer and winter surveys, reverse order, a delayed final panel, the far pier, independent theater damage, both receipts and one-time settlement. The project code, landmark definitions and city-specific renderer load with the destination. The local capture manifest and recordings stay outside the repository.
