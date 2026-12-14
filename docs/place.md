# A Sense of Place · field guide

The reference build is b0d87af, including The County Strikes Back. Each site uses the same seeded generator, objective and job choices. All fifteen received individual changes, equal-camera review, summer and alternate-season layout checks and an in-game photograph. Follow each district link for sources, dates or reconstruction choices, and a suggested drive. North is up on the plan. The game camera sees south and east faces.

| Place | Ground and approach | Structure to inspect | Deliberate limit |
| --- | --- | --- | --- |
| [Seattle](place-seattle.md) | Finger piers to Third and the eastern crest | Lower market, arcade, passenger hall, working sheds | Two benches compress the market |
| [Chicago](place-central.md) | Low river drive between bridge approaches | Mart, bridge houses, steel towers | Separate entrances, no overlapping decks |
| [Los Angeles](place-boulevards.md) | Canyon loop, boulevards, Downtown and the LA River | Theatre, radial studios, Bunker Hill, civic square and a three-level interchange | Keep the summit drive open and the coastal backdrop outside the simulation |
| [New York City](place-boulevards.md) | Hudson approaches to park knolls | Masonry walls, spire, loft roofs | Abridged island and harbor |
| [Milwaukee](place-central.md) | River street to high bank and pavilion | Brewery masonry, moving sunshade | Shortened wing cycle |
| [Omaha](place-central.md) | Western benches to low floodplain | Market canopies, station hall | Level rail alignment |
| [Austin](place-central.md) | Civic spine across lake and creek | Power hall, limestone shop bays | Compressed campus |
| [Las Vegas](place-boulevards.md) | Valley fan and rear service roads | Lake arrival arcade, belfry, resort towers | Drop-offs share one surface |
| [Hanalei Valley](place-islands.md) | Raised bank to wet fields | Mill, bunds, field path | Keep bridge flood and working land |
| [Kalapana](place-islands.md) | High forest to broken lanes and flow edge | Relocated church, lava fronts | Circa 2008 |
| [Kahului and Puʻunēnē](place-islands.md) | Quays to saddle to mill apron | Boiler house, stack and cargo yards | Working mill before 2016, earlier rail |
| [Kailua and Lanikai](place-islands.md) | Ridge to beach loop | Timber shades, wall and courtyard | Two-way streets |
| [Waikīkī and Diamond Head](place-islands.md) | Beach paths to crater rim | Hotel setbacks and projecting balconies | Shortened coastline |
| [Honolulu](place-islands.md) | Slip to inland bench | Clock balcony and shaded storefronts | Condensed port |
| [Washington Place and ʻIolani Palace](place-islands.md) | Separate lawns and low mall | Verandas, raised arches, carriage approaches | Symbol-free gate |

## Authoring another district

1. Pick intersecting corridors and fix the order of crossings, shoreline, skyline and open space first. Use coordinates on the existing plan. Keep county ID, objective, seed derivation and dispatch rules intact. Record source era and compression choices.
2. Use frontage bands for ordinary stock, reserving space for the composition quota. Check sightlines from street level before embellishing a structural package.
3. Use fitTerrain to grade after placement. Supply a natural surface and a road profile in game units. The steep-block option can cut street approaches between tightly spaced pads. Check intersecting footprints, water, crossfall, the reverse drive and projected picks. Keep one shared relief and its invalidation path.
4. Attach drawing functions in the lazy plan module. Put permanent paths in placeGround. Tie trim to intact spans via placeWall and screens to a surviving deck via placeRoof. Small details vanish with their support. Objects that should block, pay, strike the dozer or fall independently need structural cells or simulation assets.
5. Compare both loadouts in the local field lab with a fixed season and seed. Test the county gimmick, a side approach, a collapse and restart. Inspect plan, skyline and curb views, then time matching cameras on a quiet machine. Check the complete catalog with scripts/verify-destination-layouts.mjs. Restrict PHOTO_IDS to the changed IDs, revise their cache recipe and run scripts/atlas-prints.mjs and scripts/review-atlas-prints.mjs. Keep contact sheets out of the game.

For example, open the [temporary Domino Effect contract](http://127.0.0.1:5297/?lab=1&mode=challenge&destination=gn-4887398&contract=chain&season=summer&weather=clear&profile=max&blade=1&tool=seismic_ripper) on a local Vite instance using port 5297. Reload to reset. Public builds omit lab controls.

## Further fieldwork

[Expedition Wave 01](expedition.md) adds six individually registered sites in districts 1, 3, 4 and 7.
