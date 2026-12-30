import {readFile,unlink,utimes} from 'node:fs/promises';
import {RENEW_MS,renewed} from './abandoned';
import {atomicWrite} from './storage';
const VERSION=1,LARGEST=16*1024;
export class TeamFile {
 private last?:Promise<void>;private renewing?:ReturnType<typeof setInterval>;private team:Record<string,string>={};
 constructor(private readonly path:string,private readonly pid=process.pid){}
 write(pokemon:Record<string,string>){
  this.team=pokemon;this.renewing??=setInterval(()=>{const now=new Date();void this.write(this.team);void this.next(async()=>{if(await this.owner()===this.pid)await utimes(this.path,now,now);});},RENEW_MS).unref();
  return this.next(async()=>{
   const text=this.fitting(Object.entries(pokemon)),current=await readFile(this.path,'utf8').catch(()=>'');
   if(text===current)return;
   const owner=ownerOf(current);
   if(owner===undefined||owner===this.pid||!await renewed(this.path))await atomicWrite(this.path,text);
  });
 }
 remove(){clearInterval(this.renewing);this.renewing=undefined;return this.next(async()=>{if(await this.owner()===this.pid)await unlink(this.path);});}
 private async owner(){return ownerOf(await readFile(this.path,'utf8').catch(()=>''));}
 private next(work:()=>Promise<void>){return this.last=(this.last??Promise.resolve()).then(work).catch(()=>{});}
 private fitting(team:[string,string][]):string{
  const text=JSON.stringify({version:VERSION,pid:this.pid,pokemon:Object.fromEntries(team)});
  return Buffer.byteLength(text)<=LARGEST?text:this.fitting(team.slice(0,Math.floor(team.length*.9)));
 }
}
function ownerOf(text:string):number|undefined{
 try{const pid=JSON.parse(text)?.pid;return Number.isInteger(pid)&&pid>0?pid:undefined;}catch{return;}
}
