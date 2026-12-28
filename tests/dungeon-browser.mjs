import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {startPreview} from './preview-server.mjs';
await mkdir('artifacts',{recursive:true});
const preview=await startPreview({dungeons:true}),browser=await chromium.launch({headless:true}),errors=[];
const floor=(dungeon,seed,size='small')=>({dungeon,floor:1,seed,size});
const agent=(id,activity,extra={})=>({id,provider:'claude',attached:true,activity,attention:'none',outcome:'',ended:false,lastSeen:Date.now(),tools:{},...extra});
const open=async({width=1000,height=800,presentation='full',prepare=async()=>{}}={})=>{
 const page=await browser.newPage({viewport:{width,height}});page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.sent=[];window.acquireVsCodeApi=()=>({postMessage:m=>window.sent.push(m),getState:()=>({}),setState:()=>{}});});
 await page.route(preview.url,async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('<script src="/media/app.js">',`<script>window.PMD_BOOT.presentation='${presentation}'</script><script src="/media/app.js">`)});});
 await prepare(page);await page.goto(preview.url);
 await page.evaluate(()=>{window.seen=[];const watch=()=>{const data=document.querySelector('canvas').dataset;if(data.dungeon)window.seen.push({place:data.place,following:data.following,members:JSON.parse(data.dungeon)});requestAnimationFrame(watch);};watch();});
 return page;
};
const show=(page,agents,expedition,{assignments={},...rest}={})=>page.evaluate(m=>window.postMessage(m,'*'),{type:'snapshot',scene:'forest',quiet:false,agents,assignments,expedition,...rest});
const until=(page,check,argument,timeout=15000)=>page.waitForFunction(check,argument,{timeout});
const data=page=>page.evaluate(()=>{const d=document.querySelector('canvas').dataset;return {...d,members:JSON.parse(d.dungeon||'[]'),edges:JSON.parse(d.markers||'[]')};});
const picture=(page,name)=>page.screenshot({path:'artifacts/dungeon-'+name+'.png'});
const mons={assignments:{a:'charmander',b:'squirtle',c:'eevee'}};
const scenarios={
 async 'a prompt leads into the dungeon and back'(){
  const page=await open(),woods=floor('tinywoods',5);
  await show(page,[agent('a','idle')],undefined,mons);await until(page,()=>document.querySelector('canvas').dataset.place==='base');
  assert.equal(await page.locator('.scene-heading h2').textContent(),'Transform Forest');
  await show(page,[agent('a','working')],woods,mons);await until(page,()=>document.querySelector('canvas').dataset.place==='dungeon');
  assert.equal(await page.locator('.scene-heading h2').textContent(),'Tiny Woods · Floor 1');
  await until(page,()=>new Set(window.seen.flatMap(s=>s.members.map(m=>m.tile))).size>3);
  assert.ok((await page.evaluate(()=>window.seen)).every(s=>s.members.every(m=>!m.move)),'exploring shows no moves');
  await show(page,[agent('a','editing'),agent('d','idle')],woods,{assignments:{a:'charmander',d:'eevee'}});
  await until(page,()=>window.seen.at(-1).members.some(m=>m.move&&m.foe));await page.waitForTimeout(500);await picture(page,'battle');
  await show(page,[agent('a','editing',{attention:'approval'})],woods,mons);
  await until(page,()=>window.seen.at(-1).members[0]?.act==='wait');
  const [waiting]=(await data(page)).members;assert.deepEqual([waiting.action,waiting.move,waiting.foe],['Idle',undefined,undefined]);
  await page.waitForTimeout(400);assert.equal((await data(page)).members[0].tile,waiting.tile);await picture(page,'waiting');
  await show(page,[agent('a','idle',{outcome:'finished'})],woods,mons);
  await until(page,()=>document.querySelector('canvas').dataset.place==='base',undefined,20000);assert.equal((await data(page)).members.length,0);
  await page.close();
 },
 async 'swimmers cross pools'(){
  const page=await open(),swimmer={assignments:{swimmer:'squirtle'}};await show(page,[agent('swimmer','idle')],undefined,swimmer);await page.waitForTimeout(100);
  await show(page,[agent('swimmer','working')],floor('tinywoods',2),swimmer);
  await until(page,()=>window.seen.at(-1)?.members[0]?.overPool);await picture(page,'swimming');await page.close();
 },
 async 'missing artwork never hides an agent'(){
  const page=await open({prepare:async page=>{await page.route(/dungeons\/\d+\.png|dex\/wild-/,route=>route.abort());}});
  await show(page,[agent('a','editing')],floor('mtblaze',3),mons);
  await until(page,()=>window.seen.at(-1)?.members[0]?.foe==='substitute');assert.ok(await page.locator('#empty').isHidden());await picture(page,'missing');await page.close();
 },
 async 'Quiet keeps everyone still'(){
  const page=await open();const team=[agent('a','editing'),agent('b','working'),agent('c','reading',{attention:'input'})];
  await show(page,team,floor('mtblaze',3),{...mons,quiet:true});await until(page,()=>JSON.parse(document.querySelector('canvas').dataset.dungeon||'[]').length===3);
  await page.waitForTimeout(700);const still=async()=>[(await data(page)).dungeon,await page.locator('canvas').evaluate(c=>c.toDataURL())];
  const before=await still();await page.waitForTimeout(500);assert.deepEqual(await still(),before);
  await show(page,team,floor('mtblaze',3),{...mons,quiet:true});await page.waitForTimeout(200);assert.deepEqual(await still(),before);
  await picture(page,'lava');await page.close();
 },
 async 'a new floor or a reloaded pack loses nobody'(){
  const page=await open(),first=floor('tinywoods',5);
  await show(page,[agent('a','working'),agent('b','working')],first,mons);await until(page,()=>new Set(window.seen.flatMap(s=>s.members.map(m=>m.tile))).size>4);
  await show(page,[agent('a','working'),agent('b','idle')],first,mons);await page.waitForTimeout(300);
  assert.equal((await data(page)).members.length,2,'b is walking out');
  await show(page,[agent('a','working'),agent('b','idle')],floor('skytower',9),mons);
  await until(page,()=>document.querySelector('.scene-heading h2').textContent==='Sky Tower · Floor 1');
  assert.deepEqual((await data(page)).members.map(m=>m.id),['a']);
  await page.locator('.team-row').filter({hasText:'Squirtle'}).click();await until(page,()=>document.querySelector('canvas').dataset.place==='base');assert.equal((await data(page)).actors,'1');
  await page.reload();await show(page,[agent('a','working'),agent('b','idle')],floor('skytower',9),mons);
  await until(page,()=>JSON.parse(document.querySelector('canvas').dataset.dungeon||'[]').map(m=>m.id).join()==='a');await page.waitForTimeout(400);await picture(page,'sky');await page.close();
 },
 async 'eight agents draw in under 4 ms'(){
  const page=await open({width:460,height:440,presentation:'desktop'}),kinds=['working','editing','running','reading'];
  await show(page,Array.from({length:8},(_,n)=>agent('m'+n,kinds[n%4])),floor('frostyforest',12,'large'));
  await until(page,()=>window.seen.length>240);const {drawMs,members}=await data(page);assert.equal(members.length,8);
  console.log('Eight agents: '+drawMs+' ms per frame');assert.ok(Number(drawMs)<4);await picture(page,'eight');await page.close();
 },
 async 'the demo has its own expedition'(){
  const page=await open();await page.getByRole('button',{name:'Try demo'}).click();await until(page,()=>window.seen.at(-1)?.members.length===3);
  await page.getByRole('button',{name:'Credits',exact:true}).first().click();await page.getByText(/original dungeon tilesets/).waitFor();await page.getByText('Wild Pokémon',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Exit demo'}).click();await until(page,()=>document.querySelector('canvas').dataset.place==='base');await page.close();
 }
};
try{
 const only=process.argv[2],wanted=Object.entries(scenarios).filter(([name])=>!only||name.includes(only)),timed=wanted.filter(([name])=>name.includes(' ms'));
 const attempt=async([name,run])=>{try{await run();console.log('✔ '+name);}catch(error){throw Error(name+': '+error.message);}};
 const results=[...await Promise.allSettled(wanted.filter(scenario=>!timed.includes(scenario)).map(attempt)),...await Promise.allSettled(timed.map(attempt))];
 const failed=results.filter(r=>r.status==='rejected');for(const {reason} of failed)console.error('✖ '+reason.message);
 assert.deepEqual(errors,[]);assert.equal(failed.length,0,failed.length+' scenarios failed');
 console.log('Dungeon scenes, terrain, fallbacks and frame time passed.');
}finally{await browser.close();preview.close();}
