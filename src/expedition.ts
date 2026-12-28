import type {Agent} from './core';
import {sizeFor,type FloorSize} from './floor';
export interface ExpeditionState {dungeon:string;floor:number;seed:number;size:FloorSize}
export const RETURN_TIME=20000,SILENT_TIME=30*60000;
type Worker=Pick<Agent,'activity'|'lastSeen'>;
export const recent=(agent:Pick<Agent,'lastSeen'>,now:number)=>now-agent.lastSeen<SILENT_TIME;
export const atWork=(agent:Worker,now:number)=>agent.activity!=='idle'&&recent(agent,now);
export class Expedition {
 private current?:ExpeditionState;private previous?:string;private over=0;
 constructor(private readonly random:()=>number=Math.random,private readonly now:()=>number=Date.now){}
 update(team:(Worker&{helpers?:number})[],dungeons:string[]):ExpeditionState|undefined{
  const now=this.now(),working=team.filter(agent=>atWork(agent,now));
  if(now>=this.over||this.current&&!dungeons.includes(this.current.dungeon))this.current=undefined;
  this.over=working.length?Math.max(...working.map(agent=>agent.lastSeen))+SILENT_TIME:Math.min(this.over,now+RETURN_TIME);
  if(working.length&&!this.current&&dungeons.length)this.current=this.start(team.reduce((sum,{helpers=0})=>sum+1+helpers,0),dungeons);
  return this.current;
 }
 private start(agents:number,dungeons:string[]):ExpeditionState{
  const others=dungeons.filter(dungeon=>dungeon!==this.previous),choices=others.length?others:dungeons;
  this.previous=choices[Math.floor(this.random()*choices.length)];
  return {dungeon:this.previous,floor:1,seed:Math.floor(this.random()*2**32),size:sizeFor(agents)};
 }
}
