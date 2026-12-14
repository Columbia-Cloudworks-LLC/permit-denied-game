# Villa Porvenir

A little town with a very large customer. On the continental map, highlight México, search for Home or use the illustrated garage. On arrival, **J** or **Town map** opens a street plan with your current position, a shop shortcut, dispatch, the newspaper, museum and bulletin board. **G** frames the whole site. The original yellow apron, orange ramp and blue range reset still work. **M** is master mute. The map's plaza music switch lasts for the session.

## A drive from the shop

Turn west to the main street by the orchard. Head north to the service road and turn right at Rafa's. Follow the road past the tire shops, then turn south for Calle Jacaranda. Turn right again onto the boulevard and look for the bakery's drive-through before reaching El Centro and Los Bandidos. The western road leads back to the yard. The perimeter measures about 776 game units, roughly 97 seconds at the stock vehicle's rated top speed before turns. There is a shortcut just south of the range.

## The Economic Miracle

Drive through any workshop or municipal landmark. **J → Public works** shows the property register and clippings. **Reset range** replaces eligible proving lanes. **Restore entire town** rebuilds the current stage, returns the rig to the apron and preserves ownership and work orders. The garage and museum stay accessible on the map. See [reconstruction](reconstruction.md).

## Engineering notes

* The lazy Home Yard remains the single hand-authored exception. The yard and the survey use the same terrain, roads, structures, facade drawing, weather and shadow systems as other stops. The yard keeps its origin. The riverbank and orchard continue beyond the driven perimeter. The graded fringe transitions to a level, irrigated floodplain.
* Stable lot identifiers and surveyed doors determine where each stage opens a shop, adds bays, frames a foundation or improves the public space. The five phases are derived from the [career register](porvenir-career.md). One visit snapshot travels with the session and recording. Old unstaged recordings use the prior yard layout. New settlement, shop and regional reward rules are unnecessary.
* The structural solver owns property shells, street props and parked vehicles. The renderer adds only the moving, non-paying convoy. It withdraws and the plaza music stops at the first cracked structure. Construction and landmark painters read their hosts’ surviving cells.
* Eight to twelve vehicles follow rounded perimeter lanes, yield to the machine and queue behind other drivers. Traffic is scenic and can be passed through. There are no pedestrians, citations or accidents. This keeps ramp access predictable. Ambient effects, plaza figures in the music, stadium sounds, deliveries and lamps run only with the yard. The short original plaza tune uses alternating bass, triangle and detuned saw voices through the existing master bus. Evening uses a cool tint and bounded screen-space pools. Lights can spill across foreground objects.
* The collection is authoritative on arrival. A truck and trailer stay for the visit, with the cow or a shipping crate. The receipt batches old rewards. There is no timed unlock, unloading sequence or need to wait. The physical board shows a sample of plates. The interactive collection lists earned regions, stops, records and photos.
* The atlas keeps the existing counts. See [geography](destinations.md) for rebuilding Mexico. Entering the atlas does not load the hometown scene or consume a delivery. Existing title artwork stays in use so starting a game requires no hometown generation.

## Research and art direction

Villa Porvenir is fictional, on the Tamaulipas side of the lower Río Bravo. The contrast between industrial frontage and an older, shaded market square draws on the [Tamaulipas building inventory](https://colegiodearquitectos.mx/wp-content/uploads/2011/06/Registro-Estatal.pdf#page=84), the [Reynosa municipal plan](https://po.tamaulipas.gob.mx/wp-content/uploads/2013/09/cxxxviii-110-110913F-ANEXO1.pdf#page=24) and [archival plaza photographs](https://www.mexicoenfotos.com/antiguas/tamaulipas/reynosa/plaza-principal-reynosa-tamaulipas-MX15496552971175). Civic arches, a metal kiosk, low commercial facades, garden paths and a second, far less necessary pavilion are original drawings. The dry edge and irrigated tree belt take cues from the [Lower Rio Grande Valley refuge](https://www.fws.gov/refuge/lower-rio-grande-valley/visit-us). [Texas Folklife](https://texasfolklife.org/events/texas-our-texas/) informed the regional music reference. [Taco traditions](https://projects.texasmonthly.com/tacopedia/) inspired the breakfast committee. No real logos, recordings or photographs from those references are shipped.

## Lab and acceptance register

Run `npm run dev` and open [the isolated lab](http://localhost:5173/?lab=villa&home=1&profile=max&stage=5&stop=plaza&seed=1976). Expand the lower badge. Stop changes the camera and dozer immediately. Rebuild applies all other fields. Choose auto to test actual stage derivation or 1–5 for a fixed survey. Changing stage leaves the equipment profile independent. This development-only mode replaces storage before the first game store. Production builds ignore lab parameters. Never use production as a fixture.

- [x] Verified main bdcb3ae, PR 250 and the production deployment. No release version change.
- [x] Geographic path, desktop, alias, keyboard, schematic, touch entry and pinch suppression. Run `ATLAS_URL=http://localhost:5173 node scripts/verify-atlas-home.mjs`.
- [x] Five surveys with stable fronts, road clearance, terrain checks, evolving houses, ballpark, workshops, plaza and garden promenade.
- [x] Test collision isolation, reset identity, structural breaches, bounded fleet, historic saves, quota, unsupported state, single arrival and durable collections. Run `npm test -- src/world/community.test.ts src/world/villa.test.ts src/world/homeYard.test.ts src/game/porvenir.test.ts src/game/Game.test.ts`.
- [x] Desktop and phone-sized guide, paper, collection, board, shop and dispatch. Actual gallery photos and fixed-step driving sequences stay outside Git.
- [ ] Physical phone and gamepad sign-off. No new controller input layer.
- [ ] Long human career pacing, localization pass and expansion candidates. A full interchange, football grounds, populated stands, a radio library, dynamic window lighting, selectable display cases and a title panorama remain future work. Keep the [sister-city clipping](porvenir-career.md) for a separate initiative.
