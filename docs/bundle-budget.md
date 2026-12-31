# Production JavaScript budget

The ordinary title opens without a canvas. The service worker precaches `public/atlas/title-poster.webp` with the other atlas prints. The 20-second `title-reel.webm` stays outside the install. The desktop menu requests it after the poster paints, unless motion is reduced, data saving is enabled, or the browser is offline. The [release capture](attract-reel.md) supplies the matching poster, video and four location cues before Workbox builds the offline shell.

Measure unique, minified JavaScript bytes before transport compression. The HTML entry and module preloads have a build limit. The production browser test also measures dynamic imports cumulatively at each step.

| Limit | Value | What loads |
| --- | --- | --- |
| Initial game JS | 149,999 bytes | The title menu, preferences, privacy, updates and the small audio interface |
| Settings and dispatch sample | 150,000 bytes | The mixer and sample controls, with one shared audio context |
| Road atlas | 500,000 bytes | Geography, printed objectives, weather, progress and selection UI |
| First playable county | 3,750,000 bytes | The previous steps plus the WebGL scene, HUD, simulation and Illinois county content |
| Per chunk | 650 KiB | Applies to deferred game code too |

The service worker precaches the entire offline game in the background. Its installation traffic, audio, CSS, static map data and images are outside the page's JavaScript totals. Offline play requires a completed install.

## Loading boundaries

| Feature | Module | Timing |
| --- | --- | --- |
| Title | `src/game/title.ts` | The first trip imports `Game.ts` and keeps the selected destination card visible until the scene starts drawing. Direct gameplay links go straight to the site. |
| Renderer | Pixi scene primitives and optional backends | A WebGL session leaves the Canvas and WebGPU renderer modules in the offline cache. |
| Test yard | `import("./yardBindings")` | A test map or the debug binder loads its tools. |
| Map | `src/game/mapMenu.ts`, `src/world/countyCards.ts` | Hover, focus or click on Play. Vite serializes the printed facts in `planCards.ts` from the authored plans. Edit the original plan to change a card. |
| Regional gameplay | `loadOverworld()`, `src/game/overworld.ts` | Deployment, direct links and replays prepare the original stops for one region plus the selected destination. Plans, missions and site art are ready before building a town or jumping levels. |
| High-rises and governor estates | `import("../render/installUrban")` | A procedural farmstead opened from the atlas uses the low-rise set. Moving to another level, a replay or the test yard brings in the rest before the scene resets. |
| Skunkworks attachments | lazy `import("./attachmentKit")` → `src/vehicle/attachments.ts`, `src/sim/attachmentEffects.ts` | The site loads equipped attachments before play. A purchase or replay can also bring in the kit. |
| County response | lazy `import("./responseKit")` | The fixed-step simulation, SCRAP, survival gauges, overtime and celebration effects. Direct links, replays and dispatch await the chunk before the first simulation tick. A plain title visit does not need it |
| Touch controls | lazy `import("../render/touchControls")` | Loaded for coarse pointers, forced controls, or when a touch device connects |
| Career HUD strip | lazy `import("../render/careerStrip")` | The site requests this presentation code during startup without waiting for it |
| Home Yard and Heavy Shop | lazy `import("./homeBase")` → `src/world/homeYard.ts`, `src/game/homeController.ts`, `src/render/heavyShop.ts`, `src/game/careerShop.ts` | Loads when the player rolls into the yard |
| Third-party licence notices | lazy `import("./thirdPartyNotices.txt?raw")` in `src/render/operatorMenu.ts` | About 16 kB of text behind the About page's collapsed disclosure. It loads when that page opens; the service worker precaches the chunk with the other `assets/*.js`, so it still reads offline |
| Authored content JSON | `scripts/compact-raw-json.mjs` (Vite plugin, build only) | Building and landmark packages are imported as raw text and kept pretty-printed in the repository. The production build shares a dictionary of frequent keys across raw imports. A build-time pass selects the cheapest sequence of literal characters and backward copies for the building archive. The runtime format stays unchanged. It expands them back to the same compact text before the existing parser runs. Literal tildes bypass packing. The shared dictionary uses all 52 single-letter codes. A byte-for-byte round-trip test covers the full content corpus. The first compaction removed indentation, which took the `buildings` chunk from about 612 kB to about 343 kB. A file that does not parse passes through untouched, so the runtime still reports it by path. Dev and Vitest read the files as written |
| Road atlas geometry | `public/atlas/north-america-atlas.json`, fetched by `loadAtlas()` | Static JSON, not JavaScript, so it never counts toward either JS limit. About 245 KB, precached by the service worker; `src/world/atlas.test.ts` caps it at 400 KB |

`npm run build` runs `scripts/analyze-bundle.mjs` for the HTML and per-chunk limits. The interface CI job runs `npm run test:startup` on the same build. A clean Chromium profile installs from the title, closes the tab and plays the whole test offline in a new tab. After measuring the farmstead it follows an offline link to Dubuque to verify the deferred mission and urban art. Keep the page budgets independent of which files the service worker downloads in advance.

## Analysis

```powershell
npm run build
npm run analyze:bundle
npm run test:startup
```

The analyzer prints each initial chunk and its uncompressed size. Designer, privacy, and terms remain separate Vite entries and are not counted in the game initial budget.

Mobile startup on a production build: `npm run preview`, then `MOBILE_TEST_URL=http://127.0.0.1:4173 npm run test:mobile`. The script skips the Vite-source HUD fixture when `/src/render/hud.ts` is not served as a module.

`.gitattributes` forces LF so Windows checkouts do not turn building JSON into CRLF and push `buildings-*.js` over the per-chunk budget.

## Terrain code

The attachmentActions chunk keeps the Skunkworks state machines with the lazy equipment kit. Keep this exception before the general vehicle rule.

The relief chunk contains elevation, the survey and the lattice operations that fit roads and shared building pads. The layout packer also compresses frequent room identifiers and coordinate runs. Its build-time packing pass skips previous tokens, and the content suite checks lossless decoding. The initial yard layout lives in `yardLayout.ts`. The interactive tools in `testYard.ts` and geography panel remain lazy. The production build uses esbuild with an ES2022 target. Compare minifiers on the same revision and verify the offline path through gameplay as well as the initial and per-chunk budgets.

For release checks, set `FACEBOOK_PAGE_URL` to the public page URL from the repository variables before running `npm run build`. An empty value lets the minifier remove the menu link and understates the production size. With an authenticated GitHub CLI, reproduce the CI setting from the repository root in Bash.

```bash
FACEBOOK_PAGE_URL="$(gh api repos/{owner}/{repo}/actions/variables/FACEBOOK_PAGE_URL --jq .value)" &&
  FACEBOOK_PAGE_URL="${FACEBOOK_PAGE_URL:?Missing public page URL}" npm run build
```
