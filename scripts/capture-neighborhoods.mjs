import { chromium } from "playwright";
import { TERMS_KEY, TERMS_VERSION, ANALYTICS_KEY } from "./terms-version.mjs";
import { mkdir, writeFile, readFile } from "node:fs/promises";


// Run unchanged against both revisions. Camera choice uses buildings only.
// Save the first set as CAMERA_DIR to enforce exact matching on the second pass.
const out = process.argv[4] ?? process.env.CAPTURE_OUT ?? "artifacts/living/" + (process.argv[5] ?? "after");
const filter = new RegExp(process.argv[2] ?? ".");
const views = [
  ["WI4","wisconsin",1.15], ["WI4","midday",2.1], ["WI4","gold",2.1,"summer","golden-hour"],
  ["WI4","cloud",2.1,"summer","overcast"], ["WI4","snow",2.1,"winter"], ["WI4","autumn",2.1,"autumn","late-afternoon"],
  ["WI4","close",3.5], ["FL4","florida",2.25], ["AZ4","arizona",2.35,"summer","late-afternoon"],
  ["TX4","texas",2.15,"summer","golden-hour"], ["WA4","cascades",2.05,"spring"], ["ME4","new-england",2.1,"autumn"],
  ["MN1","rural",1.7,"summer","late-afternoon"], ["ON4","ontario",2.25,"summer","morning"],
  ["HI4","island",1.85], ["IL5","borough",1.6], ["PA2","village",2.05], ["OH4","shops",1.85],
  ["IL6","chicago",.88], ["WI4","overview",.72],
  ["WI3","county-pool",3.12,"summer","late-afternoon","lot15"],
  ["IA1","homestead",2.0,"summer","midday","lot1"],
  ["FL4","canal",3.25,"summer","morning","lot5"],
  ["WA4","play",3.25,"summer","late-afternoon","lot18"],
  ["ME4","horticulture",3.52,"summer","golden-hour","lot4"],
  ["AZ4","courts",2.7,"summer","morning","lot5"],
  ["FL4","shade",2.05,"summer","midday","lot1"],
  ["IL5","infill",2.6,"summer","morning","lot1"],
  ["HI4","kayaks",3.24,"summer","midday","lot31"]
];
const studies = [
  ["WI4","family",3.6,"summer","late-afternoon","lot19"],
  ["WI4","porch",3.85,"summer","midday","lot19","gardener"],
  ["WI4","same-shop",3.85,"summer","midday","lot19","mechanic"],
  ["WI4","same-patio",3.85,"summer","midday","lot19","host"],
  ["WA4","mechanic",3.5,"summer","midday","lot19"],
  ["TX4","repair",3.45,"summer","late-afternoon","lot21"],
  ["WA4","basketball",3.3,"summer","morning","lot14"],
  ["ME4","garden",3.65,"spring","midday","lot4"],
  ["TX4","neglect",3.35,"summer","golden-hour","lot20"],
  ["ON4","sold",3.6,"summer","midday","lot7"],
  ["HI4","renovation",3.5,"summer","morning","lot19"],
  ["NY4","luxury",3.42,"summer","midday","lot26"],
  ["WI4","patio",3.66,"summer","late-afternoon","lot13"],
  ["ON4","snow-day",3.54,"winter","midday","lot29"],
  ["IL5","walkup",3.2,"summer","late-afternoon","lot31"],
  ["WI1","orchard",1.85,"summer","midday","lot7"],
  ["AZ4","courtyard",3.24,"summer","morning","lot5"],
  ["FL4","ordered",3.55,"summer","late-afternoon","lot21"],
  ["OR4","quiet",3.25,"summer","midday","lot2"],
  ["WA4","collector",3.8,"summer","midday","lot6"],
  ["WA4","historic",3.6,"summer","midday","lot4"],
  ["WI4","mercy",3.65,"summer","late-afternoon","lot1"],
  ...["flock","gnome-council","historic-lawn","paperwork","future-shed","stop-work","spare-wheels","cook-off","temporary","mercy"]
    .map((discovery,i)=>["WI3","find-"+discovery,3.58,"summer",i%2?"midday":"late-afternoon","lot15","collector",discovery])
];
// Start a stock machine in a clear approach. Each route is [start x, y, heading in
// quarter turns, target x, y, frames]. Contact, motion and destruction are all simulated.
const routes = [
  ["WI3","breach",3.75,"summer","late-afternoon","lot15",,,[44.4,35.7,1,44.4,41.5,58]],
  ["WI4","dinner",4.05,"summer","midday","lot13",,,[57.5,50,1,57.5,55.6,40]],
  ["FL4","boathouse",3.55,"summer","morning","lot5",,,[76,62.9,1,76,70.5,55]],
  ["WA4","tandem",3.66,"summer","midday","lot19",,,[80.2,67.6,2,73.6,68,45]],
  ["TX4","fenceline",2.95,"summer","golden-hour","lot21",,,[70.97,18,1,70.97,30,88]],
  ["ON4","next-door",2.86,"summer","late-afternoon","lot29",,,[51,77.56,0,63,77.56,93]],
];
const live = [
  ["WI3","breach",3], ["WI4","suburb",1], ["WI4","dozer",3.2], ["MN1","rural",1.2],
  ["IL5","dense",1.25], ["IL6","chicago",.88], ["IL6","overview",.52],
  ["TX4","fenceline",2.95], ["ON4","next-door",2.86],
].map(([place,id,zoom]) => [place,id,zoom,"summer","golden-hour"]);

