// Play the test fixtures through the local production game. No position edits.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { preview } from "vite";
import { reservePort } from "../capture/harness.mjs";
import { launch, openGame } from "./launch.mjs";

const out = process.env.OUT ?? "artifacts/drives";
await mkdir(out, { recursive: true });
const traces = JSON.parse(await readFile("src/debug/driving.json", "utf8"));
const port = await reservePort();
const server = await preview({ preview: { host: "127.0.0.1", port, strictPort: true } });
const browser = await launch(false);
try {
  for (const trace of traces) {
    const { inputs, ...metadata } = trace;
    const file = out + "/" + trace.id;
    const { page, errors } = await openGame(
      browser,
      { origin: "http://127.0.0.1:" + port, dev: false },
      trace.query.slice(1).replace("challenge", "sandbox") + "&debug=1&geo=access",
    );
    const layer = page.getByLabel("Geography layer");
    const panel = page.locator("details").filter({ has: layer });
    await layer.selectOption("collision");
    const initial = await page.evaluate(({ job, target, seed, blade }) => {
      const g = window.game;
      g.arcade.select(job);
      g.dozer.bladeWidthMul = blade;
      const b = g.arcade.targets.find((b) => b.name === target);
      if (!b || seed !== g.town.seed || g.arcade.job !== job) throw Error("Wrong replay");
      return { hp: b.cells.map((c) => c.hp), start: [g.dozer.x, g.dozer.y, g.dozer.heading] };
    }, metadata);
    await layer.selectOption("access");
    await panel.screenshot({ path: file + "-access.png" });
    const steps = [];
    const frames = 32;
    for (let i = 0; i < frames; i++) {
      const batch = inputs.slice(
        Math.floor((i * inputs.length) / frames),
        Math.floor(((i + 1) * inputs.length) / frames),
      );
      const { image, ...step } = await page.evaluate(
        ({ batch, target, hp }) => {
          const g = window.game;
          for (const [throttle, steer, blade] of batch) {
            g.input.setTouch({ throttle, steer, blade });
            g.step(1 / 60);
          }
          const b = g.arcade.targets.find((b) => b.name === target);
          g.frameDozer(1.6);
          g.renderer.layout(1600, 900, 0, 0);
          g.renderer.draw(g.town, g.dozer, g.particles, g.birds, 1 / 60);
          g.app.render();
          return {
            x: g.dozer.x,
            y: g.dozer.y,
            heading: g.dozer.heading,
            mode: g.mode,
            loss: b.cells.reduce((s, c, i) => s + hp[i] - c.hp, 0),
            image: g.app.canvas.toDataURL("image/jpeg", 0.92).split(",")[1],
          };
        },
        { batch, target: trace.target, hp: initial.hp },
      );
      await writeFile(file + "-" + i + ".jpg", Buffer.from(image, "base64"));
      steps.push(step);
    }
    if (trace === traces[0]) {
      await page.evaluate(() => window.game.reset("same"));
      const retry = await panel.innerText();
      await panel.screenshot({ path: out + "/retry.png" });
      await layer.selectOption("collision");
      await layer.selectOption("access");
      if (retry !== (await panel.innerText()) || retry.includes(trace.target))
        throw Error("Stale target after retry");
    }
    console.log(trace.name, steps.at(-1), errors);
    if (errors.length || !(steps.at(-1).loss > 0)) throw Error("Replay failed");
    await writeFile(
      file + ".json",
      JSON.stringify({ ...metadata, mode: "sandbox", ticks: inputs.length, start: initial.start, steps }, null, 2),
    );
    execFileSync("ffmpeg", [
      "-nostdin",
      "-loglevel",
      "error",
      "-y",
      "-framerate",
      "8",
      "-i",
      file + "-%d.jpg",
      "-threads",
      "2",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      file + ".mp4",
    ]);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
