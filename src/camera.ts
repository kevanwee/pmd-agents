import type {Agent} from 'dungeon-engine/agents/state';
import {atWork,recent} from './expedition';
import type {Point} from 'dungeon-engine/dungeon';
export interface Candidate {id:string;needsYou:boolean;busy:boolean;lastSeen:number}
export const candidateOf=(agent:Agent,now:number):Candidate=>({id:agent.id,needsYou:(agent.attention==='approval'||agent.attention==='input')&&recent(agent,now),busy:atWork(agent,now),lastSeen:agent.lastSeen});
interface Size {width:number;height:number}
const HOLD=4000,GLIDE=120,CLOSE_ENOUGH=.5;
export class Director {
 private choice?:string;private followed?:string;private since=0;private answering=false;
 get picked(){return this.choice;}
 pick(id:string){this.choice=id;}
 auto(){this.choice=undefined;}
 choose(team:Candidate[],now:number):string|undefined{
  if(this.choice&&team.some(agent=>agent.id===this.choice))return this.follow(this.choice,now,false);
  this.choice=undefined;
  const waiting=team.filter(agent=>agent.needsYou).sort((a,b)=>a.lastSeen-b.lastSeen)[0];
  if(waiting)return this.follow(waiting.id,now,true);
  const current=team.find(agent=>agent.id===this.followed);
  if(this.answering){this.answering=false;this.since=now;}
  if(current&&now-this.since<HOLD)return current.id;
  const latest=[...team].sort((a,b)=>Number(b.busy)-Number(a.busy)||b.lastSeen-a.lastSeen)[0];
  return this.follow(latest?.id,now,false);
 }
 private follow(id:string|undefined,now:number,answering:boolean){
  if(id!==this.followed){this.followed=id;this.since=now;}
  this.answering=answering;return id;
 }
}
const LEVELS={base:[1,1.35,1.75],dungeon:[1,1.5,2]};
export type Place=keyof typeof LEVELS;
export type Levels=Record<Place,number>;
const OPENING:Levels={base:0,dungeon:1};
export class Zoom {
 private readonly level:Levels;
 constructor(saved:Partial<Levels>={}){
  const level=(place:Place)=>LEVELS[place][saved[place]!]===undefined?OPENING[place]:saved[place]!;
  this.level={base:level('base'),dungeon:level('dungeon')};
 }
 get levels():Levels{return {...this.level};}
 scale(place:Place){return LEVELS[place][this.level[place]];}
 can(place:Place,step:1|-1){return LEVELS[place][this.level[place]+step]!==undefined;}
 by(place:Place,step:1|-1){if(this.can(place,step))this.level[place]+=step;}
}
const clamp=(center:number,world:number,visible:number)=>world<=visible?(world-visible)/2:Math.max(0,Math.min(world-visible,center-visible/2));
export function origin(center:Point,world:Size,screen:Size,scale:number):Point{
 return {x:clamp(center.x,world.width,screen.width/scale),y:clamp(center.y,world.height,screen.height/scale)};
}
export function glide(from:Point,to:Point,delta:number):Point{
 const share=1-Math.exp(-delta/GLIDE),next={x:from.x+(to.x-from.x)*share,y:from.y+(to.y-from.y)*share};
 return Math.hypot(to.x-next.x,to.y-next.y)<CLOSE_ENOUGH?{...to}:next;
}
export function edgeMarker(p:Point,view:Point,screen:Size,scale:number,margin:number):Point|undefined{
 const x=(p.x-view.x)*scale,y=(p.y-view.y)*scale;
 if(x>=0&&y>=0&&x<=screen.width&&y<=screen.height)return;
 return {x:Math.max(margin,Math.min(screen.width-margin,x)),y:Math.max(margin,Math.min(screen.height-margin,y))};
}
