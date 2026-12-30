import type {Teammate} from './crew';
import {Navigator,segment,terrains} from './navigation';
import type {Placement} from './placement';
import type {ResidentFrame} from './stage';
import {facing,type Point} from './world';
export interface Resident {slot:number;p:Point;direction:number;walking:boolean;mode:string;path:Point[];elapsed:number;rest:number;trip:number;restingSince:number;wakesAt?:number}
export const STATIONS=6;
const WAKE_TIME=1500,ROAMS_FOR=45000,PAUSE=700,SPEED=.032,CIRCUIT=24000,TRAINS_FOR=15000,APART=1100;
const TOWARDS_VIEWER=0,TOWARDS_TARGET=2;
const navigators=new Map<string,Navigator>();
export const terrainOf=(scene:string)=>terrains[scene]??terrains.meadow;
export function navigatorOf(scene:string){
 if(!navigators.has(scene))navigators.set(scene,new Navigator(terrainOf(scene)));
 return navigators.get(scene)!;
}
export const trainsAtBase=({activity}:Teammate['agent'])=>activity!=='idle'&&activity!=='reading';
export class Clearing {
 readonly residents=new Map<string,Resident>();
 private team:Teammate[]=[];private inside=new Set<string>();private scene='';
 constructor(private readonly placement:Placement,private readonly dungeons:boolean){}
 get moving(){return [...this.residents.values()].some(({mode,path})=>mode==='roam'||path.length>0);}
 clear(){this.residents.clear();this.placement.clear();}
 resume(scene:string,residents:ResidentFrame[]){
  this.clear();this.scene=scene;
  for(const {id,...resident} of residents){this.placement.slots.set(id,resident.slot);this.residents.set(id,{...resident,elapsed:0,rest:0,trip:resident.slot});}
 }
 sync(team:Teammate[],inside:Iterable<string>,scene:string,still:boolean,now=Date.now()){
  if(scene!==this.scene){this.scene=scene;this.residents.clear();}
  this.team=team;this.placement.sync(team.map(({agent})=>agent.id));
  for(const id of this.residents.keys())if(!this.placement.slots.has(id))this.residents.delete(id);
  for(const {agent} of team){
   const slot=this.placement.slots.get(agent.id)!,old=this.residents.get(agent.id);
   if(old?.slot===slot)continue;
   const wakesAt=agent.outcome==='failed'&&this.inside.has(agent.id)&&!still?now+WAKE_TIME:undefined;
   this.residents.set(agent.id,{slot,p:{...this.home(slot)},direction:old?.direction??TOWARDS_VIEWER,walking:false,mode:'',path:[],elapsed:old?.elapsed??0,rest:0,trip:slot,restingSince:Math.min(now,agent.lastSeen),wakesAt});
  }
  this.inside=new Set(inside);
 }
 step(delta:number,still:boolean,now=Date.now()){
  for(const {agent,uncertain} of this.team){
   const resident=this.residents.get(agent.id)!,attention=agent.attention!=='none'||uncertain;
   if(!still)resident.elapsed+=delta;
   const training=!this.dungeons&&trainsAtBase(agent),exploring=training&&(resident.elapsed+resident.slot*APART)%CIRCUIT>TRAINS_FOR;
   const roaming=agent.activity==='reading'||exploring||agent.activity==='idle'&&now-agent.lastSeen<ROAMS_FOR;
   const mode=attention?'attention':roaming?'roam':training?'train':'rest';
   if(mode!==resident.mode){resident.mode=mode;resident.rest=0;resident.path=mode==='train'?navigatorOf(this.scene).route(resident.p,this.home(resident.slot)):[];}
   resident.walking=false;
   if(attention)resident.direction=TOWARDS_VIEWER;
   else if(!still)this.move(resident,delta,training);
   if(agent.activity!=='idle'||attention||resident.walking)resident.restingSince=now;
  }
 }
 private home(slot:number){return terrainOf(this.scene).stations[slot%STATIONS];}
 private move(resident:Resident,delta:number,training:boolean){
  if(resident.mode==='roam'&&!resident.path.length&&(resident.rest+=delta)>PAUSE){
   resident.path=navigatorOf(this.scene).wander(resident.p,++resident.trip,[...this.residents.values()].filter(other=>other!==resident).map(({p})=>p));resident.rest=0;
  }
  const [target]=resident.path;
  if(!target){if(training)resident.direction=TOWARDS_TARGET;return;}
  const {p}=resident,distance=Math.hypot(target.x-p.x,target.y-p.y),step=Math.min(distance,delta*SPEED);
  if(distance<.1){resident.path.shift();return;}
  resident.direction=facing(p,target);
  const next={x:p.x+(target.x-p.x)*step/distance,y:p.y+(target.y-p.y)*step/distance};
  if(!segment(p,next,terrainOf(this.scene))){resident.path=[];return;}
  resident.p=next;resident.walking=true;if(step===distance)resident.path.shift();
 }
}
