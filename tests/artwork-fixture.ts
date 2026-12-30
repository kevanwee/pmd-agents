import type {Activity,Agent} from '../src/core';
import type {Place,Report} from '../src/roll';
import type {Pack,Species} from '../src/world';
import {Stage} from '../src/stage';
import {dungeonData,moveData} from './fixtures';
const animation={file:'mon.png',w:16,h:16,rows:8,durations:[6],anchors:[[[8,8]]],hit:0};
export const species=(id:string,dex:number):Species=>({id,name:id,dex,element:'normal',portrait:'mon.png',artists:[],portraitCredits:[],animations:Object.fromEntries(['Idle','Walk','Attack','Sleep','Hurt'].map(name=>[name,animation]))});
export const WILD=[species('wild-0016',16),species('wild-0191',191),species('wild-0265',265),species('wild-0300',300)];
export const SPRITES=[species('charmander',4),species('charmander-shiny',4),species('squirtle',7),species('eevee',133),species('umbreon',197),species('riolu',447)];
export const pack=():Pack=>({version:1,sprites:[...SPRITES],maps:[{id:'forest',name:'Forest',subtitle:'',file:'',width:480,height:312,credit:''},{id:'beach',name:'Beach',subtitle:'',file:'',width:480,height:312,credit:''}],moves:moveData(),dungeons:dungeonData()});
export const forms=()=>new Map<string,string|number>(SPRITES.map(({id,dex})=>[id,dex!]));
export const DUNGEONS=['tinywoods'];
export const openStage=(changed=()=>{},now:()=>number=Date.now)=>new Stage(pack(),async()=>WILD,changed,now);
export const agent=(id:string,activity:Activity='working',changes:Partial<Agent>={}):Agent=>({id,provider:id.startsWith('terminal')?'terminal':'claude',attached:true,activity,attention:'none',outcome:'',ended:false,lastSeen:Date.now(),tools:{},started:0,finished:0,errors:0,erred:false,...changes});
export const place=(name:string,parent='projects'):Place=>({key:parent+'/'+name,name,parent});
export const report=(agents:Agent[],changes:Partial<Report>={}):Report=>({agents,links:{},likelyLinks:{},evidence:Object.fromEntries(agents.map(({id})=>[id,{source:'transcript' as const,connection:'observing' as const}])),terminalNames:{},journal:{},openChats:[],places:{},...changes});
export function storage(initial:Record<string,unknown>={}){
 const kept=new Map(Object.entries(initial));
 return {kept,get:<T>(key:string)=>kept.get(key) as T|undefined,update:async(key:string,value:unknown)=>{kept.set(key,JSON.parse(JSON.stringify(value)));}};
}
