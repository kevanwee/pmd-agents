import {helpersOf} from './core';
import {Expedition,type ExpeditionState,type Journey} from './expedition';
import {assignSpawns,type SpeciesByForm} from './favorites';
import {guildOf} from './guild';
import {isChat,type GuildMemory} from './guildMemory';
import {noReport,Roll,type Report,type Team} from './roll';
import type {Picture,Stage,StageFrame} from './stage';
export interface WindowState {watching:boolean;still:boolean;minimized:number;inUse:boolean;name:string;canComeForward:boolean;notifies:boolean}
export interface GuildState extends Team {windows:Record<string,WindowState>;popout?:string;scene:string;expedition?:ExpeditionState;stage?:StageFrame;assignments:Record<string,string>;removed:string[]}
export interface Moment {journey:Journey;picture?:Picture}
export interface Copy extends Moment {state:GuildState;characters:Record<string,string>}
export type Request={type:'attach'|'detach'|'focus';id:string}|{type:'link';id:string;terminal:string}|{type:'character';id:string;species:string}|{type:'scene';id:string}|{type:'artwork'};
export interface Order {to:string;from:string;request:Request}
interface Options {memory:GuildMemory;favorites:()=>string[];forms:SpeciesByForm;scene:string;now?:()=>number;random?:()=>number}
export const emptyState=(scene:string):GuildState=>({...noReport(),homes:{},windows:{},scene,assignments:{},removed:[]});
export function homeOf({homes,links}:Pick<Team,'homes'|'links'>,id:string,from:string):string|undefined{
 const home=homes[id]??[];return links[id]===undefined&&home.includes(from)?from:home[0];
}
export const notifierOf=({homes,windows}:GuildState,id:string)=>homes[id]?.find(window=>windows[window]?.notifies);
export class Host {
 private readonly roll:Roll;private readonly expedition:Expedition;private readonly windows=new Map<string,WindowState>();
 private stage?:Stage;private dungeons:string[]=[];private waiting?:Picture;private state:GuildState;
 constructor(private readonly options:Options){
  const {scene,now=Date.now,random}=options;
  this.roll=new Roll(now);this.expedition=new Expedition(random,now);this.state=emptyState(scene);
 }
 get watchers(){return [...this.windows].filter(([,{watching,still}])=>watching&&!still).map(([id])=>id);}
 get characters(){return this.options.memory.chosen;}
 get moment():Moment{return {journey:this.expedition.journey,picture:this.stage?.picture??this.waiting};}
 copy():Copy{return {state:this.state,characters:this.characters,...this.moment};}
 continue({state,characters,journey,picture}:Copy){
  this.state=state;this.waiting=picture;this.options.memory.take(characters,state.removed);
  this.expedition.continue(journey);this.roll.carry(state);
 }
 async open(stage:Stage,dungeons:string[]){
  const {waiting}=this;this.waiting=undefined;
  if(waiting)await stage.resume(waiting);
  this.stage=stage;this.dungeons=dungeons;
 }
 window(id:string,state:WindowState){this.windows.set(id,state);}
 adopt(remembered:Record<string,string>){this.options.memory.adopt(remembered);this.options.memory.keep();}
 report(id:string,report:Report){this.roll.report(id,report);}
 leave(id:string){this.roll.leave(id);this.windows.delete(id);}
 ask(from:string,request:Request):Order[]{
  const {memory,forms}=this.options,to=(windows:string[])=>windows.map(to=>({to,from,request}));
  if(request.type==='artwork')return to([...this.windows.keys()]);
  if(request.type==='scene'){this.state.scene=request.id;return [];}
  if(request.type==='character'){if(forms.has(request.species))memory.choose(request.id,request.species);return [];}
  const {agents,homes,links}=this.roll.team(memory.removed),home=homes[request.id]??[];
  if(request.type==='focus')return to([homeOf({homes,links},request.id,from)??[]].flat());
  if(request.type==='link')return to(request.terminal?home.filter(id=>homes[request.terminal]?.includes(id)):home);
  if(request.type==='detach')memory.remove(request.id);
  else memory.restore(request.id,agents.filter(({parent})=>parent===request.id).map(({id})=>id));
  return to(home);
 }
 compose():GuildState{
  const {memory,favorites,forms,random}=this.options,team=this.roll.team(memory.removed),{agents,links,evidence}=team,{scene}=this.state;
  const active=agents.filter(({attached,ended})=>attached&&!ended).map(({id})=>id),present=new Set(agents.filter(({ended})=>!ended).map(({id})=>id));
  if(forms.size&&active.some(id=>!forms.has(memory.chosen[id]))){
   memory.refresh();
   if(assignSpawns(active,memory.chosen,favorites(),forms,id=>isChat(id)||present.has(id),random))memory.keep();
  }
  const expedition=this.expedition.update(guildOf(agents,links).map(agent=>({...agent,helpers:helpersOf(agent,agents)})),this.dungeons);
  const windows=[...this.windows.values()],watching=windows.filter(({watching})=>watching);
  this.stage?.update({agents,links,assignments:memory.chosen,evidence,scene,expedition,still:windows.length>0&&(watching.length?watching:windows).every(({still})=>still)});
  const [popout]=[...this.windows].filter(([,{minimized}])=>minimized).sort(([,one],[,other])=>one.minimized-other.minimized)[0]??[];
  this.state={...team,windows:Object.fromEntries(this.windows),popout,scene,expedition,stage:this.stage?.frame(),assignments:Object.fromEntries(agents.flatMap(({id})=>memory.chosen[id]?[[id,memory.chosen[id]]]:[])),removed:[...memory.removed]};
  return this.state;
 }
 step(delta:number):StageFrame|undefined{return this.watchers.length&&this.stage?.step(delta)?this.stage.frame(true):undefined;}
}
