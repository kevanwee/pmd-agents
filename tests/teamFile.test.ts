import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {TeamFile} from '../src/teamFile';
async function start(t:TestContext){
 const directory=await mkdtemp(join(tmpdir(),'pmd-team-'));t.after(()=>rm(directory,{recursive:true}));
 const path=join(directory,'pmd-agents','team.json');return {path,read:async()=>JSON.parse(await readFile(path,'utf8')),names:()=>readdir(join(directory,'pmd-agents'))};
}
test('the file holds the version, the process and who is which Pokémon',async t=>{
 const {path,read,names}=await start(t),file=new TeamFile(path);await file.write({'claude:a':'umbreon'});
 assert.deepEqual(await read(),{version:1,pid:process.pid,pokemon:{'claude:a':'umbreon'}});
 const {mtimeMs}=await stat(path);await new Promise(resolve=>setTimeout(resolve,30));await file.write({'claude:a':'umbreon'});assert.equal((await stat(path)).mtimeMs,mtimeMs,'an unchanged team is not written again');
 await file.write({});assert.deepEqual((await read()).pokemon,{});await file.remove();assert.deepEqual(await names(),[]);
});
test('a file of a running program is left alone, one of a program that is gone is replaced',async t=>{
 const {path,read}=await start(t),file=new TeamFile(path),gone=spawnSync(process.execPath,['-e','']).pid,other=(pid:number)=>writeFile(path,JSON.stringify({version:1,pid,pokemon:{}}));
 await file.write({});await other(process.ppid);await file.write({'claude:a':'umbreon'});assert.equal((await read()).pid,process.ppid);
 await file.remove();assert.equal((await read()).pid,process.ppid,'only its own file is deleted');
 await other(gone);await file.write({'claude:a':'umbreon'});assert.equal((await read()).pid,process.pid);
 await writeFile(path,'damaged');await file.write({'claude:a':'riolu'});assert.deepEqual((await read()).pokemon,{'claude:a':'riolu'});
});
test('the file never grows over 16 KB',async t=>{
 const {path,read}=await start(t),many=Object.fromEntries(Array.from({length:300},(_,n)=>['claude:'+String(n).padStart(150,'0'),'x'.repeat(48)]));
 await new TeamFile(path).write(many);assert.ok((await stat(path)).size<=16384);assert.ok(Object.keys((await read()).pokemon).length>50);
});
