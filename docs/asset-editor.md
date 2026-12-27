# Asset Editor

Open [Asset Editor](/designer/) online. To run it locally, use `npm run designer` from the game directory. The editor and your catalog share the same browser storage as [Map Editor](map-editor.md).

## Build a first room

1. Choose **Building**. The yellow dot marks the point that snaps to the Map Editor grid when placing or rotating the 8 × 6 lot. To change the size, select the building name in the top bar.
2. Choose **Build → Room**. Press and drag between two squares. Green shows where the room fits. A red outline explains what is in the way.
3. Tap a material, then try a sturdiness setting. Choose **Build → Furniture** and put a table inside. Choose **Build → Roof** and drag on the raised grid to cover the room. Add a **Rooftop unit** and set its weight.
4. Use **Supports** to see load paths. Mint marks bearing parts. Red pulses flag unsupported parts. Select a warning in **Checks** to frame the part. Add a pillar or move the unsupported part.
5. Choose **Test Smash**. Drive with WASD or the arrow keys and hold Space for the blade. On touchscreens, hold the on-screen arrows and Blade. **Freeze** pauses the simulation. **Step frame** advances one sixtieth of a second. **Reset** resets the run. **Stop** or Escape restores your selection and design.

## Author destruction

Choose **Wreck** above the lot to test an impact, paint weak points, set debris or choreograph a collapse. The [Wreck mode guide](wreck-mode.md) walks through a timed sequence, reactive triggers, replay and comparison. **Build** returns to the intact design.

## Work on details

- Use **Components** to search by name, room, floor, material or part ID. Selecting a result reveals it on its floor. The floor picker controls how high you can see. Choose **All floors** to restore the roof.
- Use **Layers** to see inside and **Preview** for seasons, climate and damage. Previews leave your files unchanged.
- Use **Select** to move a part. Use **Paint** or **Erase** for a whole stroke. The eraser starts on the active floor. Choose **All floors** in its tool options to remove that restriction.
- Hold Shift or turn on **Repeat** to keep placing parts. Press R or tap the rotate arrow for a quarter turn. Use the mouse wheel or pinch to zoom. Pan with two fingers, middle drag or Space and drag. G frames the whole lot.
- Undo and redo with the arrow buttons or Ctrl+Z and Ctrl+Y. A drag makes one history entry. Undo history lasts until you open another asset or reload.
- **Prop** starts from an existing object shape. **Landmark** starts with an editable example. **Vehicle** opens the [Vehicle Editor](vehicle-editor.md) with six starting bodies, fleet tools and crash tests. Select the title to change size, appearance or type. **Clone built-in asset** gives you a separate ID for the remix.

## Keep and share work

The current changed draft is written to IndexedDB within two seconds. Reopening the editor offers to resume, download or discard it. **Save** writes a named catalog entry with a thumbnail. **File → Use in Map** saves and switches editors. Find it under **Assets → Custom**. Use **Embed custom assets** when exporting a map for another browser.

**Export** offers a portable JSON package, a Node authoring script and a transparent PNG. Download JSON for a backup before clearing site data. **Import JSON** accepts that package or the original JSON files selected together. If the ID is already in use, the editor makes a copy.

## File format

The title opens **Asset settings → Raw JSON**. A portable file contains `schemaVersion: 1` and a `files` object keyed by package filename. Each value is the JSON data for that file. The editor preserves extra fields when saving, and the simulator reads only the recognized fields. The generated `author-*.mjs` writes package files when run separately from the repository root. The editor loads data files only.

Building packages can include a `blockPlan` with an optional grid origin, an ordered array of blocks and a list of removed IDs. A block can replace a generated part by ID. Each new part receives a local ID. Coordinates are local to the lot. Floors start at zero, turns count quarter turns, and elevation uses the game's floor height. A room contributes boundary walls and a slab. Sturdiness uses five presets. The salvage setting on a wall run or deck applies per cell. Ground slabs persist in the simulation.

## Verification

Run `npm test -- src/designer` for the package, edit and simulation tests. With Vite running, use `node scripts/verify-asset-editor.mjs`, `node scripts/verify-wreck.mjs` and `node scripts/verify-map-editor.mjs` for browser coverage. Set `ASSET_TEST_URL` and `MAP_TEST_URL` to the server origin if using a port other than 5173.
