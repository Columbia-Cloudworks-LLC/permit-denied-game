# Map Editor

Open [Map Editor](/designer/?tab=map) or choose **Map Editor** beside **Asset Editor**. Mill Creek is a playable example. Its orange target is the steel mill, the mint shield marks the protected store and the yellow triangle sets the dozer start. Use **Test Smash** to drive, then **Stop** or Escape to return to your work.

## Make a small contract

1. Choose **File → New map**. Start blank or generate a district. Small is 32 × 32 tiles, medium is 64 × 64 and large is 96 × 96.
2. Paint water with **Terrain**, then drag a **Road** through it with **Routes**. The preview bends once. The street graph connects automatically at intersections. Extend the street to two town edges for through traffic.
3. Open **Assets**, search for a warehouse and drag or tap it onto dry land. A gold footprint levels uneven ground. A red one explains what is blocking it. Use **Zone** for several editable lots at once.
4. Drop **Demolish** on the warehouse, **Protect** on a neighboring shop and **Spawn** on a clear street. A second spawn moves the first. Select a badge or an entry under **Objects → Objectives** to adjust it.
5. Select the town name, choose **Time Challenge** and set a cash goal. **Suggested target** uses 60% of the estimated salvage. Select **Checks** to find an unreachable job, blocked start or excessive target. The colored load meter is an estimate, independent of the device.
6. In **Test Smash**, drive with WASD or arrows, hold Space for the blade, press Q to arm a ready charge with the blade down, and Shift for turbo. Touch controls appear on small screens and touch devices. Hit all required thresholds and the cash target before the clock expires. Fines and bonuses apply once. Sandbox has no deadline. Custom runs leave the career wallet and county record alone.

## Working on a town

| Gesture | Result |
| --- | --- |
| Click or tap an object | Inspect the visible object under that point |
| Drag it, use the turn handle or press R | Move or turn in 90° steps |
| I over an asset or terrain | Pick another copy or that surface |
| Shift or Repeat while placing | Stamp more than one object |
| Alt or Free for a prop | Ignore the placement grid |
| Secondary drag or Lower | Lower terrain |
| Shift or Flatten | Match the first tile's height |
| Wheel or pinch | Zoom at that point |
| Middle drag, Space + drag or two fingers | Pan |
| G or Frame | Fit the entire town |
| Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z | Undo and redo whole gestures |
| Ctrl+S or Save | Name a new map or add a version to the current map |
| Ctrl+Shift+S | Save as a new, independent copy |
| View | Cut away roofs or floors, see roads, the grid and the drivable area |

## Library and named saves

Choose **Save**, enter a map name, and select **Save map**. **Library → My Maps** shows a thumbnail of the whole town, its dimensions, game mode and last save time. Open a card to edit that snapshot. Press **Save** to update it, or use **File → Save as copy** to try a different design. The star marks a favorite. Search by name or sort by date, name or size. The **•••** button opens controls for renaming, duplicating, exporting and deleting. Deletion asks for confirmation. Bundled examples are read-only and can be copied into your own collection.

An amber dot beside **Save** marks edits since your last named save. The working draft autosaves after two seconds. **Resume draft** recovers it after a reload, including drafts from the original editor. This recovery slot is separate from named saves. If you have unsaved changes, starting a new town or opening a different map asks what to keep. Choose **Save and open** to keep both, **Cancel** to return to editing, or **Discard and open** to abandon the changes. Reopening the same save offers **Save copy and open**. On recovery, Escape resumes the draft and **Download draft** saves a JSON backup. If another tab updates a saved map, use **Save as copy** to keep your own changes.

The library lives in IndexedDB for this browser profile and site address. Clearing site data removes it. **Export JSON** makes a portable backup. Use **Library → Import JSON** to add a file to the collection. Dropping a map on the canvas or using **File → Open JSON** opens it as a working draft.

## Compare and restore map designs

