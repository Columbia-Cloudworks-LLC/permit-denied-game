import { captureShots } from "./capture/harness.mjs";

// County seeds and the spawn camera are stable across builds.
const OUT = process.env.CAPTURE_OUT ?? "artifacts/environment";
const counties = [
  ["WI", 4, "summer"],
  ["WA", 1, "summer"],
  ["ME", 4, "autumn"],
  ["WI", 6, "summer"],
  ["FL", 4, "summer"],
  ["KS", 1, "autumn"],
  ["AZ", 3, "summer"],
  ["IL", 5, "winter"],
  ["IL", 6, "summer"],
];
const SHOTS = counties.flatMap(([region, county, season]) => [1, 1.8].map(zoom => ({
  file: `${region}${county}${season}-${zoom}.png`,
  query: `mode=sandbox&region=US-${region}&county=${county}&season=${season}`,
  zoom,
})));

for (const shot of SHOTS.slice()) {
  const focus = shot.file.startsWith("ME4") ? "forest" : shot.file.startsWith("FL4") ? "pond" : undefined;
  if (focus) SHOTS.push({ ...shot, focus, file: focus + shot.file });
}
const filter = process.argv[2];
const shots = filter ? SHOTS.filter((shot) => shot.file.includes(filter)) : SHOTS;
if (!shots.length) throw new Error(`no shot matches ${filter}`);

await captureShots(OUT, shots, async (page, shot) => {
  // Shots are of the world: the HUD and the debug binder stay out of frame.
  await page.addStyleTag({ content: "body > *:not(#game-root), #game-root > *:not(canvas) { display: none !important; }" });
  await page.evaluate(({ focus, zoom }) => {
    const api = window.__pd;
    if (!focus) return api.frameDozer(zoom);
    const features = api.townSnapshot().features;
    const feature = features.filter(f => f.kind === focus).sort((a, b) => b.coreR - a.coreR)[0];
    if (!feature) throw new Error("Missing " + focus + features.map(f => f.kind));
    const point = feature.poly?.[0] ?? { x: feature.cx, y: feature.cy };
    api.lookAtWorld(point.x, point.y, 0, zoom);
  }, shot);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${shot.file}` });
  console.log(`${shot.file}: ${JSON.stringify(await page.evaluate(() => {
    const { climateId, look, frozen, groundCondition, weather, hazard } = window.__pd.townSnapshot();
    return { climateId, look, frozen, groundCondition, weather, hazard };
  }))}`);
}, { viewport: { width: 1920, height: 1080 } });
