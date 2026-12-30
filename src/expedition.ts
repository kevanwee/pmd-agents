import type {Agent} from './core';
import {sizeFor,type FloorSize} from './floor';
export interface ExpeditionState {dungeon:string;floor:number;seed:number;size:FloorSize}
export interface Journey {current?:ExpeditionState;previous?:string;over:number;finished:[string,number][];actions:number}
export const RETURN_TIME=20000,SILENT_TIME=30*60000,ACTIONS_PER_FLOOR=30,FLOORS=5;
type Worker=Pick<Agent,'activity'|'lastSeen'>;
type Explorer=Worker&Pick<Agent,'id'|'finished'>&{helpers?:number};
const sizeOf=(team:Explorer[])=>sizeFor(team.reduce((sum,{helpers=0})=>sum+1+helpers,0));
export const recent=(agent:Pick<Agent,'lastSeen'>,now:number)=>now-agent.lastSeen<SILENT_TIME;
export const atWork=(agent:Worker,now:number)=>agent.activity!=='idle'&&recent(agent,now);
export class Expedition {
 private current?:ExpeditionState;private previous?:string;private over=0;private finished=new Map<string,number>();private actions=0;
 constructor(private readonly random:()=>number=Math.random,private readonly now:()=>number=Date.now){}
 get journey():Journey{const {current,previous,over,finished,actions}=this;return {current,previous,over,finished:[...finished],actions};}
 continue({current,previous,over,finished,actions}:Journey){Object.assign(this,{current,previous,over,finished:new Map(finished),actions});}
 update(team:Explorer[],dungeons:string[]):ExpeditionState|undefined{
  const now=this.now(),working=team.filter(agent=>atWork(agent,now));
  for(const {id,finished} of team)this.actions+=Math.max(0,finished-(this.finished.get(id)??finished));
  this.finished=new Map(team.map(({id,finished})=>[id,finished]));
  if(now>=this.over||this.current&&!dungeons.includes(this.current.dungeon))this.current=undefined;
  this.over=working.length?Math.max(...working.map(agent=>agent.lastSeen))+SILENT_TIME:Math.min(this.over,now+RETURN_TIME);
  if(working.length&&!this.current&&dungeons.length)this.current=this.start(team,dungeons);
  if(working.length&&this.current&&this.actions>=ACTIONS_PER_FLOOR)this.current=this.current.floor<FLOORS?this.reach(this.current.dungeon,this.current.floor+1,team):this.start(team,dungeons);
  return this.current;
 }
 private start(team:Explorer[],dungeons:string[]):ExpeditionState{
  const others=dungeons.filter(dungeon=>dungeon!==this.previous),choices=others.length?others:dungeons;
  this.previous=choices[Math.floor(this.random()*choices.length)];
  return this.reach(this.previous,1,team);
 }
 private reach(dungeon:string,floor:number,team:Explorer[]):ExpeditionState{
  this.actions=0;return {dungeon,floor,seed:Math.floor(this.random()*2**32),size:sizeOf(team)};
 }
}
