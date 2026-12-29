import test from 'node:test';
import assert from 'node:assert/strict';
import {matchLinks,type Shell} from '../src/choices';
import {Sessions} from '../src/sessions';
import type {Event} from '../src/core';
let seq=0;
const e=(session:string,kind:Event['kind'],extra:Partial<Event>={}):Event=>({v:1,id:'choice-'+(++seq),session,provider:session.startsWith('terminal')?'terminal':'codex',kind,at:Date.now(),...extra});
const shell=(name:string,pid:number,editor=1):Shell=>({name,pid,editor});
test('an agent attached by hand is attached again after a reload',()=>{
 const before=new Sessions();before.receive(e('codex:a','session'),false,{source:'transcript'});before.attach('codex:a');
 const after=new Sessions([],before.chosen());after.receive(e('codex:a','turn'),false,{source:'transcript'});after.receive(e('codex:b','turn'),false,{source:'transcript'});
 assert.equal(after.store.agents.get('codex:a')!.attached,true);assert.equal(after.membership.get('codex:a'),'manual');
 assert.equal(after.store.agents.get('codex:b')!.attached,false,'A chat that nobody chose stays out');
});
test('a choice is still remembered when its chat has not come back yet',()=>{
 const after=new Sessions([],['codex:a']);after.receive(e('codex:b','session'),false,{source:'transcript'});after.attach('codex:b');
 assert.deepEqual(after.chosen(),['codex:a','codex:b']);
});
test('detaching an agent forgets that it was chosen',()=>{
 const s=new Sessions([],['codex:a']);s.receive(e('codex:a','session'),false,{source:'transcript'});s.detach('codex:a');
 assert.deepEqual(s.chosen(),[]);assert.equal(s.store.agents.get('codex:a')!.attached,false);
});
test('agents that joined on their own are not remembered as chosen',()=>{
 const s=new Sessions();s.receive(e('codex:a','session'),true,{source:'hook'});s.receive(e('codex:b','session'),false,{source:'transcript'});s.autoAttach(true);
 assert.deepEqual(s.chosen(),[]);
});
test('the same shell under the same VS Code is a certain match, whatever it is called now',()=>{
 assert.deepEqual(matchLinks({'codex:a':shell('powershell',42)},new Map([['terminal:x',shell('claude',42)],['terminal:y',shell('powershell',43)]])),{certain:{'codex:a':'terminal:x'},likely:{}});
});
test('after a restart a terminal with the same name is only a likely match',()=>{
 assert.deepEqual(matchLinks({'codex:a':shell('build',42)},new Map([['terminal:x',shell('build',42,2)],['terminal:y',shell('powershell',43,2)]])),{certain:{},likely:{'codex:a':'terminal:x'}},'A process number from another VS Code run proves nothing');
});
test('two terminals with the same name give no match at all',()=>{
 assert.deepEqual(matchLinks({'codex:a':shell('powershell',42)},new Map([['terminal:x',shell('powershell',50,2)],['terminal:y',shell('powershell',51,2)]])),{certain:{},likely:{}});
});
