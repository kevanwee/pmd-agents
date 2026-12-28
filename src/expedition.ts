import type {Agent} from './core';
import {sizeFor,type FloorSize} from './floor';
export interface ExpeditionState {dungeon:string;floor:number;seed:number;size:FloorSize}
export const RETURN_TIME=20000;
export class Expedition {
 private current?:ExpeditionState;private previous?:string;private idleSince?:number;
 constructor(private readonly random:()=>number=Math.random,private readonly now:()=>number=Date.now){}
 update(team:Pick<Agent,'activity'>[],dungeons:string[]):ExpeditionState|undefined{
  const working=team.some(agent=>agent.activity!=='idle'),returned=this.idleSince!==undefined&&this.now()-this.idleSince>=RETURN_TIME;
  if(returned||this.current&&!dungeons.includes(this.current.dungeon))this.current=undefined;
  this.idleSince=working?undefined:this.idleSince??this.now();
  if(working&&!this.current&&dungeons.length)this.current=this.start(team.length,dungeons);
  return this.current;
 }
 private start(agents:number,dungeons:string[]):ExpeditionState{
  const others=dungeons.filter(dungeon=>dungeon!==this.previous),choices=others.length?others:dungeons;
  this.previous=choices[Math.floor(this.random()*choices.length)];
  return {dungeon:this.previous,floor:1,seed:Math.floor(this.random()*2**32),size:sizeFor(agents)};
 }
}
