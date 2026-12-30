import {SharedGuild,type SharedEvents} from '../src/shared';
import {GuildMemory} from '../src/guildMemory';
import type {WindowState} from '../src/host';
import type {Order} from '../src/host';
import type {Report} from '../src/roll';
import type {StageFrame} from '../src/stage';
import {DUNGEONS,forms,openStage,report,storage} from './artwork-fixture';
export const view=(changes:Partial<WindowState>={}):WindowState=>({watching:true,still:false,minimized:0,inUse:false,name:'app',canComeForward:true,notifies:true,...changes});
export function openWindow(id:string,{own=report([]),memory=storage(),remembered={},favorites=['charmander','squirtle'],state=view(),learn,file}:{own?:Report;memory?:ReturnType<typeof storage>;remembered?:Record<string,string>;favorites?:string[];state?:WindowState;learn?:(ids:string[],known:Map<string,string|number>)=>Promise<void>;file?:string}={}){
 const pictures:StageFrame[]=[],orders:Order[]=[],known=forms();let queued:ReturnType<typeof setTimeout>|undefined,closed=false;
 const window={own,state,pictures,orders,known,memory};
 const publish=()=>{queued??=setTimeout(()=>{queued=undefined;if(!closed)guild.update(window.own,window.state);},10);};
 const events:SharedEvents={changed:publish,picture:frame=>{pictures.push(frame);if(pictures.length>400)pictures.shift();},order:order=>{orders.push(order);},learn:async ids=>{await learn?.(ids,known);}};
 const guild=new SharedGuild({id,memory:new GuildMemory(memory),remembered:()=>remembered,favorites:()=>favorites,forms:known,scene:'forest',file},events);
 void guild.artwork(openStage(publish),DUNGEONS);
 return Object.assign(window,{guild,publish,report:(next:Report)=>{window.own=next;publish();},view:(changes:Partial<WindowState>)=>{window.state=view(changes);publish();},close:async()=>{closed=true;clearTimeout(queued);await guild.close();}});
}
