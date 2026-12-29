import {LAST_DEX} from '../gamedata';
import type {Crossing} from 'dungeon-engine/dungeon';
import {Archive} from './archive';
import {Canvas} from './canvas';
import {dexKey,rowsOf} from './table';
export interface Loop {count:number;ticks:number;colors:number[][]}
export interface Monster {name:string;dexInternal:number[];movementType?:string}
export interface Found {pokemon:{species:string;probability:number}[]}
export const CELL=24,COLUMNS=32,CHUNKS=250,LIVE_COLORS=32;
const FIRST_LIVE=160,LOOKUP=768*3,LONGEST_LOOP=32,SECOND_TYPE=.9,LAST_RECORDED=386,LEVITATE='26',PARTS=9,FLIP_X=0x400,FLIP_Y=0x800;
const MOVEMENT:Record<string,Crossing>={MOVEMENT_TYPE_WATER:'swim',MOVEMENT_TYPE_LAVA:'lava',MOVEMENT_TYPE_CHASM:'float',MOVEMENT_TYPE_WALL:'float'};
export function colorLoops(loops:Loop[]){
 const moving=loops.filter(({count})=>count);
 if(!moving.length)return {step:1,frames:1};
 const step=Math.min(...moving.map(({ticks})=>ticks));
 return {step,frames:Math.min(LONGEST_LOOP,Math.round(Math.max(...moving.map(({count,ticks})=>count*ticks))/step))};
}
export function atlasOf(tiles:Uint8Array,cel:ArrayLike<number>,cex:Uint8Array,palette:Uint8Array,loops:Loop[]){
 const {step,frames}=colorLoops(loops);
 const colorAt=(index:number,frame:number):number[]=>{
  const loop=loops[index-FIRST_LIVE];
  if(loop?.count)return loop.colors[Math.floor(frame*step/loop.ticks)%loop.count];
  return index*4+3<=palette.length?[...palette.subarray(index*4,index*4+3)]:[0,0,0];
 };
 const entries=(chunk:number)=>Array.from({length:PARTS},(_,part)=>cel[chunk*PARTS+part]);
 const pictureOf=(chunk:number,frame:number)=>{
  const picture=new Canvas(CELL,CELL);
  entries(chunk).forEach((entry,part)=>{for(let y=0;y<8;y++)for(let x=0;x<8;x++){
   const column=entry&FLIP_X?7-x:x,line=entry&FLIP_Y?7-y:y,at=(entry&0x3ff)*32+line*4+(column>>1);
   picture.set(part%3*8+x,Math.floor(part/3)*8+y,colorAt((entry>>12)*16+((tiles[at]??0)>>4*(column&1)&15),frame));
  }});
  return picture;
 };
 const lookup=[...cex.subarray(0,LOOKUP)],used=[...new Set(lookup)].sort((a,b)=>a-b);
 const moves=(chunk:number)=>entries(chunk).some(entry=>{const color=(entry>>12)*16;return color>=FIRST_LIVE&&color<FIRST_LIVE+LIVE_COLORS;});
 const live=used.filter(moves),still=used.filter(chunk=>!moves(chunk));
 const cells=[...still.map(chunk=>pictureOf(chunk,0)),...live.flatMap(chunk=>Array.from({length:frames},(_,frame)=>pictureOf(chunk,frame)))];
 const picture=Canvas.filled(COLUMNS*CELL,Math.ceil(cells.length/COLUMNS)*CELL,[0,0,0]);
 cells.forEach((cell,n)=>picture.paste(cell,n%COLUMNS*CELL,Math.floor(n/COLUMNS)*CELL));
 const number=new Map([...still,...live].map((chunk,n)=>[chunk,n]));
 return {picture,meta:{columns:COLUMNS,still:still.length,live:live.length,frames,frameMs:Math.round(step*1000/60),lookup:lookup.map(chunk=>number.get(chunk)!)}};
}
export function trapPicture(text:string,number:number){
 const source=new Archive(text,'trappat'),tiles=source.bytesOf('trappat'),colors=source.bytesOf('gUnknown_84F4520'),picture=new Canvas(CELL,CELL);
 for(let part=0;part<PARTS;part++)for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const value=tiles[4+(number*PARTS+part)*32+y*4+(x>>1)]>>4*(x&1)&15;
  if(value)picture.set(part%3*8+x,Math.floor(part/3)*8+y,colors.subarray(value*4,value*4+3));
 }
 return picture;
}
export function movementTypes(monsters:Monster[]){
 const types:Record<string,Crossing>={};
 for(const {dexInternal:[dex],movementType=''} of monsters)if(dex>=1&&dex<=LAST_RECORDED)types[dexKey(dex)]??=MOVEMENT[movementType]??'walk';
 return types;
}
const plain=(name:string)=>name.toUpperCase().replaceAll(/[^A-Z0-9]/g,'');
export function residentsOf(config:{id:string;types:Record<string,number|undefined>}[],found:Record<string,Found[]>,speciesCsv:string,typesCsv:string,namesCsv:string){
 const species=rowsOf(speciesCsv).filter(({id})=>Number(id)<=LAST_DEX),dexOf=new Map(species.map(({identifier,id})=>[plain(identifier),Number(id)]));
 const ordinary=new Set(species.filter(row=>row.is_legendary==='0'&&row.is_mythical==='0').map(({id})=>Number(id)));
 const named=new Map(rowsOf(namesCsv).map(({id,identifier})=>[id,identifier])),types=new Map<number,string[]>();
 for(const row of rowsOf(typesCsv).sort((a,b)=>Number(a.slot)-Number(b.slot))){const dex=Number(row.pokemon_id);types.set(dex,[...types.get(dex)??[],named.get(row.type_id)!]);}
 const living=new Map(config.map(({id})=>[id,new Set(found[id].flatMap(({pokemon})=>pokemon).filter(({probability})=>probability>0).map(({species:name})=>{
  const dex=dexOf.get(plain(name.replace(/^MONSTER_/,'')));if(!dex)throw Error('Unknown species '+name);return dex;
 }).filter(dex=>ordinary.has(dex)))]));
 const recorded=new Set([...living.values()].flatMap(numbers=>[...numbers]));
 for(const dex of ordinary){
  if(recorded.has(dex))continue;
  const fits=config.map(dungeon=>types.get(dex)!.reduce((sum,type,place)=>sum+(dungeon.types[type]??0)*(place?SECOND_TYPE:1),0)),best=Math.max(...fits);
  config.forEach(({id},n)=>{if(fits[n]===best)living.get(id)!.add(dex);});
 }
 return Object.fromEntries([...living].map(([home,numbers])=>[home,[...numbers].sort((a,b)=>a-b)]));
}
export const levitating=(csv:string)=>[...new Set(rowsOf(csv).filter(row=>row.ability_id===LEVITATE&&Number(row.pokemon_id)<=LAST_DEX).map(row=>Number(row.pokemon_id)))].sort((a,b)=>a-b);
