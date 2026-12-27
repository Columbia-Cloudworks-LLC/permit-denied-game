# Wreck mode

Open an asset in [Asset Editor](/designer/) and choose **Wreck** above the lot. Press **Play** for a first hit. Pause, tap a damaged part, and try a different seam or material. Switch back to **Build** to see your intact design.

## Try a controlled collapse

1. Open **Sequence**. On a narrow screen this tool is labeled **Cues**. Turn on **Park dozer** to preview the sequence by itself.
2. Select **Whole building**, scrub to frame 15, choose **Lean**, then **At frame**. Pick a direction. The default lean takes 30 frames.
3. Choose **Add next cue**. Change its action to **Collapse**, choose a roof section as the target, and set **Delay in frames** to 30. This releases the roof at frame 45.
4. Add another cue with **Dust plume** and a delay of 6. Press **Reset take** and **Play** to watch the three actions together. Drag a diamond in the upper timeline to change its timing, or enter an exact frame count in the inspector.
5. To make the same sequence react to the player, select the first cue, choose **First impact** and set its delay to 0. Turn off **Park dozer** and press **Play**. The other two cues keep their relative delays.

**Stage a collapse** creates an editable lean, a series of floor releases from the top down, and a final dust plume. With the dozer parked, this starts at the playhead. Otherwise it waits for first impact. A building leans as a whole. Its supports keep their grid positions until they give way. The simulation controls falling pieces and collisions.

## Choose what starts each cue

| When | What it waits for |
| --- | --- |
| First impact | The first damage registered on the asset |
| Part hit | Damage to the selected source |
| Part breaks | The source failing or separating |
| Part falls | The source starting to fall or detaching |
| After cue | The selected earlier cue firing |
| From start | A specific frame from the beginning of the simulation |

Each cue runs once per placed asset. The **source** can be a different part from the **target**. For example, let a broken window trigger sparks at a nearby sign. The first simulation step is frame 1. At 60 frames per second, 15 frames is a quarter of a second. Timed cues also run from the start of a playable map. Use a hit or a break to wait for the player.

## Shape the damage

- **Inspect** picks parts and effect markers. **What happened?** lists recent events, including a lost support or a directing cue when one was identified. Use **Parts** or the floor cutaway for hidden pieces.
- **Fracture** paints weak seams, directional hinges or stronger welds. Choose **One wall cell at a time** for a small weak spot. Strength applies to parts with health or structural resistance. A painted rule on a cell takes precedence over the same setting on its part, floor or building.
- **Debris** sets fragment material, size, scatter, tint and how much rubble lingers. Choose **Aftermath** for a surface mark, material pile, scrap or machinery. The game's debris budget still applies.
- **Effects** places dust, sparks, smoke, scorch marks, fuel blasts and water spills. Adjust their timing and position on the part. Blasts and spills can affect the surroundings.
- **Erase** removes the selected paint or effect layer. Remove a structural action with **Remove cue** in Sequence. A brush stroke or slider change takes one undo step.
- **Presets** apply a collection of part settings. Save one with a name to carry the material and fracture settings and a break effect with its timing, color and position between assets. Saved presets travel in the asset and are available in the same browser.

## Test and compare

- **Impact** sets approach, offset, speed and blade. Drag on the lot to aim. **Auto-ram** starts a fresh test. **Record drive** captures WASD or arrow inputs and Space for the blade. Touch controls are available during recording. Press **P** or **Stop** to finish. Play from the beginning to reuse the recording. Changing the test hit or leaving Wreck ends that take.
- **Space** plays or pauses outside recording. Use **←** or **→** to step, **R** to reset and **G** to frame the lot. Press **Escape** to pause, close a panel, then return to Build. Choose a slower playback rate or a test length up to one minute.
- The lower timeline shows observed hits, breaks, falls and cues. **Events** jumps to one. The upper row in Sequence shows timed cues and triggers whose time is known. Dragging a linked cue preserves its trigger and changes its delay.
- **Stay on frame** keeps the playhead fixed after edits. **Follow break** keeps the same distance from the selected event. If that event no longer occurs, the editor returns to the original frame. Backward seeks and edits replay the fixed steps on a fresh lot, so long runs can take a moment.
- **Compare** replays the same inputs without the authored destruction settings. **Show edits** returns to your version. To compare two authored versions, choose **Review → Pin current settings**, make your edits, then press **Compare**. The reference lasts until you clear it or leave Wreck.
- **Review → Test all 8 directions** captures a fresh auto-ram from each direction at the current frame or frame 150, whichever is later. Select a result to load that approach.

## Save and reuse

Open **Checks** to find missing targets, incomplete links or loops. Fix the affected cues before saving. **Save** updates the local catalog. **Export** gives you a portable asset. The optional `destruction` object in the main asset JSON contains `rules`, `cues`, optional `presets` and a default `preview` hit. Assets without this object keep their original physics. **Save default hit** stores a preview setup only. Manual driving inputs, test photos and simulated damage stay out of the file.
