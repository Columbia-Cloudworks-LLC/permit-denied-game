# Inspect partial demolition

Open `/destruction/` on the Vite dev server or run `node scripts/build-destruction.mjs` and open `artifacts/destruction/Inspector.html` in a WebGL browser. The portable page embeds the renderer, simulation, catalog and controls. It runs offline, with an isolated lot and no campaign save. The production game build does not include the inspector.

## Find the first bad frame

1. Search for an asset. Pick a ground-plan square, a target in the list or the base of a visible piece. Hover over a square to locate it. South is at the bottom of the plan. Interior pieces can be blocked by other structures.
2. Use **Controlled hit** to load one piece, a section centered on it, a continuous exterior wall or all the ground cells of that building. The selected side resolves corners. Sections stop at gaps. Shift-click to toggle individual pieces. **Strip** removes the remaining cladding on the selection.
3. Use **Stock dozer** to test actual contact. Choose the approach, offset, blade position and number of drive frames. The machine starts outside the asset on each pass. Damage and debris carry over. The full blade can hit neighbors or fail to reach the target. Hold W/A/S/D to continue with the current machine and release to pause.
4. Leave **Preview four hits** enabled to compare independent targets at the same frame. Use [ and ] to scan the target list. **Review cuts** renders four rows at a time, covering single targets and every contiguous exterior wall interval. In dozer mode it offers every target from each of the four sides. Choose a frame to load the full replay. Closing the sheet leaves the current run alone.
5. Turn preview off to accumulate different hits. Scrub the timeline, press Space to play and pause, or use left and right arrows to advance by one simulation tick. Hitting again from an earlier frame replaces the later history. **Before** temporarily restores the intact view. Drag to pan, scroll to zoom and use **Locate** to focus on a piece.
6. Check the normal view first, then use **Cutaway** or **Layers** for the floors, surviving faces, attachments, supports, collision, contents and debris. Dust is hidden initially. **Flag frame** stores a local note with a replay. Export the notes before moving the page. **Save PNG** saves the renderer without the controls. **Copy replay** includes the local path, so share the same inspector build and replace the part before `#` when moving between devices.

## Check damage from the driver's seat

Use **Stock dozer** with **Dozer & cutaway** enabled. Each direct hit that takes strength off a structural piece or its cladding throws a short spray of chips over the blade. A wide blade can throw chips from several sections at once. The chips fade in about a third of a second. The inspector sidebar shows exact HP for the selected piece.

Turn off **Layers → Dust & effects** in the inspector to hide chips and dust during both controlled hits and stock passes. Keep **Roof**, **Walls** and **Dozer & cutaway** on and turn off **Target markers** to check visibility from the play camera.

The recessed walls of Courtyard Apartments, Courtyard Midrise, Creole Court, Garden Apartments and Palazzo di Freeway chip above the blade, exposing brick and a widening break. At the CCGT condenser and Mega Beaver Travel Plaza, watch the steel fold between its anchored head and foot. These changes follow the damaged piece through five levels of wear. Nearby foreground pieces fade along the line of sight to the hit, keeping the opening visible after a breach. In play the cover returns to normal when the driver leaves. Returning brings the damaged section back into view.

## Repeatable capture and checks

Run the following commands at the repository root. The two browser scripts expect Playwright Chromium and a freshly built portable page. Outputs go to `artifacts/destruction/`. Keep the inspector beside the galleries so that frame links work.

| Command | Result |
| --- | --- |
| `node scripts/build-destruction.mjs` | Build the offline inspector from the current source. |
| `node scripts/test-destruction.mjs` | Exercise the offline UI, frame selection, scan, replay, driving, resizing and catalog. |
| `node scripts/test-destruction-hits.mjs` | Check 44 exterior targets at 1.15× and 0.88× with effects on and off. Sweep all 66 recessed wall sections and posts separately with effects off at 1%, 25%, 50%, 75%, breach and settlement. |
| `node scripts/verify-destruction.mjs` | Check each catalog entry. Write `coverage.json` and fail on flagged assets. |
| `node scripts/verify-destruction.mjs building:bakery` | Recheck a subset and write `subset.json`. |
| `node scripts/capture-destruction.mjs --variants` | Save one controlled sequence for every variant in `Gallery.html`. |
| `node scripts/capture-destruction.mjs --dozer --buildings` | Save one stock approach per building and site in `Passes.html` plus `Passes.json` with combined structure and cladding HP. |
| `node scripts/capture-destruction.mjs --dozer --outer --frames=120 site:farmstead` | Retry with longer runs aimed at the southernmost structural row. Results go to `Outer.html` and `Outer.json`. |
| `node scripts/capture-destruction.mjs --spans building:bakery` | Render every single target and contiguous wall cut on this lot. |
| `node scripts/capture-destruction.mjs --pieces --dozer building:bakery` | Aim the real blade at each individual target using its default approach. |

