import test from 'node:test';
import assert from 'node:assert/strict';
import {Roll,STAYS,TRUSTED,workspaceNames,type Place,type Report} from '../src/roll';
import {isUncertain} from '../src/guild';
import type {Agent} from '../src/core';
const agent=(id:string,changes:Partial<Agent>={}):Agent=>({id,provider:id.startsWith('terminal')?'terminal':'claude',attached:true,activity:'working',attention:'none',outcome:'',ended:false,lastSeen:Date.now(),tools:{},started:0,finished:0,errors:0,erred:false,...changes});
const place=(name:string,parent='projects'):Place=>({key:parent+'/'+name,name,parent});
const report=(agents:Agent[],changes:Partial<Report>={}):Report=>({agents,links:{},likelyLinks:{},evidence:Object.fromEntries(agents.map(({id})=>[id,{source:'transcript',connection:'observing'}])),terminalNames:{},journal:{},openChats:[],places:{},...changes});
const nobody=new Set<string>();
const start=()=>{let clock=1000;const roll=new Roll(()=>clock);return {roll,pass:(ms:number)=>{clock+=ms;},ids:()=>roll.team(nobody).agents.map(({id})=>id).sort()};};
test('the guild holds the agents of every window, each once',()=>{
 const {roll,ids}=start();
 roll.report('one',report([agent('claude:a'),agent('terminal:1')],{terminalNames:{'terminal:1':'Terminal 1'},places:{'claude:a':place('app')},openChats:['claude:a']}));
 roll.report('two',report([agent('claude:a'),agent('claude:b')],{places:{'claude:b':place('site')},journal:{'claude:b':[{at:1,kind:'turn',source:'hook'}]}}));
 assert.deepEqual(ids(),['claude:a','claude:b','terminal:1']);
 const team=roll.team(nobody);
 assert.deepEqual(team.homes,{'claude:a':['one','two'],'claude:b':['two'],'terminal:1':['one']});
 assert.deepEqual(team.places,{'claude:a':place('app'),'claude:b':place('site')});assert.deepEqual(team.openChats,['claude:a']);
 assert.equal(team.terminalNames['terminal:1'],'Terminal 1');assert.equal(team.journal['claude:b'].length,1);
});
test('the window whose terminal runs the agent comes first',()=>{
 const {roll}=start();roll.report('one',report([agent('claude:a')]));
 roll.report('two',report([agent('claude:a'),agent('terminal:2')],{links:{'claude:a':'terminal:2'}}));
 const team=roll.team(nobody);assert.deepEqual(team.homes['claude:a'],['two','one']);assert.equal(team.links['claude:a'],'terminal:2');
});
test('an agent keeps its source while another window counts differently',()=>{
 const {roll}=start(),errors=()=>roll.team(nobody).agents[0].errors;
 roll.report('one',report([agent('claude:a',{errors:2,lastSeen:10})]));assert.equal(errors(),2);
 roll.report('two',report([agent('claude:a',{errors:0,lastSeen:20})]));assert.equal(errors(),2);
 roll.report('one',report([agent('claude:a',{errors:3,lastSeen:30})]));assert.equal(errors(),3);
 roll.report('one',report([agent('claude:a',{errors:3,attached:false})]));assert.equal(errors(),0);
});
test('hooks know more than transcripts, and a window that observes knows more than one that lost sight',()=>{
 const {roll}=start(),source=()=>roll.team(nobody).agents[0].errors;
 roll.report('one',report([agent('claude:a',{errors:1})]));assert.equal(source(),1);
 roll.report('two',report([agent('claude:a',{errors:2})],{evidence:{'claude:a':{source:'hook',connection:'observing'}}}));assert.equal(source(),2);
 roll.report('two',report([agent('claude:a',{errors:2})],{evidence:{'claude:a':{source:'hook',connection:'paused'}}}));assert.equal(source(),1);
});
test('attached in one window is in the guild, removed is in none',()=>{
 const {roll}=start(),attached=(removed:string[])=>roll.team(new Set(removed)).agents.filter(one=>one.attached).map(({id})=>id);
 roll.report('one',report([agent('claude:a',{attached:false})]));roll.report('two',report([agent('claude:a'),agent('claude:a:helper',{parent:'claude:a'})]));
 assert.deepEqual(attached([]),['claude:a','claude:a:helper']);assert.deepEqual(attached(['claude:a']),[]);assert.deepEqual(attached(['claude:a:helper']),['claude:a']);
});
test('agents of a closed window stay a while, marked as not observed, and then leave',()=>{
 const {roll,pass,ids}=start();roll.report('one',report([agent('claude:a')]));roll.report('two',report([agent('claude:b')]));
 roll.leave('one');pass(STAYS-1);const team=roll.team(nobody);
 assert.deepEqual(ids(),['claude:a','claude:b']);assert.deepEqual(team.homes['claude:a'],[]);
 const lost=team.agents.find(({id})=>id==='claude:a')!;assert.equal(isUncertain(lost,team.evidence),true);assert.equal(isUncertain(team.agents.find(({id})=>id==='claude:b')!,team.evidence),false);
 pass(1);assert.deepEqual(ids(),['claude:b']);
});
test('a reloaded window takes its agents back',()=>{
 const {roll,pass,ids}=start();roll.report('one',report([agent('claude:a'),agent('terminal:1')]));roll.leave('one');pass(3000);
 roll.report('again',report([agent('claude:a'),agent('terminal:1')]));const team=roll.team(nobody);
 assert.equal(team.agents.length,2);assert.ok(team.agents.every(one=>!isUncertain(one,team.evidence)));assert.deepEqual(team.homes['claude:a'],['again']);
 pass(STAYS);assert.deepEqual(ids(),['claude:a','terminal:1']);
});
test('a new host starts with the last team and marks nobody during the change',()=>{
 const {roll,pass,ids}=start();roll.carry(report([agent('claude:a'),agent('claude:b')]));
 const marked=()=>{const team=roll.team(nobody);return team.agents.filter(one=>isUncertain(one,team.evidence)).map(({id})=>id);};
 assert.deepEqual(marked(),[]);roll.report('two',report([agent('claude:b')]));pass(TRUSTED);assert.deepEqual(marked(),['claude:a']);
 pass(STAYS);assert.deepEqual(ids(),['claude:b']);
});
test('workspaces are named only when there are several, with the parent folder where names repeat',()=>{
 const places={a:place('app','one'),b:place('app','one'),c:place('site','one'),d:place('app','two')};
 assert.deepEqual(workspaceNames(places,['a','b']),{});
 assert.deepEqual(workspaceNames(places,['a','c','x']),{a:'app',c:'site'});
 assert.deepEqual(workspaceNames(places,['a','c','d']),{a:'one/app',c:'site',d:'two/app'});
});
