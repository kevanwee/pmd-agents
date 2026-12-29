import type {Resident} from './clearing';
import type {Foe,Member,Noise,Performed} from './crew';
import type {Move} from './moves';
import type {FoeFrame,MemberFrame,Performance,PlayFrame,StageFrame} from './stage';
import type {Pack,Point,Species} from './world';
export const DELAY=100;
const GAP=400,CATCH_UP=300,KEPT=40,LONGEST_STRIDE=48,APART=1100;
export class Playback implements Performance {
 readonly members=new Map<string,Member>();readonly residents=new Map<string,Resident>();foes:Foe[]=[];
 private frames:StageFrame[]=[];private at=0;private pending:{at:number;noise:Noise}[]=[];private noises:Noise[]=[];private readonly moves:Map<string,Move>;
 constructor(pack:Pack,private readonly speciesOf:(id:string)=>Species|undefined,private readonly clock:()=>number=Date.now){this.moves=new Map(Object.values(pack.moves?.moves??{}).map(move=>[move.name,move]));}
 get auto(){return this.frames[0]?.auto;}
 get scene(){return this.frames[0]?.scene;}
 receive(frame:StageFrame,opening=false){
  const latest=this.frames.at(-1),elsewhere=latest?.floor!==frame.floor;
  if(elsewhere&&!opening)return;
  if(elsewhere||frame.at<latest!.at||frame.at>latest!.at+GAP){this.frames=[frame];this.pending=[];this.noises=[];this.settle();return;}
  this.pending.push(...frame.noises.map(noise=>({at:frame.at,noise})));
  if(frame.at===latest!.at)this.frames.pop();
  this.frames=[...this.frames,frame].slice(-KEPT);
 }
 settle(){this.at=this.frames.at(-1)?.at??0;this.pending=[];this.show();}
 step(delta:number){
  const latest=this.frames.at(-1);if(!latest)return;
  const drift=latest.at-DELAY-this.at-delta;
  this.at=Math.min(latest.at,Math.abs(drift)>GAP?latest.at-DELAY:this.at+Math.max(0,delta+drift*(1-Math.exp(-delta/CATCH_UP))));
  this.show();
 }
 heard(){const {noises}=this;this.noises=[];return noises;}
 sync(){}
 populate(){}
 private show(){
  const next=this.frames.findIndex(({at})=>at>this.at);
  this.frames=this.frames.slice(Math.max(0,(next<0?this.frames.length:next)-1));
  this.noises.push(...this.pending.filter(({at})=>at<=this.at).map(({noise})=>noise));this.pending=this.pending.filter(({at})=>at>this.at);
  const [now,later]=this.frames;if(!now)return;
  const share=later?Math.max(0,(this.at-now.at)/(later.at-now.at)):0,passed=later?Math.max(0,this.at-now.at):0;
  const between=(one:number,other=one)=>one+(other-one)*share;
  const along=(one:Point,other=one):Point=>Math.hypot(other.x-one.x,other.y-one.y)>LONGEST_STRIDE?one:{x:between(one.x,other.x),y:between(one.y,other.y)};
  this.foes=now.foes.map((foe):Foe=>{const ahead=later?.foes.find(({id})=>id===foe.id);return {...foe,species:this.known(foe),p:along(foe.p,ahead?.p),opacity:between(foe.opacity,ahead?.opacity),elapsed:foe.elapsed+passed,actionTime:foe.actionTime+passed,play:this.played(foe.play,ahead?.play,passed,between)};});
  this.members.clear();
  for(const frame of now.members){const species=this.known(frame);if(species)this.members.set(frame.id,this.member(frame,species,later?.members.find(({id})=>id===frame.id),passed,between,along));}
  this.residents.clear();
  for(const {id,...resident} of now.residents)this.residents.set(id,{...resident,p:along(resident.p,later?.residents.find(other=>other.id===id)?.p),elapsed:this.clock()+resident.slot*APART,rest:0,trip:0});
 }
 private known({species}:MemberFrame|FoeFrame){return species===undefined?undefined:this.speciesOf(species);}
 private member({play,foe,...frame}:MemberFrame,species:Species,ahead:MemberFrame|undefined,passed:number,between:(one:number,other?:number)=>number,along:(one:Point,other?:Point)=>Point):Member{
  return {...frame,species,p:along(frame.p,ahead?.p),opacity:between(frame.opacity,ahead?.opacity),lift:between(frame.lift,ahead?.lift),actionTime:frame.actionTime+passed,foe:this.foes.find(({id})=>id===foe),play:this.played(play,ahead?.play,passed,between)};
 }
 private played(play:PlayFrame|undefined,ahead:PlayFrame|undefined,passed:number,between:(one:number,other?:number)=>number):Performed|undefined{
  const move=play&&this.moves.get(play.move);
  return move&&{move,effects:play!.effects.map(effect=>{const later=ahead?.effects.find(({id,at})=>id===effect.id&&at===effect.at);return {...effect,elapsed:effect.elapsed+passed,progress:between(effect.progress,later?.progress)};})};
 }
}
