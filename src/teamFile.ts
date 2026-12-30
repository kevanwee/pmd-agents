import {readFile,unlink} from 'node:fs/promises';
import {processGone} from './abandoned';
import {atomicWrite} from './storage';
const VERSION=1,LARGEST=16*1024;
export class TeamFile {
 private last?:Promise<void>;
 constructor(private readonly path:string,private readonly pid=process.pid){}
 write(pokemon:Record<string,string>){
  return this.next(async()=>{
   const text=this.fitting(Object.entries(pokemon)),current=await readFile(this.path,'utf8').catch(()=>'');
   if(text===current)return;
   const owner=ownerOf(current);
   if(owner===undefined||owner===this.pid||processGone(owner))await atomicWrite(this.path,text);
  });
 }
 remove(){return this.next(async()=>{if(ownerOf(await readFile(this.path,'utf8').catch(()=>''))===this.pid)await unlink(this.path);});}
 private next(work:()=>Promise<void>){return this.last=(this.last??Promise.resolve()).then(work).catch(()=>{});}
 private fitting(team:[string,string][]):string{
  const text=JSON.stringify({version:VERSION,pid:this.pid,pokemon:Object.fromEntries(team)});
  return Buffer.byteLength(text)<=LARGEST?text:this.fitting(team.slice(0,Math.floor(team.length*.9)));
 }
}
function ownerOf(text:string):number|undefined{
 try{const pid=JSON.parse(text)?.pid;return Number.isInteger(pid)&&pid>0?pid:undefined;}catch{return;}
}
