import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {tsImport} from 'tsx/esm/api';
import {startPreview} from './preview-server.mjs';
await mkdir('artifacts',{recursive:true});
const preview=await startPreview({dungeons:true}),browser=await chromium.launch({headless:true}),errors=[];
const AT_ONCE=8;
const floor=(dungeon,seed,size='small')=>({dungeon,floor:1,seed,size});
const agent=(id,activity,extra={})=>({id,provider:'claude',attached:true,activity,attention:'none',outcome:'',ended:false,lastSeen:Date.now(),tools:{},started:0,finished:0,errors:0,erred:false,...extra});
const open=async({width=1000,height=800,presentation='full',boot={},prepare=async()=>{}}={})=>{
 const page=await browser.newPage({viewport:{width,height}});page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{window.sent=[];window.acquireVsCodeApi=()=>({postMessage:m=>window.sent.push(m),getState:()=>({}),setState:()=>{}});});
 await page.route(preview.url,async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('<script src="/media/app.js">',`<script>Object.assign(window.PMD_BOOT,${JSON.stringify({presentation,...boot})})</script><script src="/media/app.js">`)});});
 await prepare(page);await page.goto(preview.url);
 await page.evaluate(()=>{window.seen=[];window.edges=[];const watch=()=>{const data=document.querySelector('canvas').dataset;window.edges.push(...JSON.parse(data.markers||'[]').map(m=>m.id));if(data.dungeon)window.seen.push({leaving:Number(data.leaving),place:data.place,following:data.following,members:JSON.parse(data.dungeon)});requestAnimationFrame(watch);};watch();});
 return page;
};
const show=(page,agents,expedition,{assignments={},...rest}={})=>page.evaluate(m=>window.postMessage(m,'*'),{type:'snapshot',scene:'forest',quiet:false,agents,assignments,expedition,...rest});
const until=(page,check,argument,timeout=15000)=>page.waitForFunction(check,argument,{timeout});
const data=page=>page.evaluate(()=>{const d=document.querySelector('canvas').dataset;return {...d,members:JSON.parse(d.dungeon||'[]'),edges:JSON.parse(d.markers||'[]')};});
const picture=(page,name)=>page.screenshot({path:'artifacts/dungeon-'+name+'.png'});
const mons={assignments:{a:'charmander',b:'squirtle',c:'eevee'}};
const sounds=JSON.parse(await readFile('assets/local/sound/sounds.json','utf8'));
const listen=page=>page.addInitScript(()=>{
 const connect=AudioNode.prototype.connect,taps=[];
 AudioNode.prototype.connect=function(target,...rest){
  if(target===this.context.destination){const tap=this.context.createAnalyser();taps.push(tap);connect.call(this,tap);}
  return connect.call(this,target,...rest);
 };
 window.level=()=>Math.max(0,...taps.map(tap=>{const wave=new Float32Array(tap.fftSize);tap.getFloatTimeDomainData(wave);return tap.context.state==='running'?Math.max(...wave.map(Math.abs)):0;}));
});
const audible=page=>until(page,()=>window.level()>.004),silent=async page=>{await until(page,()=>window.level()<.0005);await page.waitForTimeout(300);assert.ok(await page.evaluate(()=>window.level()<.0005),'stays silent');};
const asked=page=>page.evaluate(()=>window.sent.filter(m=>m.type==='sounds').length);
const deliver=async(page,reply={data:sounds})=>{await until(page,()=>window.sent.some(m=>m.type==='sounds'));await page.evaluate(m=>window.postMessage(m,'*'),{type:'sounds',...reply});};
const songIs=(page,number)=>until(page,song=>document.querySelector('canvas').dataset.song===song,String(number));
const scenarios={
 async 'a terminal is not mistaken for an agent at rest'(){
  const page=await open({width:460,height:440,presentation:'widget'});await show(page,[agent('a','running'),agent('t','idle',{provider:'terminal'})],floor('tinywoods',5),{assignments:{a:'charmander',t:'eevee'}});
  await until(page,()=>document.querySelectorAll('.card').length===2);assert.match(await page.locator('.card[data-id=t]').innerText(),/Terminal present/);await page.close();
 },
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
 async 'web searches and plans have their own scenes'(){
  const page=await open(),woods=floor('tinywoods',5);
  await show(page,[agent('a','browsing'),agent('c','planning')],woods,mons);
  await until(page,()=>window.seen.at(-1)?.members.some(m=>m.id==='a'&&m.move&&m.foe)&&window.seen.at(-1).members.some(m=>m.id==='c'&&m.action==='Nod'));
  assert.match(await page.locator('.team-row').filter({hasText:'Charmander'}).innerText(),/Searching the web/);assert.match(await page.locator('.team-row').filter({hasText:'Eevee'}).innerText(),/Updating its plan/);
  await page.waitForTimeout(700);await picture(page,'browsing');await page.close();
 },
 async 'an error sets off a trap'(){
  await Promise.all([false,true].map(async blocked=>{
   const page=await open({prepare:async page=>{if(blocked)await page.route('**/dungeons/trap.png',route=>route.abort());}}),woods=floor('tinywoods',5);
   await show(page,[agent('a','working')],woods,mons);await until(page,()=>new Set(window.seen.flatMap(s=>s.members.map(m=>m.tile))).size>2);
   await show(page,[agent('a','working',{errors:1,erred:true})],woods,mons);
   await until(page,()=>document.querySelector('.team-row .state').textContent==='Tool reported an error',undefined,300);
   await until(page,()=>window.seen.at(-1).members.some(m=>m.trap&&m.action==='Hurt'),undefined,3000);await page.waitForTimeout(150);
   if(!blocked)await picture(page,'trap');assert.ok(await page.locator('#empty').isHidden());await until(page,()=>window.seen.at(-1).members.every(m=>!m.trap));await page.close();
  }));
 },
 async 'failed and interrupted turns end differently'(){
  await Promise.all([['failed','error','Faint'],['interrupted','none','Rotate']].map(async([outcome,attention,action])=>{
   const page=await open({width:460,height:440,presentation:'desktop'}),woods=floor('tinywoods',5);
   await show(page,[agent('a','working')],woods,mons);await until(page,()=>document.querySelector('canvas').dataset.place==='dungeon');await page.waitForTimeout(600);
   await show(page,[agent('a','idle',{outcome,attention})],woods,mons);
   await until(page,wanted=>window.seen.at(-1).members.some(m=>m.action===wanted),action,3000);await page.waitForTimeout(300);await picture(page,outcome);
   await until(page,()=>document.querySelector('canvas').dataset.place==='base',undefined,4000);
   if(outcome==='failed'){await until(page,()=>JSON.parse(document.querySelector('canvas').dataset.training)[0].action==='Sleep',undefined,1200);await until(page,()=>JSON.parse(document.querySelector('canvas').dataset.training)[0].action==='Idle',undefined,3000);}
   assert.equal(await page.locator('.card.alarmed').count(),outcome==='failed'?1:0);await page.close();
  }));
 },
 async 'a helper follows without a card'(){
  const page=await open({width:460,height:440,presentation:'desktop'}),woods=floor('tinywoods',5),team=[agent('a','delegating',{tools:{one:'delegating'}})];
  await show(page,team,woods,mons);await until(page,()=>window.seen.at(-1)?.members.length===2);await until(page,()=>window.seen.at(-1).members.every(m=>m.action==='Walk'));
  assert.equal(await page.locator('.card').count(),1);assert.match(await page.locator('.card').innerText(),/Working with a helper/);await page.waitForTimeout(900);await picture(page,'partner');
  assert.ok((await page.evaluate(()=>window.edges)).every(id=>id==='a'));await show(page,[agent('a','working')],woods,mons);await until(page,()=>window.seen.at(-1).members.length===1);await page.close();
 },
 async 'going deeper keeps everyone'(){
  await Promise.all([false,true].map(async quiet=>{
   const page=await open({width:460,height:440,presentation:'desktop'}),first=floor('tinywoods',5),second={...floor('tinywoods',9),floor:2};
   const team=[agent('a','idle',{attention:'none',outcome:'finished'}),agent('b','working',{errors:1,erred:true}),agent('c','editing',{attention:'approval'})];
   await show(page,[agent('a','working'),agent('b','working'),team[2]],first,{...mons,quiet});await until(page,()=>window.seen.at(-1)?.members.length===3);
   await page.locator('.card').filter({hasText:'Squirtle'}).click();await until(page,()=>document.querySelector('canvas').dataset.following==='b');
   await page.evaluate(()=>{window.titles=[];const watch=()=>{window.titles.push(document.querySelector('canvas').dataset.title);requestAnimationFrame(watch);};watch();});
   await show(page,team,second,{...mons,quiet});await until(page,()=>document.querySelector('#place').textContent==='Tiny Woods · Floor 2');
   if(!quiet){await until(page,()=>window.titles.includes('Tiny Woods · Floor 2'),undefined,2000);await picture(page,'title');await until(page,()=>!document.querySelector('canvas').dataset.title,undefined,4000);await until(page,()=>window.seen.at(-1).members.some(m=>m.id==='b'&&m.trap),undefined,1000);}
   await page.waitForTimeout(300);const now=await data(page);assert.equal(now.following,'b');assert.equal(now.place,'dungeon');
   assert.deepEqual(now.members.map(m=>m.id).sort(),['b','c']);assert.equal(now.members.find(m=>m.id==='c').act,'wait');assert.equal(await page.locator('.card').count(),3);
   if(quiet)assert.ok((await page.evaluate(()=>window.titles)).every(title=>!title));await page.close();
  }));
 },
 async 'the host sends each floor its own wild Pokémon'(){
  const page=await open(),deep=floor('stormysea',4);
  const chosen=await page.evaluate(()=>window.PMD_BOOT.pack.wild.splice(0).filter(s=>s.dex>400).slice(0,3));assert.equal(chosen.length,3);
  await show(page,[agent('a','editing')],deep,mons);await until(page,()=>window.sent.some(m=>m.type==='wild'&&m.dungeon==='stormysea'&&m.seed===4));
  await page.evaluate(species=>window.postMessage({type:'wild',dungeon:'stormysea',seed:4,species},'*'),chosen);await page.waitForTimeout(100);
  const standing=await page.evaluate(()=>JSON.parse(document.querySelector('canvas').dataset.wild));
  assert.ok(standing.length>=6);assert.deepEqual([...new Set(standing.map(foe=>foe.id))].sort(),chosen.map(s=>s.id).sort());await picture(page,'populated');
  await until(page,()=>window.seen.at(-1).members[0].foe);await page.close();
 },
 async 'every view zooms out from the closest camera'(){
  await Promise.all([['full',1000],['desktop',460],['widget',270]].map(async([presentation,width])=>{
   const page=await open({width,height:presentation==='full'?800:440,presentation}),scale=()=>page.evaluate(()=>document.querySelector('canvas').dataset.scale),closer=page.getByRole('button',{name:'Zoom in',exact:true}),farther=page.getByRole('button',{name:'Zoom out',exact:true});
   await show(page,[agent('a','working')],floor('tinywoods',5,'medium'),mons);await until(page,()=>document.querySelector('canvas').dataset.place==='dungeon');await page.waitForTimeout(100);
   assert.equal(await scale(),'1.5');await closer.click();assert.equal(await scale(),'2');assert.ok(await closer.isDisabled());
   await farther.click();await farther.click();assert.equal(await scale(),'1');assert.ok(await farther.isDisabled());await page.waitForTimeout(400);await picture(page,'far-'+presentation);
   const box=await page.locator('canvas').boundingBox();await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-100);await until(page,()=>document.querySelector('canvas').dataset.scale==='1.5');
   await page.mouse.wheel(0,100);await until(page,()=>document.querySelector('canvas').dataset.scale==='1');await page.close();
  }));
 },
 async 'the full guild, the widget and the pop-out show one scene'(){
  const [{Stage,INTERVAL},{loadPack},{loadCast}]=await Promise.all(['stage','assets','wild'].map(name=>tsImport('../src/'+name+'.ts',import.meta.url)));
  const pack=await loadPack('assets/local'),stage=new Stage(pack,(id,seed)=>loadCast('assets/local',pack.dungeons.dungeons.find(d=>d.id===id).wild,seed),()=>{}),views=[],moves=new Set();
  let agents=[agent('a','running'),agent('b','editing'),agent('d','working'),agent('c','idle')],expedition=floor('tinywoods',5,'medium');const assignments={a:'charmander',b:'squirtle',c:'eevee',d:'riolu'};
  const update=()=>stage.update({agents,links:{},assignments,evidence:{},scene:'forest',expedition,still:false}),snapshot=()=>({agents,assignments,expedition,scene:'forest',quiet:false,links:{},evidence:{},stage:stage.frame()});
  const join=async options=>{const page=await open({...options,boot:snapshot()});views.push(page);await page.evaluate(({dungeon,seed,species})=>window.postMessage({type:'wild',dungeon,seed,species},'*'),{...expedition,species:await loadCast('assets/local',pack.dungeons.dungeons.find(d=>d.id===expedition.dungeon).wild,expedition.seed)});return page;};
  const post=message=>Promise.all(views.map(page=>page.evaluate(m=>window.postMessage(m,'*'),message)));
  const play=async time=>{for(const end=Date.now()+time;Date.now()<end;){const started=Date.now();stage.step(INTERVAL);await post({type:'stage',frame:stage.frame(true)});await new Promise(resolve=>setTimeout(resolve,INTERVAL-(Date.now()-started)));}};
  const agree=async()=>{
   await Promise.all(views.map(page=>page.waitForTimeout(500)));const [first,...others]=await Promise.all(views.map(data));
   for(const other of others)for(const key of ['dungeon','wild','following','place'])assert.equal(other[key],first[key],key+' differs between the views');
   return first;
  };
  update();await join({});await play(2500);await join({width:270,height:440,presentation:'widget'});await play(1500);await join({width:460,height:440,presentation:'desktop'});
  for(let round=0;round<4;round++){await play(1100);const {members}=await agree();assert.equal(members.length,3);for(const member of members)if(member.move)moves.add(member.move);}
  for(const page of views)for(const seen of await page.evaluate(()=>window.seen))for(const member of seen.members)if(member.foe&&member.foe!=='substitute')moves.add(member.foe);
  assert.ok(moves.size>2,'there were fights to compare');await Promise.all(views.map((page,n)=>picture(page,'one-scene-'+n)));
  agents=[agents[0],agents[1],agent('d','idle',{outcome:'finished'}),agents[3]];expedition={...floor('tinywoods',9,'medium'),floor:2};update();await post({type:'snapshot',...snapshot()});await play(2600);
  await agree();for(const page of views)assert.match(await page.locator('#place').textContent(),/Floor 2/);
  agents=agents.map(one=>agent(one.id,'idle'));update();await post({type:'snapshot',...snapshot()});for(let n=0;n<12&&stage.frame().members.length;n++)await play(1000);
  await play(1500);await agree();const places=await Promise.all(views.map(page=>page.evaluate(()=>document.querySelector('canvas').dataset.positions)));
  assert.equal(JSON.parse(places[0]).length,4);assert.ok(places.every(place=>place===places[0]),'residents walk the same clearing: '+places.join(' '));
  await Promise.all(views.map(page=>page.close()));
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
  await page.waitForLoadState('networkidle');await page.waitForTimeout(100);const still=async()=>[(await data(page)).dungeon,await page.locator('canvas').evaluate(c=>c.toDataURL())];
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
 async 'the second screen finds anyone in both widgets'(){
  for(const [width,presentation,columns] of [[460,'desktop',3],[270,'widget',2]]){
   const page=await open({width,height:440,presentation}),stormy=floor('stormysea',4,'medium');
   const cards=page.locator('.card'),card=name=>cards.filter({hasText:name}),state=()=>data(page),pressed=()=>page.locator('.card[aria-pressed=true]').evaluateAll(list=>list.map(c=>c.dataset.id));
   const team=[agent('a','working',{lastSeen:Date.now()-3000}),agent('b','editing'),agent('c','idle'),agent('d','reading',{lastSeen:Date.now()-9000})],names={assignments:{a:'charmander',b:'squirtle',c:'eevee',d:'riolu'}};
   await show(page,team,stormy,names);await until(page,()=>document.querySelectorAll('.card').length===4);
   assert.equal(await page.locator('#place').textContent(),'Stormy Sea · Floor 1');
   assert.equal((await cards.evaluateAll(list=>new Set(list.map(c=>Math.round(c.getBoundingClientRect().left))).size)),columns);
   assert.equal((await state()).following,'b','Auto follows whoever acted last');assert.deepEqual(await pressed(),['b']);assert.equal(await page.locator('.cards-auto').getAttribute('aria-pressed'),'true');
   assert.match(await card('Eevee').innerText(),/At base/);assert.match(await card('Riolu').getAttribute('aria-label'),/Riolu, Claude Code, Reading/);
   await card('Riolu').click();await until(page,()=>document.querySelector('canvas').dataset.following==='d');assert.deepEqual(await pressed(),['d']);assert.equal(await page.locator('.cards-auto').getAttribute('aria-pressed'),'false');
   await card('Eevee').click();await until(page,()=>document.querySelector('canvas').dataset.place==='base');assert.ok(await page.locator('#place').isHidden());
   await card('Riolu').click();await card('Riolu').focus();
   await show(page,[agent('a','working',{attention:'approval'}),...team.slice(1)],stormy,names);await until(page,()=>document.querySelector('.card').matches('.alarmed[data-id=a]'));
   assert.ok(await card('Charmander').evaluate(c=>c.classList.contains('alarmed')&&c.textContent.includes('!')),'whoever needs you is first and red');
   assert.equal((await state()).following,'d','the camera stays with the picked agent');assert.equal(await page.evaluate(()=>document.activeElement.dataset.id),'d','focus survives a reordering');
   const edge=(await state()).edges.find(marker=>marker.id==='a');assert.ok(!edge||edge.needsYou);await picture(page,'cards-'+presentation);
   await page.locator('.cards-auto').click();await until(page,()=>document.querySelector('canvas').dataset.following==='a');
   assert.equal(await page.evaluate(()=>window.sent.some(m=>m.type==='openGuild')),false);
   await card('Riolu').click();
   await show(page,[agent('a','idle',{outcome:'finished'}),...team.slice(1)],stormy,names);await until(page,()=>document.querySelector('.card[data-id=a]').textContent.includes('Turn finished'));
   await page.waitForFunction(()=>document.querySelector('.card[data-id=a]').textContent.includes('At base'),undefined,{timeout:12000});await page.locator('.cards-auto').click();
   const crowd=Array.from({length:8},(_,n)=>agent('m'+n,'working'));await show(page,crowd,stormy);await until(page,()=>document.querySelectorAll('.card').length===8);
   assert.ok(await page.locator('.cards').evaluate(c=>c.scrollHeight>c.clientHeight),'more than six scroll');
   await page.locator('.cards').evaluate(c=>{c.scrollTop=20;});await show(page,crowd,stormy);await page.waitForTimeout(150);assert.equal(await page.locator('.cards').evaluate(c=>c.scrollTop),20);
   assert.ok((await page.locator('canvas').boundingBox()).height>=200);assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth));await picture(page,'crowd-'+presentation);
   await page.setViewportSize({width:260,height:240});await page.waitForTimeout(200);
   const box=await page.locator('.cards').boundingBox();assert.ok(box.height<=40,'one short row: '+box.height);assert.ok((await page.locator('canvas').boundingBox()).height>=120);
   assert.ok(await page.locator('.cards').evaluate(c=>c.scrollWidth>c.clientWidth));assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth));await picture(page,'short-'+presentation);
   await page.close();
  }
 },
 async 'cards name the workspace when there are several'(){
  const team=[agent('a','working'),agent('b','editing',{attention:'approval'}),agent('c','idle')],woods=floor('tinywoods',5),agentWorkspaces={a:'app',b:'a-project-with-a-rather-long-folder-name',c:'app'};
  for(const [width,height,presentation] of [[460,440,'desktop'],[360,440,'widget'],[240,440,'widget'],[260,240,'widget']]){
   const page=await open({width,height,presentation}),card=id=>page.locator(`.card[data-id=${id}]`),tall=async()=>(await card('a').boundingBox()).height;
   await show(page,team,woods,mons);await until(page,()=>document.querySelectorAll('.card').length===3);assert.equal(await page.locator('.card-place:visible').count(),0);const before=await tall();assert.equal(before,height<300?36:38);
   await show(page,team,woods,{...mons,agentWorkspaces});await until(page,()=>document.querySelector('.card[data-id=a] .card-place').textContent==='app');
   assert.deepEqual((await card('a').innerText()).split('\n').map(line=>line.trim()).filter(Boolean),['Charmander','Working','app']);assert.match(await card('b').getAttribute('aria-label'),/a-project-with-a-rather-long-folder-name/);assert.equal(await card('b').getAttribute('title'),'a-project-with-a-rather-long-folder-name');
   for(const id of ['a','b'])assert.ok(await card(id).evaluate(c=>{const box=c.getBoundingClientRect();return [...c.querySelectorAll('strong,.card-status,.card-place')].every(line=>{const {top,bottom,right}=line.getBoundingClientRect();return top>=box.top+2&&bottom<=box.bottom-2&&right<=box.right;});}),'a line leaves its card at '+width);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight));assert.ok((await page.locator('canvas').boundingBox()).height>=110);
   await picture(page,'workspaces-'+width+'x'+height);
   await show(page,team,woods,mons);await until(page,()=>!document.querySelector('.card[data-id=a] .card-place').textContent);assert.equal(await tall(),before);await page.close();
  }
 },
 async 'the full guild names the workspace and offers only terminals of the same window'(){
  const page=await open(),terminal=id=>agent(id,'idle',{provider:'terminal'}),team=[agent('a','working'),agent('b','working'),terminal('t1'),terminal('t2')];
  await show(page,team,floor('tinywoods',5),{assignments:{a:'charmander',b:'squirtle',t1:'eevee',t2:'riolu'},agentWorkspaces:{a:'app',b:'site',t1:'app',t2:'site'},homes:{a:['one'],b:['two'],t1:['one'],t2:['two']},terminalNames:{t1:'Terminal 1',t2:'Terminal 1'}});
  const row=name=>page.locator('.team-row').filter({hasText:name});assert.match(await row('Charmander').innerText(),/app/);assert.match(await row('Squirtle').innerText(),/site/);
  await row('Squirtle').click();await page.locator('#details').getByText('site',{exact:false}).first().waitFor();await picture(page,'workspaces-full');
  await page.getByRole('button',{name:'Connections',exact:true}).first().click();
  const offered=label=>page.locator('.candidate select').nth(label).evaluate(select=>[...select.options].map(option=>option.value));assert.deepEqual(await offered(0),['','t1']);assert.deepEqual(await offered(1),['','t2']);await page.close();
 },
 async 'a view says that the guild is reconnecting and that an old window needs a reload'(){
  for(const [presentation,width] of [['full',1000],['widget',240]]){
   const page=await open({presentation,width,height:440}),team=[agent('a','working')],woods=floor('tinywoods',5),notice=page.locator('#notice');
   await show(page,team,woods,mons);assert.ok(await notice.isHidden());
   await show(page,team,woods,{...mons,reconnecting:true});await notice.waitFor();assert.equal(await notice.textContent(),'Reconnecting to the guild…');await picture(page,'reconnecting-'+presentation);
   await show(page,team,woods,mons);await notice.waitFor({state:'hidden'});
   if(presentation==='full'){await show(page,team,woods,{...mons,outdated:true});await page.getByText('Reload this window to join the shared guild.').waitFor();}
   await page.close();
  }
 },
 async 'a view of a host waits for its first picture'(){
  const page=await open({boot:{hosted:true}}),team=[agent('a','working')],woods=floor('tinywoods',5);
  await show(page,team,undefined,mons);await page.waitForTimeout(200);
  const stage={floor:JSON.stringify(woods),at:0,scene:'forest',auto:'a',members:[{id:'a',species:'charmander',p:{x:300,y:300},tile:{x:12,y:12},direction:0,walking:false,overPool:false,trap:false,opacity:1,lift:0,scene:{place:'dungeon',act:'explore',stance:'ordinary',faded:false},leaving:false,arrived:true,action:'Idle',actionTime:0}],foes:[],residents:[],noises:[]};
  await show(page,team,woods,{...mons,stage});await until(page,()=>JSON.parse(document.querySelector('canvas').dataset.dungeon||'[]').map(m=>m.id).join()==='a');
  const place=()=>page.evaluate(()=>JSON.stringify(JSON.parse(document.querySelector('canvas').dataset.dungeon)[0].tile??0)),before=await place();await page.waitForTimeout(700);assert.equal(await place(),before,'only the host moves it');await page.close();
 },
 async 'nobody is drawn twice at the base'(){
  const page=await open(),woods=floor('tinywoods',5),home=[agent('a','idle'),agent('b','idle')],away=[agent('a','working'),agent('b','idle')];
  const atBase=()=>until(page,()=>document.querySelector('canvas').dataset.place==='base'),inside=()=>until(page,()=>document.querySelector('canvas').dataset.place==='dungeon');
  await show(page,home,undefined,mons);await atBase();await page.waitForTimeout(100);
  await show(page,away,woods,mons);await inside();await page.evaluate(()=>{window.seen=[];});
  await show(page,home,woods,mons);await until(page,()=>document.querySelector('canvas').dataset.place==='base',undefined,20000);await page.waitForTimeout(150);
  assert.deepEqual(await page.evaluate(()=>[...new Set(window.seen.filter(s=>s.place==='base').map(s=>s.leaving))]),[0],'coming home');
  await show(page,away,woods,mons);await inside();
  await show(page,home,woods,{...mons,quiet:true});await atBase();await page.waitForTimeout(150);
  assert.equal((await data(page)).leaving,'0','coming home in Quiet');
  await show(page,home,woods,mons);await page.locator('.team-row').filter({hasText:'Squirtle'}).click();await page.waitForTimeout(100);
  await page.evaluate(()=>{window.seen=[];});await show(page,away,woods,mons);await until(page,()=>window.seen.some(s=>s.leaving===1));
  await until(page,()=>window.seen.at(-1).leaving===0);await page.close();
 },
 async 'a quick command does not move the camera'(){
  const page=await open({width:270,height:440,presentation:'widget'}),woods=floor('tinywoods',5);
  await show(page,[agent('a','idle')],undefined,mons);await until(page,()=>document.querySelector('canvas').dataset.place==='base');await page.waitForTimeout(100);
  await page.evaluate(()=>{window.seen=[];});await show(page,[agent('a','running')],woods,mons);
  await until(page,()=>document.querySelector('.card').textContent.includes('Running command'),undefined,150);await page.waitForTimeout(100);
  await show(page,[agent('a','idle',{outcome:'finished'})],woods,mons);await page.waitForTimeout(1500);
  assert.deepEqual(await page.evaluate(()=>[...new Set(window.seen.map(s=>s.place))]),['base']);
  await show(page,[agent('a','running')],woods,mons);await until(page,()=>document.querySelector('canvas').dataset.place==='dungeon',undefined,3000);await page.close();
 },
 async 'cards update while the Friend Area menu has focus'(){
  const page=await open({width:270,height:440,presentation:'widget'}),stormy=floor('stormysea',4);
  await show(page,[agent('a','working'),agent('b','working')],stormy,mons);await until(page,()=>document.querySelectorAll('.card').length===2);await page.locator('#scene').focus();
  await show(page,[agent('a','working',{attention:'approval'}),agent('b','working')],stormy,mons);
  await until(page,()=>document.querySelector('.card[data-id=a]').classList.contains('alarmed'),undefined,3000);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'scene');await page.close();
 },
 async 'the team list and Auto move the camera in the full guild'(){
  const page=await open(),team=[agent('a','working'),agent('b','editing',{lastSeen:Date.now()-5000}),agent('c','idle')];
  await show(page,team,floor('tinywoods',5),mons);await until(page,()=>document.querySelector('canvas').dataset.following==='a');assert.equal(await page.locator('.card').count(),0);
  await page.locator('.team-row').filter({hasText:'Squirtle'}).click();await until(page,()=>document.querySelector('canvas').dataset.following==='b');assert.equal(await page.locator('#auto').getAttribute('aria-pressed'),'false');
  await page.locator('#auto').click();await until(page,()=>document.querySelector('canvas').dataset.following==='a',undefined,6000);assert.equal(await page.locator('#auto').getAttribute('aria-pressed'),'true');await page.close();
 },
 async 'eight agents and three helpers draw in under 4 ms'(){
  const page=await open({width:460,height:440,presentation:'desktop'}),kinds=['working','editing','running','reading'];
  await show(page,Array.from({length:8},(_,n)=>agent('m'+n,kinds[n%4],{tools:n%4?{}:n?{one:'delegating'}:{one:'delegating',two:'delegating'}})),floor('frostyforest',12,'large'));
  await until(page,()=>window.seen.length>240);const {drawMs,members}=await data(page);assert.equal(members.length,11);
  console.log('Eight agents and three helpers: '+drawMs+' ms per frame');assert.ok(Number(drawMs)<4);await picture(page,'eight');await page.close();
 },
 async 'music follows the place and stops for Quiet or another view'(){
  const page=await open({prepare:listen}),woods=floor('tinywoods',5),sound={music:true,effects:false,musicVolume:50,effectsVolume:50,speaking:'full'};
  await show(page,[agent('a','idle')],undefined,{...mons,sound:{...sound,music:false}});await page.waitForTimeout(200);assert.equal(await asked(page),0,'silent by default');
  await page.locator('#sound').click();await page.getByLabel('Music',{exact:true}).check();
  assert.deepEqual(await page.evaluate(()=>window.sent.filter(m=>m.type==='sound').at(-1)),{type:'sound',music:true,effects:false,musicVolume:50,effectsVolume:50});
  await deliver(page);await audible(page);await songIs(page,sounds.places.forest??sounds.base);await picture(page,'sound');
  await show(page,[agent('a','working')],woods,{...mons,sound});await songIs(page,sounds.dungeons.tinywoods);await audible(page);
  await show(page,[agent('a','working')],woods,{...mons,sound,quiet:true});await silent(page);assert.match(await page.locator('#sound-state').innerText(),/Quiet/);
  await show(page,[agent('a','working')],woods,{...mons,sound});await audible(page);
  await show(page,[agent('a','working')],woods,{...mons,sound:{...sound,speaking:'desktop'}});await silent(page);assert.match(await page.locator('#sound-state').innerText(),/desktop widget/);
  await show(page,[agent('a','working')],woods,{...mons,sound:{...sound,musicVolume:0}});await silent(page);
  await show(page,[agent('a','working')],woods,{...mons,sound:{...sound,music:false}});await silent(page);assert.equal(await asked(page),1,'asked once');await page.close();
 },
 async 'moves are heard and so is an agent that starts to need you'(){
  const page=await open({prepare:listen}),woods=floor('tinywoods',5),sound={music:false,effects:true,musicVolume:50,effectsVolume:100,speaking:'full'};
  await page.locator('#quiet').click();await page.locator('#quiet').click();
  await show(page,[agent('a','idle',{attention:'input'})],undefined,{...mons,sound});await deliver(page);await silent(page);
  await show(page,[agent('a','idle')],undefined,{...mons,sound});await show(page,[agent('a','idle',{attention:'approval'})],undefined,{...mons,sound});await audible(page);await silent(page);
  await show(page,[agent('a','editing')],woods,{...mons,sound});await until(page,()=>document.querySelector('canvas').dataset.place==='dungeon'&&window.seen.at(-1).members.some(m=>m.move));await audible(page);await page.close();
 },
 async 'music and sound effects each have a volume'(){
  const page=await open({prepare:listen}),sound={music:true,effects:true,musicVolume:0,effectsVolume:100,speaking:'full'},calm=[agent('a','idle')],calling=[agent('a','idle',{attention:'approval'})];
  await page.locator('#sound').click();await show(page,calm,undefined,{...mons,sound});await deliver(page);await songIs(page,sounds.places.forest??sounds.base);await silent(page);
  await show(page,calling,undefined,{...mons,sound});await audible(page);await silent(page);
  await show(page,calm,undefined,{...mons,sound:{...sound,effectsVolume:0}});await show(page,calling,undefined,{...mons,sound:{...sound,effectsVolume:0}});await page.waitForTimeout(300);await silent(page);
  await page.getByLabel('Music volume').fill('80');await audible(page);
  assert.deepEqual(await page.evaluate(()=>window.sent.filter(m=>m.type==='sound').at(-1)),{type:'sound',music:true,effects:true,musicVolume:80,effectsVolume:0});
  await page.getByLabel('Sound effects volume').fill('30');
  assert.deepEqual(await page.evaluate(()=>window.sent.filter(m=>m.type==='sound').at(-1)),{type:'sound',music:true,effects:true,musicVolume:80,effectsVolume:30});
  await page.close();
 },
 async 'the widget says why it is silent'(){
  const page=await open({width:270,height:440,presentation:'widget',prepare:listen}),sound={music:true,effects:true,musicVolume:50,effectsVolume:50,speaking:'widget'};
  await show(page,[agent('a','idle')],undefined,{...mons,sound});await deliver(page,{error:'This asset pack has no sound.'});
  await page.locator('#widget-sound').click();assert.match(await page.locator('#sound-state').innerText(),/no sound/);await picture(page,'sound-widget');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await show(page,[agent('a','idle')],undefined,{...mons,sound:{...sound,speaking:undefined}});assert.match(await page.locator('#sound-state').innerText(),/Another VS Code window/);await page.close();
 },
 async 'the demo has its own expedition'(){
  const page=await open();await page.getByRole('button',{name:'Try demo'}).click();await until(page,()=>window.seen.at(-1)?.members.length===3);
  await page.getByRole('button',{name:'Credits',exact:true}).first().click();await page.getByText(/original dungeon tilesets/).waitFor();await page.getByText('Wild Pokémon met',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Exit demo'}).click();await until(page,()=>document.querySelector('canvas').dataset.place==='base');await page.close();
 }
};
try{
 const only=process.argv[2],wanted=Object.entries(scenarios).filter(([name])=>!only||name.includes(only)),timed=wanted.filter(([name])=>name.includes(' ms'));
 const attempt=async([name,run])=>{try{await run();console.log('✔ '+name);}catch(error){throw Error(name+': '+error.message);}};
 const waiting=wanted.filter(scenario=>!timed.includes(scenario)),results=[];
 const work=async()=>{for(let next;next=waiting.shift();)results.push(...await Promise.allSettled([attempt(next)]));};
 await Promise.all(Array.from({length:AT_ONCE},work));results.push(...await Promise.allSettled(timed.map(attempt)));
 const failed=results.filter(r=>r.status==='rejected');for(const {reason} of failed)console.error('✖ '+reason.message);
 assert.deepEqual(errors,[]);assert.equal(failed.length,0,failed.length+' scenarios failed');
 console.log('Dungeon scenes, terrain, fallbacks and frame time passed.');
}finally{await browser.close();preview.close();}
