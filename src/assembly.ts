import type {Song,Voice,Wave} from './m4a';
type Constants=Record<string,number>;
interface Reference {at:number;label:string;offset:number}
interface Assembled {bytes:number[];labels:Map<string,number>;aliases:Map<string,string>;references:Reference[]}
const KEYS=128,WORD=4,VOICE_BYTES=12,SPLIT=0x40,GROUPED=0xc0,LOOPS=0x4000;
const SILENT='STOP_SOUND_EFFECT';
const lines=(text:string)=>text.split(/\r?\n/).map(line=>line.replace(/@.*/,'').trim());
function valueOf(expression:string,constants:Constants):number{
 const number=(term:string)=>{
  const value=Object.hasOwn(constants,term)?constants[term]:Number(term);
  if(!term||!Number.isInteger(value))throw Error('Unknown value '+term);
  return value;
 };
 const product=(text:string)=>text.split(/(?=[*/])/).reduce((total,part)=>{
  const term=number(part.replace(/^[*/]/,''));
  return part[0]==='*'?total*term:part[0]==='/'?Math.trunc(total/term):term;
 },0);
 return expression.replaceAll(/\s/g,'').split(/(?=[+-])/).reduce((sum,part)=>part[0]==='-'?sum-product(part.slice(1)):sum+product(part.replace(/^\+/,'')),0);
}
function assemble(text:string,known:Constants):Assembled{
 const constants={...known},bytes:number[]=[],labels=new Map<string,number>(),aliases=new Map<string,string>(),references:Reference[]=[];
 const put=(value:number,size:number)=>{for(let n=0;n<size;n++)bytes.push(value>>8*n&255);};
 const listed=(rest:string)=>rest.split(',');
 for(const line of lines(text)){
  const label=line.match(/^(\w+):$/),order=line.match(/^\.(\w+)\s*(.*)$/);
  if(label)labels.set(label[1],bytes.length);
  if(!order)continue;
  const [,name,rest]=order;
  if(name==='equ'){
   const [constant,value]=listed(rest).map(part=>part.trim());
   if(/^(bank|drums)_\d+$/.test(value))aliases.set(constant,value);else constants[constant]=valueOf(value,constants);
  }
  if(name==='byte')for(const value of listed(rest))put(valueOf(value,constants),1);
  if(name==='hword')for(const value of listed(rest))put(valueOf(value,constants),2);
  if(name==='align')while(bytes.length%2**Number(rest)&&labels.size)bytes.push(0);
  if(name==='word'){
   const pointer=rest.match(/^([A-Za-z]\w*)(?:\s*\+\s*(\w+))?$/);
   if(pointer&&!Object.hasOwn(constants,pointer[1])){references.push({at:bytes.length,label:pointer[1],offset:Number(pointer[2]??0)});put(0,WORD);}
   else put(valueOf(rest,constants),WORD);
  }
 }
 return {bytes,labels,aliases,references};
}
const word=(bytes:number[],at:number)=>(bytes[at]|bytes[at+1]<<8|bytes[at+2]<<16|bytes[at+3]<<24)>>>0;
export function constantsOf(...texts:string[]):Constants{
 const constants:Constants={};
 for(const line of texts.flatMap(lines)){
  const [,name,value]=line.match(/^\.equ\s+(\w+)\s*,\s*(.+)$/)??[];
  if(name)constants[name]=valueOf(value,constants);
 }
 return constants;
}
export function songOf(text:string,name:string,constants:Constants):Song{
 const {bytes,labels,aliases,references}=assemble(text,constants),header=labels.get(name);
 if(header===undefined)throw Error('No header for '+name);
 const target=({label,offset}:Reference)=>{const start=labels.get(label);if(start===undefined)throw Error('Unknown label '+label);return start+offset;};
 const group=references.find(({at})=>at===header+WORD);
 if(!group)throw Error('No voices for '+name);
 const end=references.filter(({at})=>at<header).reduce((last,reference)=>Math.max(last,reference.at+WORD),0);
 for(const reference of references)if(reference.at<header)for(let n=0;n<WORD;n++)bytes[reference.at+n]=target(reference)>>8*n&255;
 const tracks=references.filter(({at})=>at>=header+2*WORD).map(target);
 if(tracks.length!==bytes[header])throw Error('Unexpected number of tracks in '+name);
 let length=header;while(length>end&&!bytes[length-1])length--;
 return {bank:aliases.get(group.label)??group.label,priority:bytes[header+2],reverb:bytes[header+3],tracks,code:Uint8Array.from(bytes.slice(0,length))};
}
export function voicesOf(text:string,constants:Constants):Voice[]{
 const {bytes,references}=assemble(text,constants),named=new Map(references.map(({at,label})=>[at,label]));
 return Array.from({length:Math.floor(bytes.length/VOICE_BYTES)},(_,n)=>{
  const at=n*VOICE_BYTES,[type,key,length,pan]=bytes.slice(at,at+WORD),sound=named.get(at+WORD)??word(bytes,at+WORD);
  if(!(type&GROUPED))return {type,key,length,pan,sound,envelope:bytes.slice(at+2*WORD,at+VOICE_BYTES)};
  return {type,key,length,pan,sound,...(type&SPLIT?{keys:named.get(at+2*WORD)}:{})};
 });
}
export function waveOf(text:string):Wave{
 const {bytes}=assemble(text,{}),pitch=word(bytes,WORD),loop=word(bytes,2*WORD),size=word(bytes,3*WORD),samples=Uint8Array.from(bytes.slice(4*WORD,4*WORD+size));
 if(samples.length<size)throw Error('A sample is shorter than it says');
 return {pitch,...(word(bytes,0)>>>16&LOOPS?{loop}:{}),samples};
}
export function tablesOf(text:string,constants:Constants):Record<string,Uint8Array>{
 const {bytes,labels}=assemble(text,constants);
 return Object.fromEntries([...labels].filter(([label])=>label.startsWith('map_')).map(([label,at])=>[label,Uint8Array.from(bytes.slice(at,at+KEYS))]));
}
export const bytesOf=(text:string)=>Uint8Array.from(assemble(text,{}).bytes);
export function effectSounds(text:string):Record<string,number>{
 return Object.fromEntries([...text.matchAll(/^ {4}\[(\d+)\] = \{\.animType[^}]*\.unk10 = (\d+)/gm)].map(([,effect,sound])=>[effect,Number(sound)]));
}
export function moveSounds(text:string):Record<string,number>{
 return Object.fromEntries([...text.matchAll(/^ {4}\[MOVE_(\w+)\] = \{\.unk0[^}]*\.soundEffectId = (\w+)/gm)].flatMap(([,move,sound])=>sound===SILENT?[]:[[move,Number(sound)]]));
}
export function musicNumbers(text:string):Record<string,number>{
 const list=text.replaceAll(/\/\/.*/g,'').match(/enum MusicID\s*\{([^}]*)\}/)?.[1];
 if(!list)throw Error('No music list found');
 let next=0;
 return Object.fromEntries(list.split(',').map(entry=>entry.trim()).filter(Boolean).map(entry=>{
  const [name,value]=entry.split('=').map(part=>part.trim()),number=value===undefined?next:Number(value);
  next=number+1;return [name,number];
 }));
}
