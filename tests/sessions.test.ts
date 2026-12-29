import test from 'node:test';
import assert from 'node:assert/strict';
import {Sessions} from '../src/sessions';
import type {Event} from '../src/core';
import {normalize} from '../src/provider';
import {TranscriptParser} from '../src/transcripts';
let seq=0;
const e=(session:string,kind:Event['kind'],extra:Partial<Event>={}):Event=>({v:1,id:'event-'+(++seq),session,provider:session.startsWith('terminal')?'terminal':'codex',kind,at:Date.now(),...extra});
test('explicit detach survives direct hook events and requires deliberate reattach',()=>{
 const s=new Sessions();s.receive(e('codex:a','session'),true,{source:'hook'});s.detach('codex:a');
 s.receive(e('codex:a','turn'),true,{source:'hook'});assert.equal(s.store.agents.get('codex:a')!.attached,false);
 s.attach('codex:a');assert.equal(s.store.agents.get('codex:a')!.attached,true);
});
test('linking requires attached live sources; terminal closure never ends its agent',()=>{
 const s=new Sessions();s.receive(e('codex:a','session'),false,{source:'transcript'});s.receive(e('terminal:a','session'),true,{source:'terminal'});
 assert.equal(s.link('codex:a','terminal:a'),false);s.attach('codex:a');assert.equal(s.link('codex:a','terminal:a'),true);
 assert.equal(s.link('terminal:a','codex:a'),false);
 s.receive(e('terminal:a','end'),true,{source:'terminal'});assert.equal(s.links.size,0);assert.equal(s.store.agents.get('codex:a')!.ended,false);
});
test('hooks override transcript history; newer activity restores a stale hook connection',()=>{
 const s=new Sessions(),now=Date.now();
 s.receive(e('codex:a','tool-start',{tool:'old',turn:'log-turn',activity:'editing',at:now}),false,{source:'transcript'},now);
 s.attach('codex:a');
 s.receive(e('codex:a','tool-start',{tool:'hook',activity:'reading',at:now+1}),true,{source:'hook'},now+1);
 assert.deepEqual(Object.keys(s.store.agents.get('codex:a')!.tools),['hook']);
 s.receive(e('codex:a','finish',{at:now}),false,{source:'transcript'},now+130000);
 assert.equal(s.evidence.get('codex:a')!.source,'hook');
 s.receive(e('codex:a','tool-start',{tool:'recovered',turn:'new',at:now+130000}),false,{source:'transcript'},now+130000);
 assert.equal(s.evidence.get('codex:a')!.source,'transcript');assert.equal(s.evidence.get('codex:a')!.partial,true);
 assert.deepEqual(Object.keys(s.store.agents.get('codex:a')!.tools),['recovered']);assert.equal(s.store.agents.get('codex:a')!.attached,true);
});
test('with hooks installed, the transcript still supplies errors, failures and interruptions',()=>{
 const start=()=>{
  const s=new Sessions(),parser=new TranscriptParser({provider:'claude',id:'chat',cwd:'x',version:'2.1.358',client:'x'});let clock=Date.now()-60000,line=0;
  const hook=(hook_event_name:string,extra={})=>{clock+=50;const event=normalize('claude',{session_id:'chat',hook_event_name,...extra})!;s.receive({...event,at:clock},true,{source:'hook'},clock);};
  const log=(type:string,content:unknown,extra={},ago=0)=>{clock+=50;for(const event of parser.parse({type,sessionId:'chat',uuid:'prompt',timestamp:new Date(clock-ago).toISOString(),...extra,message:{role:type,content}},String(line++)))s.receive(event,false,{source:'transcript',workspace:'w'},clock);};
  const result=(tool:string,is_error:boolean)=>log('user',[{type:'tool_result',tool_use_id:tool,is_error,content:'x'}]);
  hook('UserPromptSubmit');log('user','hello');for(const tool of ['one','two'])hook('PreToolUse',{tool_name:'Bash',tool_use_id:tool});
  return {hook,log,result,agent:()=>s.store.snapshot()[0],source:()=>[...s.evidence.values()][0].source};
 };
 const failed=start();failed.result('one',true);assert.deepEqual([failed.agent().errors,failed.agent().finished,Object.keys(failed.agent().tools).length,failed.source()],[1,1,1,'hook']);
 failed.result('unknown',true);failed.result('two',false);assert.deepEqual([failed.agent().errors,Object.keys(failed.agent().tools).length],[1,1],'hooks report the rest');
 failed.hook('PostToolUse',{tool_name:'Bash',tool_use_id:'two'});assert.deepEqual([failed.agent().errors,failed.agent().finished,failed.agent().activity],[1,2,'working']);
 const interruption=[{type:'text',text:'[Request interrupted by user]'}],interrupted=start();
 interrupted.log('user',interruption,{},10000);assert.equal(interrupted.agent().outcome,'','an interruption from before the last hook is history');
 interrupted.log('user',interruption);assert.deepEqual([interrupted.agent().outcome,interrupted.agent().activity],['interrupted','idle']);
 interrupted.hook('UserPromptSubmit');assert.deepEqual([interrupted.agent().outcome,interrupted.agent().activity],['','working']);
 const broken=start();broken.log('assistant',[{type:'text',text:'x'}],{isApiErrorMessage:true});assert.deepEqual([broken.agent().outcome,broken.agent().attention],['failed','error']);
});
test('connection loss and recovery preserve observed outcome and never invent success',()=>{
 const s=new Sessions();s.receive(e('codex:a','turn'),false,{source:'transcript'});s.mark('codex:a','unavailable');
 assert.equal(s.store.agents.get('codex:a')!.outcome,'');s.pauseTranscripts();assert.equal(s.evidence.get('codex:a')!.connection,'paused');
 s.receive(e('codex:a','tool-start',{tool:'fresh'}),false,{source:'transcript'});assert.equal(s.evidence.get('codex:a')!.connection,'observing');
});
test('duplicate source-switch events cannot clear concurrent tools',()=>{
 const s=new Sessions(),hook=e('codex:a','tool-start',{tool:'a'});
 s.receive(e('codex:a','turn'),false,{source:'transcript'});s.receive(hook,true,{source:'hook'});
 s.receive(e('codex:a','tool-start',{tool:'b'}),true,{source:'hook'});s.receive(hook,true,{source:'hook'});
 assert.deepEqual(Object.keys(s.store.agents.get('codex:a')!.tools).sort(),['a','b']);
});
test('detaching a parent removes its children without closing any provider',()=>{
 const s=new Sessions();s.receive(e('codex:a','session'),true,{source:'hook'});s.receive(e('codex:b','session',{parent:'codex:a'}),false,{source:'hook'});
 assert.equal(s.store.agents.get('codex:b')!.attached,true);s.detach('codex:a');
 assert.equal(s.store.agents.get('codex:b')!.attached,false);assert.equal(s.store.agents.get('codex:b')!.ended,false);
});
test('auto-attach spawns discovered sessions by default, releases only its own and respects exclusions',()=>{
 const s=new Sessions(['codex:excluded']);
 s.receive(e('codex:hooked','session'),false,{source:'hook'});s.receive(e('codex:excluded','turn'),false,{source:'hook'});s.receive(e('codex:manual','turn'),false,{source:'transcript'});s.attach('codex:manual');
 s.autoAttach(true);
 assert.equal(s.store.agents.get('codex:hooked')!.attached,true);assert.equal(s.membership.get('codex:hooked'),'auto');
 assert.equal(s.store.agents.get('codex:excluded')!.attached,false,'removed sessions stay excluded');assert.equal(s.membership.get('codex:manual'),'manual');
 s.autoAttach(false);
 assert.equal(s.store.agents.get('codex:hooked')!.attached,false);assert.equal(s.membership.has('codex:hooked'),false);assert.equal(s.store.agents.get('codex:manual')!.attached,true);
 s.mark('codex:manual','unavailable');s.receive(e('codex:lost','turn'),false,{source:'transcript'});s.mark('codex:lost','unavailable');s.autoAttach(true);
 assert.equal(s.store.agents.get('codex:lost')!.attached,false,'a source that is not observing is not spawned');
});
test('a subagent of a removed session stays away too',()=>{
 const s=new Sessions(['codex:gone']);
 for(const parent of ['codex:gone','codex:here'])s.receive(e(parent+':child','turn',{parent}),false,{source:'transcript',workspace:'w'});
 s.autoConnect(new Set(['w']));s.autoAttach(true);
 assert.equal(s.store.agents.get('codex:gone:child')!.attached,false);assert.equal(s.store.agents.get('codex:here:child')!.attached,true);
});
test('workspace evidence upgrades an auto-attached hook; a direct startup binds it to its window',()=>{
 const s=new Sessions(),now=Date.now();
 s.receive(e('claude:a','turn',{at:now}),false,{source:'hook'},now);s.autoAttach(true);
 assert.equal(s.membership.get('claude:a'),'auto');
 s.receive(e('claude:a','turn',{at:now-1}),false,{source:'transcript',workspace:'eligible'},now);
 s.autoConnect(new Set(['eligible']));s.autoAttach(false);
 assert.equal(s.store.agents.get('claude:a')!.attached,true);assert.equal(s.membership.get('claude:a'),'workspace');
 s.receive(e('claude:a','session'),true,{source:'hook'});s.autoConnect(new Set());
 assert.equal(s.store.agents.get('claude:a')!.attached,true);assert.equal(s.membership.get('claude:a'),'window');
});
