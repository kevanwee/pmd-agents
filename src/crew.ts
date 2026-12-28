import {nextMove,playMove,HURT,type Play,type Stance} from './battle';
import {MOST_HELPERS,type Agent} from './core';
import {crosses,crossingOf,type Pools} from './dungeons';
import {POOL,TILE,reach,tileAt,GROUND,type Floor,type Reach,type Room,type Tile} from './floor';
import {movesFor,type Move,type MoveSet} from './moves';
import {trainingAt,trainingPeriod} from './training';
import type {Cue} from './sounds';
import {facing,type Pack,type Point,type Species} from './world';
export type Act='rest'|'explore'|'scout'|'battle'|'browse'|'plan'|'wait';
export interface Scene {place:'base'|'dungeon';act:Act;stance:Stance;faded:boolean}
export interface Foe {species?:Species;state:'idle'|'hurt'|'fainting';elapsed:number}
export interface Seen {started:number;errors:number}
export interface Member {id:string;species:Species;partnerOf?:string;p:Point;tile:Tile;direction:number;walking:boolean;overPool:boolean;foeDistance:number;trap:boolean;opacity:number;lift:number;scene:Scene;leaving:boolean;arrived:boolean;action:string;actionTime:number;play?:Play&{move:Move};foe?:Foe}
export interface Noise {by:string;cue?:Cue;move?:string;effect?:string}
export interface Teammate {agent:Agent;species:Species;uncertain:boolean;helpers:number}
type Exit='stairs'|'faint'|'warp';
interface Lingering {act:Act;stance:Stance;left:number}
type Doing=Act|'follow'|'leave';
interface Body extends Member {sounded:Set<string>;parent?:string;followed?:string;toolOpen:boolean;lingering?:Lingering;errors:number;trapped?:number;exit:Exit;ending:number;span:number;moves?:MoveSet;overPools:boolean;seed:number;doing?:Doing;goal?:Tile;next?:Tile;route:Tile[];visited:Set<Room>;picks:number;paused:number;striking?:number;stance:Stance;turn:number;landed:boolean;hits:number;gone:number;present:number}
export const FOE_DISTANCE=29,FAR=77,LINGER=1600,TRAP_TIME=1200,WARP_TIME=700,FAINT_TIME=700;
const SPEED=72,RETURN_SPEED=120,EXPLORE_PAUSE=600,SCOUT_PAUSE=1200,FOE_ARRIVES=600,FOE_READY=300,HITS_TO_FAINT=3,LONGEST_FAINT=1500,ARRIVAL=1000;
const FADE=300,RISE=40,FOLLOW_COST=3,UNSEEN=.75,FALLEN_BEHIND=3;
const EXITS:Partial<Record<Agent['outcome'],Exit>>={failed:'faint',interrupted:'warp'};
const TOWARDS_VIEWER=0,TOWARDS_FOE=2;
const SCENES:Record<Agent['activity'],Act>={idle:'rest',working:'explore',reading:'scout',editing:'battle',running:'battle',browsing:'browse',planning:'plan',delegating:'explore'};
const stanceOf=(activity:Agent['activity']):Stance=>activity==='running'?'strong':'ordinary';
const AROUND=[-1,0,1].flatMap(dx=>[-1,0,1].map(dy=>[dx,dy]));
const NEARBY=[-2,-1,0,1,2].flatMap(dx=>[-2,-1,0,1,2].map(dy=>[dx,dy]));
const key=(tile:Tile)=>tile.x+':'+tile.y;
const center=(tile:Tile):Point=>({x:tile.x*TILE+TILE/2,y:tile.y*TILE+TILE/2});
const alongside=(tile:Tile,span:number)=>Array.from({length:span+1},(_,n)=>({x:tile.x+n,y:tile.y}));
const inside=(tile:Tile,room:Room)=>tile.x>=room.x&&tile.x<room.x+room.w&&tile.y>=room.y&&tile.y<room.y+room.h;
const hash=(text:string)=>[...text].reduce((n,letter)=>Math.imul(n,31)+letter.charCodeAt(0)>>>0,7);
export function sceneOf(agent:Agent,uncertain:boolean):Scene{
 return {place:agent.activity==='idle'?'base':'dungeon',act:uncertain||agent.attention!=='none'?'wait':SCENES[agent.activity],stance:stanceOf(agent.activity),faded:uncertain};
}
export function faintLength(species:Species|undefined){
 const faint=species?.animations.Faint;
 return faint?Math.min(LONGEST_FAINT,faint.durations.reduce((sum,ticks)=>sum+ticks,0)*1000/60):FAINT_TIME;
}
export class Crew {
 readonly members=new Map<string,Member>();
 private readonly bodies=this.members as Map<string,Body>;
 private readonly ground:Tile[];
 private taken=new Set<number|undefined>();private met:number[]=[];private noises:Noise[]=[];
 constructor(private readonly floor:Floor,private readonly pools:Pools,private readonly pack:Pack,private wild:Species[],private readonly seen:Map<string,Seen>=new Map()){
  this.ground=floor.rooms.flatMap(room=>Array.from({length:room.w*room.h},(_,n)=>({x:room.x+n%room.w,y:room.y+Math.floor(n/room.w)})));
 }
 sync(team:Teammate[]){
  const present=new Set(team.map(({agent})=>agent.id));
  for(const [id,{partnerOf}] of this.bodies)if(!present.has(partnerOf??id))this.bodies.delete(id);
  for(const id of this.seen.keys())if(!present.has(id))this.seen.delete(id);
  for(const {agent,species,uncertain} of team){
   const scene=sceneOf(agent,uncertain),before=this.seen.get(agent.id);let body=this.bodies.get(agent.id);
   const shown=before&&(body||scene.place==='dungeon')?Math.min(before.errors,agent.errors):agent.errors;
   this.seen.set(agent.id,{started:agent.started,errors:shown});
   if(!body){
    if(scene.place==='base')continue;
    body=this.arrive(agent.id,scene,species);this.bodies.set(agent.id,body);this.sound(body,{cue:'down'});
   }
   if(body.species!==species)this.become(body,species);
   body.scene=scene;body.parent=agent.parent;body.leaving=scene.place==='base';body.toolOpen=agent.activity!=='working';
   const exit=EXITS[agent.outcome]??'stairs';if(exit!==body.exit){body.exit=exit;if(body.doing==='leave')body.doing=undefined;}
   if(before&&agent.latest&&agent.started>before.started)body.lingering={act:SCENES[agent.latest],stance:stanceOf(agent.latest),left:LINGER};
   body.errors=agent.errors;
  }
  this.accompany(team);
  for(const body of this.bodies.values())if(body.foe?.species&&this.taken.has(body.foe.species.dex)){body.foe=undefined;body.gone=FOE_ARRIVES;}
 }
 private accompany(team:Teammate[]){
  const own=new Set(team.map(({species})=>species.dex)),partners=[...this.bodies.values()].filter(body=>body.partnerOf);
  const reported=new Set(team.map(({agent})=>agent.parent));
  this.taken=new Set([...own,...partners.map(({species})=>species.dex)]);
  for(const partner of partners)if(own.has(partner.species.dex)){
   const other=this.newcomer();
   if(other){this.become(partner,other);this.taken.add(other.dex);}else this.bodies.delete(partner.id);
  }
  for(const {agent,helpers} of team){
   const parent=this.bodies.get(agent.id);
   for(let n=1;n<=MOST_HELPERS;n++){
    const id=agent.id+'>'+n,wanted=n<=helpers&&!!parent&&!parent.leaving;let partner=this.bodies.get(id);
    if(!partner&&wanted){
     const species=this.newcomer();if(!species)break;
     partner=this.arrive(id,parent.scene,species);partner.partnerOf=agent.id;this.bodies.set(id,partner);this.taken.add(species.dex);
    }
    if(!partner)continue;
    if(!wanted&&reported.has(agent.id)){this.bodies.delete(id);continue;}
    partner.leaving=!wanted;if(parent)partner.scene={place:'dungeon',act:'explore',stance:'ordinary',faded:parent.scene.faded};
   }
  }
 }
 populate(wild:Species[]){
  this.wild=wild;
  for(const body of this.bodies.values())if(body.foe&&!body.foe.species)body.foe.species=this.newcomer();
 }
 heard(){const {noises}=this;this.noises=[];return noises;}
 private sound(body:Body,noise:Omit<Noise,'by'>){this.noises.push({by:body.id,...noise});}
 step(delta:number){for(const body of [...this.bodies.values()])this.advance(body,delta);}
 settle(still=false){
  this.noises=[];
  const bodies=[...this.bodies.values()],led=bodies.filter(body=>this.leaderOf(body));
  for(const body of [...bodies.filter(body=>!led.includes(body)),...led]){
   if(body.leaving){this.bodies.delete(body.id);continue;}
   body.arrived=true;body.lingering=undefined;if(still)this.acknowledge(body);body.trapped=undefined;body.trap=false;this.begin(body,this.wanted(body));if(body.doing==='follow')this.follow(body);
   if(body.goal){body.tile=body.goal;body.p=center(body.goal);body.next=undefined;}
   body.route=[];body.walking=false;body.striking=undefined;body.play=undefined;
   if(body.span){body.direction=TOWARDS_FOE;body.foe={species:body.foe?.species??this.newcomer(),state:'idle',elapsed:0};}
   this.show(body,'Idle',0);this.place(body);
  }
 }
 private arrive(id:string,scene:Scene,species:Species):Body{
  const body:Body={sounded:new Set(),id,p:center(this.floor.stairs),tile:this.floor.stairs,direction:TOWARDS_VIEWER,walking:false,overPool:false,foeDistance:FOE_DISTANCE,toolOpen:false,trap:false,errors:0,opacity:1,lift:0,exit:'stairs',ending:0,span:0,scene,leaving:false,arrived:false,present:0,action:'Idle',actionTime:0,species,overPools:false,seed:hash(id),route:[],visited:new Set(),picks:0,paused:0,stance:'ordinary',turn:0,landed:false,hits:0,gone:FOE_ARRIVES};
  this.become(body,species);return body;
 }
 private become(body:Body,species:Species){
  body.species=species;body.moves=this.pack.moves&&movesFor(species,this.pack.moves,this.pack.types);
  body.overPools=crosses(crossingOf(species,this.pack.dungeons!,this.pack.types),this.pools);
  body.doing=undefined;body.striking=undefined;
 }
 private begin(body:Body,act:Doing){
  if(body.doing===act)return;
  body.doing=act;body.play=undefined;body.foe=undefined;body.striking=undefined;body.gone=FOE_ARRIVES;body.hits=0;body.paused=0;body.goal=undefined;body.followed=undefined;body.route=[];body.span=0;body.ending=0;body.opacity=1;body.lift=0;
  if(act==='wait'){if(key(body.tile)===key(this.floor.stairs))this.travel(body,tiles=>tiles);this.makeRoom(body);}
  else this.choose(body);
 }
 private choose(body:Body){
  body.picks++;
  if(body.doing==='leave')this.travel(body,()=>[this.floor.stairs]);
  else if(body.doing==='follow')this.follow(body);
  else if(body.doing==='battle'){
   const near=this.placesFor(body,1,this.floor.sites);
   this.face(body,1,near.length?near:this.placesFor(body,1,this.ground));
  }else if(body.doing==='browse'||body.doing==='plan'){
   const places=body.doing==='browse'&&body.moves?.ranged?this.placesFor(body,3,this.ground):[];
   if(places.length)this.face(body,3,places);else this.travel(body,()=>this.placesFor(body,0,this.ground,false));
  }else{
   const paths=this.reachOf(body),free=this.free(body),current=this.floor.rooms.find(room=>inside(body.tile,room));
   const near=[...this.floor.rooms].sort((a,b)=>paths.cost(a)-paths.cost(b));
   if(current)body.visited.add(current);
   if(near.every(room=>body.visited.has(room)))body.visited=new Set(current?[current]:[]);
   const ahead=near.filter(room=>!body.visited.has(room)),room=body.doing==='scout'?current??near[0]:ahead[body.seed%Math.min(2,ahead.length)];
   body.visited.add(room);
   const spots=free.filter(tile=>inside(tile,room)&&key(tile)!==key(body.tile));
   this.travel(body,tiles=>spots.length?[spots[(body.seed+body.picks*37)%spots.length]]:tiles);
  }
 }
 private leaderOf(body:Body){
  const leader=this.bodies.get(body.partnerOf??body.parent??'');
  return leader&&leader!==body&&!leader.leaving?leader:undefined;
 }
 private follow(body:Body){
  const leader=this.leaderOf(body)!,at=leader.next??leader.tile;
  if(body.followed===key(at))return;
  body.followed=key(at);
  const paths=reach(this.floor,at,false),claimed=this.claimed(body);
  const near=NEARBY.map(([dx,dy])=>({x:at.x+dx,y:at.y+dy})).filter(tile=>tileAt(this.floor,tile.x,tile.y)===GROUND&&paths.cost(tile)<FOLLOW_COST),open=near.filter(tile=>!claimed.has(key(tile)));
  if(body.goal&&open.some(tile=>key(tile)===key(body.goal!)))return;
  this.travel(body,()=>open.length?open:near);
 }
 private behind(body:Body){
  const leader=body.doing==='follow'&&this.leaderOf(body);
  return !!leader&&(body.route.length>=2||Math.max(Math.abs(leader.tile.x-body.tile.x),Math.abs(leader.tile.y-body.tile.y))>=FALLEN_BEHIND);
 }
 private placesFor(body:Body,span:number,among:Tile[],roomy=true){
  const claimed=this.claimed(body),row=(tile:Tile)=>alongside(tile,span);
  const fitting=among.filter(tile=>row(tile).every(at=>!claimed.has(key(at))&&tileAt(this.floor,at.x,at.y)===GROUND));
  const clear=roomy?fitting.filter(tile=>row(tile).every(at=>!AROUND.some(([dx,dy])=>claimed.has(key({x:at.x+dx,y:at.y+dy}))))):[];
  return clear.length?clear:fitting;
 }
 private face(body:Body,span:number,places:Tile[]){
  body.span=span;body.foeDistance=span===1?FOE_DISTANCE:FAR;this.travel(body,()=>places);
 }
 private travel(body:Body,options:(free:Tile[])=>Tile[]){
  const paths=this.reachOf(body);let goal=body.next??body.tile,best=Infinity;
  for(const tile of options(this.free(body))){const cost=paths.cost(tile);if(cost<best){best=cost;goal=tile;}}
  body.goal=goal;body.route=paths.path(goal);
 }
 private reachOf(body:Body):Reach{
  const from=body.next??body.tile;
  return reach(this.floor,from,body.overPools||tileAt(this.floor,from.x,from.y)===POOL);
 }
 private spotsOf(body:Body){
  const spots=body.goal?[body.goal]:body.next?[body.tile,body.next]:[body.tile];
  return spots.flatMap(tile=>alongside(tile,body.span)).map(key);
 }
 private claimed(body:Body){
  return new Set([key(this.floor.stairs),...[...this.bodies.values()].flatMap(other=>other===body?[]:this.spotsOf(other))]);
 }
 private makeRoom(body:Body){
  const taken=this.spotsOf(body);
  for(const other of this.bodies.values())if(other!==body&&other.doing!=='wait'&&other.doing!=='leave'&&this.spotsOf(other).some(spot=>taken.includes(spot))){other.doing=undefined;other.striking=undefined;}
 }
 private free(body:Body){
  const claimed=this.claimed(body),free=this.ground.filter(tile=>!claimed.has(key(tile)));
  const roomy=free.filter(tile=>!AROUND.some(([dx,dy])=>claimed.has(key({x:tile.x+dx,y:tile.y+dy}))));
  return roomy.length?roomy:free;
 }
 private wanted(body:Body):Doing{
  if(body.leaving)return 'leave';
  const act=body.scene.act!=='wait'&&!body.toolOpen&&body.lingering?body.lingering.act:body.scene.act;
  return act==='explore'&&this.leaderOf(body)?'follow':act;
 }
 private advance(body:Body,delta:number){
  const act=this.wanted(body);
  if(!body.leaving)body.present+=delta;
  body.arrived||=body.present>=ARRIVAL;
  if(this.sprung(body,act,delta))return;
  if(act==='wait'||body.striking===undefined)this.begin(body,act);
  if(body.doing==='leave'&&body.exit!=='stairs'){this.end(body,delta);return;}
  if(body.doing==='follow'&&act==='follow')this.follow(body);
  const halted=body.doing==='wait'&&!body.goal;
  if(!halted&&(body.next||body.route.length)){this.walk(body,delta);this.place(body);return;}
  body.walking=false;
  if(body.lingering&&(body.lingering.left-=delta)<=0)body.lingering=undefined;
  if(body.doing==='leave'){this.sound(body,{cue:'up'});this.bodies.delete(body.id);return;}
  if(body.span){this.fight(body,delta);return;}
  if(body.doing==='wait'){body.direction=TOWARDS_VIEWER;this.show(body,'Idle',delta);return;}
  if(body.doing==='follow'){this.show(body,'Idle',delta);return;}
  if(body.doing==='plan'||body.doing==='browse'){
   const gesture=body.doing==='plan'?'Nod':'LookUp';if(body.doing==='plan')body.direction=TOWARDS_VIEWER;
   this.show(body,body.species.animations[gesture]?gesture:'Idle',delta);return;
  }
  const scouting=body.doing==='scout';
  this.show(body,scouting&&body.species.animations.LookUp?'LookUp':'Idle',delta);body.paused+=delta;
  if(body.paused>=(scouting?SCOUT_PAUSE:EXPLORE_PAUSE)){body.paused=0;this.choose(body);}
 }
 private end(body:Body,delta:number){
  const fainting=body.exit==='faint',length=fainting?faintLength(body.species):WARP_TIME;
  if(!body.ending)this.sound(body,{cue:fainting?'faint':'warp'});
  body.ending+=delta;body.walking=false;
  if(body.ending>=length){this.bodies.delete(body.id);return;}
  body.opacity=fainting?Math.min(1,(length-body.ending)/FADE):1-body.ending/length;body.lift=fainting?0:RISE*body.ending/length;
  const poses=(fainting?['Faint','Hurt']:['Rotate']).filter(pose=>body.species.animations[pose]);
  this.show(body,poses[0]??'Idle',delta);
 }
 private acknowledge(body:Body){const seen=this.seen.get(body.id);if(seen)seen.errors=body.errors;}
 private sprung(body:Body,act:Doing,delta:number){
  if(act==='wait'){body.trapped=undefined;body.trap=false;return false;}
  if(body.trapped===undefined){
   if(body.errors<=(this.seen.get(body.id)?.errors??body.errors)||body.striking!==undefined)return false;
   body.opacity=1;body.lift=0;
   if(body.next){const {route}=body;body.route=[];this.walk(body,delta);body.route=route;this.place(body);return true;}
   this.acknowledge(body);this.sound(body,{cue:'trap'});body.trapped=0;body.play=undefined;body.walking=false;body.trap=!body.overPool;
  }else body.trapped+=delta;
  if(body.trapped>=TRAP_TIME){body.trapped=undefined;body.trap=false;return false;}
  this.show(body,body.species.animations.Hurt?'Hurt':'Idle',delta);return true;
 }
 private walk(body:Body,delta:number){
  let left=(body.doing==='leave'||this.behind(body)?RETURN_SPEED:SPEED)*delta/1000;
  while(left>0&&(body.next??=body.route.shift())){
   const to=center(body.next),distance=Math.hypot(to.x-body.p.x,to.y-body.p.y);
   if(distance>0)body.direction=facing(body.p,to);
   if(distance<=left){body.p=to;body.tile=body.next;body.next=undefined;left-=distance;}
   else{body.p={x:body.p.x+(to.x-body.p.x)*left/distance,y:body.p.y+(to.y-body.p.y)*left/distance};left=0;}
  }
  body.walking=true;this.show(body,'Walk',delta);
 }
 private place(body:Body){body.overPool=tileAt(this.floor,Math.floor(body.p.x/TILE),Math.floor(body.p.y/TILE))===POOL;}
 private show(body:Body,action:string,delta:number){body.actionTime=body.action===action?body.actionTime+delta:0;body.action=action;}
 private newcomer():Species|undefined{
  const allowed=(list:Species[]|undefined)=>(list??[]).filter(species=>!this.taken.has(species.dex));
  const own=allowed(this.wild),choices=own.length?own:allowed(this.pack.wild);
  const unseen=Math.floor(choices.length*UNSEEN),recent=this.met.slice(this.met.length-unseen),fresh=choices.filter(species=>!recent.includes(species.dex!));
  const species=fresh[Math.floor(Math.random()*fresh.length)];
  if(species)this.met=[...this.met,species.dex!].slice(-choices.length);
  return species;
 }
 private fight(body:Body,delta:number){
  body.direction=TOWARDS_FOE;this.ageFoe(body,delta);
  if(body.striking!==undefined)body.striking+=delta;
  else if(body.foe?.state==='idle'&&body.foe.elapsed>=FOE_READY){body.striking=0;body.sounded=new Set();body.landed=false;body.stance=!body.toolOpen&&body.lingering?body.lingering.stance:body.scene.stance;}
  if(body.striking===undefined){body.play=undefined;this.show(body,'Idle',delta);return;}
  const {hurt,length}=this.strike(body,body.striking,delta);
  if(hurt&&!body.landed&&body.foe){body.landed=true;body.hits++;this.sound(body,{cue:'hit'});body.foe.state='hurt';body.foe.elapsed=0;}
  if(body.striking>=length){body.striking=undefined;body.play=undefined;body.turn++;}
 }
 private strike(body:Body,elapsed:number,delta:number){
  if(!body.moves){
   const period=trainingPeriod(body.species),attack=trainingAt(body.species,body.turn*period+elapsed);
   if(attack.attacking){body.action=attack.action;body.actionTime=attack.cycle;}else this.show(body,'Idle',delta);
   return {hurt:attack.hit,length:period};
  }
  const move=body.doing==='browse'?body.moves.ranged!:nextMove(body.moves,body.stance,body.turn),play=playMove(body.species,move,this.pack.moves!,body.stance,elapsed);
  body.play={...play,move};
  const {sounded}=body;
  if(!sounded.size)this.sound(body,{move:move.name.toUpperCase().replaceAll(' ','_')});
  sounded.add('move');
  for(const {id,at} of play.effects)if(!sounded.has(at)){sounded.add(at);this.sound(body,{effect:id});}
  if(play.acting){body.action=play.body;body.actionTime=play.bodyElapsed;}else this.show(body,'Idle',delta);
  return play;
 }
 private ageFoe(body:Body,delta:number){
  const foe=body.foe;
  if(!foe){
   body.gone+=delta;
   if(body.gone>=FOE_ARRIVES&&body.striking===undefined)body.foe={species:this.newcomer(),state:'idle',elapsed:0};
   return;
  }
  foe.elapsed+=delta;
  if(foe.state==='hurt'&&foe.elapsed>=HURT){foe.state=body.hits>=HITS_TO_FAINT?'fainting':'idle';foe.elapsed=0;if(foe.state==='fainting')this.sound(body,{cue:'foeFaint'});}
  else if(foe.state==='fainting'&&foe.elapsed>=faintLength(foe.species)){body.foe=undefined;body.gone=0;body.hits=0;}
 }
}
