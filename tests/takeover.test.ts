import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {fork,type ChildProcess} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {guildAddress} from '../src/link';
import {TILE} from '../src/floor';
const secret='ab'.repeat(32);
interface Seen {connection:string;floor:unknown;assignments:Record<string,string>;frame:import('../src/stage').StageFrame;agents:string[]}
class Window {
 private readonly child:ChildProcess;readonly exited:Promise<unknown>;
 constructor(readonly name:string,address:string,file:string){this.child=fork('tests/window.ts',[address,secret,name,file],{execArgv:['--import','tsx']});this.exited=new Promise(resolve=>this.child.once('exit',resolve));}
 look(){return new Promise<Seen>(resolve=>{this.child.once('message',message=>resolve(message as Seen));this.child.send('look');});}
 kill(){this.child.kill('SIGKILL');return this.exited;}
 close(){this.child.send('close');return this.exited;}
}
async function until(windows:Window[],holds:(seen:Seen[])=>boolean,why:string,limit=15000){
 const end=Date.now()+limit;let seen:Seen[];
 do{seen=await Promise.all(windows.map(window=>window.look()));if(holds(seen))return seen;await delay(25);}while(Date.now()<end);
 return assert.fail(why+': '+JSON.stringify(seen.map(({connection,agents,frame})=>({connection,agents,members:frame?.members.map(({id,tile})=>[id,tile])}))));
}
async function open(t:TestContext){
 const directory=await mkdtemp(join(tmpdir(),'pmd-takeover-')),file=join(directory,'team.json'),address=guildAddress(secret,'1.2.0',randomUUID())!;
 const windows=['one','two','three'].map(name=>new Window(name,address,file));t.after(async()=>{await Promise.all(windows.map(window=>window.kill()));await rm(directory,{recursive:true});});
 const seen=await until(windows,seen=>seen.every(({agents,frame})=>agents.length===6&&frame?.members.length===9)&&seen.filter(({connection})=>connection==='host').length===1,'the windows did not meet',30000);
 const host=windows[seen.findIndex(({connection})=>connection==='host')];return {windows,host,others:windows.filter(window=>window!==host),file};
}
const near=(before:Seen,after:Seen)=>{for(const kind of ['members','foes'] as const)for(const one of before.frame[kind]){const other=(after.frame[kind] as typeof one[]).find(({id})=>id===one.id);if(kind==='members')assert.ok(other,one.id+' is lost');if(other)assert.ok(Math.hypot(one.p.x-other.p.x,one.p.y-other.p.y)<=TILE*2,kind+' '+one.id+' jumped');}};
test('when the host is killed another window continues the same dungeon with everyone',async t=>{
 const {host,others,file}=await open(t);await delay(2500);
 const [before]=await Promise.all(others.map(window=>window.look()));await host.kill();
 const after=await until(others,seen=>seen.filter(({connection})=>connection==='host').length===1&&seen.every(({connection,frame})=>connection!=='reconnecting'&&frame.at>before.frame.at),'nobody took over',2000);
 for(const seen of after){assert.deepEqual(seen.floor,before.floor);assert.deepEqual(seen.assignments,before.assignments);assert.deepEqual(seen.agents,before.agents);near(before,seen);}
 const pids=async()=>JSON.parse(await readFile(file,'utf8')).pid;await delay(300);assert.ok(await pids());
});
test('when two windows close at once the last still has every Pokémon and the floor, and it cleans up',async t=>{
 const {host,others,file}=await open(t),before=await others[1].look();assert.ok(existsSync(file));
 await Promise.all([host.close(),others[0].close()]);
 const [after]=await until([others[1]],([{connection,frame}])=>connection==='host'&&frame.at>before.frame.at,'nobody took over',3000);
 assert.deepEqual(after.floor,before.floor);assert.deepEqual(after.assignments,before.assignments);
 await others[1].close();assert.ok(!existsSync(file),'the temporary file is left behind');
});
