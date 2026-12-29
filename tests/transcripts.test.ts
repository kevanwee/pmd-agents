import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,appendFile,rm,utimes} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {TranscriptParser,JsonlTail,metadata,inWorkspace,startTranscriptWatcher} from '../src/transcripts';
import {GuildStore,status,type Event} from '../src/core';
import {CodexDirectoryScan} from '../src/discovery';
import {WorkspaceLease} from '../src/autoconnect';
import {Sessions} from '../src/sessions';
import {normalize} from '../src/provider';
const meta={provider:'codex' as const,id:'private-session',cwd:process.cwd(),version:'0.162.0-alpha.2',client:'VS Code'};
test('arbitrary projects and new instances discover automatically; changing folders replaces eligibility',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-any-project-')),a=join(dir,'random-a'),b=join(dir,'random-b');
 const codexHome=join(dir,'codex'),claudeHome=join(dir,'claude'),logs=join(codexHome,'sessions','2026','10','10');
 const leases=[new WorkspaceLease(join(dir,'leases')),new WorkspaceLease(join(dir,'leases'))];
 const watchers:ReturnType<typeof startTranscriptWatcher>[]=[];
 try{
  await mkdir(logs,{recursive:true});
  for(const [id,cwd] of [['a',a],['b',b]])await writeFile(join(logs,id+'.jsonl'),[
   {type:'session_meta',payload:{id,cwd,cli_version:meta.version,source:'vscode'}},
   {timestamp:new Date().toISOString(),type:'event_msg',payload:{type:'task_started',turn_id:id}}
  ].map(r=>JSON.stringify(r)).join('\n')+'\n');
  const sessions=new Sessions();
  const discover=async(roots:string[],lease:WorkspaceLease,s:Sessions)=>{
   await lease.refresh(roots);
   const watcher=startTranscriptWatcher(roots,(event,evidence)=>s.receive(event,false,evidence),{codexHome,claudeHome,poll:false});watchers.push(watcher);
   await watcher.rescan();s.autoConnect(lease.eligible);return watcher;
  };
  const first=await discover([a],leases[0],sessions);
  assert.equal(sessions.store.snapshot().filter(s=>s.attached).length,1);
  assert.equal(first.diagnostics.outsideWorkspace,1);
  const other=new Sessions();await discover([b],leases[1],other);
  assert.equal(other.store.snapshot().filter(s=>s.attached).length,1);
  assert.notEqual(other.store.snapshot()[0].id,sessions.store.snapshot()[0].id);
  first.dispose();sessions.pauseTranscripts();await leases[1].dispose();
  await discover([b],leases[0],sessions);
  assert.deepEqual(sessions.store.snapshot().filter(s=>s.attached).map(s=>s.id),other.store.snapshot().map(s=>s.id));
 }finally{watchers.forEach(w=>w.dispose());await Promise.all(leases.map(l=>l.dispose()));await rm(dir,{recursive:true,force:true});}
});
test('resumed old Codex logs are discovered in bounded batches and remain watched',async()=>{
 const root=await mkdtemp(join(tmpdir(),'pmd-history-')),events:any[]=[];
 const watcher=startTranscriptWatcher([root],e=>events.push(e),{codexHome:root,claudeHome:join(root,'claude'),poll:false,historyBatch:1});
 try{
  const make=async(day:string,id:string,old=false)=>{const dir=join(root,'sessions','2020','01',day);await mkdir(dir,{recursive:true});const file=join(dir,'session.jsonl');await writeFile(file,[{type:'session_meta',payload:{id,cwd:root,cli_version:meta.version,source:'vscode'}},{timestamp:new Date().toISOString(),type:'event_msg',payload:{type:'task_started',turn_id:id}}].map(r=>JSON.stringify(r)).join('\n')+'\n');if(old)await utimes(file,new Date(0),new Date(0));return file;};
  const file=await make('03','resumed');await make('02','stale',true);await make('01','other');
  const scan=new CodexDirectoryScan();const batch=await scan.next(root,Date.now(),1);assert.equal(batch.length,4);assert.equal(scan.diagnostics.historyFolders,3);
  await watcher.rescan();assert.equal(events.length,1);assert.equal(watcher.diagnostics.files,1);
  await appendFile(file,JSON.stringify({timestamp:new Date().toISOString(),type:'event_msg',payload:{type:'task_complete',turn_id:'resumed'}})+'\n');
  await watcher.rescan();assert.equal(events.at(-1).kind,'finish');assert.equal(watcher.diagnostics.files,1);
  await watcher.rescan();assert.equal(watcher.diagnostics.files,2);assert.equal(events.length,3);
 }finally{watcher.dispose();await rm(root,{recursive:true,force:true});}
});
test('Codex transcript reconstructs turns without retaining raw content',()=>{
 const parser=new TranscriptParser(meta),store=new GuildStore();let i=0;
 const records=[
  {type:'event_msg',payload:{type:'task_started',turn_id:'one'}},
  {type:'response_item',payload:{type:'function_call',name:'functions.apply_patch',call_id:'call',arguments:'private contents'}},
  {type:'response_item',payload:{type:'function_call_output',call_id:'call',output:'private contents'}},
  {type:'event_msg',payload:{type:'task_complete',turn_id:'one'}},
  {type:'event_msg',payload:{type:'task_started',turn_id:'two'}}
 ];
 for(const r of records)for(const e of parser.parse({...r,timestamp:new Date(Date.now()+i++).toISOString()},String(i))){assert.ok(!JSON.stringify(e).includes('private'));store.apply(e);}
 assert.equal(store.snapshot()[0].activity,'working');assert.equal(store.snapshot()[0].outcome,'');assert.equal(store.snapshot()[0].attached,false);
});
test('Claude transcript preserves parallel tools and only ends on a turn boundary',()=>{
 const parser=new TranscriptParser({...meta,provider:'claude',version:'2.1.292'}),store=new GuildStore();let i=0;
 const parse=(type:string,message:unknown)=>{for(const e of parser.parse({type,message,sessionId:meta.id,uuid:'turn',timestamp:new Date().toISOString()},String(++i)))store.apply(e);};
 parse('user',{role:'user',content:'secret prompt'});
 parse('assistant',{content:[{type:'tool_use',id:'a',name:'Read'},{type:'tool_use',id:'b',name:'Edit'}],stop_reason:'tool_use'});
 parse('user',{role:'user',content:[{type:'tool_result',tool_use_id:'a',content:'secret result'}]});
 assert.equal(store.snapshot()[0].activity,'editing');
 parse('assistant',{content:[{type:'text',text:'secret answer'}],stop_reason:'end_turn'});
 assert.equal(store.snapshot()[0].outcome,'finished');
});
test('Claude errors, refusals, interruptions and API errors are reported as what they are',()=>{
 const run=(...records:{type:string;message:unknown;[key:string]:unknown}[])=>{
  const parser=new TranscriptParser({...meta,provider:'claude',version:'2.1.358'}),store=new GuildStore();let turns=0,i=0;
  for(const r of [{type:'user',message:{role:'user',content:'secret prompt'}},{type:'assistant',message:{content:[{type:'tool_use',id:'a',name:'Bash',input:{command:'secret'}}],stop_reason:'tool_use'}},...records])
   for(const e of parser.parse({sessionId:meta.id,uuid:'turn'+i,timestamp:new Date().toISOString(),...r},String(++i))){assert.ok(!JSON.stringify(e).includes('secret'));turns+=Number(e.kind==='turn');store.apply(e);}
  const [a]=store.snapshot();return {errors:a.errors,outcome:a.outcome,activity:a.activity,label:status(a),turns};
 };
 const user=(...content:unknown[])=>({type:'user',message:{role:'user',content}}),result=(is_error:boolean)=>user({type:'tool_result',tool_use_id:'a',is_error,content:'secret output'});
 assert.deepEqual(run(result(true)),{errors:1,outcome:'',activity:'working',label:'Tool reported an error',turns:1});
 assert.equal(run(result(false)).errors,0);
 for(const text of ['[Request interrupted by user]','[Request interrupted by user for tool use]'])
  assert.deepEqual(run(result(true),user({type:'text',text})),{errors:1,outcome:'interrupted',activity:'idle',label:'Interrupted',turns:1});
 assert.equal(run(result(false),user({type:'text',text:'secret [Request interrupted by user]'})).turns,2,'quoting it is a new prompt');
 assert.deepEqual(run(result(false),{type:'assistant',isApiErrorMessage:true,message:{stop_reason:'stop_sequence',content:[{type:'text',text:'secret'}]}}),{errors:0,outcome:'failed',activity:'idle',label:'Failed',turns:1});
});
test('Codex items show what happened inside its general command tool',()=>{
 const parser=new TranscriptParser(meta),store=new GuildStore();let i=0;
 const read=(type:string,payload:unknown)=>{for(const e of parser.parse({type,payload,timestamp:new Date().toISOString()},String(++i))){assert.ok(!JSON.stringify(e).includes('secret'));store.apply(e);}return store.snapshot()[0];};
 const item=(type:string,extra={})=>read('event_msg',{type:'item_completed',item:{type,id:type+i,...extra}});
 read('event_msg',{type:'task_started',turn_id:'one'});read('response_item',{type:'custom_tool_call',name:'exec',call_id:'call',input:'secret'});
 let a=item('CommandExecution',{status:'failed',command:['secret'],exit_code:1});assert.deepEqual([a.errors,a.latest,a.finished],[1,'running',0]);
 a=item('FileChange',{status:'completed',changes:{secret:1}});assert.equal(a.latest,'editing');assert.equal(a.activity,'running');
 a=item('WebSearch',{query:'secret'});assert.equal(a.latest,'browsing');const {started}=a;
 for(const type of ['Reasoning','AgentMessage','UserMessage','ContextCompaction'])a=item(type,{content:'secret'});assert.equal(a.started,started);
 a=read('response_item',{type:'custom_tool_call_output',call_id:'call',output:[{type:'text',text:'secret'}]});assert.deepEqual([a.finished,a.errors],[1,1]);
});
test('discovery is workspace scoped and version gated',()=>{
 assert.ok(metadata('codex',{type:'session_meta',payload:{id:'x',cwd:meta.cwd,cli_version:meta.version}}));
 assert.equal(metadata('codex',{type:'session_meta',payload:{id:'x',cwd:meta.cwd,cli_version:'9.0'}}),undefined);
 for(const cli_version of ['0.153.4','0.169.0-alpha.11.1','0.180.0-alpha.5.1'])
  assert.equal(metadata('codex',{type:'session_meta',payload:{id:'x',cwd:meta.cwd,cli_version}})?.version,cli_version);
 for(const cli_version of ['0.152.0','1.0.0'])
  assert.equal(metadata('codex',{type:'session_meta',payload:{id:'x',cwd:meta.cwd,cli_version}}),undefined);
 for(const version of ['2.1.76','2.2.0','3.1.358'])
  assert.equal(metadata('claude',{sessionId:'x',cwd:meta.cwd,version}),undefined);
 for(const version of ['2.1.77','2.1.296','2.1.358','2.1.999']){
  assert.equal(metadata('claude',{sessionId:'x',cwd:meta.cwd,version,entrypoint:'claude-vscode'})?.version,version);
  assert.equal(metadata('claude',{sessionId:'x',cwd:meta.cwd,version,isSidechain:true}),undefined);
 }
 assert.equal(inWorkspace(join(meta.cwd,'src'),[meta.cwd]),true);
 assert.equal(inWorkspace(meta.cwd+'-other',[meta.cwd]),false);
});
test('a new Claude 2.1.296 conversation is discovered after startup and streams its turn',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-new-claude-')),root=join(dir,'project');
 const claudeHome=join(dir,'claude'),logs=join(claudeHome,'projects',root.replace(/[^a-zA-Z0-9-]/g,'-'));
 const events:Event[]=[],sessions=new Sessions(),lease=new WorkspaceLease(join(dir,'leases'));
 const watcher=startTranscriptWatcher([root],(e,source)=>{events.push(e);sessions.receive(e,false,source);sessions.autoConnect(lease.eligible);},{codexHome:join(dir,'codex'),claudeHome,poll:false});
 const record=(type:string,message:unknown)=>({type,message,sessionId:'fresh-claude',cwd:root,version:'2.1.296',entrypoint:'claude-vscode',uuid:'fresh-turn',timestamp:new Date().toISOString()});
 try{
  await lease.refresh([root]);await watcher.rescan();assert.equal(events.length,0);
  await mkdir(logs,{recursive:true});const file=join(logs,'fresh.jsonl');
  await writeFile(file,JSON.stringify(record('user',{role:'user',content:'private prompt'}))+'\n');
  await watcher.rescan();assert.equal(sessions.store.snapshot()[0].attached,true);assert.equal(events.at(-1)?.kind,'turn');
  await appendFile(file,[record('assistant',{content:[{type:'tool_use',id:'a',name:'Read',input:{path:'private'}}],stop_reason:'tool_use'}),record('user',{role:'user',content:[{type:'tool_result',tool_use_id:'a',content:'private result'}]}),record('assistant',{content:[{type:'text',text:'private answer'}],stop_reason:'end_turn'})].map(r=>JSON.stringify(r)).join('\n')+'\n');
  await watcher.rescan();assert.equal(sessions.store.snapshot()[0].outcome,'finished');
  assert.ok(events.some(e=>e.kind==='tool-start'));assert.ok(events.some(e=>e.kind==='tool-end'));
  assert.ok(!JSON.stringify(events).includes('private'));assert.equal(watcher.diagnostics.readErrors,0);
 }finally{watcher.dispose();await lease.dispose();await rm(dir,{recursive:true,force:true});}
});
test('only a Claude chat of the VS Code extension can be opened, and a subagent leads to its chat',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-open-chat-')),root=join(dir,'project'),claudeHome=join(dir,'claude'),logs=join(claudeHome,'projects',root.replace(/[^a-zA-Z0-9-]/g,'-'));
 const watcher=startTranscriptWatcher([root],()=>{},{codexHome:join(dir,'codex'),claudeHome,poll:false});
 const record=(sessionId:string,entrypoint:string,extra:object={})=>JSON.stringify({type:'user',message:{role:'user',content:'x'},sessionId,cwd:root,version:'2.1.358',entrypoint,uuid:sessionId,timestamp:new Date().toISOString(),...extra})+'\n';
 const agent=(session_id:string,agent_id?:string)=>normalize('claude',{session_id,...(agent_id?{agent_id}:{}),hook_event_name:'SessionStart'})!.session;
 try{
  await mkdir(join(logs,'editor','subagents'),{recursive:true});
  await writeFile(join(logs,'editor.jsonl'),record('editor','claude-vscode'));await writeFile(join(logs,'shell.jsonl'),record('shell','cli'));
  await writeFile(join(logs,'editor','subagents','agent-one.jsonl'),record('editor','claude-vscode',{agentId:'one',isSidechain:true}));
  await watcher.rescan();
  assert.equal(watcher.chatOf(agent('editor')),'editor');assert.equal(watcher.chatOf(agent('editor','one')),'editor');
  assert.equal(watcher.chatOf(agent('shell')),undefined,'a terminal session must not be opened a second time');assert.equal(watcher.chatOf('codex:other'),undefined);
 }finally{watcher.dispose();await rm(dir,{recursive:true,force:true});}
});
test('without hooks, a background subagent is shown from its own activity file until it ends, and again when it resumes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-subagents-')),root=join(dir,'project'),claudeHome=join(dir,'claude'),logs=join(claudeHome,'projects',root.replace(/[^a-zA-Z0-9-]/g,'-'));
 const events:Event[]=[],sessions=new Sessions(),lease=new WorkspaceLease(join(dir,'leases'));
 const watcher=startTranscriptWatcher([root],(e,source)=>{events.push(e);sessions.receive(e,false,source);},{codexHome:join(dir,'codex'),claudeHome,poll:false,onScan:()=>sessions.autoConnect(lease.eligible)});
 let clock=Date.now()-60000;
 const record=(type:string,message:object,extra:object={})=>JSON.stringify({type,message,sessionId:'chat',cwd:root,version:'2.1.358',entrypoint:'claude-vscode',uuid:'u'+clock,timestamp:new Date(clock+=1000).toISOString(),...extra})+'\n';
 const of=(agentId:string)=>({agentId,isSidechain:true}),prompt={role:'user',content:'private prompt'};
 const call=(id:string,name:string,extra:object)=>record('assistant',{content:[{type:'tool_use',id,name,input:'private'}],stop_reason:'tool_use'},extra);
 const result=(id:string,extra:object)=>record('user',{role:'user',content:[{type:'tool_result',tool_use_id:id,content:'private'}]},extra);
 const shown=()=>sessions.store.snapshot().filter(a=>a.parent&&a.attached&&!a.ended).map(a=>status(a,clock));
 try{
  await lease.refresh([root]);const folder=join(logs,'chat','subagents'),file=(id:string)=>join(folder,'agent-'+id+'.jsonl');await mkdir(folder,{recursive:true});
  await writeFile(join(logs,'chat.jsonl'),record('user',prompt)+call('launch','Agent',{})+result('launch',{}));
  await writeFile(file('one'),record('user',prompt,of('one'))+call('r','Read',of('one')));
  await writeFile(file('two'),record('user',prompt,of('two')));
  await writeFile(file('old'),record('user',prompt,of('old')));await utimes(file('old'),new Date(0),new Date(0));
  await writeFile(file('stray'),record('user',prompt,of('someone-else')));
  await watcher.rescan();
  assert.deepEqual(shown().sort(),['Reading / searching','Working']);assert.equal(watcher.diagnostics.files,1,'only chats are counted');
  const hooked=normalize('claude',{session_id:'chat',agent_id:'one',hook_event_name:'SubagentStart'})!;
  assert.ok(sessions.store.agents.has(hooked.session),'hooks and files name the same subagent');
  await appendFile(file('one'),result('r',of('one'))+call('h','SubagentHandback',of('one'))+result('h',{...of('one'),toolEndsTurn:true}));
  await appendFile(file('two'),record('assistant',{content:[{type:'text',text:'private'}],stop_reason:'end_turn'},of('two')));
  await watcher.rescan();assert.deepEqual(shown(),[]);
  await appendFile(file('one'),record('user',prompt,{...of('one'),isMeta:true})+call('b','Bash',of('one')));
  await watcher.rescan();assert.deepEqual(shown(),['Running command']);
  assert.ok(!JSON.stringify(events).includes('private'));assert.equal(watcher.diagnostics.readErrors,0);
 }finally{watcher.dispose();await lease.dispose();await rm(dir,{recursive:true,force:true});}
});
for(const [when,delay] of [['at once',0],['after another tool',2500]] as const)test('a subagent that starts '+when+' appears within seconds',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-quick-')),root=join(dir,'project'),claudeHome=join(dir,'claude'),logs=join(claudeHome,'projects',root.replace(/[^a-zA-Z0-9-]/g,'-'));
 const record=(type:string,message:object,extra:object={})=>JSON.stringify({type,message,sessionId:'chat',cwd:root,version:'2.1.358',uuid:type,timestamp:new Date().toISOString(),...extra})+'\n';
 const seen=(wanted:(e:Event)=>boolean)=>new Promise<void>((resolve,reject)=>{const limit=setTimeout(()=>reject(new Error('not seen before the next regular scan')),6000);waiting=e=>{if(wanted(e)){clearTimeout(limit);resolve();}};});
 let waiting=(_:Event)=>{};await mkdir(join(logs,'chat','subagents'),{recursive:true});const chat=join(logs,'chat.jsonl');await writeFile(chat,record('user',{role:'user',content:'x'}));
 const started=seen(e=>e.kind==='turn'),watcher=startTranscriptWatcher([root],e=>waiting(e),{codexHome:join(dir,'codex'),claudeHome});
 try{
  await started;const child=seen(e=>!!e.parent);
  await appendFile(chat,record('assistant',{content:[{type:'tool_use',id:'a',name:'Agent'}],stop_reason:'tool_use'}));
  await new Promise(resolve=>setTimeout(resolve,delay));
  await writeFile(join(logs,'chat','subagents','agent-one.jsonl'),record('user',{role:'user',content:'x'},{agentId:'one',isSidechain:true}));
  if(delay)await appendFile(chat,record('user',{role:'user',content:[{type:'tool_result',tool_use_id:'a',content:'x'}]}));
  await child;
 }finally{watcher.dispose();await rm(dir,{recursive:true,force:true});}
});
test('JSONL reader handles split UTF8, stable byte offsets, malformed lines and truncation',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-tail-')),file=join(dir,'log.jsonl');
 try{
  const text=Buffer.from(JSON.stringify({word:'Pokémon'})+'\n'),split=text.indexOf(Buffer.from('é'))+1;
  await writeFile(file,text.subarray(0,split));
  const events:{record:any;offset:string}[]=[];let resets=0;
  const tail=new JsonlTail(file,(record,offset)=>events.push({record,offset}),()=>resets++);
  await tail.read(true);assert.equal(events.length,0);
  await appendFile(file,text.subarray(split));await tail.read();assert.equal(events[0].record.word,'Pokémon');
  const offsets:string[]=[];await new JsonlTail(file,(_,offset)=>offsets.push(offset),()=>{}).read(true);assert.equal(offsets[0],events[0].offset);
  await appendFile(file,'broken\n{"ok":true}\n');await tail.read();assert.equal(events.length,2);
  await writeFile(file,'{"reset":1}\n');await tail.read();assert.equal(resets,1);assert.equal(events[2].record.reset,1);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('watcher reports loss, revalidates replaced files and recovers without cross-workspace binding',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-discovery-'));
 const codexHome=join(dir,'codex'),claudeHome=join(dir,'claude'),date=new Date();
 const logs=join(codexHome,'sessions',String(date.getUTCFullYear()),String(date.getUTCMonth()+1).padStart(2,'0'),String(date.getUTCDate()).padStart(2,'0'));
 const records=(id:string,cwd:string)=>[
  {type:'session_meta',payload:{id,cwd,cli_version:meta.version,source:'vscode'}},
  {timestamp:new Date().toISOString(),type:'event_msg',payload:{type:'task_started',turn_id:id}},
 ];
 const events:any[]=[],states:string[]=[];
 const watcher=startTranscriptWatcher([dir],e=>events.push(e),{codexHome,claudeHome,poll:false,onState:(_,state)=>states.push(state!)});
 try{
  await mkdir(logs,{recursive:true});const file=join(logs,'session.jsonl');
  await writeFile(file,records('original-session',dir).map(r=>JSON.stringify(r)).join('\n')+'\n');
  await watcher.rescan();assert.equal(events.length,1);assert.equal(watcher.diagnostics.files,1);
  await rm(file);await watcher.rescan();assert.equal(states.at(-1),'unavailable');assert.equal(watcher.diagnostics.files,0);
  await writeFile(file,records('other-session',dir+'-other').map(r=>JSON.stringify(r)).join('\n')+'\n');
  await watcher.rescan();assert.equal(events.length,1);assert.equal(watcher.diagnostics.files,0);
  await writeFile(file,records('new-session',dir).map(r=>JSON.stringify(r)).join('\n')+'\n');
  await watcher.rescan();assert.equal(events.length,2);assert.notEqual(events[0].session,events[1].session);assert.equal(states.at(-1),'observing');
 }finally{watcher.dispose();await rm(dir,{recursive:true,force:true});}
});
