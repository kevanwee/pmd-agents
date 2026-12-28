import type {Agent} from './core';
import {sizeFor,type FloorSize} from './floor';
export interface ExpeditionState {dungeon:string;floor:number;seed:number;size:FloorSize}
export class Expedition {
 private current?:ExpeditionState;private previous?:string;
 constructor(private readonly random:()=>number=Math.random){}
 update(team:Pick<Agent,'activity'>[],dungeons:string[]):ExpeditionState|undefined{
  if(this.current&&!dungeons.includes(this.current.dungeon))this.current=undefined;
  if(!team.some(agent=>agent.activity!=='idle'))this.current=undefined;
  else if(!this.current&&dungeons.length)this.current=this.start(team.length,dungeons);
  return this.current;
 }
 private start(agents:number,dungeons:string[]):ExpeditionState{
  const others=dungeons.filter(dungeon=>dungeon!==this.previous),choices=others.length?others:dungeons;
  this.previous=choices[Math.floor(this.random()*choices.length)];
  return {dungeon:this.previous,floor:1,seed:Math.floor(this.random()*2**32),size:sizeFor(agents)};
 }
}
