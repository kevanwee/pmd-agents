import type {Agent} from './core';
interface Wait {request:string;since:number;unseen:number;told:boolean}
export interface Waiting {id:string;attention:'approval'|'input';minutes:number}
const MINUTE=60000;
export class WaitingNotices {
 private readonly waits=new Map<string,Wait>();
 get unanswered(){return [...this.waits.values()].some(({told})=>told);}
 due(agents:Agent[],minutes:number,watching:(id:string)=>boolean,now:number):Waiting[]{
  const due:Waiting[]=[],asking=new Set<string>();
  for(const {id,attached,ended,attention,attentionTool,turn,lastSeen} of agents){
   if(!attached||ended||attention!=='approval'&&attention!=='input')continue;
   asking.add(id);
   const request=[attention,turn,attentionTool].join();
   let wait=this.waits.get(id);
   if(wait?.request!==request){wait={request,since:lastSeen,unseen:lastSeen,told:false};this.waits.set(id,wait);}
   if(watching(id))wait.unseen=now;
   if(!minutes||wait.told||now-wait.unseen<minutes*MINUTE)continue;
   wait.told=true;due.push({id,attention,minutes:Math.floor((now-wait.since)/MINUTE)});
  }
  for(const id of this.waits.keys())if(!asking.has(id))this.waits.delete(id);
  return due;
 }
}
export function noticeFor(waiting:Waiting[],agents:Agent[],pokemon:(id:string)=>string|undefined,workspace:string){
 const client=(id:string)=>agents.find(agent=>agent.id===id)?.provider==='codex'?'Codex':'Claude Code',name=(id:string)=>pokemon(id)??client(id);
 if(waiting.length>1)return {title:waiting.length+' agents are waiting for you',text:`${new Intl.ListFormat('en').format(waiting.map(({id})=>name(id)))} in ${workspace}.`};
 const [{id,attention,minutes}]=waiting;
 return {title:`${name(id)} needs your ${attention==='approval'?'approval':'answer'}`,text:`${client(id)} asked ${minutes} minute${minutes===1?'':'s'} ago in ${workspace}.`};
}
