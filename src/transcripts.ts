import {open,readdir,stat} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join,resolve,relative,isAbsolute,basename} from 'node:path';
import {createHash} from 'node:crypto';
import {normalize} from './provider';
import {TranscriptDecoder,CodexTranscriptDecoder,ClaudeTranscriptDecoder} from './transcript-decoder';
import type {Event,Provider} from './core';
import {CodexDirectoryScan} from './discovery';
import {workspaceKey} from './autoconnect';
export interface Evidence {source:'transcript'|'hook'|'terminal';version?:string;client?:string;project?:string;workspace?:string;partial?:boolean;connection?:'observing'|'unavailable'|'paused'}
export interface Metadata {provider:Provider;id:string;cwd:string;version:string;client:string;agent?:string}
const hash=(s:string)=>createHash('sha256').update(s).digest('hex').slice(0,32);
interface Source {file:string;mtime:number;size:number}
const SUBAGENT_FILE=/^agent-([\w-]+)\.jsonl$/,SUBAGENT_QUIET=10*60000,MOST_SUBAGENTS=16;
const SUBAGENT_ENDS=['Stop','StopFailure','Interrupt'];
const supportsCodex=(version:string)=>Number(/^0\.(\d+)\./.exec(version)?.[1])>=153;
const supportsClaude=(version:string)=>Number(/^2\.1\.(\d+)$/.exec(version)?.[1])>=77;
export function metadata(provider:Provider,record:any):Metadata|undefined {
 if(!record||typeof record!=='object')return;
 if(provider==='codex'&&record.type==='session_meta'){
  const p=record.payload;
  if(typeof p?.id!=='string'||typeof p.cwd!=='string'||typeof p.cli_version!=='string')return;
  if(!supportsCodex(p.cli_version))return;
  return {provider,id:p.id,cwd:p.cwd,version:p.cli_version,client:p.source==='vscode'?'VS Code':p.source==='cli'?'CLI':'Other client'};
 }
 if(provider==='claude'&&typeof record.sessionId==='string'&&typeof record.cwd==='string'&&typeof record.version==='string'&&supportsClaude(record.version)&&!record.isSidechain)
  return {provider,id:record.sessionId,cwd:record.cwd,version:record.version,client:record.entrypoint==='claude-vscode'?'VS Code':'CLI / other'};
}
export function inWorkspace(cwd:string,roots:string[]){
 return roots.some(root=>{const r=relative(resolve(root),resolve(cwd));return r===''||r!=='..'&&!r.startsWith('..\\')&&!r.startsWith('../')&&!isAbsolute(r);});
}
export class TranscriptParser {
 private readonly decoder: TranscriptDecoder;
 constructor(readonly meta:Metadata) {
  this.decoder = meta.provider === 'codex' ? new CodexTranscriptDecoder() : new ClaudeTranscriptDecoder(meta.agent);
 }
 parse(record:any,offset:string):Event[] {
  if(!record||typeof record!=='object')return [];
  const at=Date.parse(record.timestamp);if(!Number.isFinite(at))return [];
  const results:Event[]=[];
  const {agent}=this.meta;
  const emit=(name:string,extra:Record<string,unknown>={},kind?:Event['kind'])=>{
   const hook_event_name=agent&&SUBAGENT_ENDS.includes(name)?'SubagentStop':name;
   const e=normalize(this.meta.provider,{session_id:this.meta.id,...(agent?{agent_id:agent}:{}),hook_event_name,...(this.decoder.currentTurn?{turn_id:this.decoder.currentTurn}:{}),...extra});
   if(e){if(kind)e.kind=kind;e.id='log:'+hash(this.meta.id+':'+offset+':'+e.kind+':'+String(extra.tool_use_id||''));e.at=at;results.push(e);}
  };
  this.decoder.decode(record,this.meta.id,emit);
  return results;
 }
}
export class JsonlTail {
 position=0;private buffer:Buffer=Buffer.alloc(0);private dropping=false;private identity='';private lineStart=0;
 constructor(readonly file:string,private onRecord:(record:any,offset:string)=>void,private onReset:()=>void){}
 async read(initial=false){
  const handle=await open(this.file,'r');
  try{
   const info=await handle.stat(),identity=String(info.ino)+':'+info.birthtimeMs;
   if(this.identity&&(identity!==this.identity||info.size<this.position)){this.position=0;this.lineStart=0;this.buffer=Buffer.alloc(0);this.dropping=false;this.onReset();}
   this.identity=identity;
   if(initial&&info.size>1048576){this.position=info.size-1048576;this.lineStart=this.position;this.dropping=true;}
   const length=Math.min(1048576,info.size-this.position);if(length<=0)return;
   const bytes=Buffer.alloc(length);const {bytesRead}=await handle.read(bytes,0,length,this.position);
   this.position+=bytesRead;this.buffer=Buffer.concat([this.buffer,bytes.subarray(0,bytesRead)]);
   let pos;
   while((pos=this.buffer.indexOf(10))>=0){
    const value=this.buffer.subarray(0,pos);this.buffer=this.buffer.subarray(pos+1);
    const offset=this.lineStart;this.lineStart+=pos+1;
    if(!this.dropping&&value.length<=1048576){try{this.onRecord(JSON.parse(value.toString('utf8')),identity+':'+offset);}catch{/* Ignore malformed records; never expose contents. */}}
    this.dropping=false;
   }
   if(this.buffer.length>1048576){this.buffer=Buffer.alloc(0);this.lineStart=this.position;this.dropping=true;}
  }finally{await handle.close();}
 }
}
async function head(file:string){
 const f=await open(file,'r');try{const b=Buffer.alloc(262144);const {bytesRead}=await f.read(b,0,b.length,0);return b.subarray(0,bytesRead).toString('utf8').split('\n').slice(0,-1).slice(0,40).flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});}finally{await f.close();}
}
export interface WatchOptions {
 codexHome?:string;claudeHome?:string;poll?:boolean;
 historyBatch?:number;
 onState?:(id:string,state:Evidence['connection'])=>void;
 onScan?:()=>void;
}
export function startTranscriptWatcher(roots:string[],onEvent:(event:Event,evidence:Evidence)=>void,options:WatchOptions={}){
 const tails=new Map<string,{tail:JsonlTail;id:string;reset:boolean;meta:Metadata}>();
 const states=new Map<string,Evidence['connection']>();
 const state=(id:string,value:Evidence['connection'])=>{if(!disposed&&states.get(id)!==value){states.set(id,value);options.onState?.(id,value);}};
 const chats=()=>[...tails.values()].filter(({meta})=>!meta.agent).length;
 let disposed=false,busy=false,lastScan=0;
 const directoryScan=new CodexDirectoryScan();
 const diagnostics={files:0,outsideWorkspace:0,unsupported:0,readErrors:0,lastScan:0,historyFolders:0,historyChecked:0,historyPasses:0,historyCapped:false};
 const codexHome=options.codexHome||process.env.CODEX_HOME||join(homedir(),'.codex');
 const claudeHome=options.claudeHome||process.env.CLAUDE_CONFIG_DIR||join(homedir(),'.claude');
 const calls=new Set<string>();
 const launches=(e:Event)=>{
  if(e.kind==='tool-end')return calls.delete(e.tool!);
  if(e.kind!=='tool-start'||e.activity!=='delegating')return false;
  calls.add(e.tool!);return true;
 };
 async function follow(f:Source,m:Metadata){
  const parser=new TranscriptParser(m),root=roots.find(r=>inWorkspace(m.cwd,[r]))!;
  const evidence:Evidence={source:'transcript',version:m.version,client:m.client,project:basename(m.cwd),workspace:workspaceKey(root),partial:f.size>1048576};
  const initial=normalize(m.provider,{session_id:m.id,...(m.agent?{agent_id:m.agent}:{}),hook_event_name:'SessionStart'})!;
  let emitted=false;
  const entry={tail:null as unknown as JsonlTail,id:initial.session,reset:false,meta:m};
  const tail=new JsonlTail(f.file,(r,offset)=>{if(!disposed&&!entry.reset)for(const e of parser.parse(r,offset)){emitted=true;if(launches(e))lastScan=0;onEvent(e,evidence);}},()=>{entry.reset=true;});
  entry.tail=tail;tails.set(f.file,entry);await tail.read(true);
  if(!emitted&&!m.agent&&!disposed){initial.at=f.mtime;onEvent(initial,evidence);}
  state(initial.session,'observing');
 }
 async function subagentsOf(chat:string,meta:Metadata){
  const folder=join(chat.slice(0,-'.jsonl'.length),'subagents'),found:(Source&{meta:Metadata})[]=[];
  for(const name of await readdir(folder).catch(()=>[])){
   const agent=SUBAGENT_FILE.exec(name)?.[1];if(!agent)continue;
   const file=join(folder,name),info=await stat(file);
   if(Date.now()-info.mtimeMs<SUBAGENT_QUIET)found.push({file,mtime:info.mtimeMs,size:info.size,meta:{...meta,agent}});
  }
  return found;
 }
 async function scanSubagents(selected:Set<string>){
  const found:(Source&{meta:Metadata})[]=[];
  for(const [file,{meta}] of tails)if(selected.has(file)&&meta.provider==='claude'&&!meta.agent)
   try{found.push(...await subagentsOf(file,meta));}catch{diagnostics.readErrors++;}
  for(const f of found.sort((a,b)=>b.mtime-a.mtime).slice(0,MOST_SUBAGENTS)){
   if(disposed)return;
   selected.add(f.file);
   if(!tails.has(f.file))try{await follow(f,f.meta);}catch{diagnostics.readErrors++;}
  }
 }
 async function scan(){
  if(!roots.length)return;
  const dirs:{provider:Provider;dir:string}[]=[];
  for(const dir of await directoryScan.next(codexHome,Date.now(),options.historyBatch))dirs.push({provider:'codex',dir});
  Object.assign(diagnostics,directoryScan.diagnostics);
  for(const root of roots)dirs.push({provider:'claude',dir:join(claudeHome,'projects',root.replace(/[^a-zA-Z0-9-]/g,'-'))});
  const files:{provider:Provider;file:string;mtime:number;size:number}[]=[];
  const listed=new Set<string>();
  // A tracked file stays eligible even when its creation-date folder is outside
  // this historical batch. Its mtime still determines the recent-activity limit.
  for(const [file,entry] of tails)if(!entry.meta.agent)try{
   const info=await stat(file);
   if(Date.now()-info.mtimeMs<43200000){files.push({provider:entry.id.startsWith('codex:')?'codex':'claude',file,mtime:info.mtimeMs,size:info.size});listed.add(file);}
  }catch{/* Missing files become unavailable below. */}
  for(const d of dirs)try{
   const names=(await readdir(d.dir,{withFileTypes:true})).filter(f=>f.isFile()&&f.name.endsWith('.jsonl')).slice(-200);
   for(const n of names){const file=join(d.dir,n.name);if(listed.has(file))continue;const s=await stat(file);if(Date.now()-s.mtimeMs<43200000){files.push({provider:d.provider,file,mtime:s.mtimeMs,size:s.size});listed.add(file);}}
  }catch{/* No logs for this date/project is normal. */}
  const selected=new Set<string>();diagnostics.unsupported=0;diagnostics.outsideWorkspace=0;
  for(const f of files.sort((a,b)=>b.mtime-a.mtime).slice(0,64)){
   if(disposed)return;
   if(selected.size>=16)break;
   if(tails.has(f.file)){selected.add(f.file);continue;}
   try{
    const m=(await head(f.file)).map(r=>metadata(f.provider,r)).find(Boolean);
    if(!m){diagnostics.unsupported++;continue;}
    if(!inWorkspace(m.cwd,roots)){diagnostics.outsideWorkspace++;continue;}
    if(disposed)return;
    selected.add(f.file);await follow(f,m);
   }catch{diagnostics.readErrors++;}
  }
  await scanSubagents(selected);
  for(const [file,entry] of tails)if(!selected.has(file)){state(entry.id,'unavailable');tails.delete(file);states.delete(entry.id);}
  diagnostics.files=chats();
  diagnostics.lastScan=Date.now();if(!disposed)options.onScan?.();
 }
 async function tick(){
  if(disposed||busy)return;busy=true;
  try{
   if(Date.now()-lastScan>10000){lastScan=Date.now();await scan();}
   for(const [file,entry] of tails){
    if(disposed)break;
    try{
     await entry.tail.read();
     if(entry.reset){state(entry.id,'unavailable');tails.delete(file);states.delete(entry.id);lastScan=0;}
     else state(entry.id,'observing');
    }catch{diagnostics.readErrors++;state(entry.id,'unavailable');}
   }
   diagnostics.files=chats();
  }finally{busy=false;}
 }
 const timer=options.poll===false?undefined:setInterval(()=>void tick(),1000);
 if(options.poll!==false)void tick();
 const chatOf=(agent:string)=>[...tails.values()].find(({id,meta})=>id===agent&&meta.provider==='claude'&&meta.client==='VS Code')?.meta.id;
 return {diagnostics,chatOf,async rescan(){lastScan=0;await tick();},dispose(){disposed=true;clearInterval(timer);tails.clear();states.clear();}};
}
