# Vehicle Editor

Open `/designer/` and choose **Vehicle**. Search the gallery or select a model. **Clone built-in asset** also opens the stock fleet. Each editable copy keeps its model when you rename, export, reload or place it on a map. **Save to catalog** stores a separate copy in this browser. Older workshop files keep their paint and equipment. For files without a model ID, the loader matches the original body, steering, dimensions and lightbar. A resized file that fits more than one design uses the default for that body. Check **Change body** if the match is ambiguous.

Use **Shape → Era → Change body** to fit a different model. Paint on the model or select a flat panel in **Paint view**. On trains and boats the hood and rear panels cover the forward and aft decks.

## Edit a fire engine, kart or other specialty vehicle

Search **Vehicle** for **Fire engine** or **Indoor kart**. Choose **Details** in Shape or Paint to select the station bay or kart number. Other models offer their own options, such as cargo or equipment. Changing the version keeps custom paint. Use **Reset body and details** to restore that version’s colors. Each detail swatch repaints all matching parts. Its left edge shows the original color.

Use **Save to catalog** and reopen the copy from **My assets**. The same workflow covers trailers, cranes, boats, aircraft and other scenery vehicles. Look for **School bus** or **Clearwater** to open the shared bus model.

Choose **Vehicle** to make a new vehicle. Older maps with prop copies of a bus, bicycle, boat trailer, kayak rack, wheelbarrow, water trailer, farm implement, canoe, pier crane or fuel bowser use the same artwork. These copies keep their prop size, rotation, paint, durability and salvage settings.

Copies start parked on custom maps. Editing a copy leaves the built-in station, track, scenery and scripted events intact. A placed aircraft or drone uses the normal vehicle placement and damage rules. It does not inherit a flyover or a delivery route.

## Customize the player bulldozer

Choose **Vehicle → Player bulldozer**. Pick a scheme or set the body, roof, blade and accent colors individually. Drag the preview to turn it or use the arrows. Raising and lowering the blade only changes the preview.

**Save to player** applies the paint to your drivable bulldozer in this browser. Each equipped Heavy Shop livery keeps its own colors. **Revert** discards unsaved changes. To return to the factory finish, choose **Use shop paint** and then **Save to player**. Upgrades, gear, handling and career funds stay with your existing game profile.

## Make a fleet

1. In Shape, choose **Era** to start with a 1970s, 1980s, modern or interceptor profile. Drag a cyan handle for finer adjustments. Use Edges to cycle profiles. Q and E turn the vehicle in 22.5° steps. Drag the floor to pan and use the wheel or pinch to zoom.
2. Choose **Mounts** and tap a socket. Tap the fitted part to choose an alternative, set alignment and scale or pair opposite sockets. Drag a fitted socket to adjust its position. Explode shows the assembly and lets you inspect parts.
3. Choose **Fleet** and apply a paint kit. Replace the unit number and edit the fleet name. Use **Save kit** and **Apply kit** to reuse the current paint on another body in this browser. **Add numbered copies** writes new catalog entries for the chosen model, beginning with the number after the current unit. The original stays open.
4. In Paint, use **Layers** to pick a surface or existing mark. The view menu offers flat panels for straight stripes. Hold Shift while brushing to draw a line. Smart symmetry reflects stripes and copies text legibly. Mirror flips the artwork. Single affects one side.
   Use **Erase** to remove lettering, decals, strokes or wear in one drag. In Shape the eraser affects only fitted parts.
5. Text accepts `{unit}`. Assign layers a shared group name to save them together. A cutout affects earlier layers in its group. Import a static SVG or PNG from Layers. Only a flattened 128-pixel PNG is saved.
6. Try **Derby** for a reinforced front, cage, welded doors and mismatched race paint. Undo restores the previous setup.

## Test an impact

In Wreck, choose **Impact** and run a head-on, broadside, rear or powered overrun test. The approach follows the vehicle heading. The arrow can be dragged for an offset strike. You can also record a drive with the Wreck controls. Space toggles playback. The arrow keys step through the 60 Hz replay.

**Fracture** colors the sectors by resistance. Paint several parts at once or pick a target from Parts. Tune crush, crease, pop-off resistance, hinge behavior and axle loss. **Effects** includes engine, tank, glass, battery and cargo presets. Choose a part first to redirect a preset. Chained effects use the same one-shot cues as other Wreck assets.

Pause and inspect a part or event. **Pin this build** captures a reference for the same input and frame. Compare the status, peak sector crush and number of detached parts. The reference and recorded test run stay in the editor. Autosave and export contain only the authored design and Wreck plan.

## Deploy

Use **Save** to add the asset to the local catalog, then place it from Vehicles in Map Editor. The map instance can override the fleet's default role. Parked vehicles remain still, pursuers use police steering, and heavy blockades hold their position. Civilian and press vehicles use ordinary road routes, with press vans driving more slowly. Place them on a connected street with an exit. A missing route leaves the vehicle parked. Embed local assets when sharing a map. Missing references use the map's destructible fallback at the stamped size.

## Package and runtime

- The version-one vehicle package keeps its original source fields. The optional `garage` object stores bounded morphs, edge profiles, mounts, fills, normalized vinyl, fleet settings, sectors and joints. Existing `destruction` rules and cues remain siblings. Validation derives the physical assembly and bounds again on load. The same assembly goes through preview, gameplay and replay.
- The editor, map loader and installed `.vehicle.json` files use `buildVehicle`. New standard bodies belong in the body registry in `src/vehicle/definitions.ts`. A package's `id` identifies the copy and `modelId` selects the artwork. The game loads workshop packages when it loads the gameplay art.
- Specialty vehicles use the same package with `body` set to `special` and a required `modelId`. The editor stores the selected configuration in `garage.style` and detail colors in `garage.panels` under `ink-rrggbb` keys. The model registry rebuilds the surfaces and damage parts. Keep existing configuration indices stable when adding versions.
- A vehicle accepts up to 16 mounts, 64 live paint layers and eight effect cues. A saved group is a template. Placed copies count against the live limit. Logo import rejects dynamic content and resource references, sanitizes a narrow SVG subset with DOMPurify and never embeds SVG source.
- Paint is baked into a 512 × 512 atlas shared by the model's panels. A panel's world-space basis maps the texture onto the game's depth-sorted faces, including fragments cut by the painter. Turns use the continuous heading. The 16 stops apply to authoring. The near and far views use the same assembly. Textured scenes use the Graphics fallback because the solid overview mesh has no UVs.
- The editor takes a bounded set of vehicle simulation snapshots every 15 frames. Rewinding consumes the nearest available prior state. Changes to sector and joint settings may reuse a clean pre-impact state. Other physics changes replay from the seeded start. Visual particle edits can update the paused pool directly. These optimizations do not change the production 60 Hz step.
- `src/garage/sharedModels.test.ts` compares author exports with reopened packages, checks the live station and track fixtures, reloads old prop copies, and compares the color and vertices of each specialty configuration at two headings.
- `npm test -- src/garage` covers the catalog, persistence, deployment, damage and replay. For browser verification, start Vite and run `node scripts/verify-vehicle-editor.mjs`, setting `ASSET_TEST_URL` if the port differs.
