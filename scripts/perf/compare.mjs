import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";

const [before, after] = process.argv.slice(2);
if (!before || !after) throw Error("Pass two result directories");
const rows = [];
const load = async (dir, file) => JSON.parse(await readFile(join(dir, file), "utf8"));
const files = (await readdir(before)).filter(name => name.endsWith(".json"));
if (!files.length) throw Error("No baseline results");
for (const file of files) {
  const [a, b] = await Promise.all([load(before, file), load(after, file)]);
  if (a.errors?.length || b.errors?.length) throw Error(file + " has page errors");
  const controls = ({ meta: m, config: c, variant, ticks, gc }) => [
    m.query, m.seed, m.width, m.height, m.browser, m.cpu, m.gpu, m.build,
    c?.scene, c?.fixed, c?.seconds, c?.warmup, c?.historical, c?.diagnostic, c?.plain, c?.film, !!c?.prepareOnly,
    variant, variant && ticks, gc,
  ];
  if (!isDeepStrictEqual(controls(a), controls(b))) throw Error(file + " has mismatched controls");
  if (a.variant) {
    const delta = r => (r.rows.at(-1).heap - r.rows[0].heap) / 1048576;
    if (a.rows.length !== b.rows.length) throw Error(file + " has mismatched reset counts");
    rows.push({ file, cycles: a.rows.length, oldMiB: delta(a).toFixed(2), newMiB: delta(b).toFixed(2) });
    continue;
  }
  if (!isDeepStrictEqual(a.workload, b.workload)) throw Error(file + " has mismatched starting workloads");
  const change = f => [a, b].map(r => f(r)?.toFixed(2) ?? "—").join(" → ");
  const fixed = a.config.fixed;
  rows.push({
    file, fps: change(r => r.stats.fps), p95: change(r => r.stats.p95),
    cpu: change(r => r.stats.frame.cpu), steps: change(r => r.ticks),
    odometer: change(r => r.distance), broken: change(r => r.state.broken.length),
    state: fixed ? a.digest === b.digest ? "match" : "DIFF" : "live",
  });
  if (fixed && a.digest !== b.digest) process.exitCode = 1;
}
console.table(rows);
