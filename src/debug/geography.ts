import { GEOGRAPHY_VERSION } from "../world/geography";
import { geographyAt } from "../world/geographyQuery";
import { assess, pathTo, scanAccess } from "./access";
import { DOZER } from "../game/constants";
import { bladePoints, createDozer } from "../vehicle/dozer";
import { roundRadius } from "../sim/yardBreaks";
import { campaignLevelById } from "../game/campaign";
import type { ArcadeRun } from "../game/arcade";
import type { Town } from "../world/town";

const layers = {
  elevation: "Low green · high cream · water blue",
  slope: "Low green · steep red",
  water: "Water blue · wetland teal · floodplain gold",
  drainage: "Arrows flow to an outlet or a basin sink",
  constraints: "Residential screen · provisional green · reserved grey · restricted amber",
  collision: "Blocked red · open green · crossing white",
  access:
    "Sampled green · unknown amber · terrain red · crossings white · contacts purple · vehicles navy · clearance coral · approach cyan · target gold",
  rejected: "Rejected outlines in coral · retained lots white",
};

type Layer = keyof typeof layers;
type Sample = NonNullable<ReturnType<typeof geographyAt>>;

type Context = { run?: ArcadeRun; blade?: number; standard: boolean };
function inspect(t: Town, context: Context) {
  const scan = scanAccess(t, context.blade);
  const order = context.run?.job !== "standard" ? context.run : undefined;
  const targets = order?.targets ?? (context.standard ? t.buildings.filter((b) => b.campaignLandmark) : []);
  const report = assess(
    scan,
    targets,
    context.standard && t.campaignLevel && !order ? campaignLevelById(t.campaignLevel).dollarTarget : 0,
    order?.approachCount,
    t.network.segments.some((s) => s.roadClass !== "driveway"),
  );
  return { scan, targets, report };
}

function overlay(c: CanvasRenderingContext2D, t: Town, audit: ReturnType<typeof inspect>) {
  const { scan, targets, report } = audit;
  const disk = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  c.fillStyle = "#634165";
  for (const r of scan.solids) {
    const radius = r.prop && roundRadius(r.prop);
    if (radius) disk(r.x + r.w / 2, r.y + r.d / 2, radius);
    else c.fillRect(r.x, r.y, r.w, r.d);
  }
  c.fillStyle = "#182947";
  for (const p of scan.parts) {
    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.heading);
    c.fillRect(-p.w / 2, -p.d / 2, p.w, p.d);
    c.restore();
  }
  c.fillStyle = "#ff7865";
  for (const p of scan.blocked) disk(p.x, p.y, 0.24);
  for (const b of targets) {
    c.strokeStyle = "#ffda5a";
    c.strokeRect(b.x, b.y, b.w * b.cellSize, b.d * b.cellSize);
    const hit = scan.approaches.get(b);
    const fail = report.frontiers.find(p=>p?.target===b.id);
    c.strokeStyle = hit ? "#00ffff" : "#ff483d";
    c.beginPath();
    for (const p of hit ? pathTo(hit) : fail?.path ?? []) c.lineTo(p.x, p.y);
    if (!hit && fail) c.lineTo(fail.x, fail.y);
    c.stroke();
    if (hit) {
      c.fillStyle = "#00ffff";
      disk(hit.x, hit.y, DOZER.radius);
      const d = createDozer(hit.x, hit.y, hit.heading);
      d.bladeWidthMul = scan.bladeWidthMul;
      d.bladeDown = true;
      for (const p of bladePoints(d)) disk(p.x, p.y, 0.21);
    }
  }
  c.fillStyle = "#ff56d3";
  disk(t.spawnX, t.spawnY, DOZER.radius);
  const start = createDozer(t.spawnX, t.spawnY, t.spawnHeading);
  start.bladeWidthMul = scan.bladeWidthMul;
  for (const p of bladePoints(start)) disk(p.x, p.y, 0.21);
}