The capture tool accepts multiple catalog IDs. Leave them out for the full catalog. Use `--pieces` for individual targets, `--groups` to include short sections and entire walls, or `--spans` for every contiguous length. These modes write one gallery per asset. Add `--variants` for every variant. A full sweep can produce many gigabytes. Set `PD_DESTRUCTION_DIR` to use another capture folder containing `Inspector.html`.

Each row shows the intact asset, four hits and two further intervals of 52 and 120 ticks at 60 Hz. Controlled hits use 25% of the original combined strength per hit by default. Vehicles use collision impulses. A stock pass applies 44 ticks of full throttle with the blade down. In `Passes.json`, `first` is the first checkpoint where the aimed structural piece has breached, fallen or disappeared. A zero means it stayed up for four passes. Check HP and the approach path before interpreting that as a durability problem.

## Compare whole buildings frame by frame

Build the inspector first. These commands write raw capture data under `artifacts/destruction` or `PD_DESTRUCTION_DIR`. Each capture command can also take a list of building or site IDs for a targeted rerun after a full sweep. Keep the baseline in a separate folder before changing the renderer.

```sh
node scripts/build-destruction.mjs
node scripts/capture-stages.mjs entrances
node scripts/capture-stages.mjs stages
node scripts/capture-stages.mjs presets
node scripts/review-stages.mjs
node scripts/test-review.mjs
```

- **Stock dozer** tests the elementary and high school entrances on the original 44-tick approach. The machine and dust are hidden for the close-up. The first breach counts the targeted piece, even when a neighbor falls sooner.
- **Whole building** records 13 checkpoints. One controlled hit sequence loads a ground piece to 25%, 60% and 100%, waits for the gap, widens it to a section, a wall and two faces, removes ground supports, then follows the collapse and settlement. A site receives a target in each building. **Impact close-up** zooms in for the first eight checkpoints. **Landing area** includes a wider view for monuments and elevated tanks.
- **Designer presets** starts from an undamaged lot for each of six independent tests. The roof test hits the supporting posts on open decks. Removing core supports can leave other structures standing.
- **Review.html** loads the chosen asset from the adjacent `frames` directory, offline. Select a checkpoint and use **Replay from this frame** to inspect the sequence between captures. For covered targets, the ground-floor link hides the roof and trim and marks the selected piece. Designer presets are independent stills. Keep `Inspector.html` with the gallery.

For a comparison run `node scripts/review-stages.mjs artifacts/review artifacts/baseline` with the original `stages` and `entrances` folders in `artifacts/baseline`. `Review.json` records the asset list, number of matched frames and any differences in standing counts, remaining walls, roofs, unbroken fixtures and loose debris. Use identical settings for both captures. The script compares simulation counts, so visually inspect changes in the paired images as well.

## Coverage and limits

The verifier primes the renderer's surface cache, checks each ground cell and distinct short or whole-wall group, and inspects the shell during damage and collapse. It checks visible face coverage, duplicate or stale finishes, invalid positions, lost mounts and premature upper-wall loss. It also steps through non-wall targets and catalog variants. Its sample count measures simulation checkpoints. Visual review is still needed for drawing order, art, lighting and the appearance of rubble.

The isolated lot uses the game art and simulation with a fixed camera and seed. Use custom selections, steering and recorded replays to investigate unusual damage orders, partial panels and off-center impacts. Career upgrades, intervening town traffic, every possible angle and every order of impact are outside the default sweep.

For automated inspection, load `Inspector.html?capture` and wait for `window.__destruction`. The object exposes `catalog`, `studio`, `cases(true)` for all wall intervals and `snapshot()` for current target health, state, coordinates and support data. See `scripts/capture-destruction.mjs` for a complete example.
