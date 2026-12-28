import {chromium} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {startPreview} from '../tests/preview-server.mjs';
const [preview,base]=await Promise.all([startPreview({dungeons:true}),startPreview()]);
const browser=await chromium.launch({headless:true});
try{
 await mkdir('docs/screenshots',{recursive:true});
 const page=await browser.newPage({viewport:{width:1440,height:960}});
 await page.addInitScript(()=>{Math.random=()=>.05;});
 await page.goto(preview.url);
 await page.getByRole('button',{name:'Try demo',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('canvas').dataset.actors==='3');
 await page.waitForFunction(()=>JSON.parse(document.querySelector('canvas').dataset.dungeon||'[]').some(m=>m.move));await page.waitForTimeout(600);
 await page.screenshot({path:'docs/screenshots/guild.png'});
 await page.getByRole('button',{name:'Activity',exact:true}).click();
 await page.setViewportSize({width:538,height:1040});
 await page.screenshot({path:'docs/screenshots/activity.png',fullPage:true});
 await page.getByRole('button',{name:'Credits',exact:true}).click();
 await page.screenshot({path:'docs/screenshots/credits.png',fullPage:true});
 await page.setViewportSize({width:1440,height:960});await page.getByRole('button',{name:'Team',exact:true}).click();
 const names=['Bulbasaur','Ivysaur','Venusaur','Charmander','Charmeleon','Charizard','Squirtle','Wartortle','Blastoise','Caterpie','Metapod','Butterfree','Weedle','Kakuna','Beedrill','Pidgey','Pidgeotto','Pidgeot','Rattata','Raticate','Spearow','Fearow','Ekans','Arbok','Pikachu','Raichu','Sandshrew','Sandslash','Nidoran F','Nidorina'];
 const species=names.map((name,i)=>({dex:i+1,name,id:name.toLowerCase().replace(/ /g,'-'),forms:[{path:String(i+1).padStart(4,'0'),label:'Normal',id:name.toLowerCase().replace(/ /g,'-'),ready:true,portrait:true,complete:2,credit:'CHUNSOFT',actions:36},{path:String(i+1).padStart(4,'0')+'/0000/0001',label:'Shiny',id:name.toLowerCase().replace(/ /g,'-')+'-shiny',ready:true,portrait:true,complete:2,credit:'SpriteCollab contributor',actions:0}]}));
 const storage=page.getByRole('button',{name:/Open the Pokémon storage system/});
 await storage.click();
 await page.evaluate(s=>window.postMessage({type:'dex',dex:{version:1,revision:'47e5b9920bc5b2b491c53b18076300dc6813f103',built:'2026-10-10T00:00:00.000Z',species:s}},'*'),species);
 await page.locator('.pc-slot').first().waitFor();await page.getByRole('button',{name:'Close storage',exact:true}).click();
 for(const [from,to] of [['Eevee','Charizard'],['Riolu','Blastoise'],['Ceruledge','Venusaur']]){
  await page.locator('.team-row').filter({hasText:from}).click();await storage.click();
  await page.getByRole('searchbox').fill(to);await page.getByRole('searchbox').press('Enter');await page.locator('.pc-slot[aria-pressed=true]').click();
  await page.getByRole('button',{name:'Choose',exact:true}).click();await page.locator('.team-row').filter({hasText:to}).waitFor();
  if(await page.getByRole('button',{name:'Close storage',exact:true}).isVisible())await page.getByRole('button',{name:'Close storage',exact:true}).click();
 }
 await page.locator('.team-row').filter({hasText:'Charizard'}).click();
 await page.waitForTimeout(1400);await page.screenshot({path:'docs/screenshots/kanto.png'});
 // The storage system with a demo catalog: the real tracker is not fetched for screenshots.
 await page.locator('.team-row').filter({hasText:'Charizard'}).click();
 await page.getByRole('button',{name:/Open the Pokémon storage system/}).click();
 await page.locator('.pc-slot').first().waitFor();await page.getByRole('searchbox').fill('#4');await page.getByRole('searchbox').press('Enter');
 // Game sprites and types come from the local pack when the game import has run; otherwise the PMD stand-ins are captured.
 const game={ready:{},failed:[]};for(const s of species){const p=String(s.dex).padStart(4,'0');for(const [k,f] of [['icon','game/box-icons/'+p+'.png'],['front','game/front/'+p+'.png'],['shiny','game/shiny/'+p+'.png']])if(existsSync('assets/local/'+f))game.ready[k+':'+p]=f;else game.failed.push(k+':'+p);}
 let types={};try{types=JSON.parse(await readFile('assets/local/game/types.json','utf8')).types||{};}catch{}
 await page.evaluate(g=>window.postMessage({type:'gameAssets',...g},'*'),game);await page.evaluate(t=>window.postMessage({type:'gameTypes',types:t},'*'),types);
 await page.locator('.pc-slot[aria-pressed=true]').click();await page.getByRole('button',{name:'Forms (2)',exact:true}).click();await page.getByRole('button',{name:'Shiny · Ready',exact:true}).hover();await page.waitForTimeout(300);
 await page.screenshot({path:'docs/screenshots/storage.png'});
 await page.getByRole('button',{name:/Switch to the guild view/}).click();await page.waitForTimeout(300);await page.screenshot({path:'docs/screenshots/storage-guild.png'});
 const widget=await browser.newPage({viewport:{width:460,height:440}});
 await widget.route(preview.url,async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('<script src="/media/app.js">',"<script>window.PMD_BOOT.presentation='desktop'</script><script src=\"/media/app.js\">")});});
 await widget.goto(preview.url);
 const simulated=(id,activity,extra={})=>({id,provider:'claude',attached:true,activity,attention:'none',outcome:'',ended:false,lastSeen:Date.now(),tools:{},started:0,finished:0,errors:0,erred:false,...extra});
 await widget.evaluate(m=>window.postMessage(m,'*'),{type:'snapshot',scene:'forest',quiet:false,expedition:{dungeon:'tinywoods',floor:2,seed:5,size:'medium'},assignments:{one:'charmander',two:'squirtle',three:'eevee',four:'riolu'},agents:[simulated('one','delegating',{tools:{helper:'delegating'}}),simulated('two','running'),simulated('three','editing',{attention:'approval'}),simulated('four','idle')]});
 await widget.locator('.card').filter({hasText:'Charmander'}).click();await widget.waitForTimeout(6000);await widget.screenshot({path:'docs/screenshots/widget.png'});
 await page.goto(base.url);await page.getByRole('button',{name:'Try demo',exact:true}).click();
 await page.getByRole('combobox',{name:'Friend area'}).selectOption('meadow');await page.getByRole('combobox',{name:'Friend area'}).blur();
 await page.getByRole('button',{name:'Walkable area',exact:true}).click();await page.waitForTimeout(1500);await page.screenshot({path:'docs/screenshots/meadow-routes.png'});
 console.log('Captured eight labelled demo screenshots without real session data.');
}finally{await browser.close();preview.close();base.close();}