function color(layer: Layer, p: Sample, high: number, reached?: number) {
  if (layer === "access" && p.water)
    return p.traversal === "open" ? "#fff" : p.traversable ? "#a8dafa" : "#164878";
  if (layer === "access") return !p.traversable ? "#a54b45" : reached ? "#62bd91" : "#efae56";
  if (layer === "collision")
    return !p.traversable ? "#da6252" : p.water ? (p.traversal === "open" ? "#fff" : "#a8dafa") : "#5f9e79";
  if (p.water) return `hsl(205,72%,${64 - 32 * Math.min(1, p.depth)}%)`;
  if (layer === "elevation")
    return `hsl(${138 - (94 * p.elevation) / high},38%,${28 + (58 * p.elevation) / high}%)`;
  if (layer === "slope") return `hsl(${123 - 120 * Math.min(1, p.slope / 0.4)},60%,50%)`;
  if (layer === "constraints")
    return p.suitable ? "#74bb94" : p.infrastructure || p.surface === "developed" ? "#798589" : "#e0a462";
  if (p.infrastructure) return "#abb4ac";
  return p.wetland ? "#26978a" : p.floodplain ? "#d2aa62" : "#32453d";
}

function draw(canvas: HTMLCanvasElement, t: Town, layer: Layer, context: Context) {
  const grid = t.surface,
    geo = grid.geography!;
  const scale = 4;
  canvas.width = grid.cols * scale;
  canvas.height = grid.rows * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  if (!geo) {
    const audit = inspect(t, context);
    c.translate(-grid.ox, -grid.oy);
    c.fillStyle = "#efae56";
    c.fillRect(grid.ox, grid.oy, grid.cols, grid.rows);
    c.fillStyle = "#62bd91";
    for (const n of audit.scan.queue) c.fillRect(n.x - 0.5, n.y - 0.5, 1, 1);
    overlay(c, t, audit);
    return audit.report;
  }
  const samples = Array.from(grid.surface, (_, i) =>
    geographyAt(grid, grid.ox + (i % grid.cols) + 0.5, grid.oy + Math.floor(i / grid.cols) + 0.5, t.frozen)!,
  );
  const audit = layer === "access" ? inspect(t, context) : undefined;
  const reached = new Uint8Array(samples.length);
  if (audit)
    for (const p of audit.scan.queue)
      reached[Math.floor(p.x - grid.ox) + grid.cols * Math.floor(p.y - grid.oy)] = 1;
  for (const [i, p] of samples.entries()) {
    c.fillStyle = color(layer, p, Math.max(0.1, geo.relief.high), reached?.[i]);
    c.fillRect(i % grid.cols, Math.floor(i / grid.cols), 1, 1);
  }
  c.translate(-grid.ox, -grid.oy);
  c.lineWidth = 0.45;
  if (layer === "drainage")
    for (const [i, p] of samples.entries()) {
      if (!p.water) continue;
      const x = grid.ox + (i % grid.cols) + 0.5,
        y = grid.oy + Math.floor(i / grid.cols) + 0.5;
      if (!p.downstream) {
        c.fillStyle = "#ffca52";
        c.fillRect(x - 1, y - 1, 2, 2);
      } else if (i % 7 === 0) {
        c.save();
        c.translate(x, y);
        c.rotate(Math.atan2(p.downstream.y - y, p.downstream.x - x));
        c.strokeStyle = "#fff";
        c.beginPath();
        c.moveTo(-0.6, -0.8);
        c.lineTo(0.5, 0);
        c.lineTo(-0.6, 0.8);
        c.stroke();
        c.restore();
      }
    }
  if (layer === "rejected") {
    const outline = (points: { x: number; y: number }[], stroke: string) => {
      c.strokeStyle = stroke;
      c.beginPath();
      for (const p of points) c.lineTo(p.x, p.y);
      c.closePath();
      c.stroke();
    };
    for (const r of t.nhood.rejected) outline(r.points, "#fa816e");
    for (const l of t.lots) outline(l.boundary, "white");
  }
  if (audit) {
    overlay(c, t, audit);
    return audit.report;
  }
  c.fillStyle = "#ff56d3";
  c.beginPath();
  c.arc(t.spawnX, t.spawnY, 1.6, 0, 2 * Math.PI);
  c.fill();
}

