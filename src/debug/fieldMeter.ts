import type { Application } from "pixi.js";
import type { Town } from "../world/town";
import { worldToScreen } from "../world/iso";
import type { WorldRenderer } from "../render/WorldRenderer";

const round = (n: number) => Math.round(n*10)/10;

/** Fixed space for long runs. Thresholds and FPS use unrounded intervals.
 * Percentiles use nearest rank in 0.1 ms bins with a 1 second overflow bin. */
export class Intervals {
  private bins = new Uint32Array(10001);
  private count = 0;
  private ms = 0;
  private over = [0,0,0];
  add(ms: number) {
    if (!Number.isFinite(ms) || ms <= 0) return;
    this.bins[Math.min(10000, Math.round(ms * 10))]++;
    this.count++;
    this.ms += ms;
    if (ms > 33.34) this.over[0]++;
    if (ms > 50) this.over[1]++;
    if (ms > 100) this.over[2]++;
  }
  private percentile(p: number) {
    let n = Math.ceil(this.count*p);
    for (let i=0; i<this.bins.length; i++) if ((n -= this.bins[i]) <= 0) return i/10;
    return 0;
  }
  summary() {
    return { seconds:round(this.ms/1000), frames:this.count, fps:this.ms ? round(1000*this.count/this.ms) : 0,
      median:this.percentile(.5), p95:this.percentile(.95), p99:this.percentile(.99),
      over33_34:this.over[0], over50:this.over[1], over100:this.over[2] };
  }
}

interface Scene {
  town: Town;
  map: string;
  traffic: string;
  dropped: number;

}

function read(app: Application, renderer: WorldRenderer, {town,map,traffic,dropped}: Scene) {
  const canvas = app.canvas as HTMLCanvasElement;
  const screen = app.screen, stats = renderer.stats;
  const memory = (performance as Performance & {memory?: {usedJSHeapSize:number}}).memory;
  let active = 0, moving = 0;
  for (const car of town.vehicles) {
    if (!car.alive || car.sleeping) continue;
    active++;
    if (Math.hypot(car.vx,car.vy) < .1) continue;
    const p = worldToScreen(car.x, car.y, car.elev);
    if (Math.abs(p.x*renderer.zoom-renderer.camX) <= screen.width/2 &&
        Math.abs(p.y*renderer.zoom-renderer.camY) <= screen.height/2) moving++;
  }
  const ua = navigator.userAgent;
  const browser = /Edg/.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chromium" :
    /Safari/.test(ua) ? "Safari" : "other";
  const gl = "gl" in app.renderer ? app.renderer.gl : undefined;
  return { map, seed:town.seed, traffic, effects:town.weatherDetail, season:town.look,
    active, moving, visible:stats.visible, commands:stats.commands, buildingGeometry:stats.surfaceGeometry,
    terrainTiles:stats.terrainChunks, ...renderer.terrainActivity(),
    pixels:[canvas.width,canvas.height], dpr:devicePixelRatio, resolution:app.renderer.resolution,
    zoom:Math.round(renderer.zoom*100)/100, dropped:round(dropped),
    heapMiB:memory ? round(memory.usedJSHeapSize/1048576) : null,
    browser, platform:/Android/.test(ua) ? "Android" : /iPad|iPhone/.test(ua) ? "iOS" : "other",
    touch:navigator.maxTouchPoints>0, webgl:gl ? (typeof WebGL2RenderingContext !== "undefined" &&
      gl instanceof WebGL2RenderingContext ? 2 : 1) : null };
}

