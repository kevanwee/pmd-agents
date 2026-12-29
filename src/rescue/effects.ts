import type {Effect,Move} from 'dungeon-engine/dungeon';
import {Canvas,type Box} from './canvas';
import {dexKey} from './table';
import type {Monster} from './tiles';
export interface EffectRow {kind:number;file:number;palette:number;sequence:number;attach:number;loop:number}
export interface MoveRow {cast:number;attack:number;hit:number;projectile:number;arc:boolean;body:number}
export interface Sheet {width:number;height:number;data:Uint8Array}
export interface EffectFile {text:string;palette:string;sheet:Sheet}
export interface Learner {pokemon:string;levelUpMoves:{move:string}[];HMTMMoves:string[]}
export interface Learned {species:number;move:number;method:number}
type Drawn={picture:Canvas;meta:Omit<Effect,'file'>};
export const PLACES=['cast','attack','hit','projectile'] as const,BACKGROUND=4;
const EFFECT_COUNT=448,OWN_PALETTE=14,CANVAS=192,KEEPS_PALETTE=0x400,FLIP_X=0x1000,FLIP_Y=0x2000;
const SIZES=[[[1,1],[2,2],[4,4],[8,8]],[[2,1],[4,1],[4,2],[8,4]],[[1,2],[1,4],[2,4],[4,8]]];
const BODIES:Record<number,string>={1:'Attack',2:'Strike',3:'Shoot',8:'Swing',9:'Double',10:'Hop',11:'Charge',12:'Rotate',98:'Rotate',99:'Rotate'};
const LEVEL_UP=1,MACHINE=4,ENOUGH_ATTACKS=8,ATTACK_POWER=3;
const RENAMED:Record<string,string>={feintattack:'faintattack',highjumpkick:'hijumpkick',smellingsalts:'smellingsalt'};
const integers=(line:string)=>(line.match(/-?\d+/g)??[]).map(Number);
const field=(row:string,name:string)=>{const value=row.match(new RegExp('\\.'+name+' = (-?\\w+)'))?.[1];if(value===undefined)throw Error('No '+name+' in a game table');return value;};
export function effectTable(text:string):Record<number,EffectRow>{
 const rows=[...text.matchAll(/^ {4}\[(\d+)\] = \{(\.animType[^}]*)\}/gm)];
 if(rows.length!==EFFECT_COUNT)throw Error(`Expected ${EFFECT_COUNT} effects, found ${rows.length}`);
 return Object.fromEntries(rows.map(([,number,row])=>{
  const value=(name:string)=>Number(field(row,name));
  return [number,{kind:value('animType'),file:value('effectId'),palette:value('unk8'),sequence:value('animId'),attach:value('unk1c'),loop:value('loop')}];
 }));
}
export function moveTable(text:string):Record<string,MoveRow>{
 const rows=[...text.matchAll(/^ {4}\[(MOVE_\w+)\] = \{(\.unk0[^}]*)\}/gm)];
 if(!rows.length)throw Error('No move table found');
 return Object.fromEntries(rows.map(([,name,row])=>{
  const value=(key:string)=>Number(field(row,key));
  return [name,{cast:value('unk0'),attack:value('unk2'),hit:value('unk4'),projectile:value('unk6'),arc:field(row,'useSineWobble')==='TRUE',body:value('unk10')}];
 }));
}
export const moveIds=(text:string):Record<string,number>=>Object.fromEntries([...text.matchAll(/#define (MOVE_\w+) (0x[0-9a-fA-F]+)/g)].map(([,name,value])=>[name,Number(value)]));
const paletteOf=(text:string)=>text.split(/\r?\n/).slice(3).filter(line=>line.trim()).map(integers);
const arrays=(text:string,kind:string)=>new Map([...text.matchAll(new RegExp('const '+kind+' (\\w+)\\[\\] = \\{(.*?)\\n\\};','gs'))].map(([,name,body])=>[name,body.trim().split('\n').map(integers)]));
function parseEffect(text:string){
 const poses=arrays(text,'ax_pose'),animations=arrays(text,'ax_anim');
 const tables=new Map([...text.matchAll(/const ax_\w+ \*const(?: \*const)? (\w+)\[\] = \{(.*?)\n\};/gs)].map(([,name,body])=>[name,body.match(/\b(NULL|g\w+)/g)??[]]));
 const poseTable=[...tables.values()].find(([first])=>poses.has(first)),sequenceTable=[...tables.values()].filter(([first])=>tables.has(first)).at(-1);
 if(!poseTable||!sequenceTable)throw Error('An effect without poses or sequences');
 return {poses:poseTable.map(name=>poses.get(name)!),sequences:sequenceTable.map(name=>animations.get(tables.get(name)![0])!.filter(([duration])=>duration>0))};
}
function drawPose(pose:number[][],sheet:Sheet,palettes:Map<number|undefined,number[][]>,[dx,dy]:number[],canvas:Canvas){
 const tiles=sheet.height/8;
 for(const [,first,second,yShape,xSize,tile] of [...pose].reverse()){
  if(first===255&&second===-1)continue;
  const colors=palettes.get(xSize&KEEPS_PALETTE?tile>>12:undefined)!,[wide,high]=SIZES[yShape>>14][xSize>>14];
  const left=(xSize&0x1ff)-256+dx+CANVAS/2,top=(yShape&0x3ff)-512+dy+CANVAS/2;
  for(let y=0;y<high*8;y++)for(let x=0;x<wide*8;x++){
   const column=xSize&FLIP_X?wide*8-1-x:x,line=xSize&FLIP_Y?high*8-1-y:y,index=(tile&0x3ff)+(line>>3)*wide+(column>>3);
   if(index>=tiles)continue;
   const value=sheet.data[(index*8+line%8)*sheet.width+column%8]&15;
   if(value&&left+x>=0&&left+x<CANVAS&&top+y>=0&&top+y<CANVAS)canvas.set(left+x,top+y,colors[value]);
  }
 }
}
const attachment=(value:number):Effect['attach']=>value===0?'head':value===-1?'ground':'body';
export class Effects{
 private readonly drawn=new Map<number,Promise<Drawn|undefined>>();
 constructor(private readonly table:Record<number,EffectRow>,private readonly load:(file:number)=>Promise<EffectFile>,private readonly shared:(palette:number)=>Promise<string>){}
 render(number:number){
  let drawn=this.drawn.get(number);
  if(!drawn)this.drawn.set(number,drawn=this.draw(number));
  return drawn;
 }
 private async draw(number:number):Promise<Drawn|undefined>{
  const row=this.table[number];
  if(!number||row.kind===BACKGROUND)return;
  const {text,palette,sheet}=await this.load(row.file),{poses,sequences}=parseEffect(text),count=sequences.length%8===0?8:1,chosen=sequences.slice(row.sequence,row.sequence+count);
  const wanted=new Set([row.palette,...chosen.flat().flatMap(([,,pose])=>poses[pose]).filter(piece=>piece[4]&KEEPS_PALETTE&&piece[1]!==255).map(piece=>piece[5]>>12)]);
  const palettes=new Map<number|undefined,number[][]>();
  for(const id of wanted)palettes.set(id,paletteOf(id===OWN_PALETTE?palette:await this.shared(id)));
  palettes.set(undefined,palettes.get(row.palette)!);
  const rows=chosen.map(sequence=>sequence.map(([,,pose,dx,dy])=>{const canvas=new Canvas(CANVAS,CANVAS);drawPose(poses[pose],sheet,palettes,[dx,dy],canvas);return canvas;}));
  const boxes=rows.flat().map(canvas=>canvas.bounds()).filter((box):box is Box=>!!box);
  if(!boxes.length)return;
  const x=Math.min(...boxes.map(box=>box.x)),y=Math.min(...boxes.map(box=>box.y)),w=Math.max(...boxes.map(box=>box.x+box.w))-x,h=Math.max(...boxes.map(box=>box.y+box.h))-y;
  const picture=new Canvas(w*Math.max(...rows.map(frames=>frames.length)),h*rows.length);
  rows.forEach((frames,line)=>frames.forEach((frame,n)=>picture.paste(frame.crop({x,y,w,h}),n*w,line*h)));
  return {picture,meta:{w,h,rows:rows.length,durations:chosen.map(sequence=>sequence.map(([duration])=>duration)),origin:[CANVAS/2-x,CANVAS/2-y],attach:attachment(row.attach),loop:!!row.loop}};
 }
}
const identifier=(move:string)=>move.replace(/^MOVE_/,'');
const titled=(name:string)=>name.replaceAll('_',' ').toLowerCase().replaceAll(/(^|[^a-z])([a-z])/g,(_,before:string,letter:string)=>before+letter.toUpperCase());
export async function movesFrom(table:Record<string,MoveRow>,ids:Record<string,number>,data:{basePower:number;type:string}[],learnable:Set<string>,effects:Effects){
 const moves:Record<string,Move>={};
 for(const [name,row] of Object.entries(table)){
  if(!learnable.has(name))continue;
  const {type,basePower}=data[ids[name]],shown:Partial<Record<typeof PLACES[number],string>>={};
  for(const place of PLACES)if(row[place]&&await effects.render(row[place]))shown[place]=String(row[place]);
  moves[identifier(name)]={name:titled(identifier(name)),type:type.replace(/^TYPE_/,'').toLowerCase(),power:basePower,body:BODIES[row.body]??'Attack',...shown,arc:row.arc};
 }
 return moves;
}
export function learnsetsOf(monsters:Monster[],learners:Learner[]){
 const dexes=new Map(monsters.map(({name,dexInternal})=>[name.replace(/^MonsterName/,''),dexInternal[0]]));
 return Object.fromEntries(learners.filter(({pokemon})=>dexes.has(pokemon)).map(({pokemon,levelUpMoves})=>[dexKey(dexes.get(pokemon)!),[...new Set(levelUpMoves.map(({move})=>identifier(move)))]]));
}
const comparable=(name:string)=>{const plain=name.toLowerCase().replaceAll(/[^a-z0-9]/g,'');return RENAMED[plain]??plain;};
export function toppedUp(recorded:Record<string,string[]>,moves:Record<string,Pick<Move,'power'|'type'>>,names:Map<number,string>,known:Learned[],types:Map<number,Set<string>>){
 const attacks=new Map(Object.keys(moves).filter(name=>moves[name].power>=ATTACK_POWER).map(name=>[comparable(name),name])),found=new Map<number,{levels:string[];machines:string[]}>();
 for(const {species,move,method} of known){
  const name=attacks.get(comparable(names.get(move)!));
  if(!name||(method!==LEVEL_UP&&method!==MACHINE))continue;
  if(!found.has(species))found.set(species,{levels:[],machines:[]});
  found.get(species)![method===LEVEL_UP?'levels':'machines'].push(name);
 }
 const result={...recorded},count=(list:string[])=>list.filter(name=>moves[name].power>=ATTACK_POWER).length;
 for(const [species,{levels,machines}] of found){
  const own=recorded[dexKey(species)]??[];
  if(count(own)>=ENOUGH_ATTACKS)continue;
  const learned=[...new Set([...own,...levels])],foreign=(name:string)=>types.get(species)?.has(moves[name].type)?0:1;
  const extra=[...new Set(machines)].filter(name=>!learned.includes(name)).sort((a,b)=>foreign(a)-foreign(b));
  result[dexKey(species)]=[...learned,...extra.slice(0,Math.max(0,ENOUGH_ATTACKS-count(learned)))];
 }
 return Object.fromEntries(Object.entries(result).sort(([a],[b])=>a<b?-1:1));
}
export function attacksByType(moves:Record<string,Move>){
 const result:Record<string,string[]>={},attacks=Object.entries(moves).filter(([,move])=>move.power>=ATTACK_POWER&&(move.attack||move.hit||move.projectile));
 for(const [name,{type}] of attacks.sort(([,a],[,b])=>a.power-b.power))(result[type]??=[]).push(name);
 return result;
}
