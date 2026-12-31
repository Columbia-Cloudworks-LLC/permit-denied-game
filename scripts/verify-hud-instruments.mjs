import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const base=process.env.HUD_TEST_URL||'http://127.0.0.1:5181';
let server;
const browser=await chromium.launch({headless:true});
const out='artifacts/hud-instruments';await mkdir(out,{recursive:true});
const reports=[];
// CSS media queries see a new viewport before the resize callback updates
// data-hud-mode. Sample after layout and ResizeObserver have both run, even
// when the browser is also rendering the offline startup check.
async function resizeHud(page, width, height = 768) {
 await page.setViewportSize({width,height});
 await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
try {
if(!process.env.HUD_TEST_URL){
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5181','--strictPort'],{stdio:'pipe',windowsHide:true});
 for(let i=0;i<100;i++){try{if((await fetch(base)).ok)break;}catch{}if(i===99)throw new Error('HUD fixture server did not start');await new Promise(r=>setTimeout(r,100));}
}
for(const touch of [false,true]) {
 const page=await browser.newPage({viewport:{width:1024,height:768},hasTouch:touch,recordVideo:{dir:out,size:{width:1024,height:768}}});
 await page.route('**/__hud-fixture',r=>r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/src/style.css"><div id="game-root"><canvas></canvas></div><div id="hud-root"></div>'}));
 await page.goto(base+'/__hud-fixture');
 await page.evaluate(async touch=>{
  const {Hud}=await import('/src/render/hud.ts');
  if(touch)document.documentElement.classList.add('touch-ui');
  const hud=new Hud(document.querySelector('#hud-root'));
  const state={hasYard:false,cash:999,timeLeft:120,elapsed:59,session:'sandbox',district:'d10',bladeDown:false,muted:true,heat:50,track:25,overlay:'none',death:null,won:false,resubmitted:false};
  window.fixture={hud,state,input:null};
  if(touch){const {TouchControls}=await import('/src/render/touchControls.ts');window.fixture.touch=new TouchControls(hud.root,{change:v=>window.fixture.input=v,release:()=>{},interact:()=>{},resize:()=>{}});}
  hud.render(state);
 },touch);
 for(const values of [[999,59],[1000,60],[123456789,359999],[Number.MAX_SAFE_INTEGER,Number.MAX_SAFE_INTEGER]]) {
  await page.evaluate(([cash,elapsed])=>{Object.assign(window.fixture.state,{cash,elapsed});window.fixture.hud.render(window.fixture.state);},values);
  for(const width of [1536,1024,768,600,500,430,390,360,320,280,240]) {
   await resizeHud(page,width);
   const report=await page.evaluate(()=>({width:innerWidth,mode:document.querySelector('#hud-root').dataset.hudMode,cash:document.querySelector('#hud-cash').getAttribute('aria-label'),time:document.querySelector('#hud-time').getAttribute('aria-label'),overflow:document.documentElement.scrollWidth>innerWidth,visible:[...document.querySelectorAll('.field-dials,.field-bank,.top .hud-actions,.mobile-readouts strong')].filter(e=>e.getBoundingClientRect().height>0).map(e=>({id:e.id||e.className,r:e.getBoundingClientRect().toJSON()}))}));
   assert.equal(report.overflow,false,JSON.stringify(report));
   assert.equal(await page.locator('.mobile-hud').isVisible(),report.mode==='text','Small readout is visible only when the mechanical counter is hidden');
   assert.equal(await page.locator('.field-dials').isVisible(),true);
   assert.equal(await page.locator('.field-bank').isVisible(),report.mode!=='text');
   assert.equal(await page.locator('#hud-menu:visible,#mobile-pause:visible').count(),1);
   for(const v of report.visible) assert.ok(v.r.left>=0&&v.r.right<=width+1,JSON.stringify(report));
   reports.push({...report,touch,values});
   if(touch&&values[0]===1000)await page.screenshot({path:`${out}/${width}-${report.mode}.png`});
  }
 }
 await page.evaluate(()=>{Object.assign(window.fixture.state,{cash:1000,elapsed:60});window.fixture.hud.render(window.fixture.state);});
 for(const target of ['compact','full']) {
  let low=200,high=1100;
  const rank={text:0,compact:1,full:2};
  while(low<high){const mid=Math.floor((low+high)/2);await resizeHud(page,mid);const mode=await page.locator('#hud-root').getAttribute('data-hud-mode');if(rank[mode]>=rank[target])high=mid;else low=mid+1;}
  for(const width of [low-1,low]){await resizeHud(page,width);const mode=await page.locator('#hud-root').getAttribute('data-hud-mode');reports.push({boundary:target,width,mode,touch});await page.screenshot({path:`${out}/boundary-${target}-${width}-${touch}.png`});}
 }
 if(touch){
  const client=await page.context().newCDPSession(page);
  for(const width of [1024,390,240]){
   await resizeHud(page,width);
   const stick=await page.locator('.touch-stick').boundingBox(),blade=await page.locator('.touch-blade').boundingBox();
   await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:stick.x+stick.width/2,y:stick.y+10,id:1},{x:blade.x+40,y:blade.y+40,id:2}]});
   assert.ok(await page.evaluate(()=>window.fixture.input.throttle>0&&window.fixture.input.blade));
   await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   assert.ok(await page.evaluate(()=>window.fixture.input.throttle===0&&!window.fixture.input.blade));
   assert.deepEqual(await page.evaluate(()=>[window.fixture.state.cash,window.fixture.state.elapsed]),[1000,60]);
  }
 }
 await page.evaluate(()=>{
  const f=window.fixture;
  f.state.session='campaign';f.state.campaign={levelIndex:7,levelName:'Governor estate',landmarkName:'Governor mansion and grounds',dollarTarget:20000,levelEarned:1000,campaignEarned:12000,landmarkProgress:.37,landmarkReady:false,dollarsReady:false,briefing:'',victory:false,complete:false};
  f.hud.render(f.state);
 });
 for(const width of [1536,768,430,390,320,240]){
  await resizeHud(page,width);
  const campaign=await page.evaluate(()=>{
   const mode=document.querySelector('#hud-root').dataset.hudMode;
   const el=document.querySelector('#hud-landmark');
   return {mode,text:el.textContent,rect:el.getBoundingClientRect().toJSON(),overflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.ok(campaign.text.includes('37%')&&campaign.rect.height>0&&campaign.rect.left>=0&&campaign.rect.right<=width&&!campaign.overflow,JSON.stringify(campaign));
  reports.push({touch,width,campaign,mode:campaign.mode});await page.screenshot({path:`${out}/campaign-${width}-${touch}.png`});
 }
 // The small landscape objective has to fit between the dials and the radio.
 if(touch){
  await page.evaluate(()=>{
   const {state,hud}=window.fixture;
   state.campaign.checklist={required:['Permit office','Radio','Records'].map(short=>({short,done:false})),extras:[]};
   hud.render(state);
  });
  for(const width of [560,568,667,699,700]){
   await resizeHud(page,width,320);
   const label=await page.locator('#hud-landmark').evaluate(el=>[el.textContent,el.clientWidth,el.scrollWidth]);
   assert.equal(label[0],'0/3 · Permit office');
   assert.ok(label[1]>0 && label[1]===label[2],`Clipped objective at ${width}px ${JSON.stringify(label)}`);
  }
  await resizeHud(page,240);
 }
 // Washington and Chicago use the same radio. A joke must never overprint a task or warning.
 const priority=await page.evaluate(()=>{
   const root=document.querySelector('#hud-root'), task=root.querySelector('#task-notice'), warning=root.querySelector('#hud-advisory');
   const radio=document.createElement('div');
   radio.className='chi-radio';radio.style.top='78px';radio.textContent='Radio';root.append(radio);
   const visible=()=>radio.getBoundingClientRect().height>0;
   task.hidden=true;warning.textContent='';
   const result=[visible()];
   task.hidden=false;task.textContent='Completed';result.push(visible());
   task.hidden=true;warning.textContent='High heat';result.push(visible());
   warning.textContent='';result.push(visible());
   return result;
 });
 assert.deepEqual(priority,[true,false,false,true]);
 await page.close();
}
// Compact widths share one layout. The wide desktop deck fits without the touch readouts.
const shared = reports.filter(r=>r.width<960 && !r.boundary);
assert.deepEqual(shared.filter(r=>!r.touch).map(r=>r.mode),shared.filter(r=>r.touch).map(r=>r.mode));
for(const sample of reports.filter(r=>!r.touch && r.width>=960)) assert.equal(sample.mode,'full');
await writeFile(out+'/measurements.json',JSON.stringify(reports,null,2));console.log('HUD measurements passed',reports.length);
}finally{await browser.close();server?.kill();}
