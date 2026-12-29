import test from 'node:test';
import assert from 'node:assert/strict';
import {GuildStore,helpersOf,status,validEvent,type Agent,type Event,normalize} from 'dungeon-engine/agents';
import {frameAt} from 'dungeon-engine/dungeon';
import {slots,clearPath,walkable} from '../src/world';
let seq=0;
const event=(kind:Event['kind'],extra:Partial<Event>={}):Event=>({v:1,id:'e'+(++seq),session:'codex:one',provider:'codex',kind,at:Date.now(),...extra});
test('a command that is still open stays confirmed for as long as Claude Code lets one run',()=>{
 const minutes=60000,open:Agent={id:'a',provider:'claude',attached:true,activity:'running',attention:'none',outcome:'',ended:false,lastSeen:0,tools:{t:'running'},started:1,finished:0,errors:0,erred:false};
 assert.equal(status(open,9*minutes),'Running command');assert.equal(status(open,11*minutes),'Status unconfirmed');
 assert.equal(status({...open,tools:{}},3*minutes),'Status unconfirmed');
});
test('parallel tools do not end the turn when one completes',()=>{
 const s=new GuildStore();s.apply(event('turn'),true);
 s.apply(event('tool-start',{tool:'a',activity:'editing'}));s.apply(event('tool-start',{tool:'b',activity:'reading'}));
 s.apply(event('tool-end',{tool:'a'}));assert.equal(s.snapshot()[0].activity,'reading');
 s.apply(event('tool-end',{tool:'b'}));assert.equal(s.snapshot()[0].activity,'working');
 assert.equal(s.snapshot()[0].outcome,'');
 s.apply(event('finish'));assert.equal(status(s.snapshot()[0]),'Turn finished');
});
test('duplicate and reordered tool events cannot restart a completed tool',()=>{
 const s=new GuildStore(),start=event('tool-start',{tool:'a',turn:'t'});
 s.apply(event('tool-end',{tool:'a',turn:'t'}));s.apply(start);s.apply(start);
 assert.deepEqual(s.snapshot()[0].tools,{});
 s.apply(event('finish',{turn:'t'}));s.apply(event('tool-start',{tool:'b',turn:'t'}));
 assert.equal(s.snapshot()[0].outcome,'finished');
});
test('attention is separate from activity; stale activity does not succeed',()=>{
 const s=new GuildStore();s.apply(event('tool-start',{tool:'a',activity:'editing'}));s.apply(event('approval'));
 const a=s.snapshot()[0];assert.equal(a.activity,'editing');assert.equal(status(a),'Approval needed');
 a.lastSeen-=180000;assert.equal(status(a),'Status unconfirmed');assert.equal(a.outcome,'');
});
test('unbound sources remain candidates until explicitly attached',()=>{
 const s=new GuildStore();s.apply(event('session'));assert.equal(s.snapshot()[0].attached,false);
 s.attach('codex:one');assert.equal(s.snapshot()[0].attached,true);
});
test('an unrelated tool finishing does not dismiss another tool approval',()=>{
 const s=new GuildStore();s.apply(event('tool-start',{tool:'a'}));s.apply(event('approval',{tool:'b'}));
 s.apply(event('tool-end',{tool:'a'}));assert.equal(s.snapshot()[0].attention,'approval');
 s.apply(event('tool-start',{tool:'b'}));assert.equal(s.snapshot()[0].attention,'none');
});
test('late events cannot revive a closed session',()=>{
 const s=new GuildStore();s.apply(event('end'));s.apply(event('tool-start',{tool:'a'}));
 assert.equal(status(s.snapshot()[0]),'Session closed');
});
test('a closed subagent is back at work when it gets another message, and only then',()=>{
 const s=new GuildStore(),at=Date.now()-1000,child=(kind:Event['kind'],after:number,extra={})=>s.apply(event(kind,{session:'claude:one:child',parent:'claude:one',at:at+after,...extra}));
 child('turn',0);child('end',100);
 assert.equal(child('tool-end',110,{tool:'a'}),false);assert.equal(child('turn',50),false,'an older start arrived late');
 assert.equal(status(s.snapshot()[0]),'Session closed');
 child('turn',200);assert.equal(status(s.snapshot()[0]),'Working');
 child('end',300);assert.equal(status(s.snapshot()[0]),'Session closed');
});
test('late tool ends without turn IDs do not restart a finished turn',()=>{
 const s=new GuildStore();s.apply(event('tool-start',{tool:'a'}));s.apply(event('finish'));
 assert.equal(s.apply(event('tool-end',{tool:'a'})),false);assert.equal(s.snapshot()[0].activity,'idle');
 assert.equal(s.snapshot()[0].outcome,'finished');
});
test('observed generation refreshes activity without dismissing attention or inventing completion',()=>{
 const s=new GuildStore();s.apply(event('pulse'));assert.equal(s.snapshot()[0].activity,'working');
 s.apply(event('input'));s.apply(event('pulse'));assert.equal(s.snapshot()[0].attention,'input');assert.equal(s.snapshot()[0].outcome,'');
 s.apply(event('finish'));s.apply(event('pulse'));assert.equal(s.snapshot()[0].activity,'idle');assert.equal(s.snapshot()[0].outcome,'finished');
});
test('hook normalization drops raw prompts, paths, arguments and outputs',()=>{
 const a=normalize('codex',{session_id:'private-session',hook_event_name:'PreToolUse',tool_name:'apply_patch',tool_use_id:'tool-a',turn_id:'turn-a',tool_input:{command:'secret'},cwd:'private-folder',prompt:'private-prompt'});
 assert.ok(a);assert.equal(a.activity,'editing');assert.ok(validEvent(a));
 const text=JSON.stringify(a);for(const forbidden of ['secret','private','apply_patch','tool-a','turn-a'])assert.ok(!text.includes(forbidden));
 assert.equal(normalize('claude',{session_id:'s',hook_event_name:'Notification',notification_type:'other'}),undefined);
});
test('child hooks retain parent identity without sharing session ID',()=>{
 const p=normalize('codex',{session_id:'s',hook_event_name:'SessionStart'})!;
 const c=normalize('codex',{session_id:'s',agent_id:'child',hook_event_name:'SubagentStart'})!;
 assert.equal(c.parent,p.session);assert.notEqual(c.session,p.session);
});
test('wire contract rejects extra private fields, invalid tools and timestamps',()=>{
 assert.equal(validEvent({...event('session'),prompt:'secret'}),false);
 assert.equal(validEvent(event('tool-start')),false);
 assert.equal(validEvent(event('session',{at:NaN})),false);
 assert.equal(validEvent(event('session')),true);
});
test('tool names decide the category and nothing else does',()=>{
 const categories={reading:['Read','Grep','Glob'],editing:['Edit','Write','MultiEdit','NotebookEdit','apply_patch'],running:['Bash','PowerShell','exec','shell','shell_command','exec_command'],browsing:['WebFetch','WebSearch','web_search','web_fetch'],planning:['TodoWrite','TaskCreate','TaskUpdate','update_plan'],delegating:['Task','Agent','spawn_agent'],working:['Skill','mcp__browser__click','']};
 for(const [activity,names] of Object.entries(categories))for(const tool_name of names){
  const start=normalize('claude',{session_id:'s',hook_event_name:'PreToolUse',tool_use_id:'t',tool_name})!;
  assert.equal(start.activity,activity,tool_name);assert.ok(validEvent(start));
 }
});
test('with several tools open the most telling one shows',()=>{
 const s=new GuildStore(),order=['editing','running','browsing','reading','planning','delegating'] as const,labels=['Editing','Running command','Searching the web','Reading / searching','Updating its plan','Working with a helper'];
 for(const activity of order)s.apply(event('tool-start',{tool:activity,activity}));
 for(const [n,activity] of order.entries()){const a=s.snapshot()[0];assert.equal(a.activity,activity);assert.equal(status(a),labels[n]);s.apply(event('tool-end',{tool:activity}));}
 assert.equal(s.snapshot()[0].activity,'working');
});
test('an agent counts what it started, finished and got wrong',()=>{
 const s=new GuildStore(),counts=()=>{const {started,finished,errors,latest}=s.snapshot()[0];return [started,finished,errors,latest];};
 s.apply(event('turn'));assert.deepEqual(counts(),[0,0,0,undefined]);
 s.apply(event('tool-start',{tool:'a',activity:'reading'}));assert.deepEqual(counts(),[1,0,0,'reading']);
 s.apply(event('tool-end',{tool:'a',failed:true}));s.apply(event('tool-end',{tool:'a',failed:true}));assert.deepEqual(counts(),[1,1,1,'reading'],'a repeated end counts once');
 s.apply(event('tool-end',{tool:'unseen'}));assert.deepEqual(counts(),[1,1,1,'reading']);
 s.apply(event('tool-end',{tool:'item',activity:'editing'}));assert.deepEqual(counts(),[2,1,1,'editing'],'only its end was seen');
 s.resetObservation('codex:one');assert.deepEqual(counts(),[0,0,0,'editing']);
});
test('a reported error shows until the agent carries on',()=>{
 for(const next of [event('pulse'),event('tool-start',{tool:'b'}),event('turn')]){
  const s=new GuildStore();s.apply(event('turn'));s.apply(event('tool-start',{tool:'a',activity:'running'}));s.apply(event('tool-end',{tool:'a',failed:true}));
  assert.equal(status(s.snapshot()[0]),'Tool reported an error');s.apply(event('approval'));assert.equal(status(s.snapshot()[0]),'Approval needed');
  s.apply({...next,id:'n'+next.id});assert.equal(s.snapshot()[0].erred,false);
 }
 const s=new GuildStore();s.apply(event('tool-start',{tool:'a'}));s.apply(event('tool-end',{tool:'a',failed:true}));s.apply(event('finish'));assert.equal(status(s.snapshot()[0]),'Turn finished');
 assert.equal(validEvent(event('tool-start',{tool:'a',failed:true})),false);assert.equal(validEvent({...event('tool-end',{tool:'a'}),failed:'text'}),false);assert.ok(validEvent(event('tool-end',{tool:'a',failed:true})));
});
test('an older event without a turn does not count again',()=>{
 const s=new GuildStore(),now=Date.now(),tool=(kind:'tool-start'|'tool-end',at:number,extra={})=>event(kind,{tool:'a',at,...extra}),counts=()=>{const [a]=s.snapshot();return [a.started,a.finished,a.errors,a.activity];};
 s.apply(event('turn',{turn:'t',at:now-900}));s.apply(tool('tool-start',now-800,{turn:'t'}));s.apply(tool('tool-end',now-700,{turn:'t',failed:true}));s.apply(event('pulse',{turn:'t',at:now-600}));
 const before=counts();s.apply(tool('tool-start',now-800));s.apply(tool('tool-end',now-700,{failed:true}));
 assert.deepEqual(before,[1,1,1,'working']);assert.deepEqual(counts(),before);
});
test('helpers are open calls that no reported subagent accounts for',()=>{
 const s=new GuildStore(),count=()=>{const team=s.snapshot();return helpersOf(team[0],team);};
 s.apply(event('turn'));assert.equal(count(),0);s.apply(event('tool-start',{tool:'r',activity:'reading'}));assert.equal(count(),0);
 for(const [n,tool] of ['a','b','c','d','e'].entries()){s.apply(event('tool-start',{tool,activity:'delegating'}));assert.equal(count(),Math.min(3,n+1));}
 for(const tool of ['a','b','c'])s.apply(event('tool-end',{tool}));assert.equal(count(),2);
 s.apply(event('turn',{session:'codex:child',parent:'codex:one'}));assert.equal(count(),0);
 s.apply(event('end',{session:'codex:child'}));assert.equal(count(),0,'its call closes a moment later');
});
test('a subagent is at work from the moment it starts',()=>{
 const s=new GuildStore();s.apply(normalize('claude',{session_id:'s',agent_id:'child',hook_event_name:'SubagentStart'})!);assert.equal(s.snapshot()[0].activity,'working');
});
test('meadow positions avoid the tree and routes stay within clearing',()=>{
 for(const p of slots){assert.ok(walkable(p));assert.ok(clearPath(p,p));}
 assert.equal(walkable({x:230,y:230}),false);
 assert.equal(clearPath({x:130,y:220},{x:330,y:220}),false);
 assert.equal(clearPath({x:116,y:218},{x:106,y:223}),true);
});
test('native durations run at 60 ticks per second',()=>{
 const a={file:'',w:20,h:20,rows:1,durations:[6,12],anchors:[],hit:0};
 assert.equal(frameAt(a,99),0);assert.equal(frameAt(a,101),1);assert.equal(frameAt(a,301),0);
});
