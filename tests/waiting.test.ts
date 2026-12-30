import test from 'node:test';
import assert from 'node:assert/strict';
import {GuildStore,type Agent,type Event} from '../src/core';
import {noticeFor,WaitingNotices} from '../src/waiting';
const MINUTE=60000,start=Date.now()-60*MINUTE;
let sequence=0;
const guild=()=>{
 const store=new GuildStore();
 const tell=(session:string,kind:Event['kind'],minute:number,extra:Partial<Event>={})=>store.apply({v:1,id:'e'+sequence++,session,provider:'claude',kind,at:start+minute*MINUTE,turn:'one',...extra},true);
 return {store,tell};
};
const at=(minute:number)=>start+minute*MINUTE;
test('an agent that waits for the chosen time is announced once',()=>{
 const {store,tell}=guild(),notices=new WaitingNotices();tell('claude:a','turn',0);tell('claude:a','approval',0,{tool:'t1'});
 const due=(minute:number)=>notices.due(store.snapshot(),5,()=>false,at(minute));
 assert.deepEqual(due(4),[]);
 assert.deepEqual(due(5),[{id:'claude:a',attention:'approval',minutes:5}]);
 assert.deepEqual(due(6),[],'the same request is not announced again');
 assert.equal(notices.unanswered,true);
 tell('claude:a','tool-end',7,{tool:'t1'});assert.deepEqual(due(20),[]);assert.equal(notices.unanswered,false,'an answer ends the wait');
 tell('claude:a','input',21,{tool:'t2'});assert.deepEqual(due(26),[{id:'claude:a',attention:'input',minutes:5}],'a new question is a new wait');
});
test('the wait counts from when you last looked at the window, and the notice still says when the agent asked',()=>{
 const {store,tell}=guild(),notices=new WaitingNotices();tell('claude:a','turn',0);tell('claude:a','approval',0,{tool:'t1'});
 assert.deepEqual(notices.due(store.snapshot(),5,()=>true,at(8)),[],'you are looking at it');
 assert.deepEqual(notices.due(store.snapshot(),5,()=>false,at(12)),[]);
 assert.deepEqual(notices.due(store.snapshot(),5,()=>false,at(13)),[{id:'claude:a',attention:'approval',minutes:13}]);
});
test('zero minutes, agents off the team, closed sessions, errors and finished turns announce nothing',()=>{
 const {store,tell}=guild();
 for(const id of ['a','b','c','d'])tell('claude:'+id,'turn',0);
 tell('claude:a','approval',0,{tool:'t1'});tell('claude:b','approval',0,{tool:'t1'});tell('claude:b','end',1);tell('claude:c','failure',0);tell('claude:d','finish',0);
 assert.deepEqual(new WaitingNotices().due(store.snapshot(),0,()=>false,at(30)),[]);
 store.detach('claude:a');assert.deepEqual(new WaitingNotices().due(store.snapshot(),5,()=>false,at(30)),[]);
});
test('other activity of the agent does not restart its wait',()=>{
 const {store,tell}=guild(),notices=new WaitingNotices();tell('claude:a','turn',0);tell('claude:a','approval',0,{tool:'t1'});
 notices.due(store.snapshot(),5,()=>false,at(0));tell('claude:a','tool-end',4,{tool:'t9'});
 assert.equal(notices.due(store.snapshot(),5,()=>false,at(5)).length,1);
});
test('the notice names the Pokémon, the client and the window, and nothing from the chat',()=>{
 const agents=[{id:'claude:a',provider:'claude'},{id:'codex:b',provider:'codex'}] as Agent[],names=new Map([['claude:a','Eevee']]);
 const notice=(...waiting:Parameters<typeof noticeFor>[0])=>noticeFor(waiting,agents,id=>names.get(id),'my-project');
 assert.deepEqual(notice({id:'claude:a',attention:'approval',minutes:5}),{title:'Eevee needs your approval',text:'Claude Code asked 5 minutes ago in my-project.'});
 assert.deepEqual(notice({id:'codex:b',attention:'input',minutes:1}),{title:'Codex needs your answer',text:'Codex asked 1 minute ago in my-project.'});
 assert.deepEqual(notice({id:'claude:a',attention:'approval',minutes:5},{id:'codex:b',attention:'input',minutes:6}),{title:'2 agents are waiting for you',text:'Eevee and Codex in my-project.'});
});
test('looking at one agent does not count for the others',()=>{
 const {store,tell}=guild(),notices=new WaitingNotices();for(const id of ['claude:a','claude:b']){tell(id,'turn',0);tell(id,'approval',0,{tool:'t1'});}
 assert.deepEqual(notices.due(store.snapshot(),5,id=>id==='claude:a',at(6)).map(({id})=>id),['claude:b']);
});
