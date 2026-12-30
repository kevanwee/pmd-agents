import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCharacters,parseReport,parseRequest,parseWindow} from '../src/messages';
import {agent,place,report} from './artwork-fixture';
const wire=(value:unknown)=>JSON.parse(JSON.stringify(value));
const full=()=>report([agent('claude:a','running',{tools:{one:'running'},turn:'t1',latest:'running',attention:'approval',attentionTool:'one'}),agent('terminal:1','idle')],{
 links:{'claude:a':'terminal:1'},likelyLinks:{'claude:a':'terminal:1'},evidence:{'claude:a':{source:'transcript',version:'2.1.358',client:'VS Code',project:'app',workspace:'ab12',partial:true,connection:'observing'}},
 terminalNames:{'terminal:1':'Terminal 1'},journal:{'claude:a':[{at:5,kind:'tool-start',activity:'running',source:'hook'},{at:6,kind:'tool-end',failed:true,source:'hook'}]},openChats:['claude:a'],places:{'claude:a':place('app')}});
test('a report arrives as it was sent',()=>{const sent=wire(full());assert.deepEqual(parseReport(sent),sent);});
test('nothing but the known fields gets through',()=>{
 const sent=wire(full()),clean=wire(sent);sent.prompt='PRIVATE';sent.agents[0].prompt='PRIVATE';sent.evidence['claude:a'].cwd='PRIVATE';sent.journal['claude:a'][0].text='PRIVATE';sent.places['claude:a'].path='PRIVATE';
 assert.deepEqual(parseReport(sent),clean);
});
test('a report with wrong values is refused',()=>{
 const spoil:((sent:any)=>void)[]=[s=>{s.agents='many';},s=>{s.agents[0].id='a b';},s=>{s.agents[0].activity='dancing';},s=>{s.agents[0].attention='shout';},s=>{s.agents[0].lastSeen='now';},s=>{s.agents[0].errors=-1;},s=>{s.agents[0].tools.one='rm -rf';},s=>{s.agents[0].attached=1;},
  s=>{s.agents=Array.from({length:129},(_,n)=>({...s.agents[0],id:'claude:'+n}));},s=>{s.links['claude:a']={};},s=>{s.evidence['claude:a'].source='rumour';},s=>{s.journal['claude:a'][0].kind='song';},s=>{s.journal['claude:a']=Array(33).fill(s.journal['claude:a'][0]);},
  s=>{s.terminalNames['terminal:1']='x'.repeat(301);},s=>{s.openChats=[5];},s=>{s.places['claude:a'].name=7;},s=>{delete s.places;}];
 for(const [n,change] of spoil.entries()){const sent=wire(full());change(sent);assert.equal(parseReport(sent),undefined,'case '+n);}
 for(const other of [undefined,null,5,'text',[]])assert.equal(parseReport(other),undefined);
});
test('window states, requests and remembered Pokémon are checked too',()=>{
 const state={watching:true,still:false,minimized:0,inUse:true,name:'app',canComeForward:true,notifies:true};
 assert.deepEqual(parseWindow({...state,path:'PRIVATE'}),state);assert.equal(parseWindow({...state,watching:'yes'}),undefined);assert.equal(parseWindow({...state,name:'x'.repeat(301)}),undefined);
 for(const good of [{type:'attach',id:'claude:a'},{type:'detach',id:'claude:a'},{type:'focus',id:'claude:a'},{type:'link',id:'claude:a',terminal:''},{type:'link',id:'claude:a',terminal:'terminal:1'},{type:'character',id:'claude:a',species:'charmander-shiny'},{type:'scene',id:'forest'},{type:'artwork'}])assert.deepEqual(parseRequest({...good,extra:1}),good);
 for(const bad of [{type:'run',id:'claude:a'},{type:'focus'},{type:'link',id:'claude:a'},{type:'character',id:'claude:a',species:'../x'},{type:'scene',id:'../x'}])assert.equal(parseRequest(bad),undefined);
 assert.deepEqual(parseCharacters({'claude:a':'umbreon'}),{'claude:a':'umbreon'});assert.equal(parseCharacters({'claude:a':'../x'}),undefined);assert.equal(parseCharacters({'a b':'umbreon'}),undefined);
});
