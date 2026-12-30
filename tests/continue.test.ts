import test from 'node:test';
import assert from 'node:assert/strict';
import {Stage,INTERVAL,type Company,type Picture} from '../src/stage';
import {Expedition,ACTIONS_PER_FLOOR,type ExpeditionState} from '../src/expedition';
import {TILE} from '../src/floor';
import type {Activity,Agent} from '../src/core';
import type {Pack,Species} from '../src/world';
import {dungeonData,moveData} from './fixtures';
const animation={file:'mon.png',w:16,h:16,rows:8,durations:[6],anchors:[[[8,8]]],hit:0};
const species=(id:string,dex:number):Species=>({id,name:id,dex,element:'normal',portrait:'mon.png',artists:[],portraitCredits:[],animations:Object.fromEntries(['Idle','Walk','Attack','Sleep','Hurt'].map(name=>[name,animation]))});
const WILD=[species('wild-0016',16),species('wild-0191',191),species('wild-0265',265),species('wild-0300',300)],SPRITES=[species('charmander',4),species('squirtle',7),species('eevee',133)];
const pack=():Pack=>({version:1,sprites:[...SPRITES],maps:[{id:'forest',name:'Forest',subtitle:'',file:'',width:480,height:312,credit:''}],moves:moveData(),dungeons:dungeonData()});
const agent=(id:string,activity:Activity,changes:Partial<Agent>={}):Agent=>({id,provider:'claude',attached:true,activity,attention:'none',outcome:'',ended:false,lastSeen:1_000_000,tools:{},started:0,finished:0,errors:0,erred:false,...changes});
const floor=(seed:number):ExpeditionState=>({dungeon:'tinywoods',floor:1,seed,size:'small'});
const company=(agents:Agent[],expedition?:ExpeditionState,changes:Partial<Company>={}):Company=>({agents,assignments:{a:'charmander',b:'squirtle',c:'eevee'},links:{},evidence:{},scene:'forest',expedition,still:false,...changes});
const stage=()=>new Stage(pack(),async()=>WILD,()=>{},()=>1_000_000);
const arrive=()=>new Promise(resolve=>setImmediate(resolve));
const copy=(picture:Picture):Picture=>JSON.parse(JSON.stringify(picture));
const team=[agent('a','delegating',{tools:{one:'delegating',two:'delegating'}}),agent('b','running'),agent('c','idle')];
const near=(one:{x:number;y:number},other:{x:number;y:number},who:string)=>assert.ok(Math.hypot(one.x-other.x,one.y-other.y)<=TILE,who+' moved from '+JSON.stringify(one)+' to '+JSON.stringify(other));
async function running(steps:number,agents=team){
 const first=stage();first.update(company(agents,floor(5)));await arrive();
 for(let n=0;n<steps;n++)first.step(INTERVAL);
 return first;
}
test('another stage continues the same floor with everyone where they stood',async()=>{
 for(const steps of [200,317,460]){
  const before=(await running(steps)).picture,next=stage();
  await next.resume(copy(before));next.update(company(team,floor(5)));
  const one=before.frame,other=next.picture.frame;
  assert.equal(other.floor,one.floor);assert.ok(other.at>=one.at);
  assert.deepEqual(other.members.map(({id,species,partnerOf})=>[id,species,partnerOf]),one.members.map(({id,species,partnerOf})=>[id,species,partnerOf]));
  assert.equal(other.members.length,4,'two agents and two helpers');
  assert.deepEqual(other.foes.map(({id,species,hits})=>[id,species,hits]),one.foes.map(({id,species,hits})=>[id,species,hits]));
  for(const member of one.members)near(member.p,other.members.find(({id})=>id===member.id)!.p,member.id);
  for(const foe of one.foes)near(foe.p,other.foes.find(({id})=>id===foe.id)!.p,'wild '+foe.id);
  assert.deepEqual(other.residents.map(({id,slot,p})=>[id,slot,p]),one.residents.map(({id,slot,p})=>[id,slot,p]));
 }
});
test('the dungeon goes on after it was continued',async()=>{
 const next=stage();await next.resume(copy((await running(200)).picture));next.update(company(team,floor(5)));
 const places=new Map<string,Set<string>>();let struck=0;
 for(let n=0;n<400;n++){
  next.step(INTERVAL);const {members,foes,noises}=next.frame(true);struck+=noises.filter(({cue})=>cue==='hit').length;
  for(const {id,tile} of [...members,...foes])places.set(String(id),(places.get(String(id))??new Set()).add(JSON.stringify(tile)));
 }
 assert.ok(struck>2,'hits: '+struck);assert.ok([...places.values()].filter(tiles=>tiles.size>1).length>5,'most of them walk');
 assert.equal(new Set(next.picture.frame.foes.map(({id})=>id)).size,next.picture.frame.foes.length,'new wild Pokémon get numbers of their own');
});
test('an error from before does not spring its trap again',async()=>{
 const wrong=[agent('b','running',{errors:2})],first=await running(20,[agent('b','running')]);first.update(company(wrong,floor(5)));
 let sprung=0;for(let n=0;n<200;n++){first.step(INTERVAL);sprung+=first.frame(true).noises.filter(({cue})=>cue==='trap').length;}
 assert.equal(sprung,1);
 const next=stage();await next.resume(copy(first.picture));next.update(company(wrong,floor(5)));
 for(let n=0;n<200;n++){next.step(INTERVAL);assert.ok(!next.frame(true).noises.some(({cue})=>cue==='trap'));}
});
test('a picture of a floor that this artwork lacks, or of no floor, starts normally',async()=>{
 const before=copy((await running(50)).picture);before.frame.floor=JSON.stringify({...floor(5),dungeon:'elsewhere'});
 for(const picture of [before,stage().picture]){
  const next=stage();await next.resume(copy(picture));assert.deepEqual(next.picture.frame.members,[]);
  next.update(company(team,floor(6)));await arrive();assert.ok(next.picture.frame.members.length);
 }
});
test('a stage that was used before takes over what the picture shows, not its own past',async()=>{
 const next=await running(50),empty=stage();empty.update(company([agent('c','idle')]));
 await next.resume(copy(empty.picture));const {members,foes,residents}=next.picture.frame;assert.deepEqual([members,foes,residents.map(({id})=>id)],[[],[],['c']]);
});
test('an expedition continues its journey instead of starting another',()=>{
 let clock=1_000_000;const make=()=>new Expedition(Math.random,()=>clock),working=(finished:number)=>[{id:'a',activity:'working' as const,lastSeen:clock,finished}];
 const first=make(),start=first.update(working(0),['tinywoods','elsewhere'])!;first.update(working(ACTIONS_PER_FLOOR-1),['tinywoods','elsewhere']);
 const next=make();next.continue(JSON.parse(JSON.stringify(first.journey)));clock+=1000;
 assert.deepEqual(next.update(working(ACTIONS_PER_FLOOR-1),['tinywoods','elsewhere']),start);
 const after=next.update(working(ACTIONS_PER_FLOOR),['tinywoods','elsewhere'])!;assert.deepEqual([after.dungeon,after.floor],[start.dungeon,2]);
});