// Use real display intervals and the normal game loop. Capture time and PNG encoding
// must stay outside this loop. The optional GPU query is read back only when ready.
async function measureLive({id,zoom,route}) {
  const g=window.game, {town:t,dozer:d,renderer:r,app}=g;
  const {worldToScreen}=await import("/src/world/iso.ts");
  if(route) {
    const [x,y,turn]=route;
    Object.assign(d,(await import("/src/vehicle/dozer.ts")).createDozer(x,y,turn*Math.PI/2));
  }
  app.resize();
  r.layout(1600,900,0,0);
  let prep=0,sim=0,last=0,elapsed=0;
  const draw=r.draw.bind(r), advance=g.advance.bind(g);
  r.draw=(...args)=>{const a=performance.now();draw(...args);prep=performance.now()-a};
  g.advance=(...args)=>{const a=performance.now(),out=advance(...args);sim=performance.now()-a;return out};
  const start=[d.x,d.y];
  g.aimCamera=()=>{
    const center=id==="overview"?worldToScreen(start[0]+5*elapsed,start[1],.4):worldToScreen(d.x,d.y,.4);
    r.zoom=zoom; r.camX=center.x*zoom; r.camY=center.y*zoom;
  };
  const gl=app.renderer.gl, ext=gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const info=gl.getExtension("WEBGL_debug_renderer_info"),gpu=info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
  const heap=performance.memory?.usedJSHeapSize,rows=[],pending=[];
  for(let i=-25;i<900;i++){
    const stamp=await new Promise(requestAnimationFrame),dt=last?stamp-last:16.67;
    last=stamp;
    if(i>=0)elapsed+=dt/1000;
    const q=ext?gl.createQuery():null;
    if(q)gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
    const a=performance.now();
    g.frame(dt/1000);
    app.render();
    const cpu=performance.now()-a;
    if(q)gl.endQuery(ext.TIME_ELAPSED_EXT);
    const row={dt,prep,sim,cpu,cached:r.stats.cached,rebuilt:r.stats.rebuilt,rubble:t.rubble.length};
    if(i>=0)rows.push(row);
    if(q)pending.push([q,row]);
    while(pending.length&&gl.getQueryParameter(pending[0][0],gl.QUERY_RESULT_AVAILABLE)){
      const [old,sample]=pending.shift();
      if(!gl.getParameter(ext.GPU_DISJOINT_EXT))sample.gpu=gl.getQueryParameter(old,gl.QUERY_RESULT)/1e6;
      gl.deleteQuery(old);
    }
    if(elapsed>4)break;
  }
  for(const [q] of pending)gl.deleteQuery(q);
  return {place:t.district,seed:t.seed,zoom,live:{rows,heap,final:performance.memory?.usedJSHeapSize,gpu,
    dist:Math.hypot(d.x-start[0],d.y-start[1]),broken:t.props.filter(p=>p.broken&&p.lotId).map(p=>p.assetId)}};
}

