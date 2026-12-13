# Atlas field photography

From the repository root, install the normal game dependencies and Playwright Chromium. No running game server is required.

```sh
# Capture missing or stale files, then audit every photo and build review sheets.
node scripts/atlas-prints.mjs
node scripts/review-atlas-prints.mjs

# Limit a run to selected destinations or a small tranche.
PHOTO_IDS=gn-4883817,gn-4898015 node scripts/atlas-prints.mjs
PHOTO_LIMIT=20 PHOTO_WORKERS=2 node scripts/atlas-prints.mjs
```

The capture command starts local Vite. Only a pending job launches Chromium. Each page reuses the stopped game and dispatches the actual Sandbox destination with its seed, clear summer settings and normal traffic. The photographer checks terrain readiness, district, seed and destination identity. It frames the Pixi world without the HUD or pins, samples the canvas directly and writes a 480 × 240 WebP. No photography code runs during play.

The camera evaluates both sides of each building. It rewards architectural variety, nearby and distant subjects and landmarks, penalizes foreground obstructions and avoids the map boundary. Capitol views vary their lens and offset with the seed. The scoring is approximate, particularly around very tall landmarks. Check the sheets, then edit `overrides` in the capture script for a difficult view. Choose a building archetype with `target`, optionally adjust `shift` to the right or `rise` upwards, or use projected `x` and `y` directly. Supply `zoom` in both cases. The Hollywood hillside and Milwaukee museum demonstrate both approaches.

## Publishing changes

Commit each changed WebP with `src/render/photoIndex.ts`. Generated sites and additional authored sites have unique paths under `public/atlas/photos/`. Original authored sites retain their region and district paths under `public/atlas/prints/`. Promoting a sibling to an authored plan preserves its ID and file path. See [destination authoring](destinations.md).

The 12-digit hexadecimal recipe key covers the site ID, seed, region, district, effective authored plan or additional-site profile, capture revision and individual override. The original generated districts use their legacy seeds without additional profiles. For a shared lighting, renderer or generation change outside those inputs, bump `revision` in the script. To repair one corrupted file, set `PHOTO_FORCE=1` with `PHOTO_IDS`. For permanent changes to just one view, change its override so clients get a new URL. Each successful file and index update uses a temporary file and rename. Restart an interrupted job with the same command. Use one writer with 1–8 workers, default 2. A failed dispatch, missing landmark or low-entropy image reports the ID and fails the batch.

Open `artifacts/atlas-photos/photographs.html` for contact sheets. Set `OUT` on the review command to redirect the gallery. The audit resolves the actual postcard URL for each destination, checks dimensions and format, rejects missing or byte-identical images and records version, byte count and SHA-256 in `photos.json`. A distinct hash does not guarantee different architecture. Some districts share a civic complex or building kit.

## Measured cost

The 1,000-site edition has 985 generated photographs (14,108,406 bytes) and 15 authored photographs (210,026 bytes). The median transfer for a single cold photo is 13,726 bytes, the 95th percentile is 20,914 and the largest is 26,500, excluding HTTP overhead. The TypeScript index measures 32,195 bytes before bundling, or 12,925 bytes compressed with gzip -9.

A mixed 428-image batch took 407 seconds with five Playwright workers using Chromium SwiftShader on the shared WSL development machine. A one-site reframing took 12 seconds including browser startup. Both timings exclude Vite initialization. An immediate repeat reported zero printed and zero pending.

The atlas requests the selected image with its version in the URL. The new 985-image collection is excluded from Workbox precaching. The existing prints directory contains the original 15 authored paths and seven district samples. If a version or image is unavailable, the card identifies the sample as such. If the sample also fails, enlargement is disabled. Offline access to a specific generated photo depends on cache availability.

The installed game keeps up to 40 recently requested generated prints in a version-keyed runtime cache. Removing site data clears this cache.
