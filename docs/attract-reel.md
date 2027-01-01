# Title reel

Run `npm run build:release` to rehearse a release locally. It builds the game, records the four shots, encodes and checks the cut, packages it with Vite, checks the PWA and plays the finished title twice in Chromium. Nothing is published. Use the pinned npm dependencies, Playwright Chromium and a system FFmpeg with ffprobe, libvpx-vp9, libwebp and xfade. The small FFmpeg binary installed by Playwright alone is insufficient.

- `npm run capture:reel -- --plan` prints the selection for the version in `package.json` without launching a browser.
- `npm run capture:reel` stops after verifying the media. On Windows add `-- --edge` for hardware rendering. Use `--built` only to reuse a freshly built local `dist` from the same checkout.
- `npm run build:with-reel` packages the verified media. Run `npm run test:pwa`, `npm run test:reel` and `npm run test:startup` on that build. The playback check also accepts `-- --edge`.
- `npm run preview` serves the result. The ordinary `npm run build` and dev server use the approved checked-in cut. Local captures never edit the source media.

## Select a highlight

[The manifest](../config/attract-reel.json) owns the fixed order, shot lengths, dissolves and replay pins. A release with no entry is valid. Its opening always uses Home Yard. The wide shot searches the City Index for that exact version, preferring a new destination, then a first authored plan, then a city-specific edit. Numeric GeoNames ID breaks ties. Austin is the default backdrop. The camera pulls back from the selected city's tallest building while the Heavy Shop shows the drivetrain, JATO thrusters and shaped-charge blade. The two action shots follow the upgraded dozer through Austin storefronts and end with the Chicago tower collapse.

The shop uses its own temporary Home Yard profile. The recorder clicks the actual Performance and Equipment tabs, buys the last level of each upgrade and records the change in the primary stat. The camera crops out unrelated parts and controls to keep the preview, price, stat and installation status readable beside the menu. Only the recording uses [the compact layout](../scripts/attract/shop.css) and benefit captions. The next replay starts fully charged with the same level 10 drivetrain and Mk III attachments. It must ignite JATO, destroy building cells and trigger at least three blasts.

For a particular update add an exact version key to `releases`. This example would request Ottawa, a morning boost run and the Chicago payoff. Add the named replay alongside the existing keys in `replays`. All three overrides are optional.

```json
{
  "releases": {
    "2.1.3": {
      "featuredCity": "gn-6094817",
      "featuredGimmick": "morning-boost",
      "featuredPayoff": "hancock"
    }
  },
  "replays": {
    "morning-boost": {
      "action": "boost",
      "destination": "gn-4671654",
      "seed": 1212444600,
      "label": "AUSTIN / MORNING BOOST",
      "start": [209.4, 161, -90],
      "light": "morning"
    }
  }
}
```

Use stable atlas IDs. Verify the site seed with the game or atlas before pinning a replay. `start` holds world X, Y and heading in degrees. The action slots accept a `boost` (northbound JATO and shaped-charge run), `bridge` (optional zero-based `bridgeIndex`), `tower` (target archetype and `secondPass` pose) or `ram` (straight heavy blade, optional `skipTicks` and `reverseTick` at 60 Hz). Bridge and tower cameras follow the approved approaches. A new type of set piece needs a camera, deterministic inputs and an impact check in [the capture scripts](../scripts/attract/). Check the framing before using a new replay.

A missing ID, failed load, wrong destination or missed impact retries just the affected slot with its pin. A failed pin or failed media check blocks the release. The log and `artifacts/attract-reel/report.json` identify the version, commit, actual shots, seeds, simulation evidence, fallback reasons, digests and measurements. The report separates each slot's total capture time (including loads and retries) from the successful frame sequence, then records encoding and verification time in milliseconds. The matrix jobs overlap, so compare their longest wall time with the overall workflow time. Change city history only for real atlas changes.

## CI and the loop boundary

Seven Linux workers run `npm run capture:reel -- --slot <worker>` in fresh profiles. The capture page uses the existing performance harness, fixed 60 Hz simulation and scripted cameras. Only that page requests full motion. The national capitals use the same temporary saves as the existing city captures.

- `origin`, `gimmick` and `payoff` each capture a complete shot. For the tower, the capture camera keeps floating rewards together with at least 80 source pixels of headroom before the title crop.
- `wide-1` through `wide-4` cover source frames 0–86, 87–127, 128–153 and 154–174, including pre-roll. Later frames show more buildings and cost more to render. Each worker advances the same simulation, camera and renderer state from the beginning, submitting only its assigned frames to WebGL. It replays earlier shop purchases before its first frame and times installation effects by frame number. The ordinary `--slot wide` path still records the entire shot.
- The stitcher validates the build, replay, start and length of every range and reads every expected frame. If a featured city fails on one worker, that worker records a complete pinned Austin shot. Assembly uses that pin for the entire beat. The report lists individual worker times and uses the longest capture as the wide shot's capture time. Use Actions job timestamps to measure real elapsed time including setup, scheduling and upload.

Each worker uploads its JPEG sequence and shot record for one day. To reproduce CI assembly, download all seven `reel-*` artifacts from one run as separate directories under `artifacts/attract-shots/`, use the same `DEPLOY_SHA` and run `npm run capture:reel -- --stitch --split-wide`. For four whole slots, omit `--split-wide`. Rerun capture if the inputs have expired.

The edit uses 135, 165, 165 and 135 displayed frames. Each transition uses pre-roll from the incoming shot. The last 18 frames use the approach to the opening Home Yard position, with a 14-frame dissolve, so playback continues through frame zero. Only the four caption cues are compiled into the game. Workbox fingerprints the emitted poster during the final build.

The encoder checks 600 decoded frames at 30 fps, 20 seconds, one silent 1152 × 648 VP9 stream, a 2,500,000-byte WebM ceiling and an 80,000-byte WebP ceiling. It measures motion in each shot away from the dissolves and compares the first frame with the poster and loop tail. The browser check runs against the actual release artifact at 1199 × 630. The menu starts buffering after the poster paints. The matching first frame paints while paused. Playback waits for 4.5 seconds of media and the end of the permit intro. The browser log includes dropped frames per loop for comparison across runs. Inspect the footage as well. A motion check cannot judge whether a camera picked a good subject.
