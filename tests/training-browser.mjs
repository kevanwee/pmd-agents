import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {startPreview} from './preview-server.mjs';
await mkdir('artifacts',{recursive:true});
const preview=await startPreview(),browser=await chromium.launch({headless:true}),errors=[];
const open=async withMoves=>{
 const page=await browser.newPage({viewport:{width:1000,height:800}});page.on('pageerror',e=>errors.push(e.message));
 if(!withMoves)await page.route(preview.url,async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('<script src="/media/app.js">','<script>delete window.PMD_BOOT.pack.moves</script><script src="/media/app.js">')});});
 await page.goto(preview.url);
 assert.equal(await page.evaluate(()=>typeof window.PMD_BOOT.pack.moves),withMoves?'object':'undefined');
 await page.evaluate(()=>{window.frames=[];const watch=()=>{const [frame]=JSON.parse(document.querySelector('canvas').dataset.training||'[]');if(frame)window.frames.push(frame);requestAnimationFrame(watch);};watch();});
 return page;
};
const show=(page,id,sprite,activity,attention='none',quietFor=0,quiet=false)=>page.evaluate(m=>{if(m.fresh)window.frames=[];window.postMessage(m.snapshot,'*');},{fresh:attention==='none',snapshot:{type:'snapshot',scene:'forest',quiet,agents:[{id,provider:'codex',attached:true,activity,attention,outcome:'',ended:false,lastSeen:Date.now()-quietFor,tools:{}}],assignments:{[id]:sprite}}});
const until=(page,check,argument,timeout=14000)=>page.waitForFunction(check,argument,{timeout});
const picture=(page,name)=>page.locator('canvas').screenshot({path:'artifacts/training-'+name+'.png'});
try{
 const page=await open(true);
 await show(page,'water','squirtle','editing');
 await until(page,()=>window.frames.some(f=>['Bubble','Water Gun','Hydro Pump'].includes(f.move)&&f.effects.some(e=>e.startsWith('target:'))));
 await picture(page,'squirtle-water');
 await show(page,'fire','charmander','running');
 await until(page,()=>window.frames.at(-1)?.effects?.some(e=>e.startsWith('flight:')));
 await picture(page,'charmander-flight');
 const opening=await page.evaluate(()=>window.frames);
 assert.ok(opening.every(f=>!f.move||['Dragonbreath','Slash','Flamethrower'].includes(f.move)),'running uses the strongest moves');
 assert.ok(opening.findIndex(f=>f.action==='Charge')>=0&&opening.findIndex(f=>f.action==='Charge')<opening.findIndex(f=>f.action==='Shoot'),'the strongest move charges first');
 await show(page,'fire','charmander','editing');
 await until(page,()=>window.frames.at(-1)?.effects?.some(e=>e.startsWith('target:')));
 await picture(page,'charmander-hit');
 await until(page,()=>window.frames.some(f=>f.move&&f.move!==window.frames[0].move));
 const switched=await page.evaluate(()=>window.frames),{move:current}=switched[0];
 assert.equal(current,opening.at(-1).move,'an activity change lets the current move finish');
 assert.ok(switched.slice(0,switched.findIndex(f=>f.move!==current)).some(f=>f.effects.some(e=>e.startsWith('target:'))),'the move lands before the next begins');
 await until(page,()=>window.frames.at(-1)?.effects?.length>0);
 await show(page,'fire','charmander','editing','approval');
 await page.waitForTimeout(300);
 const stopped=(await page.evaluate(()=>window.frames.slice(-5)));
 assert.ok(stopped.every(f=>f.action==='Idle'&&!f.move&&!f.effects.length&&!f.hit&&f.projectile===undefined),'an approval clears the move');
 const all=await page.evaluate(()=>window.frames),resting=all.findIndex((f,n)=>n&&all[n-1].effects.length&&f.action==='Idle'&&!f.move);
 assert.ok(resting>0&&all.slice(resting).every(f=>f.action==='Idle'&&!f.effects.length),'every effect stops on the same frame');
 await show(page,'resting','charmander','idle','none',45500);
 await until(page,()=>['Sit','Eat','LookUp','DeepBreath','Pose'].includes(window.frames.at(-1)?.action),undefined,3000);
 await picture(page,'charmander-rest');
 await show(page,'sleeping','charmander','idle','none',120000);
 await until(page,()=>['EventSleep','Sleep'].includes(window.frames.at(-1)?.action),undefined,3000);
 await show(page,'sleeping','charmander','idle','approval',120000);
 await until(page,()=>window.frames.at(-1)?.action==='Idle',undefined,3000);
 await page.getByRole('button',{name:'Credits',exact:true}).first().click();
 await page.getByText(/original move effects and move data/).waitFor();
 await show(page,'bare','eevee','editing');
 await until(page,()=>window.frames.some(f=>f.move&&f.move!=='Bite'&&f.effects.includes('target:particles')));
 await show(page,'quiet','charmander','idle','none',59000,true);
 await until(page,()=>window.frames.at(-1)?.id==='quiet'&&window.frames.at(-1).action==='Idle',undefined,3000);
 await page.waitForTimeout(1200);
 await show(page,'quiet','charmander','idle','none',60200,true);
 await until(page,()=>['EventSleep','Sleep'].includes(window.frames.at(-1)?.action),undefined,3000);
 await page.close();

 const damaged=await open(true),{strip,charge}=await damaged.evaluate(()=>{const {moves,sprites}=window.PMD_BOOT.pack;return {strip:moves.effects[moves.moves.FLAMETHROWER.hit].file,charge:sprites.find(s=>s.id==='charmander').animations.Charge.file};});
 for(const file of [strip,charge])await damaged.route('**/'+file,route=>route.abort());
 await show(damaged,'damaged','charmander','running');
 await until(damaged,()=>window.frames.some(f=>f.effects.some(e=>e.startsWith('target:'))));
 assert.ok((await damaged.evaluate(()=>window.frames)).every(f=>f.action!=='Charge'),'a Pokémon whose pose cannot load is drawn idle');
 assert.ok(await damaged.locator('#empty').isHidden(),'a missing effect or pose does not cover the guild');
 await damaged.close();

 const plain=await open(false);
 for(const [id,expected] of [['riolu','QuickStrike'],['ceruledge','MultiStrike'],['riolu','SpAttack']]){
  await show(plain,id,id,'editing');
  await until(plain,expected=>window.frames.some(f=>f.action===expected),expected);
  await picture(plain,id+'-'+expected);
 }
 await show(plain,'riolu','riolu','editing','approval');
 await until(plain,()=>JSON.parse(document.querySelector('canvas').dataset.training||'[]').every(a=>a.action==='Idle'&&!a.hit&&a.projectile===undefined));
 assert.deepEqual(errors,[]);
 console.log('Moves play with their effects, finish across activity changes and stop for approvals; packs without moves train as before.');
}finally{await browser.close();preview.close();}
