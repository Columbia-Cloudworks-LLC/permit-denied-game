import { GEOGRAPHY_VERSION } from "../world/geography";
import { geographyAt } from "../world/geographyQuery";
import { neighbors4 } from "../world/terrain";
import type { Town } from "../world/town";

const layers = {
  elevation: "Low green · high cream · water blue",
  slope: "Low green · steep red",
  water: "Water blue · wetland teal · floodplain gold",
  drainage: "Arrows flow to an outlet or a basin sink",
  constraints: "Residential screen · provisional green · reserved grey · restricted amber",
  collision: "Blocked red · open green · crossing white",
  access: "Reachable green · isolated amber · blocked red",
  rejected: "Rejected outlines in coral · retained lots white",
};

type Layer = keyof typeof layers;
type Sample = NonNullable<ReturnType<typeof geographyAt>>;

/** Flood only terrain cells. Buildings, dynamic obstructions, width and
 * turning radius belong to the later route validator. */
function accessible(t: Town, samples: Sample[]) {
  const grid = t.surface;
  const start = Math.floor(t.spawnX - grid.ox) + grid.cols * Math.floor(t.spawnY - grid.oy);
  const seen = new Uint8Array(samples.length);
  if (!samples[start]?.traversable) return seen;
  const queue = [start];
  seen[start] = 1;
  for (let k = 0; k < queue.length; k++) for (const i of neighbors4(grid, queue[k])) {
    if (seen[i] || !samples[i].traversable) continue;
    seen[i] = 1;
    queue.push(i);
  }
  return seen;
}

function color(layer: Layer, p: Sample, high: number, reached?: number) {
  if (layer === "access") return !p.traversable ? "#a54b45" : reached ? "#62bd91" : "#efae56";
  if (layer === "collision") return !p.traversable ? "#da6252" : p.water ? "#fff" : "#5f9e79";
  if (p.water) return `hsl(205,72%,${64 - 32 * Math.min(1, p.depth)}%)`;
  if (layer === "elevation") return `hsl(${138 - 94*p.elevation/high},38%,${28 + 58*p.elevation/high}%)`;
  if (layer === "slope") return `hsl(${123 - 120 * Math.min(1, p.slope/.4)},60%,50%)`;
  if (layer === "constraints") return p.suitable ? "#74bb94" : p.infrastructure || p.surface === "developed" ? "#798589" : "#e0a462";
  if (p.infrastructure) return "#abb4ac";
  return p.wetland ? "#26978a" : p.floodplain ? "#d2aa62" : "#32453d";
}

function draw(canvas: HTMLCanvasElement, t: Town, layer: Layer) {
  const grid = t.surface, geo = grid.geography!;
  const scale = 4;
  canvas.width = grid.cols * scale;
  canvas.height = grid.rows * scale;
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  const samples = Array.from(grid.surface, (_, i) => geographyAt(grid, grid.ox + i % grid.cols + .5,
    grid.oy + Math.floor(i / grid.cols) + .5, t.frozen)!);
  const reached = layer === "access" ? accessible(t, samples) : undefined;
  for (const [i, p] of samples.entries()) {
    c.fillStyle = color(layer, p, Math.max(.1, geo.relief.high), reached?.[i]);
    c.fillRect(i % grid.cols, Math.floor(i / grid.cols), 1, 1);
  }
  c.translate(-grid.ox, -grid.oy);
  c.lineWidth = .45;
  if (layer === "drainage") for (const [i, p] of samples.entries()) {
    if (!p.water) continue;
    const x = grid.ox + i % grid.cols + .5, y = grid.oy + Math.floor(i / grid.cols) + .5;
    if (!p.downstream) {
      c.fillStyle = "#ffca52";
      c.fillRect(x - 1, y - 1, 2, 2);
    } else if (i % 7 === 0) {
      c.save();
      c.translate(x, y);
      c.rotate(Math.atan2(p.downstream.y - y, p.downstream.x - x));
      c.strokeStyle = "#fff";
      c.beginPath();
      c.moveTo(-.6, -.8); c.lineTo(.5, 0); c.lineTo(-.6, .8); c.stroke();
      c.restore();
    }
  }
  if (layer === "rejected") {
    const outline = (points: {x: number; y: number}[], stroke: string) => {
      c.strokeStyle = stroke;
      c.beginPath();
      for (const p of points) c.lineTo(p.x, p.y);
      c.closePath(); c.stroke();
    };
    for (const r of t.nhood.rejected) outline(r.points, "#fa816e");
    for (const l of t.lots) outline(l.boundary, "white");
  }
  c.fillStyle = "#ff56d3";
  c.beginPath(); c.arc(t.spawnX, t.spawnY, 1.6, 0, 2*Math.PI); c.fill();
}

