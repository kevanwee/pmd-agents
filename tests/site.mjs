import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdir,readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
const TYPES={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.mp4':'video/mp4','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.ttf':'font/ttf'};
const missing=[],outside=[],errors=[];
const server=createServer(async(request,response)=>{
 const path=request.url==='/'?'/index.html':request.url;
 try{const body=await readFile(join('docs',path));response.writeHead(200,{'content-type':TYPES[extname(path)]??'text/plain'});response.end(body);}
 catch{missing.push(path);response.writeHead(404);response.end();}
}).listen(0,'127.0.0.1');
await once(server,'listening');await mkdir('artifacts',{recursive:true});
const url='http://127.0.0.1:'+server.address().port+'/',browser=await chromium.launch({headless:true});
const visit=async options=>{
 const page=await browser.newPage(options);page.on('pageerror',error=>errors.push(error.message));page.on('request',request=>{if(!request.url().startsWith(url))outside.push(request.url());});
 await page.goto(url);await page.locator('footer .resident').first().waitFor({state:'attached'});return page;
};
const places=page=>page.evaluate(()=>[...document.querySelectorAll('.resident')].map(resident=>resident.style.transform+resident.firstChild.style.backgroundPosition).join());
try{
 const page=await visit({viewport:{width:1440,height:900},permissions:['clipboard-read','clipboard-write']});
 assert.ok(await page.evaluate(()=>document.fonts.check('24px Rescue')),'the site uses the game font');
 const before=await places(page);await page.waitForTimeout(1500);assert.notEqual(await places(page),before,'the Pokémon move');
 for(const ledge of ['#base .ledge','#ground .ledge','footer .ledge']){
  const resident=page.locator(ledge+' .resident').first(),name=(await resident.getAttribute('aria-label')).replace('Say hello to ','');
  const {x,y}=await resident.boundingBox();await page.mouse.move(x+26,y+40);await page.mouse.click(x+26,y+40);
  assert.match(await page.locator('#said').textContent(),/ is happy to see you\./,ledge+' residents can be clicked');
  await resident.focus();await page.keyboard.press('Enter');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'a greeting fits the page');
  assert.equal(await page.locator('#said').textContent(),name+' is happy to see you.','and reached with the keyboard');assert.ok(await resident.locator('.bubble').isVisible());
 }
 await page.screenshot({path:'artifacts/site-wide.png'});
 await page.locator('#quiet').click();const quiet=await places(page);await page.waitForTimeout(500);assert.equal(await places(page),quiet,'Quiet stops them');
 for(const command of await page.locator('.command').all()){
  await command.locator('button').click();const copied=(await page.evaluate(()=>navigator.clipboard.readText())).replaceAll('\r','');
  assert.equal(copied,await command.locator('pre').textContent(),'each command box copies its own text');
 }
 const guide=(await page.locator('#prompt').textContent()).match(/kevanwee\/pmd-agents\/main\/(\S+\.md)/);
 assert.ok((await readFile(guide[1],'utf8')).includes('--install-extension'),'the prompt points an agent at the install guide');
 await page.route('**/window-blue.png',route=>route.abort());await page.reload();
 assert.equal(await page.locator('#base .box').evaluate(box=>getComputedStyle(box).backgroundColor),'rgb(39, 79, 111)','text stays readable without the frame picture');
 const calm=await visit({viewport:{width:1440,height:900},reducedMotion:'reduce'}),resting=await places(calm);await calm.waitForTimeout(500);assert.equal(await places(calm),resting,'reduced motion stops them');
 const phone=await visit({viewport:{width:390,height:844}});await phone.screenshot({path:'artifacts/site-phone.png'});
 for(const view of [page,phone])assert.equal(await view.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no sideways scrolling');
 const residents=JSON.parse(await readFile('docs/site/pmd/residents.json','utf8')),credits=await readFile('docs/site/pmd/CREDITS.md','utf8');
 for(const {name,artists} of residents)assert.ok(artists.length&&credits.includes('['+name+']')&&artists.every(artist=>credits.includes(artist)),name+' has its artists credited');
 assert.deepEqual({missing,outside,errors},{missing:[],outside:[],errors:[]});
 console.log('PASS: site residents, greetings, Quiet, reduced motion, layouts, credits and no outside requests.');
}finally{await browser.close();server.close();}