/** Opt-in, lazy and independent of the gameplay render and RNG. */
export function mountGeography(town: () => Town, initial: string, context: () => Context) {
  const panel = document.createElement("details");
  panel.style.cssText =
    "position:fixed;z-index:10000;right:12px;top:124px;background:#14292af2;color:white;padding:10px;width:min(370px,85vw);font:13px/1.55 monospace;max-height:72vh;overflow:auto";
  const title = document.createElement("summary"),
    menu = document.createElement("select");
  const canvas = document.createElement("canvas"),
    key = document.createElement("div"),
    value = document.createElement("div");
  title.style.cursor = "pointer";
  canvas.style.cssText = "display:block;width:100%;margin:8px 0;cursor:crosshair";
  menu.setAttribute("aria-label", "Geography layer");
  for (const name of Object.keys(layers)) menu.add(new Option(name, name));
  menu.value = Object.hasOwn(layers, initial) ? initial : "elevation";
  const save = document.createElement("button");
  save.textContent = "Save survey details";
  save.style.marginLeft = "10px";
  save.onclick = () => {
    const t = town();
    // Preserve the run inputs only. A new layout can supersede the URL seed.
    const url = new URLSearchParams(location.search),
      replay = new URLSearchParams();
    for (const key of [
      "mode",
      "region",
      "county",
      "destination",
      "contract",
      "job",
      "level",
      "traffic",
      "daylight",
    ]) {
      if (url.has(key)) replay.set(key, url.get(key)!);
    }
    for (const [key, val] of Object.entries({
      seed: t.seed,
      district: t.district,
      topology: t.topology,
      season: t.season,
      weather: t.weather.condition,
      debug: 1,
      geo: menu.value,
    }))
      if (val != null) replay.set(key, String(val));
    const data = {
      version: GEOGRAPHY_VERSION,
      seed: t.seed,
      district: t.district,
      level: t.campaignLevel,
      topology: t.topology,
      biome: t.biome.id,
      climate: t.climate.id,
      season: t.season,
      weather: t.weather.condition,
      frozen: t.frozen,
      layer: menu.value,
      query: "?" + replay,
      access: menu.value === "access" ? inspect(t, context()).report : undefined,
      spawn: [t.spawnX, t.spawnY, t.spawnHeading],
      diagnostics: t.diagnostic,
      rejected: t.nhood.rejected,
    };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    link.download = `geography-${t.seed}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  panel.append(title, menu, save, canvas, key, value);
  document.body.append(panel);
  const headers = document.querySelectorAll<HTMLElement>("#hud-root > .top, #hud-root .mobile-hud");
  const place = () => {
    const y = Math.max(8, ...Array.from(headers, (el) => el.getBoundingClientRect().bottom)) + 10;
    panel.style.top = y + "px";
    panel.style.maxHeight = `min(72vh, calc(100dvh - ${y + 12}px))`;
  };
  const observer = new ResizeObserver(place);
  headers.forEach((el) => observer.observe(el));
  place();
  panel.open = true;
  let current: Town;
  function refresh() {
    current = town();
    const geo = current.surface.geography,
      layer = menu.value as Layer;
    title.textContent = `Geography · seed ${current.seed} · ${geo ? "v" + GEOGRAPHY_VERSION : "fixed plan"}`;
    const fixed = !geo && layer === "access";
    canvas.hidden = save.hidden = !geo && !fixed;
    canvas.style.display = geo || fixed ? "block" : "none";
    key.textContent =
      geo || fixed ? layers[layer] + " · spawn pink" : "Open a procedural district to inspect the survey.";
    value.textContent =
      layer === "access" ? "Live snapshot from spawn · sampled poses" : "Terrain only · R retry · N new layout";
    if (panel.open && (geo || fixed)) {
      const result = draw(canvas, current, layer, context());
      if (result)
        key.textContent +=
          " · " +
          result.blade + "x blade / " +
          (result.required ? result.count + " of " + result.required + " required / completion unverified / " : "free drive / ") +
          (result.approach && result.contactBreachValue < result.goal ? "cash unresolved" : result.status) +
          " " +
          (result.spawn ?? (result.count < result.required ? result.missing.join(", ") : "")) +
          (result.status !== "approached" && result.frontier ? " near " + result.frontier.reason : "");
    }
  }
  canvas.onpointermove = (event) => {
    const rect = canvas.getBoundingClientRect(),
      grid = current.surface;
    const x = grid.ox + ((event.clientX - rect.left) * grid.cols) / rect.width;
    const y = grid.oy + ((event.clientY - rect.top) * grid.rows) / rect.height;
    const p = geographyAt(grid, x, y, current.frozen);
    if (p)
      value.textContent = `(${x.toFixed(1)}, ${y.toFixed(1)}) z ${p.elevation.toFixed(2)} · ${Math.round(100 * p.slope)}% grade · ${p.surface} · depth ${p.depth.toFixed(2)} · bank ${p.shorelineDistance.toFixed(1)} · ${p.restriction ?? p.status}`;
  };
  menu.onchange = panel.ontoggle = refresh;
  refresh();
  return () => {
    if (current !== town()) refresh();
  };
}