const source = process.argv[5] === "live" ? live : process.argv[5] === "motion" ? routes : process.argv[5] === "studies" ? studies : views;
const scenes = source.map(([place,id,zoom,season="summer",sun="midday",lot,household,discovery,drive]) =>
  ({place,id,zoom,season,sun,lot,drive,options:household ? {lot,household,...(discovery ? {discovery} : {})} : {}}))
  .filter(s => filter.test(s.id));
if (!scenes.length) throw Error("No matching scenes");
await mkdir(out,{recursive:true});
// Passing a port lets Windows Edge play a WSL server without loading native Linux build tools.
const port = Number(process.argv[3]) || await (await import("./capture/harness.mjs")).reservePort();
const server = Number(process.argv[3]) ? null : await (await import("vite")).createServer({server:{port,host:"127.0.0.1",hmr:false,open:false}});
await server?.listen();
const browser = await chromium.launch(process.platform==="win32" ?
  {channel:"msedge",args:["--enable-gpu","--use-angle=d3d11"]} : {args:(await import("./capture/harness.mjs")).CHROMIUM_ARGS});
try {
  for(const shot of scenes) {
    const {place,id,season,sun} = shot;
    const page = await browser.newPage({viewport:{width:1600,height:900}});
    await page.addInitScript(([terms,version,analytics])=>{
      localStorage.setItem(terms,version);
      localStorage.setItem(analytics,"declined");
    },[TERMS_KEY,TERMS_VERSION,ANALYTICS_KEY]);
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/src/main.ts*",async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text()).replace("void boot()", "void boot().then(g => {g.app.stop(); window.game=g})")});
    });
    const query = new URLSearchParams({mode:"sandbox",debug:"1",region:(place.startsWith("ON")?"CA-":"US-")+place.slice(0,2),
      county:place[2],season,weather:"clear",daylight:sun,...shot.options}).toString();
    await page.goto("http://127.0.0.1:"+port+"/?"+query);
    await page.waitForFunction(()=>window.game?.town,null,{timeout:60000});
    await page.addStyleTag({content:"#game-root{inset:0!important}body > *:not(#game-root),#game-root > *:not(canvas){display:none!important}"});
    if(source===live) {
      if(id!=="overview")await page.keyboard.down("w");
      const route=routes.find(r=>r[1]===id)?.[8];
      const sample=await page.evaluate(measureLive,{id,zoom:shot.zoom,route});
      if(errors.length)throw Error(errors.join());
      console.log(id,sample.live.rows.length,sample.live.broken);
      await writeFile(out+"/"+id+".json",JSON.stringify({...sample,...shot,query,errors}));
      await page.close();
      continue;
    }
    const directory=process.argv[6]??process.env.CAMERA_DIR;
    if(directory) shot.camera=JSON.parse(await readFile(directory+"/"+id+".json","utf8")).camera;
    const data=await page.evaluate(async shot=>{
      const {app,town:t,renderer:r,dozer:d,particles:p}=window.game;
      const {worldToScreen}=await import("/src/world/iso.ts");
      app.resize();
      const lots=t.lots.map(l=>{
        const b=t.buildings.find(b=>b.lotId===l.id);
        return {id:l.id,house:b && [b.x,b.y,b.w*b.cellSize,b.d*b.cellSize],x:l.x+l.w/2,y:l.y+l.d/2,w:l.w,d:l.d,kind:b?.kind,model:b?.archetypeId,floors:b?.floors,
          profile:l.household,props:t.props.filter(p=>p.lotId===l.id).map(p=>p.assetId),bounds:t.props.filter(p=>p.lotId===l.id).map(p=>[p.x,p.y,p.w,p.d]),cars:t.vehicles.filter(v=>v.lotId===l.id).map(v=>v.definitionId)};
      });
      const homes=lots.filter(l=>l.kind==="house");
      const score=l=>homes.reduce((n,b)=>n+Math.max(0,25-Math.hypot(b.x-l.x,b.y-l.y)),0)
        +Math.min(l.w*l.d,180)*.085-l.floors*3+(shot.id==="shops"?lots.filter(q=>q.kind==="shop"&&Math.hypot(q.x-l.x,q.y-l.y)<18).length*35:0);
      const focus=lots.find(l=>l.id===shot.lot)??homes.sort((a,b)=>score(b)-score(a))[0]??lots[0];
      const camera=shot.camera??(shot.id==="chicago"?{x:d.x,y:d.y,z:10,zoom:shot.zoom}:
        {x:focus.x,y:focus.y,z:1.25,zoom:shot.zoom,lot:focus.id});
      if (shot.drive) {
        const [sx,sy,turn,tx,ty]=shot.drive;
        const {createDozer,stepDozer}=await import("/src/vehicle/dozer.ts");
        const {stepWorld}=await import("/src/sim/worldSim.ts");
        Object.assign(d,createDozer(sx,sy,turn*Math.PI/2));
        Object.assign(camera,{x:tx,y:ty,z:.7});
        const start=performance.now();
        window.tick=frame=>{
          let sim=0;
          const before=performance.now();
          if(frame) for(let i=0;i<3;i++) {
            const throttle=frame<shot.drive[5]-13 || ["next-door","fenceline"].includes(shot.id)?1:0;
            stepDozer(d,{throttle,steer:0,blade:true},1/60);
            stepWorld(t,d,p,1/60);
          }
          sim=performance.now()-before;
          const follow = ["next-door","fenceline"].includes(shot.id) ? .86 : .22;
          const at=worldToScreen(tx+follow*(d.x-tx),ty+follow*(d.y-ty),.7);
          r.camX=at.x*camera.zoom;r.camY=at.y*camera.zoom;
          r.layout(1600,900,0,0);
          const prep=window.paint();
          return {step:frame*3,x:d.x,y:d.y,sim,prep,ms:performance.now()-start,
            rubble:t.rubble.length,water:t.yardBreaks?.filter(e=>e.radius).length??0,
            damaged:t.vehicles.filter(v=>v.residential&&v.revision).map(v=>v.definitionId),
            broken:t.props.filter(p=>p.broken&&p.lotId).map(p=>p.lotId+"/"+p.assetId)};
        };
      }
      const {x,y,z,zoom}=camera, c=worldToScreen(x,y,z);
      r.zoom=zoom;r.camX=c.x*zoom;r.camY=c.y*zoom;
      r.layout(1600,900,0,0);
      window.paint=()=>{const start=performance.now();r.draw(t,d,p,[],0);const prep=performance.now()-start;app.render();return prep};
      window.paint();
      const prep=window.paint();
      return {district:t.district,seed:t.seed,look:t.look,climate:t.climate.id,weather:t.weather.condition,camera,lots,prep,
        props:t.props.length,vehicles:t.vehicles.length,buildings:t.buildings.length,homes:homes.length};
    },shot);
    if(errors.length)throw Error(errors.join());
    if(shot.lot && (data.lots.find(l=>l.id===shot.lot)?.kind !== "house" ||
        (source===studies && !data.lots.find(l=>l.id===shot.lot)?.profile))) throw Error("Expected a home at "+id+" "+shot.lot);
    console.log(id,data.seed,data.homes,data.camera.lot,data.props,data.vehicles);
    if (shot.drive) {
      data.frames=[];
      await mkdir(out+"/"+id,{recursive:true});
      for (let i=0;i<shot.drive[5];i++) {
        data.frames.push(await page.evaluate(i=>window.tick(i),i));
        await page.screenshot({path:out+"/"+id+"/"+String(i).padStart(3,"0")+".png"});
      }
      const last=data.frames.at(-1);
      console.log(id,last.broken,last.damaged);
      if(!last.broken.length && !last.damaged.length) throw Error("No contact on "+id);
    } else await page.screenshot({path:out+"/"+id+".png"});
    if(errors.length)throw Error(errors.join());
    await writeFile(out+"/"+id+".json",JSON.stringify({...shot,...data,query,errors},null,2));
    await page.close();
  }
} finally { await browser.close(); await server?.close(); }
