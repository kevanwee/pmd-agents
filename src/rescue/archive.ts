import type {Loop} from './tiles';
const REPEATS=[[0,0,0,0],[0,1,1,1],[0,-1,0,0],[0,0,-1,0],[0,0,0,-1],[0,-1,-1,-1],[0,1,0,0],[0,0,1,0],[0,0,0,1]],WRAPPED='SIRO',PACKED='AT4P';
const startsWith=(bytes:ArrayLike<number>,text:string)=>[...text].every((letter,n)=>bytes[n]===letter.charCodeAt(0));
const wordOf=(value:number)=>[value&255,value>>8&255,value>>16&255,value>>>24];
const textBytes=(text:string)=>[...text.replaceAll(/\\([0-7]{1,3})/g,(_,octal:string)=>String.fromCharCode(parseInt(octal,8)))].map(letter=>letter.charCodeAt(0)&255);
export class Archive{
 readonly data=new Map<string,number[]>();readonly pointers=new Map<string,string[]>();
 private readonly order:string[]=[];
 constructor(text:string,private readonly table:string){
  let bytes:number[]|undefined,targets:string[]=[];
  for(const line of text.split('\n')){
   const label=line.match(/^([A-Za-z_]\w*):/)?.[1];
   if(label){bytes=[];targets=[];this.data.set(label,bytes);this.pointers.set(label,targets);this.order.push(label);continue;}
   if(!bytes)continue;
   const order=line.split('@')[0].trim();
   if(order.startsWith('.byte'))for(const part of order.slice(5).split(','))if(part.trim())bytes.push(Number(part)&255);
   if(order.startsWith('.string'))bytes.push(...textBytes(order.match(/"(.*)"/)![1]));
   if(order.startsWith('.4byte'))for(const part of order.slice(6).split(',')){
    const target=part.trim();targets.push(target);bytes.push(...wordOf(/^(0x[0-9a-fA-F]+|\d+)$/.test(target)?Number(target):0));
   }
  }
 }
 bytesOf(label:string){const bytes=this.data.get(label);if(!bytes)throw Error('No game data '+label);return Uint8Array.from(bytes);}
 pointersOf(label:string){const found=this.pointers.get(label);if(!found)throw Error('No game data '+label);return found;}
 labelOf(name:string){
  const table=this.pointersOf(this.table);
  for(let n=0;n+1<table.length;n+=2){
   const key=this.data.get(table[n]),label=table[n+1];
   if(key&&String.fromCharCode(...key).split('\0')[0]===name)return startsWith(this.bytesOf(label),WRAPPED)?this.pointersOf(label)[0]:label;
  }
  throw Error('No game file '+name);
 }
 blob(name:string){
  let position=this.order.indexOf(this.labelOf(name));
  const parts=[...this.data.get(this.order[position])!],short=()=>parts.length<8||startsWith(parts,PACKED)&&parts.length<parts[5]+parts[6]*256;
  while(position+1<this.order.length&&short())for(const byte of this.data.get(this.order[++position])!)parts.push(byte);
  return Uint8Array.from(parts);
 }
 loops(name:string,count:number):Loop[]{
  return this.pointersOf(this.labelOf(name)).slice(0,count).map(label=>{
   const bytes=this.bytesOf(label),colors=bytes[0]|bytes[1]<<8;
   return {count:colors,ticks:bytes[2]|bytes[3]<<8,colors:Array.from({length:colors},(_,n)=>[...bytes.subarray(4+n*4,7+n*4)])};
  });
 }
}
export function at4p(bytes:Uint8Array){
 const end=bytes[5]|bytes[6]<<8,repeats=[...bytes.subarray(7,16)],out:number[]=[];
 for(let at=18;at<end;){
  const control=bytes[at++];
  for(let bit=7;bit>=0&&at<end;bit--){
   if(control>>bit&1){out.push(bytes[at++]);continue;}
   const command=bytes[at]>>4,low=bytes[at]&15,repeat=repeats.indexOf(command);
   if(repeat>=0){const [a,b,c,d]=REPEATS[repeat].map(step=>low+step&15);out.push(a<<4|b,c<<4|d);at++;}
   else{const source=(low<<8)+bytes[at+1]-0x1000+out.length;at+=2;for(let n=0;n<command+3;n++)out.push(out[source+n]);}
  }
 }
 return Uint8Array.from(out);
}
