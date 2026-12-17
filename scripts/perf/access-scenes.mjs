// Real fixed steps, using only the isolated capture boot hook.
import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { preview } from "vite";
import { reservePort } from "../capture/harness.mjs";
import { launch, openGame } from "./launch.mjs";

const out = process.env.OUT ?? "artifacts/access";
await mkdir(out, { recursive: true });
const port = await reservePort();
const server = await preview({ preview: { host: "127.0.0.1", port, strictPort: true } });
const browser = await launch(false);
const sessions = [
  ["crossing", "district=d10&topology=county&seed=42"],
  ["waterfront", "region=US-AL&county=4"],
  ["frozen", "region=CA-NT&county=1&season=winter"],
  ["hillside", "region=US-CA&county=1"],
  ["shore", "destination=gn-5876357"],
  ["driveway", "destination=gn-6075081"],
  ["landmark", "region=CA-NT&county=1"],
  ["frontier", "destination=gn-6158349&contract=big"],
  ["blocked", "region=CA-NT&county=1&contract=big"],
];
try {
  for (const [name, params] of sessions) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue;
    const query = "mode=sandbox&weather=clear&debug=1&geo=access&" + params;
    const { page, errors } = await openGame(browser, { origin: "http://127.0.0.1:" + port, dev: false }, query);
    const layer = page.getByLabel("Geography layer");
    if (name === "frontier") {
      await layer.selectOption("collision");
      await page.evaluate(() => window.game.arcade.select("big"));
      await layer.selectOption("access");
    }
    // Explicit negative control in a disposable local session. Reuse a real
    // solid at spawn and refresh only the debug canvas.
    if (name === "blocked") {
      await layer.selectOption("collision");
      await page.evaluate(() => {
        const t = window.game.town,
          p = t.props.find((p) => !p.broken);
        p.x = t.spawnX - p.w / 2;
        p.y = t.spawnY - p.d / 2;
        p.elev = undefined;
      });
      await layer.selectOption("access");
    }
    const log = await page.evaluate((name) => {
      const game = window.game,
        t = game.town,
        g = t.surface;
      const wet = (x, y) => g.surface[Math.floor(y - g.oy) * g.cols + Math.floor(x - g.ox)] === 11;
      let pose = [t.spawnX, t.spawnY, t.spawnHeading];
      if (name === "waterfront") pose = [35.21231, 84.82551160519942, Math.PI / 2];
      if (name === "shore") pose = [44, 65, Math.PI / 2];
      if (name === "crossing") pose = [79, 13.85, 0];
      if (name === "frozen") {
        const i = g.surface.findIndex(
          (id, i) =>
            id === 11 &&
            g.surface[i + 1] === 11 &&
            g.surface[i + 2] === 11 &&
            g.surface[i + 3] === 11 &&
            i % g.cols > 5 &&
            Math.floor(i / g.cols) > 5,
        );
        if (i >= 0) pose = [g.ox + (i % g.cols) + 0.5, g.oy + Math.floor(i / g.cols) + 0.5, 0];
      }
      if (name === "landmark" || name === "driveway" || name === "hillside") {
        const segments = t.network.segments.filter((s) => s.roadClass === "driveway");
        const len = (s) => Math.hypot(s.points.at(-1).x - s.points[0].x, s.points.at(-1).y - s.points[0].y);
        const lot = t.lots[t.buildings.findIndex((b) => b.campaignLandmark)];
        const s =
          name === "landmark"
            ? segments.find((s) => s.id === lot?.drivewayId)
            : name === "driveway"
              ? segments.find((s) => s.id === "s53")
              : segments.sort(
                  (a, b) =>
                    Math.abs(b.points.at(-1).elev - b.points[0].elev) -
                    Math.abs(a.points.at(-1).elev - a.points[0].elev),
                )[0];
        if (!s && name === "driveway") throw Error("Missing Miramichi s53");
        if (s) {
          const a = s.points[0],
            b = s.points.at(-1);
          pose = [a.x, a.y, Math.atan2(b.y - a.y, b.x - a.x)];
        }
      }
      if (name === "frontier") pose = [59, 24.838589729255766, Math.PI / 2];
      game.lookAtWorld(...pose, 1.6);
      game.input.setTouch({ throttle: 0.68, steer: 0, blade: true });
      return {
        pose,
        seed: t.seed,
        frozen: t.frozen,
        wet: wet(...pose),
        target: t.buildings.find((b) => b.campaignLandmark)?.name,
        contract: game.arcade?.job,
        steps: [],
      };
    }, name);

    for (let i = 0; i < 24; i++) {
      const { frame, step } = await page.evaluate((name) => {
        const game = window.game,
          { town: t, dozer: d, renderer: r, app } = game;
        for (let j = 0; j < (name === "crossing" ? 13 : 6); j++) game.step(1 / 60);
        game.frameDozer(1.6);
        r.layout(1600, 900, 0, 0);
        r.draw(t, d, game.particles, game.birds, 1 / 60);
        app.render();
        return {
          frame: app.canvas.toDataURL("image/jpeg", 0.9).split(",")[1],
          step: [d.x, d.y, d.elev, game.mode],
        };
      }, name);
      if (i === 0) {
        await page.screenshot({ path: out + "/" + name + "-panel.png" });
        log.panel = await page.locator("details").filter({ has: layer }).innerText();
      }
      log.steps.push(step);
      await writeFile(out + "/" + name + "-" + i + ".jpg", Buffer.from(frame, "base64"));
    }
    if (errors.length) throw Error(errors.join());
    await writeFile(out + "/" + name + ".json", JSON.stringify({ query, ...log }, null, 2));
    execFileSync("ffmpeg", [
      "-nostdin",
      "-loglevel",
      "error",
      "-y",
      "-framerate",
      "10",
      "-i",
      out + "/" + name + "-%d.jpg",
      "-threads",
      "2",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      out + "/" + name + ".mp4",
    ]);
    console.log(name, log.seed, log.pose, log.steps.at(-1));
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
