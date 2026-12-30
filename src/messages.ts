import {activities,kinds,type Agent} from './core';
import type {Request,WindowState} from './host';
import type {JournalEntry} from './journal';
import type {Place,Report} from './roll';
import type {Evidence} from './transcripts';
const ID=/^[a-zA-Z0-9:_-]{1,160}$/,SPECIES=/^[a-z0-9-]{1,48}$/,MOST_AGENTS=128,MOST_ENTRIES=32,LONGEST_TEXT=300;
type Check=(value:any)=>boolean;
type Shape=Record<string,Check>;
const id:Check=value=>typeof value==='string'&&ID.test(value),species:Check=value=>typeof value==='string'&&SPECIES.test(value);
const text:Check=value=>typeof value==='string'&&value.length<=LONGEST_TEXT,flag:Check=value=>typeof value==='boolean',count:Check=value=>Number.isInteger(value)&&value>=0,time:Check=value=>Number.isFinite(value)&&value>=0;
const among=(...values:readonly unknown[]):Check=>value=>values.includes(value),optional=(check:Check):Check=>value=>value===undefined||check(value);
const isObject=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const listOf=(check:Check,most:number):Check=>value=>Array.isArray(value)&&value.length<=most&&value.every(check);
const mapOf=(check:Check):Check=>value=>isObject(value)&&Object.entries(value).every(([key,one])=>id(key)&&check(one));
const activity=among(...activities);
const AGENT:Shape={id,provider:among('codex','claude','terminal'),parent:optional(id),attached:flag,activity,attention:among('none','approval','input','error'),outcome:among('','finished','failed','interrupted'),attentionTool:optional(id),ended:flag,lastSeen:time,tools:mapOf(activity),turn:optional(id),latest:optional(activity),started:count,finished:count,errors:count,erred:flag};
const EVIDENCE:Shape={source:among('transcript','hook','terminal'),version:optional(text),client:optional(text),project:optional(text),workspace:optional(text),partial:optional(flag),connection:optional(among('observing','unavailable','paused'))};
const ENTRY:Shape={at:time,kind:among(...kinds),activity:optional(activity),failed:optional(among(true)),source:among('hook','transcript','terminal')};
const PLACE:Shape={key:text,name:text,parent:text};
const WINDOW:Shape={watching:flag,still:flag,minimized:time,inUse:flag,name:text,canComeForward:flag,notifies:flag};
const REQUESTS:Record<Request['type'],Shape>={attach:{id},detach:{id},focus:{id},link:{id,terminal:value=>value===''||id(value)},character:{id,species},scene:{id:species},artwork:{}};
function pick<T>(value:unknown,shape:Shape):T|undefined{
 if(!isObject(value)||!Object.entries(shape).every(([key,check])=>check(value[key])))return;
 return Object.fromEntries(Object.keys(shape).filter(key=>value[key]!==undefined).map(key=>[key,value[key]])) as T;
}
function all<T>(value:unknown,parse:(one:unknown)=>T|undefined,most=Infinity):T[]|undefined{
 if(!Array.isArray(value)||value.length>most)return;
 const parsed=value.map(parse);return parsed.includes(undefined)?undefined:parsed as T[];
}
function each<T>(value:unknown,parse:(one:unknown)=>T|undefined):Record<string,T>|undefined{
 if(!isObject(value)||!Object.keys(value).every(id))return;
 const parsed=all(Object.values(value),parse);return parsed&&Object.fromEntries(Object.keys(value).map((key,n)=>[key,parsed[n]]));
}
export function parseReport(value:unknown):Report|undefined{
 if(!isObject(value))return;
 const agents=all(value.agents,one=>pick<Agent>(one,AGENT),MOST_AGENTS),evidence=each(value.evidence,one=>pick<Evidence>(one,EVIDENCE)),places=each(value.places,one=>pick<Place>(one,PLACE));
 const journal=each(value.journal,list=>all(list,one=>pick<JournalEntry>(one,ENTRY),MOST_ENTRIES));
 const rest=pick<Pick<Report,'links'|'likelyLinks'|'terminalNames'|'openChats'>>(value,{links:mapOf(id),likelyLinks:mapOf(id),terminalNames:mapOf(text),openChats:listOf(id,MOST_AGENTS)});
 return agents&&evidence&&places&&journal&&rest&&{agents,evidence,places,journal,...rest};
}
export const parseWindow=(value:unknown)=>pick<WindowState>(value,WINDOW);
export function parseRequest(value:unknown):Request|undefined{
 const type=isObject(value)?value.type as Request['type']:undefined;
 return type&&Object.hasOwn(REQUESTS,type)?pick<Request>(value,{type:among(type),...REQUESTS[type]}):undefined;
}
export const parseCharacters=(value:unknown)=>mapOf(species)(value)?value as Record<string,string>:undefined;
