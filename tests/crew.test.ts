import test from 'node:test';
import assert from 'node:assert/strict';
import {Crew,sceneOf,OUT_OF_SIGHT,LINGER,TRAP_TIME,WARP_TIME,faintLength,type Member,type Noise,type Seen} from '../src/crew';
import {generateFloor,tileAt,TILE,GROUND,POOL,type Floor} from '../src/floor';
import type {Activity,Agent} from '../src/core';
import type {Pack,Species} from '../src/world';
import {movesFor} from '../src/moves';
import {dungeonData,moveData} from './fixtures';
const animation={file:'mon.png',w:16,h:16,rows:8,durations:[6],anchors:[[[8,8]]],hit:0};
const species=(id:string,dex:number,extra:string[]=[]):Species=>({id,name:id,dex,element:'normal',portrait:'mon.png',artists:[],portraitCredits:[],animations:Object.fromEntries(['Idle','Walk','Attack','Sleep','Hurt',...extra].map(name=>[name,animation]))});
const WILD=[species('wild-0016',16),species('wild-0191',191),species('wild-0265',265)];
const pack=(changes:Partial<Pack>={}):Pack=>({version:1,sprites:[],maps:[],moves:moveData(),dungeons:dungeonData(),wild:WILD,...changes});
const eevee=species('eevee',133,['LookUp','Nod']),charmander=species('charmander',4),squirtle=species('squirtle',7);
const agent=(id:string,activity:Activity,changes:Partial<Agent>={}):Agent=>({id,provider:'claude',attached:true,activity,attention:'none',outcome:'',ended:false,lastSeen:0,tools:{},started:0,finished:0,errors:0,erred:false,...changes});
const entry=(id:string,activity:Activity,mon=eevee,changes:Partial<Agent>={},uncertain=false,helpers=0)=>({agent:agent(id,activity,changes),species:mon,uncertain,helpers});
const leading=(helpers:number,activity:Activity='delegating',changes:Partial<Agent>={})=>entry('a',activity,eevee,changes,false,helpers);
const apart=(one:Member,other:Member)=>Math.max(Math.abs(one.tile.x-other.tile.x),Math.abs(one.tile.y-other.tile.y));
const start=(seed=1,changes:Partial<Pack>={},floor=generateFloor(seed,'small'),wild=WILD.slice(0,2))=>({floor,crew:new Crew(floor,'water',pack(changes),wild)});
const run=(crew:Crew,milliseconds:number,each:()=>void=()=>{})=>{for(let time=0;time<milliseconds;time+=50){crew.step(50);each();}};
const roomOf=(floor:Floor,member:Member)=>floor.rooms.findIndex(r=>member.tile.x>=r.x&&member.tile.x<r.x+r.w&&member.tile.y>=r.y&&member.tile.y<r.y+r.h);
const key=(tile:{x:number;y:number})=>tile.x+':'+tile.y;

