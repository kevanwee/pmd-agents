import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,stat,utimes,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {startReceiver} from '../src/receiver';
import type {Event} from '../src/core';
test('receiver authenticates, rejects browser origins and keeps two windows separate',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-test-'));
 const seen:[Event,boolean][][]=[[],[]];
 const a=await startReceiver(dir,(e,d)=>seen[0].push([e,d]));
 const b=await startReceiver(dir,(e,d)=>seen[1].push([e,d]));
 try{
  const url='http://127.0.0.1:'+a.registration.port+'/event';
  const body={event:{v:1,id:'one',session:'codex:one',provider:'codex',kind:'session',at:Date.now()},window:a.registration.id};
  assert.equal((await fetch(url,{method:'POST',body:JSON.stringify(body)})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+a.registration.token,Origin:'https://hostile.example'},body:JSON.stringify(body)})).status,403);
  assert.equal((await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+a.registration.token},body:JSON.stringify({...body,event:{...body.event,secret:'no'}})})).status,400);
  async function emit(instance?:string){
   await new Promise<void>((resolvePromise,reject)=>{
    const child=spawn(process.execPath,[resolve('dist/hook.cjs'),'--provider','claude'],{env:{...process.env,PMD_AGENTS_REGISTRY:dir,PMD_AGENTS_INSTANCE:instance||''},stdio:['pipe','pipe','pipe']});
    let out='';child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>out+=x);
    child.on('error',reject);child.on('exit',code=>{assert.equal(code,0);assert.equal(out,'');resolvePromise();});
    child.stdin.end(JSON.stringify({session_id:'same-folder-session',hook_event_name:'SessionStart',prompt:'secret-prompt',cwd:'same-folder'}));
   });
  }
  await emit(a.registration.id);assert.equal(seen[0].length,1);assert.equal(seen[1].length,0);assert.equal(seen[0][0][1],true);
  await emit();assert.equal(seen[0].length,2);assert.equal(seen[1].length,1);assert.equal(seen[1][0][1],false);
  assert.ok(!JSON.stringify(seen).includes('secret'));
 }finally{await a.dispose();await b.dispose();await rm(dir,{recursive:true,force:true});}
});
test('a new window clears registrations that no window renews, so hooks still reach it',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-dead-')),name=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')+'.json';
 const live=name(900),freshTemp=name(901)+'.tmp',oldTemp=name(902)+'.tmp',damaged=name(903),unrelated='notes.txt',old=Array.from({length:45},(_,n)=>name(n));
 const registration=JSON.stringify({id:'old',port:1,token:'0'.repeat(64),pid:process.pid,created:0});
 for(const file of [...old,live])await writeFile(join(dir,file),registration);
 for(const file of [freshTemp,oldTemp,damaged,unrelated])await writeFile(join(dir,file),'');
 const minuteAgo=new Date(Date.now()-60000);for(const file of [...old,oldTemp,damaged,unrelated])await utimes(join(dir,file),minuteAgo,minuteAgo);
 const seen:Event[]=[],receiver=await startReceiver(dir,e=>seen.push(e));
 try{
  assert.deepEqual((await readdir(dir)).sort(),[live,freshTemp,unrelated,receiver.registration.id+'.json'].sort());
  await hook(dir);assert.equal(seen.length,1);
 }finally{await receiver.dispose();await rm(dir,{recursive:true,force:true});}
});
test('a window renews its registration, also after something deleted it, and stops once it closes',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const dir=await mkdtemp(join(tmpdir(),'pmd-renewed-')),receiver=await startReceiver(dir,()=>{}),file=join(dir,receiver.registration.id+'.json');
 try{
  const first=await readFile(file,'utf8'),minuteAgo=new Date(Date.now()-60000);await utimes(file,minuteAgo,minuteAgo);
  t.mock.timers.tick(10000);await until(async()=>Date.now()-(await stat(file)).mtimeMs<30000,'it was not renewed');
  await rm(file);t.mock.timers.tick(10000);await until(async()=>await readFile(file,'utf8')===first,'it did not come back');
 }finally{await receiver.dispose();}
 t.mock.timers.tick(10000);await new Promise(done=>setTimeout(done,50));assert.deepEqual(await readdir(dir),[]);await rm(dir,{recursive:true});
});
test('a hook sends nothing to a registration that no window renews, because another program may use its port by now',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-port-')),seen:Event[]=[],receiver=await startReceiver(dir,e=>seen.push(e)),file=join(dir,receiver.registration.id+'.json');
 try{
  const minuteAgo=new Date(Date.now()-60000);await utimes(file,minuteAgo,minuteAgo);await hook(dir);assert.equal(seen.length,0);
  await utimes(file,new Date(),new Date());await hook(dir);assert.equal(seen.length,1);
 }finally{await receiver.dispose();await rm(dir,{recursive:true,force:true});}
});
async function until(holds:()=>Promise<boolean>,why:string){const end=Date.now()+5000;while(!await holds().catch(()=>false)){assert.ok(Date.now()<end,why);await new Promise(done=>setTimeout(done,10));}}
async function hook(dir:string){
 const child=spawn(process.execPath,[resolve('dist/hook.cjs'),'--provider','claude'],{env:{...process.env,PMD_AGENTS_REGISTRY:dir,PMD_AGENTS_INSTANCE:''},stdio:['pipe','ignore','ignore']});
 child.stdin.end(JSON.stringify({session_id:'reached',hook_event_name:'SessionStart'}));await new Promise(done=>child.on('exit',done));
}
