import type {Agent} from './core';
import type {JournalEntry} from './journal';
import type {Evidence} from './transcripts';
export interface Place {key:string;name:string;parent:string}
export interface Report {agents:Agent[];links:Record<string,string>;likelyLinks:Record<string,string>;evidence:Record<string,Evidence>;terminalNames:Record<string,string>;journal:Record<string,JournalEntry[]>;openChats:string[];places:Record<string,Place>}
export interface Team extends Report {homes:Record<string,string[]>}
export const STAYS=10000,TRUSTED=1000;
export const noReport=():Report=>({agents:[],links:{},likelyLinks:{},evidence:{},terminalNames:{},journal:{},openChats:[],places:{}});
interface Entry {window:string;report:Report;left?:number;marked?:number}
interface Sighting {agent:Agent;evidence?:Evidence;entry:Entry}
const CARRIED='';
const rank=({agent,evidence,entry}:Sighting,source:string|undefined)=>[agent.attached&&!agent.ended,entry.left===undefined,evidence?.connection==='observing',evidence?.source==='hook',entry.window===source];
function better(one:Sighting,other:Sighting,source:string|undefined){
 const mine=rank(one,source),theirs=rank(other,source),differs=mine.findIndex((value,n)=>value!==theirs[n]);
 return differs<0?other.agent.lastSeen-one.agent.lastSeen:Number(theirs[differs])-Number(mine[differs]);
}
export class Roll {
 private readonly entries=new Map<string,Entry>();private readonly sources=new Map<string,string>();
 constructor(private readonly now:()=>number=Date.now){}
 report(window:string,report:Report){this.entries.set(window,{window,report});}
 leave(window:string){const entry=this.entries.get(window),now=this.now();if(entry)this.entries.set(window,{...entry,left:now,marked:now});}
 carry(report:Report){const now=this.now();this.entries.set(CARRIED,{window:CARRIED,report,left:now,marked:now+TRUSTED});}
 team(removed:ReadonlySet<string>):Team{
  const now=this.now();
  for(const [window,{left}] of this.entries)if(left!==undefined&&now-left>=STAYS)this.entries.delete(window);
  const sightings=new Map<string,Sighting[]>();
  for(const entry of this.entries.values())for(const agent of entry.report.agents)sightings.set(agent.id,[...sightings.get(agent.id)??[],{agent,evidence:this.evidenceOf(agent.id,entry,now),entry}]);
  for(const id of this.sources.keys())if(!sightings.has(id))this.sources.delete(id);
  const team:Team={...noReport(),homes:{}};
  for(const [id,seen] of sightings){
   const source=this.sources.get(id),[{agent,evidence,entry}]=seen.sort((one,other)=>better(one,other,source));
   this.sources.set(id,entry.window);
   const windows=seen.map(({entry})=>entry),linked=windows.find(({report})=>report.links[id]),{report}=entry;
   const open=[...this.entries.values()].filter(({window,left})=>left===undefined&&windows.some(other=>other.window===window));
   team.agents.push({...agent,attached:agent.attached&&!removed.has(id)&&!removed.has(agent.parent??'')});
   team.homes[id]=[...open.filter(one=>one===linked),...open.filter(one=>one!==linked)].map(({window})=>window);
   if(linked)team.links[id]=linked.report.links[id];
   if(evidence)team.evidence[id]=evidence;
   if(report.likelyLinks[id])team.likelyLinks[id]=report.likelyLinks[id];
   if(report.terminalNames[id])team.terminalNames[id]=report.terminalNames[id];
   if(report.journal[id])team.journal[id]=report.journal[id];
   if(windows.some(({report})=>report.openChats.includes(id)))team.openChats.push(id);
   const place=report.places[id]??windows.map(({report})=>report.places[id]).find(Boolean);if(place)team.places[id]=place;
  }
  return team;
 }
 private evidenceOf(id:string,{report,marked}:Entry,now:number):Evidence|undefined{
  const evidence=report.evidence[id];
  return marked!==undefined&&now>=marked?{...evidence??{source:'terminal'},connection:'unavailable'}:evidence;
 }
}
export function workspaceNames(places:Record<string,Place>,present:string[]):Record<string,string>{
 const known=present.flatMap(id=>places[id]?[[id,places[id]] as const]:[]),keys=(name?:string)=>new Set(known.filter(([,place])=>name===undefined||place.name===name).map(([,{key}])=>key)).size;
 if(keys()<2)return {};
 return Object.fromEntries(known.map(([id,{name,parent}])=>[id,keys(name)>1&&parent?parent+'/'+name:name]));
}