/** Opt-in, local only. Do not register a ticker or read device data on normal launches. */
export function mountMeter(app: Application, renderer: WorldRenderer, scene: () => Scene) {
  const el=document.createElement("details");
  el.id="field-meter";
  el.innerHTML=`<style>
#field-meter{position:fixed;z-index:120;top:min(172px,27dvh);left:max(8px,env(safe-area-inset-left));color:#fff9df;background:#172522f5;border:1px solid #c4ad6c;border-radius:6px;font:14px/1.4 ui-monospace,monospace;box-shadow:0 3px 12px #0003;touch-action:manipulation}
#field-meter summary{cursor:pointer;font-weight:bold;color:#ffda72;line-height:44px;padding:0 12px}
#field-meter section{padding:0 10px 10px;width:min(310px,88vw);max-height:max(80px,min(52dvh,100dvh - min(172px,27dvh) - 184px));overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
#field-meter div{display:flex;gap:5px;flex-wrap:wrap}
#field-meter button{flex:1;min-height:44px;border:0;border-radius:4px;background:#f6efd9;color:#132221;font:bold 14px system-ui;padding:6px}
#field-meter button:first-child{background:#ffcb4f;flex:1.4}
#field-meter button:disabled{opacity:.52}
#field-meter pre{margin:10px 0 0;white-space:pre-wrap;font:13px/1.46 ui-monospace,monospace;user-select:text}
#field-meter small{display:block;color:#bbd9c9;margin-top:5px}
</style><summary>Frame meter</summary><section><div><button>Start</button><button>Reset</button><button>Copy</button><button>Save</button></div><small role="status"></small><pre></pre></section>`;
  document.body.appendChild(el);
  const label=el.querySelector("summary")!, output=el.querySelector("pre")!, status=el.querySelector("small")!;
  const [toggle,reset,copy,save]=el.querySelectorAll("button");
  let running=false, last=0, sim=0, previous=0, update=0, interruptions=0;
  let times=new Intervals();
  let frozen: ReturnType<typeof read> | undefined;
  const report = () => ({ ...times.summary(), simulationSeconds:round(sim), interruptions,
    ...(frozen ?? read(app,renderer,scene())) });
  function show() {
    const r=report();
    label.textContent=running ? "● "+r.fps+" fps · "+Math.floor(r.seconds)+"s" : frozen ? "■ "+r.fps+" fps" : "Frame meter";
    toggle.textContent=running ? "Stop" : "Start";
    save.disabled=copy.disabled=!r.frames;
    output.textContent=[
      r.map+" · "+r.seed+" · "+r.traffic, r.seconds+" s played / "+r.simulationSeconds+" s sim",
      r.frames+" frames · "+r.fps+" fps",
      "Median  "+r.median+" ms", "P95 / P99  "+r.p95+" / "+r.p99+" ms",
      ">33.34 / 50 / 100 ms", r.over33_34+" / "+r.over50+" / "+r.over100+" intervals",
      "Active cars  "+r.active+" · moving in view "+r.moving,
      "Visible pieces  "+r.visible, "Draw commands  "+r.commands,
      "Building geometry  "+r.buildingGeometry,
      "Terrain tiles  "+r.terrainTiles, "Raised in view  "+r.visibleRelief+" · "+r.groundTriangles+" tris",
      r.pixels.join(" × ")+" · DPR "+r.dpr+" · "+r.resolution+"×", "Effects "+r.effects+" · zoom "+r.zoom,
      "JS heap  "+(r.heapMiB===null?"unavailable":r.heapMiB+" MiB"),
      r.browser+" · WebGL "+(r.webgl??"unknown"), "Interruptions  "+r.interruptions
    ].join("\n");
  }
  function clear() {
    running=false; frozen=undefined; last=sim=previous=update=interruptions=0;
    times=new Intervals();
    status.textContent="Local only. Start a new run on each map.";
    show();
  }
  function stop() {
    frozen=read(app,renderer,scene());
    running=false;
    status.textContent="Stopped. Copy or save the local report.";
    show();
  }
  toggle.onclick=()=>{
    if (running) { stop(); return; }
    clear(); running=true; el.open=false; status.textContent="Recording gameplay. Tap Stop to finish."; show();
  };
  reset.onclick=clear;
  const json=()=>JSON.stringify(report(),null,2);
  copy.onclick=async()=>{
    try { await navigator.clipboard.writeText(json()); status.textContent="Copied."; }
    catch { status.textContent="Clipboard unavailable. Use Save."; }
  };
  save.onclick=()=>{
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([json()],{type:"application/json"}));
    a.download="permit-denied-run.json"; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    status.textContent="Report saved locally.";
  };
  function interrupt() {
    if (running && last) { last=0; interruptions++; }
  }
  document.addEventListener("visibilitychange",interrupt);
  el.ontoggle=show;
  clear();
  return {
    frame(now:number, elapsed:number, play:boolean) {
      if (!running) return;
      if (!play || document.hidden) { interrupt(); return; }
      if (last) { times.add(now-last); sim+=Math.max(0,elapsed-previous); }
      last=now; previous=elapsed;
      if (now-update>=1000) { update=now; show(); }
    },
    interrupt,
    stopOnReset() { if (running) stop(); },
    destroy() { document.removeEventListener("visibilitychange",interrupt); el.remove(); },
  };
}
