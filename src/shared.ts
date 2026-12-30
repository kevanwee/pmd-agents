import {RETURN_TIME} from './expedition';
import type {SpeciesByForm} from './favorites';
import type {GuildMemory} from './guildMemory';
import {emptyState,Host,type Copy,type GuildState,type Moment,type Order,type Request,type WindowState} from './host';
import {Link} from './link';
import {parseCharacters,parseReport,parseRequest,parseWindow} from './messages';
import {STAYS,TRUSTED,type Report} from './roll';
import {INTERVAL,type Stage,type StageFrame} from './stage';
import {TeamFile} from './teamFile';
export type Connection='joining'|'host'|'guest'|'reconnecting'|'alone';
export interface SharedEvents {changed():void;picture(frame:StageFrame):void;order(order:Order):void;learn(species:string[]):Promise<void>}
export interface SharedOptions {id:string;memory:GuildMemory;remembered:()=>Record<string,string>;favorites:()=>string[];forms:SpeciesByForm;scene:string;file?:string}
type FromHost={type:'team';state:GuildState}|{type:'stage';frame:StageFrame}|{type:'moment'}&Moment|{type:'memory';characters:Record<string,string>}|{type:'order';order:Order};
const COPY_TIME=2000,NOTICE_AFTER=2000,MARGIN=20;
const quiet=(frame:StageFrame):StageFrame=>({...frame,noises:[]});
export class SharedGuild {
 connection:Connection='joining';state:GuildState;
 private host?:Host;private link?:Link;private opened?:{stage:Stage;dungeons:string[]};private readonly file?:TeamFile;
 private starting=false;private queue:Promise<void>=Promise.resolve();private closed=false;
 private moment?:Moment;private characters:Record<string,string>={};private sent={report:'',window:'',memory:-1};
 private performing?:ReturnType<typeof setInterval>;private copying?:ReturnType<typeof setInterval>;private noticing?:ReturnType<typeof setTimeout>;
 constructor(private readonly options:SharedOptions,private readonly events:SharedEvents){
  this.state=emptyState(options.scene);if(options.file)this.file=new TeamFile(options.file);
 }
 get shared(){return this.connection!=='alone'&&this.connection!=='joining';}
 join(address:string|undefined,secret:string){
  if(!address){this.alone();return;}
  this.link=new Link(address,secret,this.options.id,{
   host:()=>this.startHost(),guest:()=>this.becomeGuest(),alone:()=>this.alone(),
   lost:()=>{this.noticing=setTimeout(()=>this.enter('reconnecting'),NOTICE_AFTER);},
   silent:silent=>this.enter(silent?'reconnecting':'guest'),
   fromHost:message=>this.fromHost(message as FromHost),fromWindow:(from,message)=>this.fromWindow(from,message),
   left:from=>{this.host?.leave(from);this.events.changed();this.later(STAYS);}
  });
  this.link.start();
 }
 alone(){if(!this.host)this.begin();this.enter('alone');}
 async separate(){
  const {link,host}=this;this.link=undefined;this.stopHost();
  await Promise.all([link?.close(host&&{type:'moment',...host.moment}),this.file?.remove()]);
  if(this.closed)return;
  this.options.memory.take(host?.characters??this.characters,this.state.removed);this.alone();
 }
 async artwork(stage:Stage,dungeons:string[]){
  this.opened={stage,dungeons};if(!this.host||this.starting)return;
  await this.host.open(stage,dungeons);this.compose();
 }
 update(report:Report,window:WindowState){
  const {host,link,options:{id}}=this;
  if(host){host.window(id,window);host.report(id,report);this.compose();return;}
  for(const [type,value] of [['window',window],['report',report]] as const){
   const text=JSON.stringify(value);if(link?.role!=='guest'||text===this.sent[type])continue;
   this.sent[type]=text;link.ask({type,[type]:value});
  }
 }
 ask(request:Request){if(this.host)this.carryOut(this.options.id,request);else this.link?.ask({type:'ask',request});}
 async close(){
  this.closed=true;const {host,link}=this,shared=this.connection==='host';this.stopHost();clearTimeout(this.noticing);
  await Promise.all([link?.close(host&&shared?{type:'moment',...host.moment}:undefined),this.file?.remove()]);
 }
 private enter(connection:Connection){clearTimeout(this.noticing);if(this.closed)return;this.connection=connection;this.events.changed();}
 private later(time:number){setTimeout(()=>{if(!this.closed)this.events.changed();},time+MARGIN).unref();}
 private begin(copy?:Copy){
  const {memory,favorites,forms}=this.options,host=this.host=new Host({memory,favorites,forms,scene:this.state.scene});
  if(copy){host.continue(copy);this.later(TRUSTED);this.later(STAYS);}
  this.starting=true;
  return this.next(async()=>{if(this.opened)await host.open(this.opened.stage,this.opened.dungeons);this.starting=false;this.events.changed();});
 }
 private startHost(){
  clearTimeout(this.noticing);this.sent.memory=-1;
  if(!this.host)void this.begin(this.moment&&this.copy(this.moment));
  void this.next(async()=>{if(this.host)this.enter('host');});
  this.copying=setInterval(()=>{if(this.link?.connected.length&&this.host)this.link.everyone({type:'moment',...this.host.moment});},COPY_TIME);
 }
 private stopHost(){this.host=undefined;this.starting=false;clearInterval(this.performing);this.performing=undefined;clearInterval(this.copying);}
 private becomeGuest(){
  this.stopHost();this.sent={report:'',window:'',memory:-1};void this.file?.remove();
  const {memory,remembered}=this.options;this.link!.ask({type:'characters',characters:{...remembered(),...memory.chosen}});this.events.changed();
 }
 private copy({journey,picture}:Moment):Copy{
  const {state,characters}=this,{stage,expedition}=state,sent=picture?.frame;
  const frame=sent&&stage&&sent.floor===stage.floor&&sent.at>stage.at?sent:stage;
  return {state,characters,journey:{...journey,current:expedition,over:Math.max(journey.over,Date.now()+RETURN_TIME)},picture:frame&&{frame,seen:picture?.seen??[]}};
 }
 private compose(){
  const {host,link,options:{memory}}=this;if(!host||this.starting)return;
  const state=this.state=host.compose();
  if(this.connection==='host'){
   if(this.sent.memory!==memory.changes){this.sent.memory=memory.changes;link?.everyone({type:'memory',characters:memory.chosen});}
   link?.everyone({type:'team',state});
   void this.file?.write(Object.fromEntries(state.agents.filter(({id,attached,ended})=>attached&&!ended&&state.assignments[id]).map(({id})=>[id,state.assignments[id]])));
  }
  this.perform();
 }
 private perform(){
  if(this.performing)return;
  let last=Date.now();
  this.performing=setInterval(()=>{
   const now=Date.now(),{host,link,options:{id}}=this,frame=host?.step(now-last);last=now;
   if(!host||!frame){clearInterval(this.performing);this.performing=undefined;return;}
   this.state.stage=quiet(frame);const {watchers}=host;
   if(watchers.includes(id))this.events.picture(frame);
   if(this.connection==='host')link?.some(watchers.filter(one=>one!==id),{type:'stage',frame});
  },INTERVAL);
 }
 private next(work:()=>Promise<void>){return this.queue=this.queue.then(()=>this.closed?undefined:work()).catch(()=>{});}
 private async learn(species:string[]){const {forms}=this.options,missing=[...new Set(species)].filter(id=>!forms.has(id));if(forms.size&&missing.length)await this.events.learn(missing);}
 private carryOut(from:string,request:Request){
  void this.next(async()=>{
   if(request.type==='character')await this.learn([request.species]);
   for(const order of this.host?.ask(from,request)??[])if(order.to===this.options.id)this.events.order(order);else this.link?.tell(order.to,{type:'order',order});
   this.events.changed();
  });
 }
 private fromWindow(from:string,message:unknown):boolean{
  const {type,...rest}=(message??{}) as Record<string,unknown>;
  const apply=<T>(value:T|undefined,work:(host:Host,value:T)=>void|Promise<void>)=>{
   if(value===undefined)return false;
   void this.next(async()=>{if(this.host){await work(this.host,value);this.events.changed();}});return true;
  };
  if(type==='report')return apply(parseReport(rest.report),(host,report)=>host.report(from,report));
  if(type==='window')return apply(parseWindow(rest.window),(host,window)=>host.window(from,window));
  if(type==='characters')return apply(parseCharacters(rest.characters),async(host,characters)=>{
   await this.learn(Object.values(characters));host.adopt(characters);
   this.link?.tell(from,{type:'memory',characters:host.characters});this.link?.tell(from,{type:'moment',...host.moment});
  });
  const request=type==='ask'?parseRequest(rest.request):undefined;if(request)this.carryOut(from,request);
  return !!request;
 }
 private fromHost(message:FromHost){
  if(message.type==='stage'){this.state.stage=quiet(message.frame);this.events.picture(message.frame);}
  if(message.type==='moment')this.moment=message;
  if(message.type==='memory')this.characters=message.characters;
  if(message.type==='order')this.events.order(message.order);
  if(message.type!=='team')return;
  this.state=message.state;void this.learn(Object.values(message.state.assignments));this.enter('guest');
 }
}
