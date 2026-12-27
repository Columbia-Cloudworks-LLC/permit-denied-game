# Production JavaScript budget

The game HTML's module graph (entry script plus `modulepreload` links) is the initial payload a player downloads before demolition starts.

| Limit | Value | Why |
| --- | --- | --- |
| Initial game JS | 1,880,000 bytes uncompressed | Ordinary startup path: Pixi, authored buildings, town/sim, HUD, traffic, career stat curves. Raised from 1,850,000 when traffic joined the sim, and to 1,880,000 when the career loadout replaced the in-run blade/engine/push upgrades (net about +2 KB over 1,875,000): both run from the first fixed step, so lazy loading would desync recorded replays. The career's shop, yard, attachments, and HUD strip load lazily (below) |
| Per chunk | 650 KiB | Vite `chunkSizeWarningLimit`; Pixi and building JSON sit just under it |
| Test-yard / debug binder | lazy `import("./yardBindings")` | Not in the ordinary player graph |
| Overworld map and region data | lazy `loadOverworld()` → `src/game/overworld.ts` | Loads when the pointer or focus reaches Play (or on the click), or when a link names a region. Never import it statically from the startup graph. Generation-time bias lives in the small `src/world/regionalPlacement.ts`. The atlas DOM and pan/zoom (`src/render/atlasView.ts`, `atlasPanZoom.ts`) live in this chunk too |
| Regional brands and landmarks | `src/world/regionalCatalog.ts`, `regionalBrands.ts`, `landmarkPack.ts`, and the packages in `src/world/landmarkData/` | A lazy chunk shared by the overworld and the Home Yard. Landmark packages sit outside `src/world/data/`, so they are not in the eager `buildings` chunk; they register by ID when the chunk loads. Generation reaches them only through `RegionalPlacement` |
| Skunkworks attachments | lazy `import("./attachmentKit")` → `src/vehicle/attachments.ts`, `src/sim/attachmentEffects.ts` | Loads at boot only when an attachment is equipped, or when one is first bought; replays of attachment runs wait for it |
| County response | lazy `import("./responseKit")` | The fixed-step simulation, SCRAP, survival gauges, overtime and celebration effects. Direct links, replays and dispatch await the chunk before the first simulation tick. A plain title visit does not need it |
| Touch controls | lazy `import("../render/touchControls")` | Loaded for coarse pointers, forced controls, or when a touch device connects |
| Career HUD strip | lazy `import("../render/careerStrip")` | Presentation only; requested at boot without blocking it |
| Home Yard and Heavy Shop | lazy `import("./homeBase")` → `src/world/homeYard.ts`, `src/game/homeController.ts`, `src/render/heavyShop.ts`, `src/game/careerShop.ts` | Loads when the player rolls into the yard |
| Third-party licence notices | lazy `import("./thirdPartyNotices.txt?raw")` in `src/render/operatorMenu.ts` | About 16 kB of text behind the About page's collapsed disclosure. It loads when that page opens; the service worker precaches the chunk with the other `assets/*.js`, so it still reads offline |
| Authored content JSON | `scripts/compact-raw-json.mjs` (Vite plugin, build only) | Building and landmark packages are imported as raw text and kept pretty-printed in the repository. The production build shares a dictionary of frequent keys across raw imports. A build-time pass selects the cheapest sequence of literal characters and backward copies for the building archive. The runtime format stays unchanged. It expands them back to the same compact text before the existing parser runs. Literal tildes bypass packing. The shared dictionary uses all 52 single-letter codes. A byte-for-byte round-trip test covers the full content corpus. The first compaction removed indentation, which took the `buildings` chunk from about 612 kB to about 343 kB and is what gives the initial payload its headroom. A file that does not parse passes through untouched, so the runtime still reports it by path. Dev and Vitest read the files as written |
| Road atlas geometry | `public/atlas/north-america-atlas.json`, fetched by `loadAtlas()` | Static JSON, not JavaScript, so it never counts toward either JS limit. About 245 KB, precached by the service worker; `src/world/atlas.test.ts` caps it at 400 KB |

`npm run build` runs `scripts/analyze-bundle.mjs`, which fails CI when those limits are exceeded. `vite.config.ts` splits `pixi`, `analytics`, `src/world/data/` (`buildings`) and `src/vehicle/` (`vehicles`: the dozer, road vehicles, traffic and rail cars, about 207 kB) through `manualChunks` so Rollup no longer emits an oversized-chunk warning. The `town` chunk (generation, simulation and rendering code) is the one new feature code lands in: it has to stay under the 650 KiB per-chunk limit as well. Rail cars took it to 671 kB, over that limit, so `vehicles` was split out of it; it is about 470 kB since. Both chunks are in the initial graph, so the split changes no load order.

## Analysis

```powershell
npm run build
npm run analyze:bundle
```

The analyzer prints each initial chunk and its uncompressed size. Designer, privacy, and terms remain separate Vite entries and are not counted in the game initial budget.

Mobile startup on a production build: `npm run preview`, then `MOBILE_TEST_URL=http://127.0.0.1:4173 npm run test:mobile`. The script skips the Vite-source HUD fixture when `/src/render/hud.ts` is not served as a module.

`.gitattributes` forces LF so Windows checkouts do not turn building JSON into CRLF and push `buildings-*.js` over the per-chunk budget.

## Terrain code

The attachmentActions chunk keeps the Skunkworks state machines with the lazy equipment kit. Keep this exception before the general vehicle rule.

The relief chunk contains elevation, the survey and the lattice operations that fit roads and shared building pads. The layout packer also compresses frequent room identifiers and coordinate runs. Its build-time packing pass skips previous tokens, and the content suite checks lossless decoding. The initial yard layout lives in `yardLayout.ts`. The interactive tools in `testYard.ts` and geography panel remain lazy. The production minifier targets ES2022 and performs three compression passes. Both existing byte limits still apply.

For release checks, set `FACEBOOK_PAGE_URL` to the public page URL from the repository variables before running `npm run build`. An empty value lets the minifier remove the menu link and understates the production size. With an authenticated GitHub CLI, reproduce the CI setting from the repository root in Bash.

```bash
FACEBOOK_PAGE_URL="$(gh api repos/{owner}/{repo}/actions/variables/FACEBOOK_PAGE_URL --jq .value)" &&
  FACEBOOK_PAGE_URL="${FACEBOOK_PAGE_URL:?Missing public page URL}" npm run build
```
