/** Offline only. Run with vite-node scripts/perf/survey.ts [north-up-F32.tif].
 * No HTTP, game bundle dependency, automatic redistribution or vertical datum conversion. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { deflateSync } from "node:zlib";
import { performance } from "node:perf_hooks";
import sharp from "sharp";
import { Rng } from "../../src/game/rng";
import { createRelief, heightAt, sculpt, terrainNormal } from "../../src/world/elevation";
import { terrainHeightAt } from "../../src/world/roads";
import { studies } from "../../src/world/terrainStudies";
import { terrainGeometry } from "../../src/render/raisedLandscape";

const seed = 43179, study = studies.hollywood;
const phase = new Rng(seed ^ 0x06a).next() * Math.PI * 2;
const sample = (x: number, y: number) => Math.max(.06,study.shape(x,y,phase));
const f = createRelief(0,0,144,144,sample,true);
const bilinear = { ...f, relief: false };
const rng = new Rng(seed);
const count = 100000, xy = Float64Array.from({length:count*2},()=>rng.next()*144);
const quantile = (a: number[], p: number) => a[Math.ceil(a.length*p)-1];
function summary(a: number[]) {
  const sorted = a.slice().sort((a,b)=>a-b);
  return {median:quantile(sorted,.5),p95:quantile(sorted,.95),max:sorted.at(-1)};
}

function measure(task:()=>number) {
  const ms:number[]=[];
  let check=0;
  for (let i=-4; i<15; i++) {
    const start=performance.now();
    check += task();
    if (i>=0) ms.push(performance.now()-start);
  }
  return {ms, ...summary(ms),check};
}

const queries = {
  triangular: (x:number,y:number)=>heightAt(f,x,y),
  bilinear: (x:number,y:number)=>terrainHeightAt(bilinear,x,y),
  analytic: sample,
  normal: (x:number,y:number)=>terrainNormal(f,x,y).slope,
};
const query = Object.fromEntries(Object.entries(queries).map(([key,fn]) => [key,measure(()=>{
  let sum=0;
  for (let i=0;i<xy.length;i+=2) sum+=fn(xy[i],xy[i+1]);
  return sum;
})]));
const errors = [];
for(let i=0;i<xy.length;i+=2) errors.push(Math.abs(queries.triangular(xy[i],xy[i+1])-queries.bilinear(xy[i],xy[i+1])));
const survey = measure(()=>createRelief(0,0,144,144,sample,true).high);
const geometry = measure(()=>{
  let indices=0;
  for (const tile of f.tiles) {
    const mesh=terrainGeometry(f,tile,tile);
    indices+=mesh.getIndex().data.length;
    mesh.destroy();
  }
  return indices;
});
const grades=(a:ArrayLike<number>,w:number)=>{
  const slopes=[];
  for(let i=0;i<a.length;i++) {
    if(i%w) slopes.push(Math.abs(a[i]-a[i-1]));
    if(i>=w) slopes.push(Math.abs(a[i]-a[i-w]));
  }
  return {...summary(slopes),shareOver14Percent:slopes.filter(s=>s>.14).length/slopes.length};
};

async function raster(path:string) {
  const bytes=await readFile(path), image = sharp(bytes,{limitInputPixels:1024*1024});
  const meta=await image.metadata();
  if(meta.depth!=="float" || meta.channels!==1 || meta.width<2 || meta.height<2) throw Error("Supply one north-up F32 metre band, already cropped and resampled");
  const {data,info} = await image.raw({depth:"float"}).toBuffer({resolveWithObject:true});
  const z=new Float32Array(data.buffer,data.byteOffset,data.length/4);
  const count=info.width*info.height;
  let min=Infinity,max=-Infinity;
  const meters=Float32Array.from({length:count},(_,i)=>{
    const v=z[i*info.channels];
    if(!Number.isFinite(v)||v < -500||v>9000) throw Error("Resolve NoData and verify units before encoding");
    min=Math.min(min,v); max=Math.max(max,v);
    return v;
  });
  if(max===min) throw Error("Empty elevation range");
  // Fit the same world relief budget, then encode row differences at 1/64 unit.
  const values=meters.map(z=>(z-min)/(max-min)*26);
  const payload=Buffer.alloc(count*2);
  let last=0, maxError=0;
  for(let i=0;i<count;i++) {
    const h=Math.round(values[i]*64);
    payload.writeInt16LE(h-(i%info.width?last:0),2*i);
    last=h;
  }
  const decoded=values.map((h,i)=>{
    last=(i%info.width?last:0)+payload.readInt16LE(2*i);
    maxError=Math.max(maxError,Math.abs(last/64-h));
    return last/64;
  });
  const read=createRelief(0,0,info.width-1,info.height-1,(x,y)=>decoded[y*info.width+x]);
  const world=createRelief(0,0,144,144,(x,y)=>heightAt(read,x*(info.width-1)/144,y*(info.height-1)/144));
  return { sha256:createHash("sha256").update(bytes).digest("hex"),width:info.width,height:info.height,min,max,
    sourceBytes:bytes.length, rawBytes:meters.byteLength,deltaBytes:payload.length,deflatedBytes:deflateSync(payload).length,
    maxError,grade:grades(world.height,world.cols),centerline:Array.from({length:145},(_,y)=>heightAt(world,72,y)) };
}

const authored={grade:grades(f.height,f.cols),centerline:Array.from({length:145},(_,y)=>heightAt(f,72,y))};
sculpt(f,64,72,3,.5);
const dem=process.argv[2] ? await raster(process.argv[2]) : undefined;
console.log(JSON.stringify({node:process.version,seed,count,query,survey,geometry,
  bytes:f.height.byteLength+f.natural.byteLength+f.grade.byteLength,
  tiles:f.tiles.length,dirty:f.tiles.filter(t=>t.revision===f.revision).length,
  bilinearMismatch: summary(errors),authored,dem},null,2));
