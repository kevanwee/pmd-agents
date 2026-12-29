import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import type {Receipt} from '../importer';
import {encodePng,type Png} from '../png';
import {atomicWrite} from '../storage';
export type Download=(url:string,limit:number,signal:AbortSignal)=>Promise<Uint8Array>;
export const REVISION='013475aa04f5be3191e5527c186d9bfceae7cae0',GAME=`https://raw.githubusercontent.com/pret/pmd-red/${REVISION}/`;
const LARGEST=40_000_000;
export const receiptOf=(file:string,source:string,bytes:Uint8Array,changes:string):Receipt=>({file,source,sha256:createHash('sha256').update(bytes).digest('hex'),distribution:'local-reference-only',changes});
export class Workshop{
 readonly receipts:Receipt[]=[];
 private done=0;private total=0;
 constructor(readonly root:string,private readonly fetch:Download,readonly signal:AbortSignal,private readonly tell:(done:number,total:number)=>void){}
 expect(steps:number){this.total+=steps;this.tell(this.done,this.total);}
 finish(){this.done++;this.tell(this.done,this.total);}
 async download(url:string){
  this.signal.throwIfAborted();
  return this.fetch(url,LARGEST,this.signal);
 }
 async write(file:string,bytes:Uint8Array|string){await atomicWrite(resolve(this.root,file),bytes);}
 async source(url:string,file:string,changes:string){
  const path='sources/'+file,kept=await readFile(resolve(this.root,path)).catch(()=>undefined);
  const bytes=kept??await this.download(url);
  if(!kept)await this.write(path,bytes);
  this.signal.throwIfAborted();
  this.receipts.push(receiptOf(path,url,bytes,changes));
  return bytes;
 }
 async text(url:string,file:string,changes:string){return new TextDecoder().decode(await this.source(url,file,changes));}
 async keep(file:string,bytes:Uint8Array,source:string,changes:string){
  await this.write(file,bytes);
  this.receipts.push(receiptOf(file,source,bytes,changes));
 }
 async picture(file:string,picture:Png,source:string,changes:string){await this.keep(file,await encodePng(picture),source,changes);}
 async json(file:string,value:unknown,source:string,changes:string){await this.keep(file,Buffer.from(JSON.stringify(value)+'\n'),source,changes);}
}
