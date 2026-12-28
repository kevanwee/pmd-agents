import {readFile,unlink} from 'node:fs/promises';
import {atomicWrite} from './storage';
export type View='full'|'desktop'|'widget';
export const speakingView=(visible:Record<View,boolean>)=>(['full','desktop','widget'] as const).find(view=>visible[view]);
export class Speaker {
 mine=false;
 constructor(private readonly file:string,private readonly id:string){}
 async claim(){await atomicWrite(this.file,this.id);this.mine=true;}
 async refresh(){
  const holder=await this.holder();
  if(holder)this.mine=holder===this.id;else await this.claim();
 }
 async release(){
  this.mine=false;
  if(await this.holder()===this.id)await unlink(this.file).catch(()=>{});
 }
 private holder(){return readFile(this.file,'utf8').catch(()=>'');}
}