test('every observed state has its scene',()=>{
 const scene=(activity:Activity,changes:Partial<Agent>={},uncertain=false)=>{const s=sceneOf(agent('a',activity,changes),uncertain);return [s.place,s.act,s.stance,s.faded].join(' ');};
 assert.equal(scene('idle'),'base rest ordinary false');
 assert.equal(scene('working'),'dungeon explore ordinary false');
 assert.equal(scene('reading'),'dungeon scout ordinary false');
 assert.equal(scene('editing'),'dungeon battle ordinary false');
 assert.equal(scene('running'),'dungeon battle strong false');
 assert.equal(scene('browsing'),'dungeon browse ordinary false');assert.equal(scene('planning'),'dungeon plan ordinary false');assert.equal(scene('delegating'),'dungeon explore ordinary false');
 for(const attention of ['approval','input'] as const){assert.equal(scene('running',{attention}),'dungeon wait strong false');assert.equal(scene('idle',{attention}),'base wait ordinary false');}
 assert.equal(scene('idle',{attention:'error',outcome:'failed'}),'base wait ordinary false');
 assert.equal(scene('editing',{},true),'dungeon wait ordinary true');assert.equal(scene('idle',{},true),'base wait ordinary true');
});
test('an agent enters by the stairs, explores several rooms and leaves by the stairs',()=>{
 const {floor,crew}=start();
 crew.sync([entry('a','idle')]);assert.equal(crew.members.size,0,'resting agents stay at the base');
 crew.sync([entry('a','working')]);
 const member=crew.members.get('a')!,rooms=new Set<number>();
 assert.deepEqual(member.tile,floor.stairs);
 run(crew,40000,()=>rooms.add(roomOf(floor,member)));rooms.delete(-1);
 assert.ok(rooms.size>=3,'visited '+rooms.size);assert.equal(member.foe,undefined);
 crew.sync([entry('a','idle')]);assert.equal(member.leaving,true);assert.ok(crew.members.has('a'),'it walks out');
 run(crew,20000);assert.equal(crew.members.size,0);
});
test('reading keeps an agent in one room, looking around between short walks',()=>{
 const {floor,crew}=start();crew.sync([entry('a','reading')]);
 const member=crew.members.get('a')!,rooms=new Set<number>(),actions=new Set<string>(),tiles=new Set<string>();
 run(crew,20000,()=>{rooms.add(roomOf(floor,member));actions.add(member.action);tiles.add(key(member.tile));});
 assert.equal(rooms.size,1);assert.deepEqual([...actions].sort(),['LookUp','Walk']);assert.ok(tiles.size>5);
});
const beside=(member:Member,tiles:number)=>assert.deepEqual([member.foe!.tile.x-member.tile.x,member.foe!.tile.y-member.tile.y],[tiles,0]);
const gap=(one:{x:number;y:number},other:{x:number;y:number})=>Math.max(Math.abs(one.x-other.x),Math.abs(one.y-other.y));
test('every room has wild Pokémon before anyone arrives, clear of the stairs, doorways and each other',()=>{
 for(let seed=0;seed<40;seed++)for(const size of ['small','large'] as const){
  const {floor,crew}=start(seed,{},generateFloor(seed,size)),tiles=crew.foes.map(foe=>foe.tile);
  for(const room of floor.rooms)if(floor.stairs.x<room.x||floor.stairs.x>=room.x+room.w||floor.stairs.y<room.y||floor.stairs.y>=room.y+room.h)assert.ok(tiles.some(t=>t.x>room.x&&t.x<room.x+room.w-1&&t.y>room.y&&t.y<room.y+room.h-1),'seed '+seed+' has an empty room');
  for(const [n,tile] of tiles.entries()){assert.ok(gap(tile,floor.stairs)>2);for(const other of tiles.slice(n+1))assert.ok(gap(tile,other)>2,'seed '+seed);}
 }
});
test('an agent walks to a wild Pokémon that was already there and fights it',()=>{
 for(let seed=0;seed<20;seed++){
  const {crew}=start(seed),standing=new Set(crew.foes);crew.sync([entry('a','editing',charmander)]);
  const member=crew.members.get('a')!;let walked=0;for(let n=0;!member.foe&&n<400;n++){crew.step(50);walked+=Number(member.walking);}
  assert.ok(walked>5,'seed '+seed+' walked '+walked);assert.ok(standing.has(member.foe!),'seed '+seed);beside(member,1);
  const {tile,p}=member.foe!;crew.step(50);assert.deepEqual([member.foe!.tile,member.foe!.p],[tile,p],'it holds still, seed '+seed);
 }
});
test('a replacement arrives away from everyone, and the next fight is somewhere else',()=>{
 for(let seed=0;seed<10;seed++){
  const {crew}=start(seed);crew.sync([entry('a','running',charmander),entry('b','working')]);const known=new Set(crew.foes),count=known.size,fights=new Set<string>();let arrived=0;
  run(crew,60000,()=>{
   for(const foe of crew.foes)if(!known.has(foe)){known.add(foe);arrived++;for(const m of crew.members.values())assert.ok(gap(foe.tile,m.tile)>=OUT_OF_SIGHT-1,'seed '+seed);}
   const {foe}=crew.members.get('a')!;if(foe)fights.add(key(foe.tile));
  });
  assert.ok(arrived>=2,'seed '+seed+' '+arrived);assert.ok(fights.size>=3);assert.ok(crew.foes.length>=count/2&&crew.foes.length<=count+2,'seed '+seed+' '+crew.foes.length+' of '+count);
 }
});
test('however many agents fight, no wild Pokémon ever appears within sight of one',()=>{
 for(const [size,count] of [['small',1],['small',2],['medium',5],['large',12]] as const)for(let seed=0;seed<6;seed++){
  const {crew}=start(seed,{},generateFloor(seed,size));crew.sync(Array.from({length:count},(_,n)=>entry('m'+n,n%3?'editing':'browsing',charmander)));
  const known=new Set(crew.foes);
  run(crew,60000,()=>{for(const foe of crew.foes)if(!known.has(foe)){known.add(foe);for(const m of crew.members.values())assert.ok(gap(foe.tile,m.tile)>=OUT_OF_SIGHT-1,count+' agents, seed '+seed+': '+gap(foe.tile,m.tile)+' tiles away');}});
 }
});
test('with nobody left to fight an agent looks through the rooms until it meets the next one',()=>{
 for(let seed=0;seed<10;seed++){
  const {floor,crew}=start(seed);crew.foes=[];crew.sync([entry('a','editing',charmander)]);const member=crew.members.get('a')!,rooms=new Set<number>();
  run(crew,2000);assert.equal(member.foe,undefined);assert.equal(member.walking,true,'seed '+seed);
  let fought=false;run(crew,60000,()=>{rooms.add(roomOf(floor,member));fought||=!!member.foe;});assert.ok(rooms.size>1&&fought,'seed '+seed);
 }
});
const indoors=(floor:Floor,{x,y}:{x:number;y:number})=>floor.rooms.findIndex(r=>x>r.x&&x<r.x+r.w-1&&y>r.y&&y<r.y+r.h-1);
test('wild Pokémon walk around their rooms and now and then to another one',()=>{
 for(let seed=0;seed<10;seed++){
  const {floor,crew}=start(seed);crew.sync([entry('a','planning')]);
  const from=new Map(crew.foes.map(foe=>[foe,{tile:key(foe.tile),room:indoors(floor,foe.tile),p:foe.p}])),strolled=new Set<unknown>(),moved=new Set<unknown>();
  run(crew,60000,()=>{
   assert.equal(new Set(crew.foes.map(({tile})=>key(tile))).size,crew.foes.length,'nobody shares a tile, seed '+seed);
   for(const foe of crew.foes){
    const before=from.get(foe)!,step=Math.hypot(foe.p.x-before.p.x,foe.p.y-before.p.y);before.p=foe.p;
    assert.ok(step<3,'seed '+seed+' jumps '+step);assert.equal(foe.action,step?'Walk':'Idle');assert.equal(tileAt(floor,foe.tile.x,foe.tile.y),GROUND);
    if(key(foe.tile)!==before.tile)strolled.add(foe);if(indoors(floor,foe.tile)>=0&&indoors(floor,foe.tile)!==before.room)moved.add(foe);
   }
  });
  assert.ok(strolled.size>=crew.foes.length-1,'seed '+seed+' strolled '+strolled.size+' of '+crew.foes.length);assert.ok(moved.size>0,'seed '+seed+' nobody changed rooms');
 }
});
test('a wild Pokémon that is still standing answers with a move of its own, and its opponent flinches but never faints',()=>{
 const {crew}=start(1,{},undefined,WILD);crew.sync([entry('a','editing',charmander)]);
 const member=crew.members.get('a')!,actions=new Set<string>(),turns:string[]=[];let answered=0;
 run(crew,60000,()=>{
  actions.add(member.action);const foe=member.foe,turn=member.play?'agent':foe?.play?'wild':'';
  assert.ok(!(member.play&&foe?.play),'they take turns');
  if(foe?.play){const own=movesFor(foe.species!,moveData())!;assert.ok([...own.ordinary,...own.strong].some(({name})=>name===foe.play!.move.name));assert.equal(foe.direction,6);}
  if(turn&&turn!==turns.at(-1)){turns.push(turn);if(turn==='wild')answered++;}
 });
 assert.ok(answered>=4,turns.join());assert.ok(actions.has('Hurt'));assert.ok(!actions.has('Faint'));assert.equal(member.leaving,false);assert.equal(member.trap,false);
});
test('an answer stops at once when the agent needs you or does something else',()=>{
 for(const next of [entry('a','running',charmander,{attention:'approval'}),entry('a','planning',charmander)]){
  const {crew}=start();crew.sync([entry('a','running',charmander)]);const member=crew.members.get('a')!;
  for(let n=0;!member.foe?.play&&n<1000;n++)crew.step(50);
  const foe=member.foe!;assert.ok(foe.play);crew.sync([next]);crew.step(50);assert.equal(foe.play,undefined);assert.equal(member.foe,undefined);assert.notEqual(foe.action,'Attack');
 }
});
test('no wild Pokémon stops on an agent that is standing still, not even in a corridor',()=>{
 for(let seed=33;seed<40;seed++){
  const {crew}=start(seed);crew.sync([entry('a','running',charmander),entry('b','editing')]);const together=new Map<string,number>();
  run(crew,60000,()=>{for(const m of crew.members.values())for(const foe of crew.foes){
   const pair=m.id+foe.id,near=!m.walking&&Math.hypot(m.p.x-foe.p.x,m.p.y-foe.p.y)<12;together.set(pair,near?(together.get(pair)??0)+50:0);
   assert.ok(together.get(pair)!<=700,'seed '+seed+' '+m.id);
  }});
 }
});
test('nobody walks through a wild Pokémon that is in a room',()=>{
 for(let seed=0;seed<20;seed++){
  const {floor,crew}=start(seed);crew.sync([entry('a','working'),entry('b','running',charmander),entry('c','reading')]);
  run(crew,30000,()=>{for(const m of crew.members.values())for(const foe of crew.foes)if(indoors(floor,foe.tile)>=0)assert.ok(Math.hypot(m.p.x-foe.p.x,m.p.y-foe.p.y)>12,'seed '+seed+' '+m.id);});
 }
});
test('commands and edits each go through several moves, and carry on on the next floor',()=>{
 const moves=moveData(),extra=Object.fromEntries(Array.from({length:8},(_,n)=>['HIT_'+n,{...moves.moves.SCRATCH,name:'Hit '+n,power:4+n}]));Object.assign(moves.moves,extra);moves.learnsets['0004']=Object.keys(extra);
 const seen=new Map<string,Seen>(),used=(activity:Activity,time:number)=>{
  const {floor}=start(),crew=new Crew(floor,'water',pack({moves}),WILD,seen),names:string[]=[];crew.sync([entry('a',activity,charmander)]);crew.settle();
  let last:unknown;run(crew,time,()=>{const move=crew.members.get('a')!.play?.move;if(move&&move!==last)names.push(move.name);last=move;});return names;
 };
 assert.deepEqual(new Set(used('running',30000)),new Set(['Hit 5','Hit 6','Hit 7']));assert.equal(new Set(used('editing',60000)).size,5);
 seen.clear();const [first,next]=[used('running',4000),used('running',4000)];assert.notEqual(first[0],next[0]);
});
test('edits use ordinary moves and commands the strongest, on ground with the foe beside it',()=>{
 const {crew}=start();crew.sync([entry('a','editing',charmander)]);
 const member=crew.members.get('a')!,moves=new Set<string>();
 run(crew,20000,()=>{if(member.play)moves.add(member.play.move.name);});
 assert.deepEqual([...moves].sort(),['Ember','Scratch']);
 while(!member.foe)crew.step(50);beside(member,1);assert.equal(member.direction,2);assert.deepEqual(member.p,{x:member.tile.x*TILE+TILE/2,y:member.tile.y*TILE+TILE/2});
 moves.clear();crew.sync([entry('a','running',charmander)]);run(crew,3000);
 run(crew,12000,()=>{if(member.play)moves.add(member.play.move.name);});assert.deepEqual([...moves],['Flamethrower']);
});
test('a tool that overlaps another shows what the agent is most busy with',()=>{
 const {crew}=start();crew.sync([entry('a','running',charmander,{tools:{one:'reading',two:'running'}})]);
 assert.equal(crew.members.get('a')!.scene.act,'battle');
});
test('a tool that is over before anyone could see it still gets its scene',()=>{
 const {floor,crew}=start();crew.sync([entry('a','working')]);run(crew,3000);crew.sync([entry('a','working',eevee,{started:1,finished:1,latest:'reading'})]);
 const member=crew.members.get('a')!;let looked=0;const rooms=new Set<number>();
 assert.equal(member.scene.act,'explore','the label keeps to the truth');
 run(crew,8000,()=>{if(member.action==='LookUp'){looked+=50;rooms.add(roomOf(floor,member));}});
 assert.ok(looked>=LINGER-100&&looked<LINGER+1300,'looked around for '+looked);assert.equal(rooms.size,1);
 run(crew,5000);run(crew,8000,()=>assert.notEqual(member.action,'LookUp','it went back to exploring'));
});
test('of many quick tools only the newest shows',()=>{
 const {crew}=start();crew.sync([entry('a','working',charmander)]);run(crew,2000);
 for(let n=1;n<=20;n++){crew.sync([entry('a','working',charmander,{started:n,latest:n===20?'editing':n%2?'reading':'browsing'})]);run(crew,50);}
 const member=crew.members.get('a')!,moves=new Set<string>(),distances=new Set<number>();
 run(crew,12000,()=>{if(member.play){moves.add(member.play.move.name);distances.add(member.foe?member.foe.tile.x-member.tile.x:1);}});
 assert.deepEqual([[...moves],[...distances]],[['Ember'],[1]]);assert.equal(member.foe,undefined);assert.equal(member.play,undefined);
});
test('an open tool replaces a lingering scene, and needing you stops it at once',()=>{
 const {crew}=start();crew.sync([entry('a','working')]);run(crew,2000);
 crew.sync([entry('a','editing',charmander,{started:1,latest:'editing'})]);const member=crew.members.get('a')!;let fought=false;run(crew,6000,()=>{fought||=!!member.foe;});assert.ok(fought);
 crew.sync([entry('a','reading',charmander,{started:2,latest:'reading'})]);run(crew,3000);assert.equal(member.foe,undefined);
 crew.sync([entry('a','working',charmander,{started:3,latest:'running'})]);run(crew,1500);
 crew.sync([entry('a','working',charmander,{started:4,latest:'running',attention:'approval'})]);crew.step(50);
 assert.deepEqual([member.walking,member.play,member.foe,member.action],[false,undefined,undefined,'Idle']);
});
test('tools from before an agent was first seen do not linger',()=>{
 const seen=new Map<string,Seen>(),floor=generateFloor(1,'small'),crew=new Crew(floor,'water',pack(),WILD,seen);
 crew.sync([entry('a','working',charmander,{started:50,latest:'editing'})]);const member=crew.members.get('a')!;
 run(crew,15000,()=>assert.equal(member.foe,undefined));assert.equal(seen.get('a')!.started,50);
 crew.sync([entry('a','idle',charmander,{started:50}),entry('b','idle',eevee,{started:3})]);assert.equal(seen.get('b')!.started,3,'also at base');
 crew.sync([]);assert.equal(seen.size,0);
});
test('web searches use the long-range move from afar, or look up',()=>{
 for(let seed=0;seed<30;seed++){
  const {floor,crew}=start(seed);crew.sync([entry('a','browsing',charmander),entry('b','browsing')]);const [a,b]=[...crew.members.values()],moves=new Set<string>(),actions=new Set<string>();
  run(crew,6000);run(crew,6000,()=>{if(a.play)moves.add(a.play.move.name);if(a.foe)beside(a,3);actions.add(b.action);});
  assert.deepEqual([...moves],['Ember'],'seed '+seed);for(let n=0;n<4;n++)if(a.foe)assert.equal(tileAt(floor,a.tile.x+n,a.tile.y),GROUND);
  assert.deepEqual([...actions],['LookUp']);assert.equal(b.foe,undefined);assert.equal(tileAt(floor,b.tile.x,b.tile.y),GROUND);
 }
});
test('a plan update stops the agent and it nods',()=>{
 const {crew}=start();crew.sync([entry('a','working')]);run(crew,3000);crew.sync([entry('a','planning')]);run(crew,1500);
 const member=crew.members.get('a')!,at=key(member.tile);run(crew,4000,()=>assert.deepEqual([member.action,key(member.tile),member.direction,member.walking],['Nod',at,0,false]));
 crew.sync([entry('a','planning',charmander)]);run(crew,300);assert.equal(member.action,'Idle');
});
const traps=(crew:Crew,milliseconds:number)=>{
 const member=crew.members.get('a')!,seen:{at:number;length:number}[]=[];let time=0,last=false;
 run(crew,milliseconds,()=>{time+=50;if(member.trap){if(!last)seen.push({at:time,length:0});seen.at(-1)!.length+=50;assert.deepEqual([member.action,member.walking,member.play],['Hurt',false,undefined]);}last=member.trap;});
 return seen;
};
test('a reported error sets off one trap, then the agent carries on',()=>{
 const {crew}=start();crew.sync([entry('a','working')]);run(crew,2000);const member=crew.members.get('a')!;
 crew.sync([entry('a','working',eevee,{errors:3})]);const [trap,...more]=traps(crew,8000);
 assert.ok(trap.at<=500&&Math.abs(trap.length-TRAP_TIME)<=50,JSON.stringify(trap));assert.deepEqual(more,[],'errors that arrive together share it');
 const at=key(member.tile);run(crew,6000);assert.notEqual(key(member.tile),at);
 crew.sync([entry('a','working',eevee,{errors:4})]);assert.equal(traps(crew,8000).length,1,'the next error has its own');
});
test('a trap waits for the current move, and for you',()=>{
 const {crew}=start();crew.sync([entry('a','running',charmander)]);crew.settle();const member=crew.members.get('a')!;run(crew,400);assert.ok(member.play);
 crew.sync([entry('a','running',charmander,{errors:1})]);let moving=0;while(member.play&&moving<5000){assert.equal(member.trap,false);crew.step(50);moving+=50;}
 assert.ok(moving>500);assert.equal(traps(crew,4000).length,1);
 crew.sync([entry('a','running',charmander,{errors:2,attention:'approval'})]);assert.deepEqual(traps(crew,4000),[]);
 crew.sync([entry('a','running',charmander,{errors:2})]);assert.equal(traps(crew,4000).length,1);
});
test('an error right before the turn ends is shown before the agent leaves',()=>{
 const {crew}=start();crew.sync([entry('a','working')]);run(crew,3000);
 crew.sync([entry('a','idle',eevee,{errors:1,outcome:'finished'})]);assert.equal(traps(crew,3000).length,1);run(crew,20000);assert.equal(crew.members.size,0);
});
test('old errors, a fresh start and Quiet set off no trap',()=>{
 const {crew}=start();crew.sync([entry('a','working',eevee,{errors:9})]);assert.deepEqual(traps(crew,3000),[]);
 crew.sync([entry('a','working',eevee,{errors:2})]);assert.deepEqual(traps(crew,3000),[]);
 crew.sync([entry('a','working',eevee,{errors:3})]);crew.settle(true);assert.deepEqual(traps(crew,3000),[]);
});
test('an error on the way to another floor sets off its trap there, once',()=>{
 for(const changes of [{},{attention:'approval'}] as Partial<Agent>[]){
  const seen=new Map<string,Seen>(),floors=[1,2,3].map(seed=>new Crew(generateFloor(seed,'small'),'water',pack(),WILD,seen));
  floors[0].sync([entry('a','working')]);run(floors[0],3000);if(changes.attention)floors[0].sync([entry('a','working',eevee,{...changes,errors:1})]);
  floors[1].sync([entry('a','working',eevee,{...changes,errors:1})]);floors[1].settle();
  if(changes.attention){assert.deepEqual(traps(floors[1],2000),[]);floors[1].sync([entry('a','working',eevee,{errors:1})]);}
  assert.equal(traps(floors[1],4000).length,1);
  floors[2].sync([entry('a','working',eevee,{errors:1})]);floors[2].settle();assert.deepEqual(traps(floors[2],3000),[]);
 }
});
test('an error that arrives with a new prompt keeps a fading agent fully visible',()=>{
 const {crew}=start();crew.sync([entry('a','working',actor)]);run(crew,3000);crew.sync([ended('interrupted','none')]);run(crew,400);const member=crew.members.get('a')!;assert.ok(member.opacity<1);
 crew.sync([entry('a','working',actor,{errors:1})]);run(crew,1500,()=>assert.deepEqual([member.opacity,member.lift],[1,0]));
});
const ENDINGS=[['failed','error','Faint'],['interrupted','none','Rotate']] as const,actor=species('actor',4,['Faint','Rotate']);
actor.animations.Faint={...animation,durations:[60]};
const ended=(outcome:'failed'|'interrupted',attention:'error'|'none',mon=actor)=>entry('a','idle',mon,{outcome,attention});
test('a failed turn faints and an interrupted one warps, wherever the agent is',()=>{
 for(const [outcome,attention,action] of ENDINGS)for(const [activity,changes] of [['working',{}],['editing',{}],['working',{attention:'approval'}]] as [Activity,Partial<Agent>][]){
  const {crew}=start();crew.sync([entry('a',activity,actor,changes)]);run(crew,6500);const member=crew.members.get('a')!;
  crew.sync([ended(outcome,attention)]);for(let time=0;member.play&&time<5000;time+=50)crew.step(50);
  const at={...member.p};let opacity=1;const length=outcome==='failed'?faintLength(actor):WARP_TIME;
  for(let time=50;time<length;time+=50){crew.step(50);assert.ok(crew.members.has('a'));assert.deepEqual([member.p,member.action],[at,action]);assert.ok(member.opacity<=opacity);opacity=member.opacity;}
  assert.ok(opacity<.4,outcome+' '+opacity);assert.equal(member.lift>0,outcome==='interrupted');run(crew,100);assert.equal(crew.members.size,0);
 }
});
test('an ending over a pool stays there, and a sprite without the poses still ends',()=>{
 const swimmer=species('squirtle',7);let tried=0;
 for(let seed=0;seed<40&&tried<2;seed++){
  const {crew}=start(seed);crew.sync([entry('a','working',swimmer)]);const member=crew.members.get('a')!;for(let time=0;time<30000&&!member.overPool;time+=50)crew.step(50);
  if(!member.overPool)continue;const [outcome,attention]=ENDINGS[tried++],at={...member.p};
  crew.sync([ended(outcome,attention,swimmer)]);crew.step(50);assert.deepEqual([member.p,member.overPool,member.action],[at,true,outcome==='failed'?'Hurt':'Idle']);run(crew,1500);assert.equal(crew.members.size,0);
 }
 assert.equal(tried,2);
});
test('a new prompt during either ending carries on from the same spot, fully visible',()=>{
 for(const [outcome,attention] of ENDINGS){
  const {crew}=start();crew.sync([entry('a','working',actor)]);run(crew,3000);const member=crew.members.get('a')!;
  crew.sync([ended(outcome,attention)]);run(crew,outcome==='failed'?faintLength(actor)-100:500);assert.ok(member.opacity<1);const at={...member.p};
  crew.sync([entry('a','working',actor)]);crew.step(50);assert.equal(crew.members.get('a'),member);assert.deepEqual([member.opacity,member.lift],[1,0]);assert.ok(Math.hypot(member.p.x-at.x,member.p.y-at.y)<=5);
  run(crew,4000);assert.notDeepEqual(member.p,at);
  crew.sync([ended(outcome,attention)]);run(crew,300);crew.sync([entry('a','idle',actor,{outcome:'finished'})]);run(crew,100);assert.equal(member.opacity,1);run(crew,20000);assert.equal(crew.members.size,0);
 }
});
test('in Quiet a failed or interrupted agent is simply gone',()=>{
 for(const [outcome,attention] of ENDINGS){const {crew}=start();crew.sync([entry('a','working',actor)]);crew.sync([ended(outcome,attention)]);crew.settle();assert.equal(crew.members.size,0);}
});
test('a partner arrives by the stairs, follows, and leaves when its call closes',()=>{
 for(let seed=0;seed<20;seed++){
  const {floor,crew}=start(seed);crew.sync([entry('a','working')]);run(crew,3000);crew.sync([leading(1)]);
  assert.deepEqual([...crew.members.keys()],['a','a>1']);const [a,partner]=[...crew.members.values()];
  assert.equal(partner.partnerOf,'a');assert.deepEqual(partner.tile,floor.stairs);assert.notEqual(partner.species.dex,eevee.dex);
  let caught=0;while(apart(a,partner)>2&&caught<30000){crew.step(50);caught+=50;}assert.ok(caught<30000,'seed '+seed);run(crew,2000);
  run(crew,40000,()=>{assert.ok(apart(a,partner)<=3,'seed '+seed+' fell behind '+apart(a,partner));assert.equal(partner.foe,undefined);});
  crew.sync([leading(0,'working')]);assert.equal(partner.leaving,true);run(crew,20000);assert.deepEqual([...crew.members.keys()],['a']);
 }
});
test('a partner leaves with its agent, stays near it while it waits, and goes at once when it is detached',()=>{
 const {crew}=start();crew.sync([leading(2)]);run(crew,8000);assert.equal(crew.members.size,3);
 crew.sync([leading(2,'delegating',{attention:'approval'})]);run(crew,4000);const [a,...partners]=[...crew.members.values()];
 for(const partner of partners){assert.ok(apart(a,partner)<=3);assert.notEqual(partner.scene.act,'wait');}assert.notEqual(partners[0].species.dex,partners[1].species.dex);
 crew.sync([leading(0,'idle',{outcome:'finished'})]);run(crew,20000);assert.equal(crew.members.size,0);
 crew.sync([leading(1)]);run(crew,3000);crew.sync([]);assert.equal(crew.members.size,0);
});
test('a subagent with a card follows its parent and shows its own actions',()=>{
 const {crew}=start(3),child=(activity:Activity)=>entry('child',activity,charmander,{parent:'a'});
 crew.sync([entry('a','working'),child('working')]);run(crew,4000);const [a,follower]=[...crew.members.values()];
 run(crew,20000,()=>assert.ok(apart(a,follower)<=3));assert.equal(follower.partnerOf,undefined);assert.equal(follower.scene.act,'explore');
 crew.sync([entry('a','working'),child('editing')]);let fought=false;run(crew,8000,()=>{fought||=!!follower.foe;});assert.ok(fought);
 crew.sync([entry('a','idle'),child('working')]);run(crew,15000);assert.deepEqual([...crew.members.keys()],['child']);const rooms=new Set<string>();run(crew,20000,()=>rooms.add(key(follower.tile)));assert.ok(rooms.size>8,'it explores alone');
});
test('partners and wild opponents are never the same species, nor a teammate\'s',()=>{
 const {crew}=start();crew.sync([leading(1),entry('b','editing',charmander)]);
 for(let round=0;round<3;round++)run(crew,10000,()=>{const partner=crew.members.get('a>1')!,foe=crew.members.get('b')!.foe;if(foe)assert.notEqual(foe.species?.dex,partner.species.dex);});
 const taken=crew.members.get('a>1')!.species;crew.sync([leading(1),entry('b','editing',taken)]);assert.notEqual(crew.members.get('a>1')!.species.dex,taken.dex);
 const none=start(1,{wild:[]},undefined,[]);none.crew.sync([leading(2)]);assert.equal(none.crew.members.size,1);
});
test('a partner makes way at once for the subagent it stood in for',()=>{
 const {crew}=start();crew.sync([leading(1)]);run(crew,3000);assert.ok(crew.members.has('a>1'));
 crew.sync([leading(0),entry('child','working',charmander,{parent:'a'})]);assert.deepEqual([...crew.members.keys()],['a','child']);
});
test('settling puts partners beside their agent',()=>{
 for(let seed=0;seed<20;seed++){const {crew}=start(seed);crew.sync([entry('child','working',charmander,{parent:'a'}),leading(2)]);crew.settle();const a=crew.members.get('a')!;
  assert.equal(new Set([...crew.members.values()].map(m=>key(m.tile))).size,4);for(const member of crew.members.values())assert.ok(apart(a,member)<=2,'seed '+seed);}
});
test('a wild Pokémon faints after three hits and another arrives',()=>{
 const {crew}=start();crew.sync([entry('a','editing',charmander)]);crew.settle();
 const member=crew.members.get('a')!,seen:string[]=[];let hits=0,last='';
 run(crew,25000,()=>{
  const state=member.foe?key(member.foe.tile)+' '+member.foe.state:'gone';
  if(state!==last){seen.push(state);if(state.endsWith('hurt')&&seen.filter(s=>s==='gone').length===0)hits++;last=state;}
 });
 assert.equal(hits,3,seen.join());const gone=seen.indexOf('gone');
 assert.ok(seen[gone-1].endsWith('fainting'),seen.join());assert.ok(seen[gone+1].endsWith('idle'));assert.notEqual(seen[gone+1].split(' ')[0],seen[0].split(' ')[0]);
});
test('a whole cast is met, in no fixed order, and nobody stands twice',()=>{
 const cast=Array.from({length:24},(_,n)=>species('wild-'+n,500+n)),stood=new Set<number|undefined>(),order=()=>{
  const {crew}=start(1,{},undefined,cast),met:number[]=[];crew.sync([entry('a','running',charmander)]);crew.settle();let last:unknown;
  run(crew,300000,()=>{const foe=crew.members.get('a')!.foe;if(foe&&foe!==last){last=foe;met.push(foe.species!.dex!);}
   const standing=crew.foes.map(({species})=>species!.dex);assert.equal(new Set(standing).size,standing.length);for(const dex of standing)stood.add(dex);});return met;
 },first=order(),second=order();
 assert.ok(first.length>20,'met '+first.length);assert.notDeepEqual(first,second);assert.equal(stood.size,24);assert.ok(new Set(first).size>=8,first.join());
});
test('a cast that arrives late replaces the Substitute',()=>{
 const {crew}=start(1,{wild:[]},undefined,[]);crew.sync([entry('a','editing',charmander)]);crew.settle();const foe=()=>crew.members.get('a')!.foe!;
 assert.equal(foe().species,undefined);crew.populate(WILD);assert.ok(WILD.includes(foe().species!));
});
test('a wild Pokémon is never a species the team is using',()=>{
 const seen=new Set<string>();
 const watch=(crew:Crew,time:number)=>run(crew,time,()=>{for(const m of crew.members.values())if(m.foe)seen.add(m.foe.species?.id??'substitute');});
 const partly=start();partly.crew.sync([entry('a','editing',charmander),entry('b','idle',species('pidgey',16))]);watch(partly.crew,20000);assert.deepEqual([...seen],['wild-0191']);
 seen.clear();const all=start();all.crew.sync([entry('a','editing',species('pidgey',16)),entry('b','idle',species('sunkern',191))]);watch(all.crew,20000);assert.deepEqual([...seen],['wild-0265'],'another dungeon helps out');
 seen.clear();const none=start(1,{wild:[]},undefined,[]);none.crew.sync([entry('a','editing')]);watch(none.crew,20000);assert.deepEqual([...seen],['substitute']);
});
test('a wild Pokémon that joins the team as someone\'s species is replaced',()=>{
 const {crew}=start();crew.sync([entry('a','editing',charmander)]);crew.settle();
 const foe=crew.members.get('a')!.foe!.species!;
 crew.sync([entry('a','editing',charmander),entry('b','working',species('same',foe.dex!))]);crew.step(50);
 assert.notEqual(crew.members.get('a')!.foe?.species?.dex,foe.dex);
});
test('without move data an agent still attacks and hits',()=>{
 const {crew}=start(1,{moves:undefined});crew.sync([entry('a','editing')]);crew.settle();
 const member=crew.members.get('a')!,actions=new Set<string>(),states=new Set<string>();
 run(crew,8000,()=>{actions.add(member.action);if(member.foe)states.add(member.foe.state);});
 assert.ok(actions.has('Attack')&&states.has('hurt')&&states.has('fainting'));assert.equal(member.play,undefined);
});
test('a move finishes before the next activity shows, but needing you stops everything at once',()=>{
 const {crew}=start();crew.sync([entry('a','editing',charmander)]);crew.settle();
 const member=crew.members.get('a')!;run(crew,300);const move=member.play!.move.name;
 crew.sync([entry('a','working',charmander)]);assert.equal(member.scene.act,'explore','the label is already right');
 crew.step(50);assert.equal(member.play!.move.name,move);
 run(crew,2500);assert.equal(member.play,undefined);assert.equal(member.foe,undefined);
 run(crew,500);assert.equal(member.walking,true);
 const before={...member.p};crew.sync([entry('a','working',charmander,{attention:'approval'})]);crew.step(50);
 assert.deepEqual([member.p,member.walking,member.action,member.direction],[before,false,'Idle',0]);
 run(crew,5000);assert.deepEqual(member.p,before);
 crew.sync([entry('a','working',charmander)]);run(crew,1000);assert.notDeepEqual(member.p,before,'it carries on');
});
test('needing you interrupts a battle in the middle of a move',()=>{
 const {crew}=start();crew.sync([entry('a','running',charmander)]);crew.settle();const member=crew.members.get('a')!;run(crew,300);assert.ok(member.play);
 crew.sync([entry('a','running',charmander,{attention:'input'})]);crew.step(50);
 assert.deepEqual([member.play,member.foe,member.action,member.scene.act],[undefined,undefined,'Idle','wait']);
});
test('a swimmer that needs you stops in the pool, and carries on afterwards',()=>{
 let stopped=false;
 for(let seed=0;seed<40&&!stopped;seed++){
  const {crew}=start(seed);crew.sync([entry('a','working',squirtle)]);const member=crew.members.get('a')!;
  run(crew,30000,()=>{
   if(stopped||!member.overPool)return;stopped=true;
   const at={...member.p};crew.sync([entry('a','working',squirtle,{attention:'approval'})]);for(let n=0;n<20;n++)crew.step(50);
   assert.deepEqual([member.p,member.overPool],[at,true]);crew.sync([entry('a','working',squirtle)]);
  });
  if(stopped){run(crew,3000);assert.equal(member.overPool,false,'nobody works in a pool');}
 }
 assert.ok(stopped);
});
test('a new prompt on the way out turns the agent round without a jump',()=>{
 const {crew}=start(3);crew.sync([entry('a','working')]);run(crew,9000);
 const member=crew.members.get('a')!;crew.sync([entry('a','idle')]);run(crew,300);assert.ok(crew.members.has('a')&&member.leaving);
 let last={...member.p};crew.sync([entry('a','editing')]);assert.equal(member.leaving,false);
 run(crew,8000,()=>{assert.ok(Math.hypot(member.p.x-last.x,member.p.y-last.y)<=9,'jumped');last={...member.p};});
 assert.equal(crew.members.get('a'),member);assert.ok(member.foe);
});
test('walkers never touch a pool, however busy the floor is',()=>{
 const activities:Activity[]=['working','reading','editing','running'];
 for(let seed=0;seed<50;seed++){
  const {floor,crew}=start(seed);
  for(let round=0;round<6;round++){
   crew.sync(['a','b','c','d'].map((id,n)=>entry(id,activities[(n+round+seed)%4])));
   run(crew,10000,()=>{for(const m of crew.members.values())if(m.overPool||tileAt(floor,Math.floor(m.p.x/TILE),Math.floor(m.p.y/TILE))!==GROUND)assert.fail('seed '+seed);});
  }
 }
});
test('a walker that replaces a swimmer in a pool walks out of it',()=>{
 let tried=false;
 for(let seed=0;seed<40&&!tried;seed++){
  const {crew}=start(seed);crew.sync([entry('a','working',squirtle)]);const member=crew.members.get('a')!;
  for(let time=0;time<30000&&!member.overPool;time+=50)crew.step(50);
  if(!member.overPool)continue;tried=true;
  crew.sync([entry('a','working',eevee)]);run(crew,8000);assert.equal(member.overPool,false);run(crew,20000,()=>assert.equal(member.overPool,false));
 }
 assert.ok(tried);
});
test('a crowd shares the wild Pokémon that are there, and everyone fighting has a place of their own',()=>{
 for(const [size,count] of [['large',12],['small',30]] as const){
  const {floor,crew}=start(2,{},generateFloor(2,size)),team=Array.from({length:count},(_,n)=>entry('agent'+n,'editing',charmander));
  crew.sync(team);run(crew,15000);const fought=new Set<string>();run(crew,45000,()=>{for(const m of crew.members.values())if(m.foe)fought.add(m.id);});
  const fighting=[...crew.members.values()].filter(m=>m.foe),taken=fighting.flatMap(m=>[key(m.tile),key({x:m.tile.x+1,y:m.tile.y})]);
  assert.equal(new Set(taken).size,taken.length);if(size==='large')assert.equal(fought.size,count);assert.ok(fighting.every(m=>tileAt(floor,m.tile.x+1,m.tile.y)===GROUND));
 }
});
test('agents that need you as soon as they arrive do not hide each other on the stairs',()=>{
 const {floor,crew}=start();crew.sync(['a','b','c'].map(id=>entry(id,'working',eevee,{attention:'approval'})));run(crew,3000);
 const tiles=[...crew.members.values()].map(m=>key(m.tile));assert.equal(new Set([...tiles,key(floor.stairs)]).size,4);
});
test('agents choose places with room around them, so nobody stands in front of a battle',()=>{
 for(let seed=0;seed<40;seed++){
  const {crew}=start(seed);crew.sync([entry('a','editing',charmander),entry('b','working',eevee,{attention:'input'}),entry('c','working'),entry('d','browsing',charmander)]);crew.settle();
  const spots=[...crew.members.values()].flatMap(m=>[{id:m.id,...m.tile},...(m.foe?Array.from({length:m.foe.tile.x-m.tile.x},(_,n)=>({id:m.id,x:m.tile.x+n+1,y:m.tile.y})):[])]);
  for(const one of spots)for(const other of spots)if(one.id!==other.id)assert.ok(Math.abs(one.x-other.x)>1||Math.abs(one.y-other.y)>1,'seed '+seed+' '+one.id+other.id);
 }
});
test('nobody fights or stands on an agent that has stopped to wait for you',()=>{
 const activities:Activity[]=['editing','browsing','working','running','reading'],crowded:string[]=[];
 for(let seed=0;seed<60;seed++){
  const {crew}=start(seed),team=(waiting:number)=>Array.from({length:12},(_,n)=>entry('m'+n,activities[(n+seed)%5],charmander,n===waiting?{attention:'approval'}:{}));
  crew.sync(team(-1));run(crew,1500);
  for(let waiting=0;waiting<6;waiting++){
   crew.sync(team(waiting));run(crew,6000);const still=crew.members.get('m'+waiting)!;
   for(const other of crew.members.values())if(other!==still&&!other.walking)for(const x of [other.p.x,...(other.foe?[other.foe.p.x]:[])])
    if(Math.hypot(x-still.p.x,other.p.y-still.p.y)<12)crowded.push('seed '+seed+' '+still.id+' '+other.id);
   crew.sync(team(-1));run(crew,1500+waiting*350);
  }
 }
 assert.deepEqual(crowded,[]);
});
test('an agent has arrived after a second inside, or as soon as it is settled',()=>{
 const {crew}=start();crew.sync([entry('a','running')]);run(crew,900);assert.equal(crew.members.get('a')!.arrived,false);
 run(crew,150);assert.equal(crew.members.get('a')!.arrived,true);
 crew.sync([]);crew.sync([entry('a','running')]);run(crew,300);crew.sync([entry('a','idle')]);
 run(crew,3000,()=>assert.ok(!crew.members.get('a')?.arrived,'a quick command never counts'));assert.equal(crew.members.size,0);
 crew.sync([entry('b','working')]);crew.settle();assert.equal(crew.members.get('b')!.arrived,true);
});
test('settling puts everyone in place at once and stays put',()=>{
 const {floor,crew}=start(4);
 const team=[entry('a','working'),entry('b','reading'),entry('c','editing',charmander),entry('d','running',charmander),entry('e','working',eevee,{attention:'input'}),entry('f','working',eevee,{},true)];
 crew.sync(team);crew.settle();
 const state=()=>[...crew.members.values()].map(m=>[m.id,m.p.x,m.p.y,m.walking,m.action==='Walk',m.foe?.state,m.overPool].join());
 const first=state();assert.equal(new Set([...crew.members.values()].map(m=>key(m.tile))).size,6);
 assert.ok([...crew.members.values()].every(m=>!m.walking&&tileAt(floor,m.tile.x,m.tile.y)===GROUND&&key(m.tile)!==key(floor.stairs)));
 assert.deepEqual([crew.members.get('c')!.foe?.state,crew.members.get('f')!.scene.faded],['idle',true]);
 crew.sync(team);crew.settle();assert.deepEqual(state(),first);
 crew.sync([entry('a','idle'),...team.slice(1)]);crew.settle();assert.equal(crew.members.has('a'),false);
});
test('an agent that is gone from the team is gone from the dungeon',()=>{
 const {crew}=start();crew.sync([entry('a','working'),entry('b','working')]);crew.sync([entry('b','working')]);assert.deepEqual([...crew.members.keys()],['b']);
});
test('a pool is only a shortcut for those who can cross it',()=>{
 let swam=0;for(let seed=0;seed<30;seed++){const {floor,crew}=start(seed);if(!floor.tiles.includes(POOL))continue;crew.sync([entry('a','working',squirtle)]);const m=crew.members.get('a')!;let wet=false;run(crew,30000,()=>{wet||=m.overPool;});if(wet)swam++;}
 assert.ok(swam>=8,'swam on '+swam+' floors');
});
const listen=(crew:Crew,milliseconds:number)=>{const noises:Noise[]=[];run(crew,milliseconds,()=>{noises.push(...crew.heard());});return noises;};
const cues=(noises:Noise[])=>noises.flatMap(({cue})=>cue??[]);
test('a battle is heard as it is seen',()=>{
 const {crew}=start();crew.sync([entry('a','editing',charmander)]);crew.settle();const noises=listen(crew,20000);
 assert.ok(noises.every(noise=>noise.by==='a'));
 assert.ok(noises.filter(({move})=>move==='EMBER').length>=1);assert.ok(new Set(noises.flatMap(({effect})=>effect??[])).size>=2,JSON.stringify(noises));
 const heard=cues(noises),hits=heard.filter(cue=>cue==='hit').length,faints=heard.filter(cue=>cue==='foeFaint').length;
 assert.ok(faints>=1&&Math.floor(hits/3)>=faints&&hits<=5*faints+5,hits+' hits and '+faints+' faints');
 const strikes=noises.filter(({move})=>move).length;assert.ok(noises.filter(({effect})=>effect==='317').length<=strikes,'an effect sounds once per strike');
});
test('stairs, traps, faints and warps are heard once',()=>{
 const sounds=(changes:Partial<Agent>)=>{const {crew}=start();crew.sync([entry('a','working')]);const before=cues(listen(crew,1500));crew.sync([entry('a',changes.activity??'working',eevee,changes)]);return [before,cues(listen(crew,15000))];};
 assert.deepEqual(sounds({activity:'idle',outcome:'finished'}),[['down'],['up']]);
 assert.deepEqual(sounds({errors:1}),[['down'],['trap']]);
 assert.deepEqual(sounds({activity:'idle',outcome:'failed'}),[['down'],['faint']]);
 assert.deepEqual(sounds({activity:'idle',outcome:'interrupted'}),[['down'],['warp']]);
});
test('placing everyone at once is silent',()=>{
 const {crew}=start();crew.sync([entry('a','working'),entry('b','editing',charmander)]);crew.settle();assert.deepEqual(crew.heard(),[]);
});
