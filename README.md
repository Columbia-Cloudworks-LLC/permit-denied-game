# PERMIT DENIED

The County Said No.

[Open the project wiki](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/wiki) for the city directory, jokes and sources, game design, asset catalog and destruction guide. [Update a guide](docs/wiki/README.md).

A browser demolition arcade: you drive a bulldozer through a compact isometric town, grind buildings apart, and finish the work order before the county clock hits zero. Sandbox mode plays the same seven campaign levels without the county clock.

At home, visit [Villa Porvenir](docs/villa-porvenir.md). Select México on the continental atlas, or search for Home. Press **J** in the yard for a town map, fast shop and dispatch access, La Voz and your collection.

## Run

```powershell
npm install
npm run dev
```

Open the URL Vite prints (http://localhost:5173).

In VS Code, **Terminal → Run Task** offers **Dev server: start**, **stop**, and **restart**. Stop finds the server by its port (5173), whichever terminal started it.

- **Windows:** work in WSL. The workspace recommends the WSL extension; use **WSL: Reopen Folder in WSL**. A Windows window opened on a `\\wsl.localhost\...` folder still runs the tasks inside WSL. A native Windows checkout runs them natively.
- **GitHub Codespaces:** `.devcontainer/` uses Node 22, like CI, and runs `npm ci`. Start the task and open the forwarded port 5173. Hot reload works through the HTTPS forward.

Separate Vite entries, not imported by the game:

- [Asset Editor](docs/asset-editor.md) — launch with `npm run designer` or open `/designer/`. Draw a building, customize a prop, landmark or vehicle, or remix a game asset. Try **Test Smash**, save to the local catalog and choose **File → Use in Map**.
- [Map Editor](docs/map-editor.md) — open `/designer/?tab=map` to paint a town, stamp assets, set objectives and run **Test Smash**. Use **Library** to keep named maps with thumbnails, capture a neighborhood or place a reusable block. Open **History** on a saved map to compare color-coded changes, label milestones or restore a single neighborhood or an entire version while keeping your current edits. Bundle exported map JSON files in `src/content/custom/` to give each map a game link such as `/?map=mill-creek`. Custom games stay separate from campaign progress.

See the [geography pipeline, audit and debug views](docs/geography.md) for procedural districts.

Try the [terrain elevation studies](docs/terrain-elevation.md) in Sandbox. [Mount Lee](http://localhost:5173/?mode=sandbox&terrain=hollywood&seed=43179&weather=clear&season=summer&daylight=late-afternoon&traffic=normal) starts on the road below the sign. Scroll to change zoom and press **G** for the overview.

Sandbox and campaign levels can be opened directly:

```
http://localhost:5173/?sandbox=1&level=city-downtown
http://localhost:5173/?sandbox=1&ranch=1
http://localhost:5173/?perf=1
http://localhost:5173/?sandbox=1&level=suburb&nhood=1
http://localhost:5173/?mode=challenge&seed=19&level=city-downtown&nhood=1
http://localhost:5173/?mode=challenge&seed=19&level=city-borough&nhood=1
```

Older size links still open a level: `district=d10` or `classic` is County, `d30` is Suburb, and `d100` is City Downtown. The address bar is rewritten to `level=`.

Time Challenge inspect links skip the title and open that campaign level. `G` frames the whole town and switches on the distant view. It does not draw road paths or parcel envelopes. The neighborhood graph is its own switch in the Debug panel. `?nhood=1` frames the town and turns that graph on. In the local `npm run dev` console, `window.__pd.urbanSnapshot()` dumps band/role per lot; `window.__pd.lookAtTown('overview')` frames the town. Production sessions expose that typed debug bridge only with `?debug=1` (or yard/test-map links), not the live `Game` instance.

Ranch benchmark: `?sandbox=1&ranch=1` loads d10 seed `17634759` with the dozer on the ranch south lawn, facing the house. **R** rebuilds the same lot. Drive **W** into the south wall; **Space** for a powered blade. Chip the middle three south cells, then ease off and watch those roof bays sag, hinge, fall, and settle into pushable panels. Leave and drive back — the wreck and rubble stay. A long hold on **W** punches through the whole house.

```powershell
npm test                 # fast unit tests
npm run test:integration # district and campaign generation matrices
npm run check            # TypeScript for src and operational scripts
npm run build            # typecheck + production bundle + JS budget
npm run test:pwa         # web app manifest, icons, and service worker
npm run preview          # serve the production build
```

`npm test` is the local presubmit. Linux CI also runs integration and soak; Windows CI keeps the required `windows` job as unit tests, script tests, build, and PWA. Benchmarks are `npm run test:bench` and are not a merge gate. See [docs/testing.md](docs/testing.md) and [docs/bundle-budget.md](docs/bundle-budget.md).

Mobile UI verification: with the Vite dev server running and Playwright Chromium installed (`npx playwright install chromium`), run `npm run test:mobile`. Set `MOBILE_TEST_URL` if using another port. The check covers phone/tablet geometry, an installed-display landscape viewport, PWA manifest/icon discovery, multi-touch resets, menus, warnings and permit resubmission; screenshots go to the ignored `docs/visual-verification/mobile-ui/` directory. Service-worker registration is verified from the production bundle by `npm run test:pwa` after `npm run build`. Point `MOBILE_TEST_URL` at `npm run preview` to also fetch `/sw.js` from that mobile pass.

To check installed updates locally, keep the previous production build in `artifacts/previous`, build the new revision into `dist` and run `node scripts/verify-pwa-updates.mjs artifacts/previous dist`. Use different release versions or `DEPLOY_SHA` values. Append `--legacy` when starting with 2.0.6 or earlier. The test serves both builds at one local origin and uses an isolated Chromium profile.

## Play

[Live controls](docs/live-controls.md) let you tap a ready weapon, then tap its target. Missions and movement continue while you aim. Each military unit has its own cooldown.

**Act IV · Joint Command** starts with a career Ottawa win or an existing Ottawa atlas clear. Choose **Act IV · Canadian Raids** after the Ottawa win to take on four Canadian posts. Take both rosters to any campaign map with **F**. Use **J** to link orders from different countries. [Try the full arsenal in a county](http://localhost:5173/?mode=challenge&region=US-WI&county=1&joint=1), [attack Fort Midnight Sun](http://localhost:5173/?raid=8&joint=1) or [read the joint command field guide](docs/joint-command.md).

**Act III · Battle of Ottawa** opens to a commander who has won Washington, D.C. Choose **Battle of Ottawa** after the fourth U.S. raid or [deploy directly](http://localhost:5173/?battle=ottawa). Press **B** to cut a crossing, open the Rideau locks or direct the relief column. Press **F** for field orders and hold **Space** for shelter. [Practice with the full fleet](http://localhost:5173/?battle=ottawa&practice=1) or [read the Ottawa field guide](docs/battle-of-ottawa.md).

**Act II** starts after a Washington, D.C. Time Challenge win. Choose **Act II · Take Command** on the results screen to start the first of four U.S. base raids. Press **F** for a suggested unit, rotate a pass with **R** and confirm with **Enter**. Take the striped transfer pad with the blade down. Earned powers work across the campaign. [Play Fort Carbon Copy](http://localhost:5173/?raid=1&practice=1) or [read the field guide](docs/act-two.md).

**Capitol sieges** appear in Time Challenge at County 7, Washington, D.C. and Ottawa. For practice without career credit, use the rehearsal links for [Washington](http://localhost:5173/?mode=challenge&region=US-DC&county=6&siege=full&season=summer) or [Ottawa](http://localhost:5173/?mode=challenge&region=CA-ON&county=7&destination=gn-6094817&siege=1&season=summer). Press **B** to see the motorcade and redirect a marked round. [Read the field guide](docs/capitol-siege.md) for all three defenses, batteries and extraction.

**Public Works in the campaign** runs on the normal county maps in Time Challenge and Sandbox. Try [Iron River](http://localhost:5173/?mode=challenge&region=US-WI&county=1&season=summer) with a stock machine. After the drop, press **C** or tap **Public Works**. Pick No. 14 and **Dispatch sweep**. The clock holds while the board is open. Watch the wreck cross the main, transformer and wall. Drive to take back the camera.

- **C** opens and closes dispatch. Use **G** in the board for the county view, left/right to change crews and **1 / 2 / 3** for Sweep, Flush or Trip. Choose the blade angle or arm a main for a passing patrol. In Overtime, holding C still cashes out.
- **E** or **Tow** hooks a nearby vehicle. Steer to swing it, then press again to release. A standing wall blocks the line. A lowered blade on the rear of a ready plow starts a free square pass.
- Campaign radio orders are limited. Use the blade and the recovery line when they run out. Public Works bonuses appear on the optional checklist. Finish the original contract to bank the escrow. See [crew rules and examples](docs/traffic.md#county-dispatch).

**The county fights back.** After the first sweep in [Iron River](http://localhost:5173/?mode=challenge&region=US-WI&county=1&season=summer), wait for **Locked** and use **E** or **Tow** on the code van. The first reversal earns $750 in escrow and another order. Open **C → Case file** to see what the county learned. [Threats and countermeasures](docs/county-response.md).

**Wildlife crossings** share the county maps. Start in [Selawik, Alaska](http://localhost:5173/?mode=challenge&region=US-AK&county=1&season=summer). Press **H** after the drop and **Enter** to drive the moose through a patrol. Press **H** again during the rush to spend another flare and turn the herd. Try [Ulukhaktok](http://localhost:5173/?mode=challenge&region=CA-NT&county=1&season=winter) for a caribou crossing or [Clyde River](http://localhost:5173/?mode=challenge&region=CA-NU&county=6&season=winter) for the muskox crescent. See the [field guide](docs/wildlife.md) for touch controls, wardens and rewards.

Open [Public Works order 014](http://localhost:5173/?job=public-works) for a standalone demolition job. Demolish the permit booth. For the county assist, leave the starting line on **3 Tail**, hold **W + Space**, and let go of both as soon as the dump truck starts to swing. Keep the road clear for No. 14. A missed pass still leaves the booth open to a direct hit. Press **R** to reset and try **1 Cab** or **2 Center**. Touch controls include the same starting positions and a restart button.


https://permitdenied.app (also https://www.permitdenied.app)

On current Android Chrome, open the site and use **Install app**. That installs PERMIT DENIED as an application, not a browser bookmark: the home screen and launcher show the game icon, and launch opens `https://permitdenied.app/` fullscreen in landscape without browser tabs or the address bar. After one successful online load, the installed app can reopen its cached shell while briefly offline. Catalog, designer, privacy, and terms pages are not part of that shell and fail clearly without a network. Online launches request the current game first. If the connection fails or stalls, the last installed build remains playable. The game checks again when it comes back online, returns to the foreground or reaches the title screen. A newer release loads automatically at the title. An active or paused run can finish without interruption.

Source: https://github.permitdenied.app (permanent redirect to the GitHub repository)

Vercel hosts the Vite static build. GitHub Actions owns deployment to the linked `permit-denied` project on the Columbia Cloudworks LLC team. After Linux and Windows CI pass, internal pull requests get preview deployments and `main` gets production deployments. Ship with the Claude Code `/release` skill (`.claude/skills/release/SKILL.md`): one pull request into `main`, inspect remaining work, bump `package.json` and `package-lock.json` to the next `X.Y.Z` (see the release milestones in AGENTS.md), title the PR `Release X.Y.Z: <short what shipped>`, then commit, wait on CI, merge, and sync `main`. About & Credits shows that package version. Do not merge a ship without the bump. A stacked PR is a different topology — several branches and several pull requests, each based on the branch under it — and is not several commits inside that one ship pull request (`/stacked-pr`, `.claude/skills/stacked-pr/SKILL.md`). Internal pull requests get their own preview whichever branch they target. Deployment links appear in GitHub deployments and the CI job summary. `vercel.json` disables Vercel's automatic Git builds to avoid duplicate deployments. Fork PRs run checks without deployment credentials.

GitHub Actions repository variables are the source of truth for `FACEBOOK_APP_ID`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`. `VERCEL_TOKEN` is a repository secret used only by deployment steps. `FACEBOOK_APP_SECRET` remains stored for future server-side integration and is never passed to the build or browser. There is no duplicate App ID setting to maintain in Vercel or source code. The Vite HTML transform injects the public `fb:app_id` from the workflow environment; deployment builds fail if it is missing or malformed. Local builds omit the tag unless `FACEBOOK_APP_ID` is provided.

Actions builds with the repository's configuration, checks the generated metadata, and uploads only the compiled static site through Vercel's Build Output API. The API path avoids a Vercel CLI user-profile lookup that fails for the current team token. Older commits skip deployment when the branch has advanced. To redeploy after a variable or token update, dispatch the CI workflow on `main` (production) or the relevant internal branch (preview). Changing GitHub configuration alone does not change an already deployed page. The workflow verifies the production metadata after deployment. Test the build helper with `node --test scripts/*.test.mjs`.

IONOS is only the registrar. Authoritative nameservers are Cloudflare (`dee.ns.cloudflare.com`, `elliott.ns.cloudflare.com`). Game apex and `www` stay DNS-only at Vercel. A wildcard `*.permitdenied.app` CNAME also points at Vercel, so `github.permitdenied.app` already resolves and presents the existing wildcard certificate. Production deploys attach that hostname to the `permit-denied` project; the Build Output API then issues a 308 to `https://github.com/Columbia-Cloudworks-LLC/permit-denied-game` for every path on that host. The original Vercel DNS zone is retained for rollback. No backend, accounts, or API keys. Entirely client-side.

## Publishing social clips with a PR

Follow the [social kit instructions](marketing/social/README.md) for every pull request. Store social clips in Google Drive. Only commit videos used by the game itself.

## Automated title screenshot

Internal pull requests automatically capture `public/social/permit-denied-title.jpg` from the production build. The Title Screenshot workflow uses a pinned Playwright Chromium version on Ubuntu 22.04, a fresh browser session, reduced motion, and the existing 1199 × 630 social-image dimensions. It waits for the title, assets, fonts, and consecutive identical frames before saving. The image is also available as a workflow artifact.

When the image changes, CI commits only that file to the PR branch, then explicitly dispatches the normal Linux/Windows CI workflow on the updated branch. Bot commits are excluded from capture to prevent loops; pushes never overwrite newer branch changes. No extra token or direct push to `main` is needed. During the initial installation PR, capture runs but automatic commits wait until CI's dispatch support has reached `main`. Fork PRs do not receive write access or automatic image updates. Release reviewers should wait for Title Screenshot and the checks on the final commit before merging.

For a local preview, run `npx playwright install chromium`, `npm run build`, and `npm run screenshot:title`. The capture script starts and stops its own preview server on port 4173. CI is the canonical renderer; operating-system font differences can change local image pixels. The generated social image is an intentional tracked asset; `dist/` and temporary captures remain untracked. Social networks may cache the image after deployment.

## Controls

On touch devices the world fills the screen, with floating corner controls and compact cash, time, heat and track readouts. Pause opens equipment and objective details, permit resubmission and Settings.

Switching tabs or apps pauses live play. Choose Resume to continue. The game clears held inputs and retries interrupted audio when you return or interact again.

**Settings → Graphics** changes rendering immediately. Standard keeps the display refresh rate and caps pixel density at 2×. Balanced caps rendering at 60 fps and 1.5×. Battery saver caps it at 30 fps and 1×. All three use the same 60 Hz simulation. On supported devices, Settings also lets you turn off the automatic screen wake lock during play or opt into short vibrations for blade engagement and heavy impacts. The browser may decline these requests. Preferences are saved locally when storage is available.

Touch controls appear automatically on coarse-pointer devices; use `?controls=1` to preview them on desktop. The left stick drives forward/reverse and steers relative to the dozer, with a 15% dead zone and proportional speed. Hold the right POWER BLADE button to power the blade while driving. Releasing the stick coasts; releasing the blade lets an already-started powered push finish.

The operator console includes engine-heat and track-stress gauges, a hydraulic blade indicator, and touch controls at the lower corners. The top bar shows rolling cash wheels and an amber digital clock. Pause (or Escape) opens the game menu with Resume, State Map and World Map, Restart Site, Bail Out to Yard, Main Menu, and icon buttons for Controls, Sound and About. There is no New Game during a run: deploy another county from the maps instead. Before you leave, restart or replace an active run, the confirmation shows the actual settlement. **Settings** includes the [sound mixer](docs/audio.md), title animation, weather effects, Sandbox traffic and a guarded progress reset. Choose **Settings → Debug tools · Test map** from the title or pause menu. Entering the All Assets Sandbox replaces the current site after confirmation. Debug shortcuts work only on test maps. Use **Assets** to search, pin and copy stable identifiers, **Inspector** for scene diagnostics, **Atlas** to inspect coordinates and open a Sandbox test in a separate tab, and **Session** for scenarios. Freeze Simulation and Step One Frame remain above the tabs. Opening Debug releases held input without pausing the simulation; Escape closes it first. Menus and results dismiss Debug. **Record Playthrough** restarts the site and captures every fixed step until you stop it from the on-screen badge. **Replay Last** / **Load Replay…** rebuild that site and replay the recorded inputs without live control, then report MATCH or DRIFT against the recorded end state. See [docs/testing.md](docs/testing.md#recorded-playthroughs). Rotation, backgrounding, menus, and gameplay overlays release held controls.

| Key | Action |
| --- | --- |
| W / ↑ | Forward |
| S / ↓ | Reverse |
| A / ← | Steer left |
| D / → | Steer right |
| Space | Powered blade (short cooldown) |
| Enter / Esc | Skip the celebration after the initial impact |
| R | Restart the same layout and seed |
| N | New seed (same level) |
| Q | Arm a ready Shaped-Charge Blade while holding the blade down. The touch icon also lowers the blade. |
| Shift | Aux-slot attachment: JATO burn, ripper up/down, or harpoon fire/release |
| T | Home Yard: rebuild the proving-ground lanes |
| Esc | Pause |
| M | Mute |
| V | Spawn a road vehicle on the test map |
| P | Send a police cruiser onto the test map |
| G | Frame the whole town. Neighborhood graph is a Debug switch (`?nhood=1` frames and draws it) |
| Grave accent / F8 | Test map only. Toggle performance timings or HUD visibility. |

HUD shows **BLADE UP** / **BLADE DOWN**. Deaths: **ENGINE COOKED** (overheating or depleted engine health), **TRACK THROWN** (high-speed pole/impact stress), **COUNTY CLOCK** (time).

## How it plays

**Play** unfolds the North American road atlas. Hover or focus a region to draw a grease-pencil loop. Pick it and press **Go**, or double-click to open the sheet. Choose a stop and press **Start engine**. The weather controls apply to the selected stop. Switch between **Time Challenge** and **Sandbox** on the sheet.

**Search** accepts names, aliases and region codes. Try `Aurora IL`, use the arrow keys and Enter, pick a recent stop or try **Surprise me**. Tap a postcard to enlarge it or star it for your favorites. Search includes filters for unvisited, completed, authored and generated places. Your most recent stop appears first in **Play → Search**.

Each district has one to three stops. Any Time Challenge win there counts once toward regional progress. Clear six different districts to open the capital challenge. You can still collect every individual stamp. Open **About → City index** for the full list, population estimates and current totals for [authored plans](docs/city-plans.md), procedural towns and fixed estates. See [sources, exceptions and authoring](docs/destinations.md).

**Houston, Texas.** Search for Houston or open `?mode=challenge&destination=gn-4699066`. In **Pending Further Study**, clear the generator yard, 801 St. Joseph and the Astrodome in any order. Spare NRG Stadium for a $2,500 bonus. Sandbox opens the same Inner Loop map without a clock. Austin remains the default Texas Downtown stop.

**Uranium City, Saskatchewan.** Search for Uranium City, switch to Time Challenge and choose a contract before pressing **Start engine**. The Three-Year Warranty sends you to CANDU High. For a different run, reclaim six basements, collect 15 boil notices or silence the recruitment booth at the Beaverlodge exhibit. [See all four routes and bonuses](docs/city-plans.md#uranium-city-saskatchewan).

Time Challenge is seven timed levels on the same town. Each level shows its cash target and landmark on the top bar. Chip walls, breach rooms, collapse floors. The ranch house is the demolition benchmark — open `?sandbox=1&ranch=1` and see **Run** above. Full building bonuses pay more. There are no in-run upgrades: the dozer runs with whatever the Heavy Shop installed (see **Home Yard and the Heavy Shop** below).

**Survival.** Dodge the red warning circles. Wrecking a response vehicle cancels its attack. Armor absorbs hits first. SCRAP orbits your dozer, picks up scrap from broken walls, machinery, demolished buildings and wrecked response vehicles, then welds it back onto your armor. Engine damage persists for the run. Buy plating, engine reinforcement and recovery drones in the Heavy Shop. Drone levels 6 and 10 add a second and third quadcopter.

**After a win.** Complete every required objective to bank your contract. Earned optional bonuses count. Clearing all eligible properties by that same tick adds $10,000. Watch the skippable finale, then continue to the next county or return to the map or yard. Revisit in Sandbox for untimed play with session-only scoring.

Sandbox mode has no county clock and does not end from heat or thrown tracks. Restart (R) rebuilds the same layout and seed. New Lot / N rolls a new seed. The atlas's season keys set the season for every county played from that map, and each state sheet's switch picks Time Challenge (clears mark the map and bank cash) or Sandbox (just for fun). Each county rolls its own weather (Clear, Overcast, Rain or Snow, Storm or Blizzard, Fog) when the map opens, and the state sheet can change it for the selected county before deploying. Its geography sets a climate zone and biome, from Sonoran desert to subarctic, so snow and ice appear only where the zone allows them; hazards such as haboobs, monsoons, squalls and extreme heat cost grip, track or engine heat, and Time Challenge pays Hazard Pay for them. Wrecked rooftop equipment pays salvage, and heavy units fall through the floors below. Desert and canyon counties add mesas, buttes, boulders, washes and native plants. Where a zone freezes, winter lakes, ponds, and rivers are frozen solid and the dozer can cross them. In Sandbox, weather is presentation only, and the card's Weather effects setting (On, Reduced, Off) scales particles and haze. The same level, seed, season, and biome build the same town in both modes. Time Challenge asks you to demolish the marked landmark and earn that level's dollar target before the county clock expires. See [docs/campaign.md](docs/campaign.md) and [docs/city-map-fabric.md](docs/city-map-fabric.md) for level settings, urban bands, landmarks, and how to add an asset to selected levels. Technical timings stay off the normal HUD; add `?perf=1` or press ` to inspect frame, sim, and debris budgets.

**Sandbox traffic.** Pick a county on the atlas and select Sandbox. The county card offers Deserted, Quiet, Normal, Busy, Rush Hour and Gridlock. Resume keeps the current run. Dispatch or Restart County applies a new choice. The game remembers the preference in this browser when storage is available. R and N keep the density of the current site. Deserted leaves parked cars and the police in play. Gridlock can reduce the frame rate. Try [Chicago at Rush Hour](http://localhost:5173/?mode=sandbox&region=US-IL&county=6&traffic=rush).

**Home Yard and the Heavy Shop.** **Return to Yard** on any result card, **Home Yard** on the world or state map, or **Bail Out to Yard** from pause (or `?home=1`) drops the dozer into your construction yard: no clock, no traffic, no pay. Stop on the yellow apron to open the Heavy Shop and spend banked cash on seven core tracks (Drivetrain top speed up to twice cruiser speed, Ballast & Torque drag cut up to 98%, Hydraulic Overdrive turn and blade width, Salvage Magnetics cash multiplier and combo window, Modular Plating, Engine Reinforcement and SCRAP recovery drones), Skunkworks attachments once a track reaches level 3 (Shaped-Charge Blade on **Q**; JATO, Seismic Ripper, or Wrecking Harpoon on **Shift**), liveries, and range tiers. Wreck the respawning proving-ground lanes for free; the blue pad or **T** rebuilds them. Stop on the orange rear ramp of the Spruce Moose to choose a county. Watch its shadow cross town, then land under three parachutes as your instruments fade in. Face a building at least three stories tall as the last objective clears to send the dozer through its roof during recovery. The win has already paid, so skipping the celebration is free. Leaving early, restarting or failing forfeits pending earnings. The wallet lives in this browser only. See [docs/campaign.md](docs/campaign.md#career-home-yard-and-the-heavy-shop).

Every level runs public roads out to the map edges. Through traffic enters at an edge, drives the lanes to another edge and leaves; cities carry more cars than the county and townships. Drivers keep their following distance, take junctions one at a time, and slow for corners. A driver who can see the dozer (a cone out of the front bumper; buildings block it) reroutes away from it, or three-point-turns when it blocks the road ahead. Civilians never leave the pavement, so a jam is a soft target. Every county also answers. Its response runs out of a Command HQ (a Sheriff Substation in Counties 1–2, a State Patrol Barracks in 3–4, a Forward Incident Command Post in 5–6, a National Guard FOB at the capitol) and sends waves in from the map edges: cruisers, then interceptors that wedge the tracks and DOT roadblocks, then tactical vans under a spotter helicopter, then Humvees and troop trucks. They ignore speed limits, pass traffic, and leave the road to ram the dozer for heat and track stress when they have a clear line; rubble heaped between you is cover. Every unit goes down to dozer hits and pays a bounty. Level the HQ and dispatch goes offline in the low counties and thins to stragglers in the high ones; the HUD shows its state and an arrow points the way. The helicopter cannot be hit: crush its ground station. From County 5 up, vans and Guard troop trucks park broadside in lines across the approaches to the HQ and the landmark, and move to face you. A slow shove will not shift one: back off and hit it with a real run-up, blade down, or it stalls the dozer and chews the tracks. Humvees do not hold a line; they come at your flanks and rear. Speed, a lowered blade, and Ballast & Torque make the dozer harder to shove and to wedge. Sandbox runs the same response without the capitol's relief clock, and **P** sends one more unit. See [docs/traffic.md](docs/traffic.md).

Same seed plus the same inputs reproduce a run within ordinary floating-point drift (tests allow about 5–8% mass tolerance through crush/aggregation).

Buildings are cell stacks with load-bearing ground supports and explicit sloped roofs. Damage stays on the wall you hit. Take out supports and the floors above sag, crack, and fall; roof sections sag and drop with the bays that hold them. A falling bay can lean into a neighbor and start a second collapse. Live rubble stays on the lot and can be pushed or crushed. Compacted mass stays in the pile field. A demolished building also leaves a permanent collapsed site on its footprint. Press **V** to spawn a lighter test car that follows a generated road route (or call `window.__pd.spawnRoadVehicle()` from the debug bridge). `window.__pd.obstructionAt(x, y)` reports live heap height and resistance.

District lots pick from a small set of archetypes (ranch, cottage, colonial, walk-up, porch house, storefront, corner shop, civic, warehouse) and sit on a terrain-first rural network (surface grid, then orthogonal streets, then lots). Same district and seed always rebuilds the same roads, driveways, lot dressing, terrain surface, silhouettes, roofs, and facades. Yards and worksites get catalog props (mailboxes, hay, pumps, trees, and the rest) that break according to a shared destruction profile. See `docs/architecture.md` for the asset catalog, road graph, roofs, debris layers, and cleanup. `npm run capture:terrain` writes review shots to `artifacts/terrain/` (gitignored).

## Operator interface

Normal visits open the title screen without advancing the simulation. **Play** opens the atlas, **Home Yard** takes you to Villa Porvenir and **Designer** opens the [editor](docs/asset-editor.md). Below them, choose **Settings**, **Controls** or **About**. Tap the speaker icon to toggle sound. Scenario and diagnostic links still launch directly. Mouse, keyboard, and touch share one menu, with keyboard focus contained while it is open and restored to the game on resume. Active-play restart/new-lot shortcuts cannot replace a run while browsing menus. Switch clicks respect the sound toggle; instrument transitions respect reduced-motion preferences.

About & Credits includes the package version, publisher website, email contact, and bundled runtime software notices. Copyright © 2026 Columbia Cloudworks LLC. All rights reserved. Publisher: [Columbia Cloudworks LLC](https://columbiacloudworks.com). Contact: [nicholas.king@columbiacloudworks.com](mailto:nicholas.king@columbiacloudworks.com). The machine-inspired visual design uses no equipment manufacturer branding.

## Stack

TypeScript + Vite + PixiJS v8. Simulation is world-space; isometric projection is render-only. Fixed 60 Hz step.

## Project prompts

Use [Town Research](docs/prompts/town-research.md) for local humor, geography, architecture, street life and playable contracts. The [research and Codex guide](docs/prompts/README.md) includes six asset prompts, Gemini instructions and handoffs for planning, building and verifying the result.

## Repository freshness

Every checkout is an independent clone. Merging a pull request updates GitHub; it does not fast-forward any local worktree.

Before repository-dependent review or implementation, run:

```
npm run repo:preflight
```

That command fetches and prunes `origin` (including current GitHub `main`) and fast-forwards only when it is safe: a clean `main` that is behind, or a clean branch with **zero** unique commits that is only behind `origin/main`. Dirty files, unique commits, divergence, and detached HEAD are left untouched. Fetch or auth failure prints `FRESHNESS UNVERIFIED` and changes nothing. The Claude Code `SessionStart` hook (`.claude/hooks/session-start.mjs`) runs the same check. It is not part of `npm install`, `npm run build`, the game runtime, or CI production builds.

## Working with Claude Code

Agent guidance lives in [`CLAUDE.md`](CLAUDE.md). Project hooks are registered in `.claude/settings.json`; skills (`/release`, `/stacked-pr`, `/grill-me`, `/grill-with-ui`) live under `.claude/skills/`. Personal overrides go in the gitignored `.claude/settings.local.json`.
