import type {GameTypes} from './gamedata';
import type {Species} from './world';
export interface Effect {file:string;w:number;h:number;rows:number;durations:number[][];origin:number[];attach:'head'|'body'|'ground';loop:boolean}
export interface Move {name:string;type:string;power:number;body:string;cast?:string;attack?:string;hit?:string;projectile?:string;arc:boolean}
export interface MoveData {version:1;revision:string;credit:string;effects:Record<string,Effect>;moves:Record<string,Move>;learnsets:Record<string,string[]>;byType:Record<string,string[]>}
const MAX_ENTRIES=1200,MAX_CELL=192,MAX_FRAMES=128,MAX_DURATION=600;
const within=(value:unknown,low:number,high:number)=>Number.isInteger(value)&&(value as number)>=low&&(value as number)<=high;
const text=(value:unknown,limit=60)=>typeof value==='string'&&value.length>0&&value.length<=limit;
function table<T>(value:unknown,name:string,valid:(entry:T)=>boolean):Record<string,T>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Missing '+name);
 const entries=Object.entries(value as Record<string,T>);
 if(entries.length>MAX_ENTRIES)throw Error('Too many '+name);
 for(const [key,entry] of entries)if(!entry||typeof entry!=='object'||!valid(entry))throw Error('Invalid '+name+' entry '+key);
 return value as Record<string,T>;
}
export function parseMoves(value:unknown):MoveData {
 const data=value as MoveData;
 if(!data||data.version!==1||!text(data.revision)||!text(data.credit,400))throw Error('Unsupported move data');
 const effects=table<Effect>(data.effects,'effects',e=>/^moves\/\d+\.png$/.test(e.file)&&within(e.w,1,MAX_CELL)&&within(e.h,1,MAX_CELL)&&[1,8].includes(e.rows)&&
  Array.isArray(e.durations)&&e.durations.length===e.rows&&e.durations.every(row=>Array.isArray(row)&&within(row.length,1,MAX_FRAMES)&&row.every(d=>within(d,1,MAX_DURATION)))&&
  Array.isArray(e.origin)&&e.origin.length===2&&e.origin.every(n=>within(n,-MAX_CELL,MAX_CELL))&&['head','body','ground'].includes(e.attach)&&typeof e.loop==='boolean');
 const moves=table<Move>(data.moves,'moves',m=>text(m.name)&&text(m.type)&&text(m.body)&&within(m.power,0,1000)&&typeof m.arc==='boolean'&&
  [m.cast,m.attack,m.hit,m.projectile].every(id=>id===undefined||Object.hasOwn(effects,id)));
 const known=(list:string[])=>Array.isArray(list)&&list.every(id=>Object.hasOwn(moves,id));
 table<string[]>(data.learnsets,'learnsets',known);table<string[]>(data.byType,'type lists',known);
 return data;
}
export interface MoveSet {ordinary:Move[];strong:Move[];ranged:Move[]}
const ATTACK_POWER=3,ORDINARY_MOVES=5,STRONG_MOVES=3;
const LISTED_AS:Record<string,string>={fairy:'normal'};
const showsEffect=(move:Move)=>!!(move.attack||move.hit||move.projectile);
function spread<T>(list:T[],count:number,start:number):T[]{
 const picks=Math.min(count,list.length);
 return Array.from({length:picks},(_,n)=>list[(start+(picks>1?Math.round(n*(list.length-1)/(picks-1)):0))%list.length]);
}
export function movesFor(species:Pick<Species,'dex'|'element'>,data:MoveData,types?:GameTypes):MoveSet|undefined {
 const dex=String(species.dex??0).padStart(4,'0');
 const attacks=(ids:string[])=>ids.map(id=>data.moves[id]).filter(move=>move.power>=ATTACK_POWER).sort((a,b)=>a.power-b.power);
 const learned=attacks(data.learnsets[dex]??[]);
 const listed=()=>attacks((types?.[dex]??[species.element??'']).flatMap(type=>data.byType[LISTED_AS[type]??type]??[]));
 const candidates=learned.length?learned:listed(),start=learned.length?0:species.dex??0;
 const vividest=candidates.some(showsEffect)?candidates.filter(showsEffect):candidates;
 if(!vividest.length)return;
 const strong=vividest.slice(-Math.max(1,Math.min(STRONG_MOVES,Math.floor(candidates.length/2))));
 const others=candidates.filter(move=>!strong.includes(move));
 const vivid=spread(others.filter(showsEffect),ORDINARY_MOVES,start);
 const ordinary=[...vivid,...spread(others.filter(move=>!showsEffect(move)),ORDINARY_MOVES-vivid.length,start)];
 return {ordinary:ordinary.length?ordinary:strong,strong,ranged:candidates.filter(move=>move.projectile).slice(-STRONG_MOVES)};
}
