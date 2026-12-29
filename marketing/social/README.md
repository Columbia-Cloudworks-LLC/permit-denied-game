# Permit Denied social kit

[Browse all 66 finished posts, clean gameplay clips and both cards](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/tree/61f1d8affc88ab578c4bf448b8bd3fe906484b9b/marketing/social). The gallery links to the last release that included the videos. The [opening stamp](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/blob/61f1d8affc88ab578c4bf448b8bd3fe906484b9b/marketing/social/cards/open.mp4) and [closing card](https://github.com/Columbia-Cloudworks-LLC/permit-denied-game/blob/61f1d8affc88ab578c4bf448b8bd3fe906484b9b/marketing/social/cards/close.mp4) are available individually.

Keep new recordings and edits under the ignored `artifacts/` directory and back them up in Google Drive. Never commit social videos. Only add an MP4 to Git if the game itself uses it. For a game asset, add an exception for its exact path in `.gitignore` and identify where the game loads it in the PR.

## Every pull request

1. For visible changes, record the changed gameplay or interaction. Save both a clean cut and a finished post. Check framing, timing, sound, the final URL and the absence of debug overlays or stray captions.
2. For a change with nothing to show, select an existing post and its gameplay cut. Label them as reused and describe the change. Do this for each layer of a stack.
3. For archived footage, run `node scripts/social-links.mjs heavy-metal/sombrero heavy-metal/duck` with the desired clip names from [the archive index](archive.json). The command prints the PR links without downloading any media. For new clips, use links approved for public sharing or note that the files are private. Never paste private Drive links into a public PR.
4. Check the links and include the gallery and shared cards in the handoff. Publish to social accounts only when explicitly requested.

## Using the archive locally

Download the files you need from the gallery or the Drive backup. Restore their original relative paths under `marketing/social/` for local editing. A full clone can also export the archived kit with the following command after you create the ignored `artifacts` directory.

```sh
git archive --format=zip --output=artifacts/social-kit.zip 61f1d8affc88ab578c4bf448b8bd3fe906484b9b:marketing/social
```

## Reusing the Downtown cinematic

The [capture script](../../scripts/capture-downtown.mjs) runs against a separate game build with Playwright Chromium and FFmpeg. From the repository root with dependencies installed, preview the framing, then render the full spot.

```sh
node scripts/capture-downtown.mjs --proof
DOWNTOWN_AUDIO=/path/to/mix.wav node scripts/capture-downtown.mjs
```

Use a 15-second mix. The script uses a local `marketing/social/cards/close.mp4` when present, otherwise it reads the archived card from Git history. In a shallow clone, download the closing card first. The capture starts directly on gameplay and appends the standard 141-frame closing card with sound. The finished video lands in `artifacts/downtown-v3/Downtown-v3.mp4`. Add `--encode` to the second command to change the soundtrack using existing frames. Render again after changing any shots.

For another ad, copy the script, change its output directory and filename, and edit the shots. Drive cues start at their frame number. Demolition cues mark blade contact with an eight-frame approach. The archived gameplay file omits the movie soundtrack and closing card.

## Standard edit

Use a vertical 1080 × 1920 timeline at 30 fps with 48 kHz audio. Export an H.264 MP4 with AAC audio, 4:2:0 pixel format and fast start.

- Start with the 24-frame opening application stamped **PERMIT DENIED**.
- Cut straight to gameplay. Keep words confined to the cards.
- Finish with the full 141-frame closing card. The application is stamped, **The County Said No** types in, and **permitdenied.app** fades up and holds for two seconds. Preserve the sound and final hold.

For a matching gameplay export with audio, assemble the post from this directory with FFmpeg. Replace the two example filenames with your new paths.

```sh
ffmpeg -i cards/open.mp4 -i feature/clip-gameplay.mp4 -i cards/close.mp4 -filter_complex "[0:v][0:a][1:v][1:a][2:v][2:a]concat=n=3:v=1:a=1[v][a]" -map "[v]" -map "[a]" -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart feature/clip.mp4
```
