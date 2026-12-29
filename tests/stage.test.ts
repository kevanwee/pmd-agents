import test from 'node:test';
import assert from 'node:assert/strict';
import {Stage,INTERVAL,TITLE_LENGTH,type Company,type StageFrame} from '../src/stage';
import {Playback} from '../src/playback';
import {characterOf,guildOf,isUncertain} from '../src/guild';
import type {Activity,Agent} from 'dungeon-engine/agents';
import type {ExpeditionState} from '../src/expedition';
import type {Pack,Species} from '../src/world';
import {dungeonData,moveData} from './fixtures';
const animation={file:'mon.png',w:16,h:16,rows:8,durations:[6],anchors:[[[8,8]]],hit:0};
const species=(id:string,dex:number):Species=>({id,name:id,dex,element:'normal',portrait:'mon.png',artists:[],portraitCredits:[],animations:Object.fromEntries(['Idle','Walk','Attack','Sleep','Hurt'].map(name=>[name,animation]))});
const WILD=[species('wild-0016',16),species('wild-0191',191),species('wild-0265',265)],SPRITES=[species('charmander',4),species('squirtle',7),species('eevee',133)];
const pack=():Pack=>({version:1,sprites:[...SPRITES],maps:[{id:'forest',name:'Forest',subtitle:'',file:'',width:480,height:312,credit:''}],moves:moveData(),dungeons:dungeonData()});
const agent=(id:string,activity:Activity,changes:Partial<Agent>={}):Agent=>({id,provider:'claude',attached:true,activity,attention:'none',outcome:'',ended:false,lastSeen:1_000_000,tools:{},started:0,finished:0,errors:0,erred:false,...changes});
const floor=(seed:number,number=1):ExpeditionState=>({dungeon:'tinywoods',floor:number,seed,size:'small'});
const assignments={a:'charmander',b:'squirtle',c:'eevee'};
const company=(agents:Agent[],expedition?:ExpeditionState,changes:Partial<Company>={}):Company=>({agents,assignments,links:{},evidence:{},scene:'forest',expedition,still:false,...changes});
const start=async()=>{let clock=1_000_000,changes=0;const stage=new Stage(pack(),async()=>WILD,()=>changes++,()=>clock);return {stage,changes:()=>changes,pass:(ms:number)=>{clock+=ms;},arrive:()=>new Promise(resolve=>setImmediate(resolve))};};
const cast=(id:string)=>[...SPRITES,...WILD].find(one=>one.id===id);
const viewer=()=>new Playback(pack(),cast,()=>5_000_000);
const looks=(view:Playback)=>({members:[...view.members.values()].map(m=>({id:m.id,species:m.species.id,tile:m.tile,action:m.action,act:m.scene.act,move:m.play?.move.name,foe:m.foe?.id})),foes:view.foes.map(f=>({id:f.id,species:f.species?.id,tile:f.tile,state:f.state,action:f.action,move:f.play?.move.name})),residents:[...view.residents].map(([id,{slot,mode,walking}])=>({id,slot,mode,walking})),auto:view.auto});
const near=(one:number,other:number)=>assert.ok(Math.abs(one-other)<1.5,one+' is not close to '+other);
const wire=(frame:StageFrame)=>JSON.parse(JSON.stringify(frame)) as StageFrame;
const together=[agent('a','running'),agent('b','working'),agent('c','idle',{lastSeen:1_000_000})];
test('two views fed the same frames show the same fight at the same moment',async()=>{
 const {stage,arrive,pass}=await start();stage.update(company(together,floor(5)));await arrive();
 const views=[viewer(),viewer()],fought=new Set<string>();let walked=0,answered=0;for(const view of views)view.receive(wire(stage.frame()),true);
 for(let n=0;n<400;n++){
  stage.step(INTERVAL);pass(INTERVAL);const sent=wire(stage.frame(true));for(const view of views)view.receive(sent);
  for(const delta of [16,17,17])views[0].step(delta);for(const delta of [10,24,16])views[1].step(delta);
  const [one,other]=views;assert.deepEqual(looks(one),looks(other));
  for(const [id,member] of one.members){near(member.p.x,other.members.get(id)!.p.x);near(member.p.y,other.members.get(id)!.p.y);}
  for(const {play,foe} of one.members.values())if(play&&foe?.species)fought.add(play.move.name+':'+foe.id);
  for(const [n,foe] of one.foes.entries()){near(foe.p.x,other.foes[n].p.x);near(foe.p.y,other.foes[n].p.y);if(foe.action==='Walk')walked++;if(foe.play)answered++;}
 }
 assert.ok(fought.size>1,'fights were played: '+[...fought]);assert.ok(walked>100&&answered>10,'wild Pokémon walk and answer: '+walked+' '+answered);
 assert.deepEqual([...views[0].members.keys()],['a','b']);assert.deepEqual([...views[0].residents.keys()],['c']);
});
test('a view that opens late starts where the others are',async()=>{
 const {stage,arrive}=await start();stage.update(company(together,floor(5)));await arrive();
 const early=viewer();early.receive(wire(stage.frame()),true);
 for(let n=0;n<200;n++){stage.step(INTERVAL);early.receive(wire(stage.frame(true)));early.step(INTERVAL);}
 const late=viewer();late.receive(wire(stage.frame()),true);
 assert.deepEqual(late.foes.map(foe=>foe.id),early.foes.map(foe=>foe.id));assert.equal(late.members.size,2);
 for(let n=0;n<60;n++){stage.step(INTERVAL);const sent=wire(stage.frame(true));for(const view of [early,late]){view.receive(sent);view.step(INTERVAL);}}
 assert.deepEqual(looks(late),looks(early));
});
test('playback moves smoothly between frames and jumps over a gap',async()=>{
 const {stage,arrive}=await start();stage.update(company([agent('b','working')],floor(5)));await arrive();
 const view=viewer(),steps:number[]=[];view.receive(wire(stage.frame()),true);let last=view.members.get('b')!.p;
 for(let n=0;n<200;n++){
  stage.step(INTERVAL);view.receive(wire(stage.frame(true)));
  for(let frame=0;frame<3;frame++){view.step(INTERVAL/3);const {p}=view.members.get('b')!;steps.push(Math.hypot(p.x-last.x,p.y-last.y));last=p;}
 }
 const largest=Math.max(...steps);assert.ok(largest>0&&largest<4,'largest step '+largest);
 for(let n=0;n<100;n++)stage.step(INTERVAL);
 view.receive(wire(stage.frame()));view.step(16);const now=wire(stage.frame()).members[0].p;near(view.members.get('b')!.p.x,now.x);near(view.members.get('b')!.p.y,now.y);
});
test('noises are played once, by every view, when their moment comes',async()=>{
 const {stage,arrive}=await start();stage.update(company([agent('a','running')],floor(5)));await arrive();
 const view=viewer(),heard:string[]=[],sent:string[]=[];view.receive(wire(stage.frame()),true);
 for(let n=0;n<300;n++){
  stage.step(INTERVAL);const frame=wire(stage.frame(true));sent.push(...frame.noises.map(noise=>JSON.stringify(noise)));
  view.receive(frame);if(n%7===0)view.receive(wire(stage.frame()));view.step(INTERVAL);heard.push(...view.heard().map(noise=>JSON.stringify(noise)));
 }
 for(let n=0;n<10;n++){view.step(INTERVAL);heard.push(...view.heard().map(noise=>JSON.stringify(noise)));}
 assert.ok(sent.length>5);assert.deepEqual(heard,sent);
});
test('a new floor starts together after its title, and frames of another floor are ignored',async()=>{
 const {stage,arrive}=await start();assert.equal(stage.update(company(together,floor(5))),true);await arrive();
 const view=viewer(),behind=viewer();for(const one of [view,behind])one.receive(wire(stage.frame()),true);
 for(let n=0;n<50;n++){stage.step(INTERVAL);const sent=wire(stage.frame(true));for(const one of [view,behind]){one.receive(sent);one.step(INTERVAL);}}
 const before=looks(behind);
 assert.equal(stage.update(company(together,floor(9,2))),true);assert.equal(stage.update(company(together,floor(9,2))),false);await arrive();
 view.receive(wire(stage.frame()),true);const opened=looks(view);assert.equal(opened.members.length,2);
 for(let time=0;time<TITLE_LENGTH-INTERVAL;time+=INTERVAL){stage.step(INTERVAL);const sent=wire(stage.frame(true));view.receive(sent);behind.receive(sent);view.step(INTERVAL);}
 assert.deepEqual(looks(view).members,opened.members,'nobody moves behind the title');
 behind.step(0);assert.deepEqual(looks(behind).foes.map(foe=>foe.id),before.foes.map(foe=>foe.id),'waits for the snapshot that brings the floor');
 const tiles=new Set<string>();for(let n=0;n<100;n++){stage.step(INTERVAL);tiles.add(JSON.stringify(stage.frame().members.find(member=>member.id==='b')!.tile));}
 assert.ok(tiles.size>2,'then the floor comes to life');
});
test('Quiet shows everyone settled at once, and in the same place in every view',async()=>{
 const {stage,arrive}=await start(),still={still:true};stage.update(company([],undefined,still));stage.update(company(together,floor(5),still));await arrive();
 assert.equal(stage.step(INTERVAL),false,'nothing moves');
 const views=[viewer(),viewer()];for(const view of views){view.receive(wire(stage.frame()),true);view.settle();}
 assert.deepEqual(looks(views[0]),looks(views[1]));const [a]=[...views[0].members.values()];
 assert.deepEqual([a.id,a.action,a.arrived],['a','Idle',true]);assert.ok(a.foe?.species);
 const places=views[0].foes.map(foe=>foe.tile);stage.update(company(together,floor(5),still));assert.deepEqual(stage.frame().foes.map(foe=>foe.tile),places);
});
test('a guild at rest needs no frames',async()=>{
 const {stage,pass}=await start();stage.update(company([agent('c','idle',{lastSeen:0})]));
 assert.equal(stage.step(INTERVAL),true,'the last change is still sent');assert.equal(stage.step(INTERVAL),false);
 stage.update(company([agent('c','idle',{lastSeen:1_000_000})]));let steps=0;while(stage.step(INTERVAL)&&steps<5000){steps++;pass(INTERVAL);}
 assert.ok(steps>=45000/INTERVAL-1&&steps<5000,'wanders for 45 seconds and then rests: '+steps);
});
test('Auto is the same agent for every view, and its choice holds between events',async()=>{
 const {stage,pass}=await start(),seen=(a:number,b:number)=>[agent('a','working',{lastSeen:a}),agent('b','working',{lastSeen:b})];
 stage.update(company(seen(999_000,998_000),floor(5)));assert.equal(stage.frame().auto,'a');
 pass(1000);stage.update(company(seen(999_000,1_001_000),floor(5)));assert.equal(stage.frame().auto,'a');
 pass(4000);stage.step(INTERVAL);assert.equal(stage.frame().auto,'b');
 const view=viewer();view.receive(wire(stage.frame()),true);assert.equal(view.auto,'b');
});
test('an agent that fails comes home asleep, in the same slot for every view',async()=>{
 const {stage,arrive}=await start();stage.update(company([agent('a','working'),agent('c','idle')],floor(5)));await arrive();for(let n=0;n<40;n++)stage.step(INTERVAL);
 stage.update(company([agent('a','idle',{outcome:'failed',attention:'error'}),agent('c','idle')],floor(5)));
 for(let n=0;n<200&&stage.frame().members.length;n++)stage.step(INTERVAL);
 const {residents}=stage.frame();assert.deepEqual(residents.map(({id,slot})=>[id,slot]),[['c',0],['a',1]]);assert.ok(residents[1].wakesAt!>1_000_000);assert.equal(residents[0].wakesAt,undefined);
});
test('host and views agree on who is in the guild, as which Pokémon, and who is uncertain',()=>{
 const now=Date.now(),chat=agent('claude:1','working',{lastSeen:now}),terminal=agent('terminal:1','idle',{lastSeen:now}),gone=agent('claude:2','working',{ended:true}),links={'claude:1':'terminal:1','claude:2':'terminal:2'};
 assert.deepEqual(guildOf([chat,terminal,gone,agent('terminal:2','idle')],links).map(({id})=>id),['claude:1','terminal:2']);
 assert.equal(characterOf('claude:1',pack(),{'claude:1':'eevee'}).id,'eevee');assert.ok(SPRITES.some(({id})=>id===characterOf('claude:1',pack(),{'claude:1':'gone'}).id));
 assert.equal(isUncertain(chat,{}),false);assert.equal(isUncertain(chat,{'claude:1':{connection:'paused'}}),true);assert.equal(isUncertain({...chat,lastSeen:now-200000},{}),true);
});
