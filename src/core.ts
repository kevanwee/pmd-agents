export type Provider = 'codex' | 'claude' | 'terminal';
export const activities=['idle','working','reading','editing','running','browsing','planning','delegating'] as const;
export type Activity = typeof activities[number];
export type Kind = 'session' | 'turn' | 'pulse' | 'tool-start' | 'tool-end' | 'approval' | 'input' | 'finish' | 'failure' | 'interrupt' | 'end';
export interface Event {
 v:1; id:string; session:string; provider:Provider; kind:Kind; at:number;
 tool?:string; turn?:string; parent?:string; activity?:Activity; failed?:true;
}
export interface Agent {
 id:string; provider:Provider; parent?:string; attached:boolean; activity:Activity;
 attention:'none'|'approval'|'input'|'error'; outcome:''|'finished'|'failed'|'interrupted';
 attentionTool?:string;
 ended:boolean; lastSeen:number; tools:Record<string,Activity>; turn?:string;
 latest?:Activity; started:number; finished:number; errors:number; erred:boolean;
}
const BUSIEST:Activity[]=['editing','running','browsing','reading','planning','delegating'];
export const kinds:Kind[]=['session','turn','pulse','tool-start','tool-end','approval','input','finish','failure','interrupt','end'];
export function validEvent(x:unknown):x is Event {
 if(!x || typeof x!=='object') return false;
 const e=x as Event;
 const keys=['v','id','session','provider','kind','at','tool','turn','parent','activity','failed'];
 return Object.keys(e).every(k=>keys.includes(k)) && e.v===1 &&
 ['codex','claude','terminal'].includes(e.provider) && kinds.includes(e.kind) &&
 [e.id,e.session].every(v=>typeof v==='string' && /^[a-zA-Z0-9:_-]{1,160}$/.test(v)) &&
 ['tool','turn','parent'].every(k=>e[k as keyof Event]===undefined || /^[a-zA-Z0-9:_-]{1,160}$/.test(String(e[k as keyof Event]))) &&
 Number.isFinite(e.at) && Math.abs(Date.now()-e.at)<86400000 &&
 (e.activity===undefined || activities.includes(e.activity)) &&
 (e.failed===undefined || e.failed===true&&e.kind==='tool-end') &&
 (!['tool-start','tool-end'].includes(e.kind) || !!e.tool);
}
export class GuildStore {
 agents=new Map<string,Agent>();
 private seen=new Set<string>();
 private done=new Set<string>();
 private settled=new Set<string>();
 hasSeen(id:string){return this.seen.has(id);}
 apply(e:Event,attached=false) {
  if(this.seen.has(e.id)) return false;
  this.seen.add(e.id); if(this.seen.size>4096) this.seen.delete(this.seen.values().next().value!);
  let a=this.agents.get(e.session);
  if(!a) {
   if(this.agents.size>=128) {
    const old=[...this.agents.values()].find(s=>s.ended||!s.attached);
    if(!old) return false; this.agents.delete(old.id);
   }
   a={id:e.session,provider:e.provider,parent:e.parent,attached,activity:'idle',attention:'none',outcome:'',ended:false,lastSeen:e.at,tools:{},started:0,finished:0,errors:0,erred:false};
   this.agents.set(a.id,a);
  }
  a.attached ||= attached;
  if(e.parent) a.parent=e.parent;
  if(a.ended){
   if(e.kind!=='turn'||e.at<=a.lastSeen)return false;
   a.ended=false;
  }
  const turnKey=e.session+':'+(e.turn||'');
  if(e.turn && this.settled.has(turnKey) && !['end','session'].includes(e.kind)) return false;
  if(a.turn && e.turn!==a.turn && e.at<a.lastSeen) return false;
  if(e.kind==='pulse'&&a.outcome&&(!e.turn||e.turn===a.turn))return false;
  const key=turnKey+':'+e.tool;
  if(['tool-start','tool-end','approval','input'].includes(e.kind)&&e.tool&&this.done.has(key))return false;
  if(e.turn && e.turn!==a.turn) {a.turn=e.turn; a.tools={}; a.attention='none'; a.attentionTool=undefined; a.outcome='';}
  a.lastSeen=Math.max(a.lastSeen,e.at);
  if(['tool-start','pulse','turn','finish','failure','interrupt'].includes(e.kind))a.erred=false;
  switch(e.kind) {
   case 'session': break;
   case 'pulse': if(a.activity==='idle'&&!a.outcome)a.activity='working';break;
   case 'turn': a.tools={};a.activity='working';a.attention='none';a.attentionTool=undefined;a.outcome='';break;
   case 'tool-start':
    if(!this.done.has(key)) {a.tools[e.tool!]=e.activity||'working';if(!a.attentionTool||a.attentionTool===e.tool){a.attention='none';a.attentionTool=undefined;}a.outcome='';a.started++;a.latest=a.tools[e.tool!];}
    a.activity=this.activity(a);break;
   case 'tool-end':
    if(a.tools[e.tool!])a.finished++;else if(e.activity){a.started++;a.latest=e.activity;}
    if(e.failed){a.errors++;a.erred=true;}
    this.done.add(key);delete a.tools[e.tool!];if(a.attentionTool===e.tool){a.attention='none';a.attentionTool=undefined;}
    a.activity=Object.keys(a.tools).length?this.activity(a):(e.provider==='terminal'?'idle':'working');break;
   case 'approval': if(!e.tool||!this.done.has(key)){a.attention='approval';a.attentionTool=e.tool;}break;
   case 'input': a.attention='input';a.attentionTool=e.tool;break;
   case 'finish': case 'failure': case 'interrupt':
    for(const tool of Object.keys(a.tools)){
     this.done.add(e.session+':'+(a.turn||'')+':'+tool);
     this.done.add(e.session+'::'+tool);
    }
    a.tools={};a.activity='idle';a.attention=e.kind==='failure'?'error':'none';
    a.outcome=e.kind==='finish'?'finished':e.kind==='failure'?'failed':'interrupted';
    if(e.turn)this.settled.add(turnKey);break;
   case 'end': a.ended=true;a.activity='idle';a.tools={};a.attention='none';break;
  }
  for(const set of [this.done,this.settled]) if(set.size>4096)set.delete(set.values().next().value!);
  return true;
 }
 private activity(a:Agent):Activity {
  const values=Object.values(a.tools);
  return BUSIEST.find(activity=>values.includes(activity))??'working';
 }
 attach(id:string) {const a=this.agents.get(id);if(a)a.attached=true;}
 detach(id:string) {const a=this.agents.get(id);if(a)a.attached=false;}
 resetObservation(id:string) {
  const a=this.agents.get(id);if(!a||a.ended)return;
  a.tools={};a.turn=undefined;a.attention='none';a.attentionTool=undefined;a.outcome='';a.activity='idle';a.started=0;a.finished=0;a.errors=0;a.erred=false;
  for(const set of [this.done,this.settled])for(const key of set)if(key.startsWith(id+':'))set.delete(key);
 }
 snapshot(){return [...this.agents.values()].map(a=>({...a,tools:{...a.tools}}));}
}
export const MOST_HELPERS=3;
export function helpersOf(agent:Agent,team:Agent[]):number {
 if(team.some(other=>other.parent===agent.id))return 0;
 return Math.min(MOST_HELPERS,Object.values(agent.tools).filter(activity=>activity==='delegating').length);
}
const UNHEARD=2*60000,LONGEST_COMMAND=10*60000;
export function status(a:Agent,now=Date.now()) {
 if(a.ended)return 'Session closed';
 const patience=a.attention==='none'&&Object.keys(a.tools).length?LONGEST_COMMAND:UNHEARD;
 if(now-a.lastSeen>patience && a.activity!=='idle')return 'Status unconfirmed';
 if(a.attention==='approval')return 'Approval needed';
 if(a.attention==='input')return 'Needs input';
 if(a.attention==='error')return 'Failed';
 if(a.erred&&a.activity!=='idle')return 'Tool reported an error';
 if(a.outcome)return {finished:a.provider==='terminal'?'Command exited 0':'Turn finished',failed:'Failed',interrupted:'Interrupted'}[a.outcome];
 if(a.provider==='terminal'&&a.activity==='idle')return 'Terminal present';
 return {idle:'Idle',working:'Working',reading:'Reading / searching',editing:'Editing',running:'Running command',browsing:'Searching the web',planning:'Updating its plan',delegating:'Working with a helper'}[a.activity];
}
