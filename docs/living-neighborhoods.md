# Living neighborhoods

A residence gets a household after the county has chosen buildings, dressed the region, stamped the surface and migrated civilian vehicles. The pass runs inside `createTown` in both playable modes. A raw d30 or d100 district also runs it. The Home Yard, test bays, classic showcase and small legacy fixtures keep their own layouts.

## How a property is built

1. `world/neighborhoods.ts` finds residence lots with an eligible house. It leaves landmarks, the command building, businesses using house-shaped shells and non-residential sites alone. Existing household slots form a small inventory to reuse. A reused slot keeps its ID and cash value. A slot that cannot fit may be dropped.
2. `world/household.ts` mixes the town seed with the lot ID. A separate 36-unit neighborhood sample gives nearby homes a related era and fence preference. Interest, maintenance, discovery, layout and vehicle choices never advance the road or building generator. A profile describes intent. A narrow footprint may have room for just one detail.
3. `world/parcelSpace.ts` builds a local list of occupied cells, door and loading landings, spawn areas, vehicle bounds, existing props and road ribbons including shoulders. Every candidate has to clear its neighbors, fit inside the actual parcel, stay on open ground and have less than 0.16 units of corner height variation. A long panel crossing a single blocked cell fails even when its ends are clear.
4. `world/residentialParking.ts` tries the actual driveway from its arrival point toward the street, preferring a small offset for foot access. Only that driveway is exempted from road tests. It can downsize to a hatchback, park in tandem or leave the drive open. Negative vehicle IDs keep the original traffic stream intact. A sleeping driveway vehicle skips normal driving work. After contact, it uses the existing damage, detachment and traffic collision paths.
5. Rigid pieces turn in 90-degree increments. The planner tries each arrangement as a group against the frontage, drive, side yard, back or threshold, then tries smaller alternatives. Ground finishes reserve space beneath decks, patios, oil stains and gravel. The public road, driveway, house and objectives never move to make a group fit.
6. Rear and side runs use connected panels up to 3.1 units long. They stop short of the street, leave access gaps and avoid parallel runs beside neighboring fences. Rough yards can lose a panel. Doors do not need a working gate. The county dressing budget, lot maximum of 12 pieces and smaller shared or ordinary limits take priority over completeness.

`Prop.parcelAligned` means width and depth are already world-aligned, even on reused props. Only the painted model and its local-space shadow geometry need the heading. `Prop.residential` identifies additions that cannot pay cash. Parked additions also have no wreck payout. No progression fields or save migrations are needed. The pass can change which small salvage items survive placement and where contact occurs.

## Households and discoveries

| Household key | First choice or identifying detail |
| --- | --- |
| ordinary | Open lawn, sometimes a shed or a dining set |
| family | Playhouse, sandbox, trampoline or pool, sometimes a bike |
| gardener | Greenhouse paired with a raised bed, or a smaller planting |
| mechanic | Project car, bench, chest and tires alongside the drive |
| angler | Boat on its trailer and cooler, or a rack of kayaks |
| camper | Fire pit, chairs, kayaks and stacked wood |
| host | Pergola and grill or table, umbrella and seats |
| manicured | Matched plantings, borders and a clipped hedge |
| neglected | Worn fence, old sofa, tires and weeds |
| renovator | Lumber, ladder, wheelbarrow and outdoor work area |
| newcomer | Boxes at the door, young planting, sometimes a sold sign |
| sports | Basketball hoop beside the drive and a goal on the lawn |
| luxury | Pool with a lounger where it fits, or a hot tub |
| homestead | Shed, vegetables, woodpile and laundry on a large lot |
| minimalist | Open space and an occasional tree or mailbox |
| collector | Small groups of lawn ornaments |

The discovery roll is 1.7% before shared housing, garages and fit checks. The ten selectable keys are `flock`, `gnome-council`, `historic-lawn`, `paperwork`, `future-shed`, `stop-work`, `spare-wheels`, `cook-off`, `temporary` and `mercy`. A discovery takes the first choice of space. The rest of the lot still follows normal clearance and density rules.

The region changes weights. Lakes favor boats, the Pacific coast favors camping equipment, the plains favor working yards, Texas favors trucks and outdoor cooking, and colder regions favor outdoor gear. The climate and biome choose native plants and the county's effective paint season. Spring buds, autumn colors, winter covers, snow on cars and packed-away furniture use that local look. A Florida winter can keep its outdoor table.

## Authoring and interaction

Add catalog definitions in `world/residentialAssets.ts`, local-space geometry in `render/residentialDraw.ts` and any custom collision response in `sim/yardBreaks.ts`. The test yard reads these catalog entries automatically. The catalog footprint includes clearance for details such as the pool ladder. The round pool, trampoline and paddling pool use circular blade contact. Fence length follows the placed panel. Contact shade, directional casters, depth sorting and draw caching reuse the normal renderer.

The existing debris system handles knocked-down panels, framing, a thrown life ring, parasol, trampoline mat and loose contents. The temporary pool spill and exposed shed floor share a limit of 12 effects per town. Solid debris uses the usual body caps and pile fallback. A wet footprint is a visual effect. Small sheds break as props and have no occupiable interior.

## Inspection and repeatable captures

In a development server open the following query. Change the household or discovery key to direct one address. Omit both controls to see the generated property. Only a debug Sandbox query can direct the pass.

```text
?mode=sandbox&debug=1&region=US-WI&county=3&season=summer&weather=clear&daylight=midday&lot=lot15&household=collector&discovery=flock
```

For the same cottage with several occupants use US-WI county 4, lot19. Try family, gardener, mechanic and host. The attached [asset test yard](asset-test-yard.md) is useful for isolated collisions.

```sh
node_modules/.bin/vite-node scripts/survey-neighborhoods.ts
node scripts/capture-neighborhoods.mjs . 0 artifacts/living/after compare
node scripts/capture-neighborhoods.mjs . 0 artifacts/living/studies studies
node scripts/capture-neighborhoods.mjs . 0 artifacts/living/motion motion
node scripts/capture-neighborhoods.mjs . 0 artifacts/living/live live
```

The first argument filters IDs by regular expression. A zero port starts a temporary Vite server. To compare two revisions, start the base game on a separate port, run the same capture script against that port writing to a before directory, then pass that directory as the last argument after `compare` on the new revision. The JSON alongside each PNG records the query, seed, camera, lot and inventory. Playwright hides the HUD and captures the actual 1600 × 900 canvas. No gallery or capture ships with the game.

Motion uses a controlled approach and three fixed 60 Hz simulation steps between PNGs. Play at 20 frames per second. For performance use `live` separately. Its real-time loop waits for animation frames, holds forward on driving routes, warms up for 25 frames, then records four seconds of frame intervals, CPU, preparation and simulation times, available GPU queries and heap snapshots. Windows uses Edge with D3D11 requested. Linux uses the capture harness software renderer. Check the recorded renderer string before comparing samples. A prepared route can have different travel distances once contact begins.

The survey exercises two seeds per region with seasons rotated across regions. It validates parcel bounds, occupancy, surface samples, landings, roads, panel adjacency and density. Regression tests also exercise parking, replay, collision, fragment limits, seasonal painting and debug selection. This is a sampled geometry check. It does not prove a path through every procedurally generated yard.
