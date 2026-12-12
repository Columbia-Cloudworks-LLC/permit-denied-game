import { chromium } from "playwright";
import { createServer } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { CHROMIUM_ARGS, injectConsent, reservePort } from "./capture/harness.mjs";

// A stopped game ticker lets every comparison start on the same fixed step.
// Expose the instance only to this Playwright page. The shipped entry is untouched.
const out = process.env.CAPTURE_OUT ?? "artifacts/daylight/after";
const filter = new RegExp(process.argv[2] ?? ".");
const scenes = [
  ["WI4","summer","suburb",1], ["WI4","summer","street",1.85], ["WI4","summer","dozer",3.4],
  ["FL4","summer","pond",2.1], ["ME4","autumn","evergreen",2.2], ["WI4","summer","woodland",1.6],
  ["WI6","summer","lake",1.05], ["AZ3","summer","desert",1.15], ["IL5","winter","winter",1.2],
  ["IL6","summer","chicago",0.83], ["NV6","summer","vegas",0.85], ["KS1","autumn","farm",1.45],
  ["WI4","summer","inside",2.6], ["WI4","summer","industrial",1.55], ["WI4","summer","plant",3.25],
  ["WI6","summer","collapse",0.77],
];
const presets = ["early-morning","morning","midday","late-afternoon","golden-hour","overcast"];
const shots = scenes.flatMap(([place, season, id, zoom]) => {
  const choices = process.env.BASELINE ? ["default"] : id === "suburb" ? ["default", ...presets] :
    id === "chicago" ? ["default", "midday", "golden-hour"] :
    ["pond","vegas","evergreen","woodland","plant","winter"].includes(id) ? ["default","golden-hour"] : ["default"];
  return choices.map(sun => ({ place, season, id, zoom, sun, name: id + (sun === "default" ? "" : "-" + sun) }));
}).filter(s => filter.test(s.name));
await mkdir(out, { recursive: true });
const port = await reservePort();
const server = await createServer({ server: { port, host:"127.0.0.1", hmr:false, open:false } });
await server.listen();
const browser = await chromium.launch({ args: CHROMIUM_ARGS });
try {
  for (const shot of shots) {
    const {place, season, name, sun, id} = shot;
    const page = await browser.newPage({ viewport: {width:1600,height:900} });
    const errors = [];
    page.on("pageerror", e => { console.error(e); errors.push(e.message); });
    page.on("console", m => { if (m.type()==="error") console.error(m.text()); });
    await injectConsent(page);
    await page.route("**/src/main.ts*", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace("void boot()", "void boot().then(g => {g.app.stop(); window.game = g})");
      await route.fulfill({ response, body });
    });
    const query = "mode=sandbox&debug=1&region=US-" + place.slice(0,2) + "&county=" + place[2] +
      "&season=" + season + "&weather=clear" + (sun === "default" ? "" : "&daylight=" + sun);
    console.log(name, query);
    await page.goto("http://127.0.0.1:" + port + "/?" + query);
    await page.waitForFunction(() => window.game?.town);
    await page.addStyleTag({ content:"#game-root{inset:0!important}body > *:not(#game-root),#game-root > *:not(canvas){display:none!important}" });
    const data = await page.evaluate(async ({id,zoom}) => {
      const {app,town:t,renderer:r,dozer:d,particles:p} = window.game;
      app.resize();
      const {worldToScreen} = await import("/src/world/iso.ts");
      const {stepWorld} = await import("/src/sim/worldSim.ts");
      const {applyCellDamage} = await import("/src/structure/building.ts");
      const {FLOOR_Z} = await import("/src/game/constants.ts");
      const features = t.features.slice().sort((a,b)=>(b.coreR||0)-(a.coreR||0));
      const buildings = t.buildings;
      const score = b => (b.rooftop?.length || 0) * 10 + b.w*b.d - b.floors*5;
      const area = b => Math.hypot(b.x-d.x,b.y-d.y);
      const high = buildings.filter(b=>b.coreCollapse).sort((a,b)=>area(a)-area(b));
      const near = buildings.filter(b=>b.floors<=3).sort((a,b)=>area(a)-area(b));
      const industry = buildings.filter(b=>b.floors<6).sort((a,b)=>score(b)-score(a));
      let x=d.x,y=d.y,z=.4;
      const kind = {evergreen:"forest",woodland:"forest",pond:"pond",lake:"lake",farm:"field"}[id];
      const f = features.find(f=>f.kind===kind);
      if(f){
        const point = f.poly?.[0] ?? {x:f.cx??f.x+f.w/2,y:f.cy??f.y+f.d/2};
        x=point.x; y=point.y;
        if(kind==="forest") x+=f.coreR*.16;
        if(id==="pond"){x+=4.5; y-=3;}
        if(id==="farm")y+=9;
      }
      const building = id==="collapse" ? high.find(b=>b.id===123)??high[0] : id==="inside" ? near[0] :
        id==="plant" ? industry[0] : id==="industrial" ? industry.find(b=>b.kind==="industrial")??industry[0] : null;
      if(building){
        x=building.x+building.w*building.cellSize/2;
        y=building.y+building.d*building.cellSize/2;
        z=building.floors*FLOOR_Z*(id==="plant"?1:.42);
        if(id==="plant"){x+=.3;y-=4;}
        if(id==="inside"){d.x=x;d.y=y;z=1;r.debug.roofs=false;r.debug.reveal=true;r.debug.maxFloor=0;}
        if(id==="collapse") { x-=10; y+=12; }
      }
      if(["chicago","vegas"].includes(id))z=12;
      const focus=worldToScreen(x,y,z);
      r.zoom=zoom;r.camX=focus.x*zoom;r.camY=focus.y*zoom;
      r.layout(1600,900,0,0);
      const gl = app.renderer.gl;
      let calls=0;
      for(const fn of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]){
        const orig=gl[fn].bind(gl);
        gl[fn]=(...args)=>{calls++;return orig(...args)};
      }
      window.paint=()=>{
        calls=0;
        const start=performance.now();
        r.draw(t,d,p,[],0);
        const prep=performance.now()-start;
        app.render();
        return {calls,prep,submit:performance.now()-start};
      };
      window.towerHeight=(building?.floors??0)*FLOOR_Z;
      window.advance=(n)=>{
        if(n===0)for(const c of building.cells)if(c.floor===0)applyCellDamage(building,c,999,0,-1,p,[]);
        for(let i=0;i<n;i++)stepWorld(t,d,p,1/60);
        return [building.coreCollapse.phase,building.coreCollapse.drop];
      };
      window.paint();
      const frame=window.paint();
      return {seed:t.seed, zoom,x,y,z,weather:t.weather.condition,climate:t.climate.id,look:t.look,
        kind:building?.kind,building:building?.id,gear:building?.rooftop?.length,feature:f?.kind,
        kinds:[...new Set(features.map(f=>f.kind))],frame,stats:r.stats, towers:high.slice(0,6).map(b=>[b.id,b.floors]),
        phase:building?.coreCollapse?.definition, gpuTimer:!!gl.getExtension("EXT_disjoint_timer_query_webgl2")};
    },shot);
    console.log(JSON.stringify(data).slice(0,730));
    const save = async key => {
      await page.screenshot({path:out+"/"+key+".png"});
      await writeFile(out+"/"+key+".json", JSON.stringify({...shot,query,...data,errors},null,2));
    };
    if(process.env.MOTION && (id==="dozer" || id==="collapse")){
      const drive=id==="dozer";
      if(drive)await page.keyboard.down("w");
      else await page.evaluate(()=>window.advance(0));
      const frames=[];
      for(let i=0;i<(drive?32:64);i++){
        const record=await page.evaluate(({drive,i})=>{
          const {dozer:d,renderer:r,town}=window.game;
          let state;
          if(drive){
            for(let k=0;k<5;k++)window.__pd.step(1/60);
            window.__pd.frameDozer(2.5-i*.022);
          }else state=window.advance(6);
          r.layout(1600,900,0,0);
          const measure=window.paint();
          return {x:d.x,y:d.y,state,measure,rubble:town.rubble.length,cached:r.stats.cached};
        },{drive,i});
        frames.push(record);
        await page.screenshot({path:out+"/"+id+"-"+i+".png"});
        if(record.state?.[0]==="settled")break;
      }
      if(drive)await page.keyboard.up("w");
      if(drive && Math.hypot(frames[0].x-frames.at(-1).x,frames[0].y-frames.at(-1).y)<1)throw Error("Dozer stayed still");
      if(!drive && frames.at(-1).state[0]!=="settled")throw Error("Tower did not settle");
      await writeFile(out+"/"+id+"-motion.json", JSON.stringify({shot,frames,errors}));
    }else if(id==="collapse"){
      await save("standing");
      await page.evaluate(()=>window.advance(0));
      for (const [key,ratio] of [["falling",.53],["settled",1]]){
        data.stage = await page.evaluate(ratio=>{
          for(let i=0;i<600;i++){
            const state=window.advance(1);
            if(state[0]==="settled"||ratio<1&&state[1]>=ratio*window.towerHeight){window.paint();return state;}
          }
          window.paint();
        },ratio);
        if(data.stage?.[0]!==key)throw Error("Tower did not reach "+key);
        console.log(key,data.stage);
        await save(key);
      }
    }else{
      if(process.env.TIMING && ["chicago","street","suburb"].includes(id) && sun==="default") {
        data.browser=await page.evaluate(async ()=>{
          const gl=window.game.app.renderer.gl, ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
          const frames=[], queries=[], pixel = new Uint8Array(4);
          const sync = () => gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          sync();
          let last=performance.now();
          for(let i=0;i<32;i++){
            await new Promise(requestAnimationFrame);
            const now=performance.now(),q=ext?gl.createQuery():null;
            if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
            const frame=window.paint();
            if(q)gl.endQuery(ext.TIME_ELAPSED_EXT);
            sync();
            const sample={...frame,ms:now-last,complete:performance.now()-now};
            if(i>=8)frames.push(sample);
            if(q)queries.push({q,sample});
            while(queries.length&&gl.getQueryParameter(queries[0].q,gl.QUERY_RESULT_AVAILABLE)){
              const item=queries.shift();
              if(!gl.getParameter(ext.GPU_DISJOINT_EXT))item.sample.gpu=gl.getQueryParameter(item.q,gl.QUERY_RESULT)/1e6;
              gl.deleteQuery(item.q);
            }
            last=now;
          }
          for(const {q} of queries)gl.deleteQuery(q);
          return {frames,heap:performance.memory?.usedJSHeapSize};
        });
      }
      await save(name);
    }
    await page.close();
    if(errors.length)throw new Error(errors.join("\n"));
  }
} finally {
  await browser.close();
  await server.close();
}