Open **Library → My Maps → History** on a saved map. For the map on your canvas, **File → Version history** opens the same view. Each explicit save creates a version. Renaming a map also keeps the old snapshot. Autosave updates the recovery draft, so you can try a change without adding a version for every brushstroke.

1. Choose a thumbnail for **A**, the design you want to work with. Pick **B** in the second menu. Unsaved edits on the open map appear as **Working draft**. Use the double arrow to swap A and B.
2. Compare towns **Side by side** or choose **Slider** and drag across the map. The slider lines up the two views. With the divider focused, use the arrow keys for small adjustments. The **A → B** summary counts edits to tiles, objects, pins and custom assets. It also shows rule changes, including the clock and cash target.
3. Use **Add label** to mark a milestone such as “Before the bypass”. **Save as copy** creates a separate named map from A and keeps your canvas open. **Export JSON** downloads A as a single playable map. Labels and version history stay in the library.
4. To bring A back, choose **Restore whole V…** and check the version and map name before confirming. The restored design gets a new version number and keeps the current library name. When you restore the open map, any different working draft gets its own **Before restore** version first. **Undo** returns to your previous canvas and **Redo** reapplies the restore. Restoring a different map leaves your open canvas alone.

For example, if V2 is saved and you have unsaved changes, restoring V1 keeps V1 and V2, saves your edits as V3 and makes the restored design V4. You can come back to V3 even after reloading.

History starts at the first available save for each map. Earlier overwritten designs cannot be recovered. Versions stay in this browser until you delete the map or clear site data. If a restore fails, the last save remains intact. Export important versions as JSON for backup or to move them to another device.

## Read the change overlay

**Show changes** marks edits from A to B in both views. Green **+** marks additions in B, coral **−** marks removals in A and amber marks edits on both sides. A moved building appears at its old and new locations. Squares mark objects, circles mark pins and colored tiles show terrain or route edits. The summary includes changes without a position on the map, such as a higher cash target.

Use **Terrain**, **Objects** and **Pins** to hide distracting layers. Swap A and B to see the changes in reverse. These filters only affect the view. The restore preview shows everything that would change.

## Restore one neighborhood

For example, bring back the old steel mill and its demolition objective while keeping a new river and a higher cash target.

1. In **History**, choose the saved design you want as **A**. Select **Restore neighborhood**. The destination is the working draft of that map, or its latest save if you have no active edits there. **B** is only for comparison.
2. Drag over the neighborhood or use **Next change**. Switch between the source and destination above the grid to check the same boundary on each. For precise placement, enter the starting column and row, both counted from 1, then the width and height in tiles. With the map focused, arrow keys move the selection and Shift plus an arrow resizes it.
3. If the outline would split an affected building, linked objective or move, choose **Fit whole change** to include it, or redraw the area. The dozer start stays where it is. The editor blocks a restore that would put an object or open water over it. A conflicting custom asset used elsewhere also blocks the restore.
4. Choose **Preview restore**. Look at the close-up and the counts for the selected area. **Show changes** lets you inspect the scene without markers. Choose **Edit selection** to adjust the boundary or **Cancel** to return without saving.
5. Choose **Confirm neighborhood restore** to save the merged map as a new version. Selected terrain, routes, objects and associated pins come from A. Level rules and the rest of town stay in place. Look for **Area from V…** on the new thumbnail and **Before restore** for any unsaved work. You can undo the entire operation on the open canvas in one step.

## Reuse a neighborhood

