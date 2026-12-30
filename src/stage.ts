import {Director,candidateOf} from './camera';
import {Clearing,type Resident} from './clearing';
import {helpersOf,type Agent} from './core';
import {Crew,type Foe,type Member,type Noise,type Performed,type Seen,type Teammate} from './crew';
import type {Dungeon} from './dungeons';
import type {ExpeditionState} from './expedition';
import {generateFloor,type Floor} from './floor';
import {characterOf,guildOf,isUncertain,type Connections} from './guild';
import {Placement} from './placement';
import type {Pack,Point,Species} from './world';
export const INTERVAL=50,TITLE_TIME=900,TITLE_FADE=300,TITLE_LENGTH=TITLE_TIME+TITLE_FADE;
const LONGEST_STEP=500;
export type Performance=Pick<Crew,'members'|'foes'|'step'|'heard'|'sync'|'settle'|'populate'>;
export interface Delve {key:string;dungeon:Dungeon;state:ExpeditionState;floor:Floor;crew:Performance}
export interface Company {agents:Agent[];links:Record<string,string>;assignments:Record<string,string>;evidence:Connections;scene:string;expedition?:ExpeditionState;still:boolean}
export interface PlayFrame {move:string;effects:Performed['effects']}
export type MemberFrame=Omit<Member,'species'|'foe'|'play'>&{species:string;foe?:number;play?:PlayFrame};
export type FoeFrame=Omit<Foe,'species'|'play'>&{species?:string;play?:PlayFrame};
export type ResidentFrame=Pick<Resident,'slot'|'p'|'direction'|'walking'|'mode'|'path'|'restingSince'|'wakesAt'>&{id:string};
export interface StageFrame {floor:string;at:number;scene:string;auto?:string;members:MemberFrame[];foes:FoeFrame[];residents:ResidentFrame[];noises:Noise[]}
export interface Picture {frame:StageFrame;seen:[string,Seen][]}
export function teamOf({agents,links,assignments,evidence}:Pick<Company,'agents'|'links'|'assignments'|'evidence'>,pack:Pack,now=Date.now()):Teammate[]{
 return guildOf(agents,links).map(agent=>({agent,species:characterOf(agent.id,pack,assignments),uncertain:isUncertain(agent,evidence,now),helpers:helpersOf(agent,agents)}));
}
export function venture(delve:Delve|undefined,{dungeons,state,team,still,first}:{dungeons:Dungeon[];state?:ExpeditionState;team:Teammate[];still:boolean;first:boolean},begin:(floor:Floor,dungeon:Dungeon)=>Performance):Delve|undefined{
 const key=JSON.stringify(state),dungeon=dungeons.find(({id})=>id===state?.dungeon),settled=first||!!delve?.crew.members.size;
 const entering=!!state&&!!dungeon&&delve?.key!==key;
 if(entering){const floor=generateFloor(state.seed,state.size);delve={key,dungeon,state,floor,crew:begin(floor,dungeon)};}
 delve?.crew.sync(team);
 if(entering&&settled||still)delve?.crew.settle(still);
 return state||delve?.crew.members.size?delve:undefined;
}
const tenth=(value:number)=>Math.round(value*10)/10,hundredth=(value:number)=>Math.round(value*100)/100,point=({x,y}:Point)=>({x:tenth(x),y:tenth(y)});
const playFrame=({move,effects}:Performed):PlayFrame=>({move:move.name,effects:effects.map(({id,at,elapsed,progress})=>({id,at,elapsed:Math.round(elapsed),progress:hundredth(progress)}))});
const foeFrame=({id,species,tile,p,direction,opacity,hits,state,elapsed,action,actionTime,play}:Foe):FoeFrame=>({id,species:species?.id,tile,p:point(p),direction,opacity:hundredth(opacity),hits,state,elapsed:Math.round(elapsed),action,actionTime:Math.round(actionTime),play:play&&playFrame(play)});
const memberFrame=({id,species,partnerOf,p,tile,direction,walking,overPool,trap,opacity,lift,scene,leaving,arrived,action,actionTime,play,foe}:Member):MemberFrame=>({
 id,species:species.id,partnerOf,p:point(p),tile,direction,walking,overPool,trap,opacity:hundredth(opacity),lift:tenth(lift),scene,leaving,arrived,action,actionTime:Math.round(actionTime),foe:foe?.id,
 play:play&&playFrame(play)
});
export class Stage {
 private delve?:Delve;private team:Teammate[]=[];private scene='';private first=true;private title=0;private at=0;private moved=true;private still=false;private auto?:string;
 private readonly seen=new Map<string,Seen>();private readonly director=new Director();private readonly clearing:Clearing;
 constructor(private readonly pack:Pack,private readonly castFor:(dungeon:string,seed:number)=>Promise<Species[]>,private readonly changed:()=>void,private readonly now:()=>number=Date.now){
  this.clearing=new Clearing(new Placement(),!!pack.dungeons);
 }
 learn(species:Species){if(!this.pack.sprites.some(({id})=>id===species.id))this.pack.sprites.push(species);}
 update(company:Company):boolean{
  const {pack}=this,before=this.delve,{still,expedition:state}=company;
  this.team=teamOf(company,pack,this.now());this.scene=(pack.maps.find(({id})=>id===company.scene)??pack.maps[0]).id;this.moved=true;this.still=still;
  const occupied=!!before?.crew.members.size;
  this.delve=venture(before,{dungeons:pack.dungeons?.dungeons??[],state,team:this.team,still,first:this.first},(floor,dungeon)=>this.begin(floor,dungeon,state!.seed));
  if(this.team.length)this.first=false;
  const entered=!!this.delve&&this.delve.key!==before?.key;
  if(entered)this.title=occupied&&!still?TITLE_LENGTH:0;
  this.gather(0,still);return entered;
 }
 step(delta:number):boolean{
  if(this.still)return false;
  const moving=!!this.delve?.crew.members.size||this.clearing.moving,send=moving||this.moved;
  this.moved=moving;if(!moving)return send;
  for(let left=Math.min(LONGEST_STEP,delta);left>0;left-=INTERVAL){
   const part=Math.min(INTERVAL,left);this.at+=part;
   if(this.title>0)this.title-=part;else this.delve?.crew.step(part);
   this.gather(part,false);
  }
  return send;
 }
 frame(noisy=false):StageFrame{
  const crew=this.delve?.crew;
  return {floor:this.delve?.key??'',at:this.at,scene:this.scene,auto:this.auto,members:[...crew?.members.values()??[]].map(memberFrame),foes:(crew?.foes??[]).map(foeFrame),
   residents:[...this.clearing.residents].map(([id,{slot,p,direction,walking,mode,path,restingSince,wakesAt}])=>({id,slot,p:point(p),direction,walking,mode,path:path.map(point),restingSince,wakesAt})),noises:noisy?crew?.heard()??[]:[]};
 }
 get picture():Picture{return {frame:this.frame(),seen:[...this.seen]};}
 async resume({frame,seen}:Picture){
  const state=frame.floor?JSON.parse(frame.floor) as ExpeditionState:undefined,{pack}=this,dungeon=pack.dungeons?.dungeons.find(({id})=>id===state?.dungeon);
  const wild=state&&dungeon?await this.castFor(dungeon.id,state.seed):[],known=new Map([...pack.wild??[],...wild,...pack.sprites].map(species=>[species.id,species]));
  this.delve=undefined;this.at=frame.at;this.first=!frame.members.length&&!frame.residents.length;this.clearing.resume(frame.scene,frame.residents);
  if(!state||!dungeon)return;
  for(const [id,one] of seen)this.seen.set(id,one);
  const floor=generateFloor(state.seed,state.size),crew=new Crew(floor,dungeon.pools,pack,wild,this.seen);
  crew.resume(frame.members.flatMap(({species,play:_,foe:__,...member})=>{const own=known.get(species);return own?[{...member,species:own}]:[];}),frame.foes.map(({species,play:_,...foe})=>({...foe,species:known.get(species??'')})));
  this.delve={key:frame.floor,dungeon,state,floor,crew};
 }
 private gather(delta:number,still:boolean){
  const members=this.delve?.crew.members,now=this.now();
  this.clearing.sync(this.team.filter(({agent})=>!members?.has(agent.id)),members?.keys()??[],this.scene,still,now);this.clearing.step(delta,still,now);
  this.auto=this.director.choose(this.team.map(({agent})=>candidateOf(agent,now)),now);
 }
 private begin(floor:Floor,{id,pools}:Dungeon,seed:number):Crew{
  const crew=new Crew(floor,pools,this.pack,[],this.seen);
  void this.castFor(id,seed).then(wild=>{if(this.delve?.crew!==crew)return;crew.populate(wild);crew.sync(this.team);this.changed();},()=>{});
  return crew;
 }
}
