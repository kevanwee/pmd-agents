import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {guildAddress} from '../src/link';
import {agent,report,storage} from './artwork-fixture';
import {openWindow} from './shared-fixture';
const secret='ab'.repeat(32);
const until=async(holds:()=>unknown,why:string,limit=8000)=>{const end=Date.now()+limit;while(!holds()&&Date.now()<end)await delay(5);assert.ok(holds(),why);};
function guild(t:TestContext){
 const address=guildAddress(secret,'1.2.0',randomUUID())!;
 return async(id:string,options:Parameters<typeof openWindow>[1]={})=>{const window=openWindow(id,options);t.after(()=>window.close());window.guild.join(address,secret);window.publish();await until(()=>['host','guest'].includes(window.guild.connection),id+' did not join');return window;};
}
const work=(...ids:string[])=>report(ids.map(id=>agent(id,'running')));
test('two windows show the same pictures of the same team',async t=>{
 const open=guild(t),one=await open('one',{own:work('claude:a')}),two=await open('two',{own:work('claude:b')});
 assert.deepEqual([one.guild.connection,two.guild.connection],['host','guest']);
 await until(()=>two.pictures.length>60&&two.guild.state.stage?.members.length===2,'no pictures');
 const mine=new Map(one.pictures.map(frame=>[frame.at,frame])),shared=two.pictures.filter(({at})=>mine.has(at));assert.ok(shared.length>50);
 for(const frame of shared)assert.deepEqual(frame,JSON.parse(JSON.stringify(mine.get(frame.at))));
 assert.deepEqual(two.guild.state.assignments,one.guild.state.assignments);assert.equal(new Set(Object.values(one.guild.state.assignments)).size,2);
});
test('a hidden window gets no moving pictures, and none move when nobody looks',async t=>{
 const open=guild(t),one=await open('one',{own:work('claude:a'),state:{watching:false,still:false,minimized:0,inUse:false,name:'',canComeForward:true,notifies:true}}),two=await open('two');
 await until(()=>two.pictures.length>10,'no pictures');assert.equal(one.pictures.length,0);
 two.view({watching:false});await delay(300);const {length}=two.pictures;await delay(300);assert.equal(two.pictures.length,length);
});
test('a Pokémon that only the other window has imported is looked up and kept',async t=>{
 const open=guild(t),learned:string[][]=[],learn=async(ids:string[],known:Map<string,string|number>)=>{learned.push(ids);await delay(50);for(const id of ids)known.set(id,700);};
 const one=await open('one',{own:work('claude:a'),learn}),two=await open('two',{own:work('claude:b'),remembered:{'claude:b':'sylveon'},learn});
 await until(()=>one.guild.state.assignments['claude:b'],'not in the guild');assert.equal(one.guild.state.assignments['claude:b'],'sylveon');
 two.guild.ask({type:'character',id:'claude:a',species:'sylveon-shiny'});await until(()=>two.guild.state.assignments['claude:a']==='sylveon-shiny','not changed for all');assert.ok(learned.length>=2);
});
test('requests from a guest reach the window that can do them',async t=>{
 const open=guild(t),one=await open('one',{own:work('claude:a')}),two=await open('two',{own:work('claude:b')});await until(()=>one.guild.state.agents.length===2&&two.guild.state.agents.length===2,'not merged');
 two.guild.ask({type:'focus',id:'claude:a'});await until(()=>one.orders.length,'no order');assert.deepEqual(one.orders,[{to:'one',from:'two',request:{type:'focus',id:'claude:a'}}]);
 one.guild.ask({type:'detach',id:'claude:b'});await until(()=>two.orders.length,'no order');assert.equal(two.orders[0].request.type,'detach');await until(()=>two.guild.state.agents.every(({id,attached})=>attached===(id==='claude:a')),'not removed');
});
test('a window that leaves the guild goes on alone with its own agents and the same Pokémon',async t=>{
 const open=guild(t),memory=storage(),one=await open('one',{own:work('claude:a')}),two=await open('two',{own:work('claude:b'),memory});
 await until(()=>two.guild.state.assignments['claude:b']&&two.guild.state.agents.length===2,'not merged');const {assignments}=two.guild.state;
 await two.guild.separate();two.publish();await until(()=>two.guild.connection==='alone'&&two.guild.state.agents.length===1,'still shared');
 assert.equal(two.guild.state.assignments['claude:b'],assignments['claude:b']);
 one.report(work('claude:a','claude:c'));await until(()=>one.guild.state.assignments['claude:c'],'the host stopped');
});
test('a guild without any connection works for one window',async t=>{
 const window=openWindow('one',{own:work('claude:a')});t.after(()=>window.close());window.guild.alone();window.publish();
 await until(()=>window.pictures.length>5,'no pictures');assert.equal(window.guild.connection,'alone');assert.equal(window.guild.state.assignments['claude:a'],'charmander');
});