1. Open **Library → Neighborhoods** and choose **Place** on Market Row, Pine Court or Creek Crossing. On a blank map, try placing two blocks so their roads meet.
2. To make your own, choose **Capture neighborhood** and drag around a block. The outline highlights complete objects. Extend the selection to include an entire building. On release, review the thumbnail, name the neighborhood and optionally include the objectives, hazards and notes. The dozer start always belongs to the destination map.
3. Choose **Place** on your saved neighborhood. Move the preview, press **R** or tap the rotation button, and click to stamp. On a touchscreen, position the block with one finger and tap **Place**. **Repeat** keeps the block active. Use **Escape** or the × button to cancel.
4. A green outline shows a clear site. Amber warns that the stamp will replace painted land, elevations or routes. Red blocks placement outside the map, over existing objects or where it would obstruct a start. A conflict between different custom packages with the same ID also blocks placement.
5. Each pasted object is immediately editable. The original neighborhood stays independent. One Undo removes the whole stamp and restores the underlying terrain. Capture an edited block again under a new name to keep a variation.

A neighborhood export ends in `.neighborhood.json`. Send it to another creator or drag it into Designer. Template files belong in the Library. Only complete maps go in `src/content/custom/`.

Each block records the resolved tiles, heights, roads, rail, complete objects, optional pins and relevant embedded assets in local coordinates. Generated lots become ordinary objects, so the receiving town can use another seed. Every copy receives fresh object and pin IDs. Game rules, weather and the dozer start stay with the receiving town.

## Custom assets and game links

In [Asset Editor](asset-editor.md), create or remix an asset, edit it, then choose **File → Use in Map**. This stores a validated package in this browser. Find it under **Assets → Custom**. Packages keep their own layout and construction files.

Choose **Embed custom assets** for a portable JSON file. **Reference by ID** expects the receiving build to have those packages registered. An unresolved reference keeps its ID and footprint and is shown with a striped destructible stand-in.

Copy an exported file into `src/content/custom/`. Vite discovers JSON files in that directory. With the development server running, `mill-creek.json` opens at [/?map=mill-creek](/?map=mill-creek). Each filename must be unique. **File → Copy link** copies a game URL for that bundled version. A local draft or an exported file becomes shareable by URL when included in a served build. Saving a draft never uploads it or changes what an existing link opens.

## Map data

The versioned map and the two entry points share `src/maps/document.ts` and `src/maps/compile.ts`. The game resolves custom maps on demand. The editor, its history, and the catalog UI stay outside the regular game startup. No campaign plan or progression record is created.

- `schemaVersion` is 1. The reader migrates the prototype version 0 clock. Unsupported future versions are rejected. Unknown fields survive a canonical save at every object depth.
- `size` is a tile count on each axis. Each tile spans 2 × 2 world units. Its center lies at `(2 × column + 1, 2 × row + 1)`. Tile keys are zero-based `"column,row"`. Object and pin coordinates and dimensions are world units. Positive turns are clockwise quarter turns in the world plane.
- `tiles` holds sparse changes to cover, height, road and rail. Water remains authored under a crossing when the route is erased. The engine derives supported surfaces and connected traffic lanes each time a town loads.
- `objects` maps stable IDs to an asset ID, upper-left position, oriented footprint, turn and optional overrides. `pins` uses its own stable IDs. Attached pins refer to object IDs. Only the start pin is mandatory.
- `baseSeed` rebuilds the starting street and lot pattern. Explicit objects, changed tiles and `removed` IDs override it. Keep a seed fixed when changing individual lots. The zone brush stamps ordinary objects.
- `rules` sets mode, seconds, cash, weather, season, biome and starting tier. `assets` holds optional embedded packages. Only authored inputs are serialized. Projection, renderer caches, history and simulation debris are transient.

See [Mill Creek](../src/content/custom/mill-creek.json) for a complete example. The tests use real map imports, building constructors and simulation steps. Run `npm test -- src/maps/maps.test.ts src/designer/`. With Vite serving port 5173, `node scripts/verify-map-editor.mjs`, `node scripts/verify-map-library.mjs` and `node scripts/verify-map-history.mjs` exercise desktop and touch workflows in isolated Chromium profiles. Set `MAP_TEST_URL` for a different local origin.

On a busy machine, finish the unit suite before recording gameplay or running the browser checks. If a campaign test times out during a capture, run that case alone at its original timeout to check for a regression.
