# Vehicle Editor for 2.0.3

Open `/designer/` and choose **Vehicle**. Pick a body or use **Clone built-in asset** to copy a vehicle from the catalog. The dozer stays in the driving sandbox. You can also open an older vehicle package and add garage settings with the first shape or paint edit.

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
- A vehicle accepts up to 16 mounts, 64 live paint layers and eight effect cues. A saved group is a template. Placed copies count against the live limit. Logo import rejects dynamic content and resource references, sanitizes a narrow SVG subset with DOMPurify and never embeds SVG source.
- Paint is baked into a 512 × 512 atlas shared by the model's panels. A panel's world-space basis maps the texture onto the game's depth-sorted faces, including fragments cut by the painter. Turns use the continuous heading. The 16 stops apply to authoring. The near and far views use the same assembly. Textured scenes use the Graphics fallback because the solid overview mesh has no UVs.
- The editor takes a bounded set of vehicle simulation snapshots every 15 frames. Rewinding consumes the nearest available prior state. Changes to sector and joint settings may reuse a clean pre-impact state. Other physics changes replay from the seeded start. Visual particle edits can update the paused pool directly. These optimizations do not change the production 60 Hz step.
- `npm test -- src/garage` covers the catalog, persistence, deployment, damage and replay. For browser verification, start Vite and run `node scripts/verify-vehicle-editor.mjs`, setting `ASSET_TEST_URL` if the port differs.
