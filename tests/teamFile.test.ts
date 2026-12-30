import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,stat,utimes,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {TeamFile} from '../src/teamFile';
async function start(t:TestContext){
 const directory=await mkdtemp(join(tmpdir(),'pmd-team-'));t.after(()=>rm(directory,{recursive:true}));
 const path=join(directory,'pmd-agents','team.json');return {path,read:async()=>JSON.parse(await readFile(path,'utf8')),names:()=>readdir(join(directory,'pmd-agents'))};
}
async function until(holds:()=>Promise<boolean>,why:string){const end=Date.now()+5000;while(!await holds().catch(()=>false)){assert.ok(Date.now()<end,why);await new Promise(done=>setTimeout(done,10));}}
test('the file holds the version, the process and who is which Pokémon',async t=>{
 const {path,read,names}=await start(t),file=new TeamFile(path);await file.write({'claude:a':'umbreon'});
 assert.deepEqual(await read(),{version:1,pid:process.pid,pokemon:{'claude:a':'umbreon'}});
 const {mtimeMs}=await stat(path);await new Promise(resolve=>setTimeout(resolve,30));await file.write({'claude:a':'umbreon'});assert.equal((await stat(path)).mtimeMs,mtimeMs,'an unchanged team is not written again');
 await file.write({});assert.deepEqual((await read()).pokemon,{});await file.remove();assert.deepEqual(await names(),[]);
});
test('a file that another program still renews is left alone, one that nobody renews is taken over',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const {path,read}=await start(t),file=new TeamFile(path),minuteAgo=new Date(Date.now()-60000),team={'claude:a':'umbreon'};
 await file.write({});await writeFile(path,JSON.stringify({version:1,pid:1,pokemon:{}}));await file.write(team);assert.equal((await read()).pid,1);
 await file.remove();assert.equal((await read()).pid,1,'only its own file is deleted');
 await file.write(team);await utimes(path,minuteAgo,minuteAgo);t.mock.timers.tick(10000);await until(async()=>(await read()).pid===process.pid,'it was not taken over');assert.deepEqual(await read(),{version:1,pid:process.pid,pokemon:team});
 await writeFile(path,'damaged');await file.write({'claude:a':'riolu'});assert.deepEqual((await read()).pokemon,{'claude:a':'riolu'});
});
test('the file is renewed while the guild runs and not after it was removed',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const {path,names}=await start(t),file=new TeamFile(path),minuteAgo=new Date(Date.now()-60000);
 await file.write({'claude:a':'umbreon'});await utimes(path,minuteAgo,minuteAgo);t.mock.timers.tick(10000);await until(async()=>Date.now()-(await stat(path)).mtimeMs<30000,'it was not renewed');
 await file.remove();t.mock.timers.tick(10000);await new Promise(done=>setTimeout(done,50));assert.deepEqual(await names(),[]);
});
test('the file never grows over 16 KB',async t=>{
 const {path,read}=await start(t),many=Object.fromEntries(Array.from({length:300},(_,n)=>['claude:'+String(n).padStart(150,'0'),'x'.repeat(48)]));
 await new TeamFile(path).write(many);assert.ok((await stat(path)).size<=16384);assert.ok(Object.keys((await read()).pokemon).length>50);
});
