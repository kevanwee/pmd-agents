import {status,type Agent} from 'dungeon-engine/agents/state';
import type {Teammate} from 'dungeon-engine/dungeon';
import type {Pack,Species} from './world';
export interface GuildTeammate extends Teammate {agent:Agent;species:Species}
export type Connections=Record<string,{connection?:string}|undefined>;
const UNCERTAIN=['Status unconfirmed','Observation unavailable','Observation paused'];
export function guildOf(agents:Agent[],links:Record<string,string>):Agent[]{
 const present=agents.filter(agent=>agent.attached&&!agent.ended),linked=new Set(present.map(agent=>links[agent.id]));
 return present.filter(agent=>!linked.has(agent.id));
}
export function characterOf(id:string,pack:Pack,assignments:Record<string,string>):Species{
 return pack.sprites.find(species=>species.id===assignments[id])??pack.sprites[[...id].reduce((n,letter)=>(n*31+letter.charCodeAt(0))>>>0,0)%pack.sprites.length];
}
export function displayStatus(agent:Agent,evidence:Connections,now=Date.now()):string{
 const connection=agent.ended?undefined:evidence[agent.id]?.connection;
 return connection==='paused'?'Observation paused':connection==='unavailable'?'Observation unavailable':status(agent,now);
}
export const isUncertain=(agent:Agent,evidence:Connections,now=Date.now())=>UNCERTAIN.includes(displayStatus(agent,evidence,now));
