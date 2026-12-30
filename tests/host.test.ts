import test from 'node:test';
import assert from 'node:assert/strict';
import {Host,type WindowState} from '../src/host';
import {GuildMemory} from '../src/guildMemory';
import {STAYS} from '../src/roll';
import {INTERVAL} from '../src/stage';
import {agent,DUNGEONS,forms,openStage,report,storage} from './artwork-fixture';
const view=(changes:Partial<WindowState>={}):WindowState=>({watching:true,still:false,minimized:0,inUse:false,name:'app',canComeForward:true,notifies:true,...changes});
const arrive=()=>new Promise(resolve=>setImmediate(resolve));
function start({favorites=['charmander','squirtle'],memory=storage()}:{favorites?:string[];memory?:ReturnType<typeof storage>}={}){
 let clock=1_000_000;const now=()=>clock,host=new Host({memory:new GuildMemory(memory),favorites:()=>favorites,forms:forms(),scene:'forest',now,random:()=>0});
 return {host,memory,pass:(ms:number)=>{clock+=ms;},now,open:()=>host.open(openStage(()=>{},now),DUNGEONS)};
}
const seen=(id:string,changes={})=>agent(id,'working',{lastSeen:1_000_000,...changes});
test('a new agent never takes a Pokémon that another window uses',()=>{
 const {host}=start();host.report('one',report([seen('claude:a')]));assert.equal(host.compose().assignments['claude:a'],'charmander');
 host.report('two',report([seen('claude:b'),seen('claude:c')]));const {assignments}=host.compose();
 assert.deepEqual([assignments['claude:a'],assignments['claude:b'],assignments['claude:c']],['charmander','squirtle','eevee'],'another form of the same species counts as taken');
});
test('a chat from a closed window keeps its Pokémon, a closed terminal frees it',()=>{
 const {host,pass}=start();host.report('one',report([seen('claude:a'),seen('terminal:1')]));host.compose();host.leave('one');pass(STAYS+1);
 host.report('two',report([seen('claude:b'),seen('claude:c')]));const {assignments}=host.compose();
 assert.deepEqual([assignments['claude:b'],assignments['claude:c']],['squirtle','eevee']);assert.equal(assignments['claude:a'],undefined,'only present agents are told');
 host.report('one',report([seen('claude:a')]));assert.equal(host.compose().assignments['claude:a'],'charmander');
});
test('what windows remember fills in what the guild does not know, and changes nobody',()=>{
 const memory=storage({characters:{'claude:a':'umbreon'}}),{host}=start({memory});
 host.adopt({'claude:a':'riolu','claude:b':'umbreon'});host.report('one',report([seen('claude:a'),seen('claude:b'),seen('claude:c')]));
 assert.deepEqual(host.compose().assignments,{'claude:a':'umbreon','claude:b':'umbreon','claude:c':'charmander'});
 assert.deepEqual(memory.kept.get('characters'),{'claude:a':'umbreon','claude:b':'umbreon','claude:c':'charmander'});
});
test('the memory keeps what another guild wrote, takes it into account, and has no terminals',async()=>{
 const memory=storage(),{host}=start({memory});host.report('one',report([seen('claude:a')]));host.compose();
 await memory.update('characters',{...memory.kept.get('characters') as object,'claude:other':'squirtle'});
 host.report('one',report([seen('claude:a'),seen('claude:b'),seen('terminal:1')]));const {assignments}=host.compose();
 assert.equal(assignments['claude:b'],'eevee');assert.ok(assignments['terminal:1']);
 assert.deepEqual(memory.kept.get('characters'),{'claude:a':'charmander','claude:other':'squirtle','claude:b':'eevee'});
});
test('another Pokémon is chosen for everyone, if the artwork has it',()=>{
 const {host}=start();host.report('one',report([seen('claude:a')]));host.compose();
 assert.deepEqual(host.ask('two',{type:'character',id:'claude:a',species:'riolu'}),[]);assert.equal(host.compose().assignments['claude:a'],'riolu');
 host.ask('two',{type:'character',id:'claude:a',species:'missing'});assert.equal(host.compose().assignments['claude:a'],'riolu');
});
test('removing an agent removes it in every window, also one that opens later, until it is added again',()=>{
 const memory=storage(),{host}=start({memory}),attached=()=>host.compose().agents.filter(one=>one.attached).map(({id})=>id);
 for(const window of ['one','two'])host.report(window,report([seen('claude:a')]));host.compose();
 const remove={type:'detach',id:'claude:a'} as const,add={type:'attach',id:'claude:a'} as const;
 assert.deepEqual(host.ask('two',remove),[{to:'one',from:'two',request:remove},{to:'two',from:'two',request:remove}]);
 host.report('late',report([seen('claude:a')]));assert.deepEqual(attached(),[]);assert.deepEqual(host.compose().removed,['claude:a']);assert.deepEqual(memory.kept.get('removed'),['claude:a']);
 assert.deepEqual(host.ask('late',add).map(({to})=>to),['one','two','late']);assert.deepEqual(attached(),['claude:a']);
});
test('focus and links go to the window that can do them',()=>{
 const {host}=start(),focus=(from:string,id='claude:a')=>host.ask(from,{type:'focus',id}).map(({to})=>to);
 host.report('one',report([seen('claude:a')]));host.report('two',report([seen('claude:a'),seen('terminal:2')]));host.report('three',report([seen('claude:c')]));host.compose();
 assert.deepEqual(focus('two'),['two']);assert.deepEqual(focus('three'),['one']);assert.deepEqual(focus('one','terminal:2'),['two']);assert.deepEqual(focus('one','claude:none'),[]);
 assert.deepEqual(host.ask('one',{type:'link',id:'claude:a',terminal:'terminal:2'}).map(({to})=>to),['two']);
 assert.deepEqual(host.ask('one',{type:'link',id:'claude:a',terminal:''}).map(({to})=>to),['one','two']);
 host.report('two',report([seen('claude:a'),seen('terminal:2')],{links:{'claude:a':'terminal:2'}}));host.compose();assert.deepEqual(focus('one'),['two']);
});
test('the Friend Area is the same for all, and new artwork is announced to all',()=>{
 const {host}=start();for(const id of ['one','two'])host.window(id,view());
 host.ask('two',{type:'scene',id:'beach'});assert.equal(host.compose().scene,'beach');
 assert.deepEqual(host.ask('one',{type:'artwork'}).map(({to})=>to),['one','two']);
});
test('the dungeon runs only while a window wants moving pictures',async()=>{
 const {host,open}=start();await open();host.report('one',report([seen('claude:a')]));
 host.window('one',view({watching:false}));host.window('two',view({watching:false}));host.compose();await arrive();
 assert.equal(host.step(INTERVAL),undefined);const paused=host.compose().stage!.at;
 host.window('two',view());host.window('one',view({still:true}));host.compose();
 assert.ok(host.step(INTERVAL)!.at>paused);assert.deepEqual(host.watchers,['two'],'the quiet window gets no moving pictures');
 host.window('two',view({watching:false}));host.compose();assert.equal(host.step(INTERVAL),undefined,'the only visible window is quiet');
});
test('one minimised window at a time shows the pop-out',()=>{
 const {host}=start(),popout=()=>host.compose().popout;host.window('one',view());host.window('two',view());assert.equal(popout(),undefined);
 host.window('two',view({minimized:5}));assert.equal(popout(),'two');host.window('one',view({minimized:9}));assert.equal(popout(),'two');
 host.window('two',view());assert.equal(popout(),'one');host.leave('one');assert.equal(popout(),undefined);
});
test('another window continues the guild where it was',async()=>{
 const first=start();await first.open();first.host.window('one',view());first.host.window('two',view());
 first.host.report('one',report([seen('claude:a'),seen('claude:z')]));first.host.report('two',report([seen('claude:b'),seen('terminal:2')]));first.host.compose();await arrive();
 for(let n=0;n<200;n++)first.host.step(INTERVAL);
 first.host.ask('one',{type:'detach',id:'claude:z'});first.host.ask('one',{type:'scene',id:'beach'});first.host.compose();
 const copy=JSON.parse(JSON.stringify(first.host.copy())),before=first.host.compose();
 const next=start();next.host.continue(copy);await next.open();next.host.window('two',view());next.host.report('two',report([seen('claude:b'),seen('terminal:2')]));const after=next.host.compose();
 assert.deepEqual(after.expedition,before.expedition);assert.deepEqual(after.assignments,before.assignments);assert.deepEqual([after.scene,after.removed],['beach',['claude:z']]);
 assert.deepEqual(after.stage!.members.map(({id,tile})=>[id,tile]),before.stage!.members.map(({id,tile})=>[id,tile]));
 next.pass(STAYS+1);assert.deepEqual(next.host.compose().agents.map(({id})=>id).sort(),['claude:b','terminal:2']);
});