/** Opt-in, lazy and independent of the gameplay render and RNG. */
export function mountGeography(town: () => Town, initial: string) {
  const panel = document.createElement("details");
  panel.style.cssText = "position:fixed;z-index:10000;right:12px;top:124px;background:#14292af2;color:white;padding:10px;width:min(370px,85vw);font:13px/1.55 monospace;max-height:72vh;overflow:auto";
  const title = document.createElement("summary"), menu = document.createElement("select");
  const canvas = document.createElement("canvas"), key = document.createElement("div"), value = document.createElement("div");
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
    const url = new URLSearchParams(location.search), replay = new URLSearchParams();
    for (const key of ["mode", "region", "county", "destination", "job", "level", "traffic", "daylight"]) {
      if (url.has(key)) replay.set(key, url.get(key)!);
    }
    for (const [key, val] of Object.entries({
      seed: t.seed, district: t.district, topology: t.topology, season: t.season,
      weather: t.weather.condition, debug: 1, geo: menu.value,
    })) if (val != null) replay.set(key, String(val));
    const data = {
      version: GEOGRAPHY_VERSION, seed: t.seed, district: t.district, level: t.campaignLevel,
      topology: t.topology, biome: t.biome.id, climate: t.climate.id, season: t.season,
      weather: t.weather.condition, frozen: t.frozen, layer: menu.value, query: "?" + replay,
      spawn: [t.spawnX, t.spawnY, t.spawnHeading], diagnostics: t.diagnostic, rejected: t.nhood.rejected,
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
    const y = Math.max(8, ...Array.from(headers, el => el.getBoundingClientRect().bottom)) + 10;
    panel.style.top = y + "px";
    panel.style.maxHeight = `min(72vh, calc(100dvh - ${y + 12}px))`;
  };
  const observer = new ResizeObserver(place);
  headers.forEach(el => observer.observe(el));
  place();
  panel.open = true;
  let current: Town;
  function refresh() {
    current = town();
    const geo = current.surface.geography, layer = menu.value as Layer;
    title.textContent = `Geography · seed ${current.seed} · ${geo ? "v" + GEOGRAPHY_VERSION : "fixed plan"}`;
    canvas.hidden = menu.hidden = save.hidden = !geo;
    canvas.style.display = geo ? "block" : "none";
    key.textContent = geo ? layers[layer] + " · spawn pink" : "Open a procedural district to inspect the survey.";
    value.textContent = geo ? "Terrain only · R retry · N new layout" : "";
    if (panel.open && geo) draw(canvas, current, layer);
  }
  canvas.onpointermove = event => {
    const rect = canvas.getBoundingClientRect(), grid = current.surface;
    const x = grid.ox + (event.clientX - rect.left) * grid.cols / rect.width;
    const y = grid.oy + (event.clientY - rect.top) * grid.rows / rect.height;
    const p = geographyAt(grid, x, y, current.frozen);
    if (p) value.textContent = `(${x.toFixed(1)}, ${y.toFixed(1)}) z ${p.elevation.toFixed(2)} · ${Math.round(100*p.slope)}% grade · ${p.surface} · depth ${p.depth.toFixed(2)} · bank ${p.shorelineDistance.toFixed(1)} · ${p.restriction ?? p.status}`;
  };
  menu.onchange = panel.ontoggle = refresh;
  refresh();
  return () => { if (current !== town()) refresh(); };
}
