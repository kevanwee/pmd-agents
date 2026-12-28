import type {GameTypes} from './gamedata';
import type {Species} from './world';
export type Pools='water'|'lava'|'sky';
export type Crossing='walk'|'swim'|'lava'|'float';
export interface Dungeon {id:string;name:string;tileset:string;pools:Pools;wild:number[]}
export interface Tileset {file:string;columns:number;still:number;live:number;frames:number;frameMs:number;lookup:number[]}
export interface DungeonData {version:1;revision:string;credit:string;dungeons:Dungeon[];tilesets:Record<string,Tileset>;stairs:string;trap?:string;movement:Record<string,Crossing>;levitates:number[]}
export const LOOKUP=2304;
const MAX_DUNGEONS=32,MAX_CHUNKS=250,MAX_FRAMES=32,MAX_WILD=512,LAST_DEX=1025;
const POOLS=['water','lava','sky'],CROSSINGS=['walk','swim','lava','float'];
const ACROSS:Record<Crossing,Pools[]>={walk:[],swim:['water'],lava:['lava'],float:['water','lava','sky']};
const within=(value:unknown,low:number,high:number)=>Number.isInteger(value)&&(value as number)>=low&&(value as number)<=high;
const text=(value:unknown,limit=60)=>typeof value==='string'&&value.length>0&&value.length<=limit;
const dexList=(value:unknown,limit:number)=>Array.isArray(value)&&value.length<=limit&&value.every(dex=>within(dex,1,LAST_DEX));
const isTileset=(t:Tileset)=>!!t&&/^dungeons\/\d+\.png$/.test(t.file)&&within(t.columns,1,64)&&within(t.still,1,MAX_CHUNKS)&&within(t.live,0,MAX_CHUNKS)&&within(t.frames,1,MAX_FRAMES)&&within(t.frameMs,16,2000)&&
 Array.isArray(t.lookup)&&t.lookup.length===LOOKUP&&t.lookup.every(chunk=>within(chunk,0,t.still+t.live-1));
export function parseDungeons(value:unknown):DungeonData {
 const data=value as DungeonData;
 if(!data||data.version!==1||!text(data.revision)||!text(data.credit,400)||data.stairs!=='dungeons/stairs.png'||data.trap!==undefined&&data.trap!=='dungeons/trap.png')throw Error('Unsupported dungeon data');
 if(!data.tilesets||typeof data.tilesets!=='object'||Object.keys(data.tilesets).length>MAX_DUNGEONS)throw Error('Missing tilesets');
 for(const [id,tileset] of Object.entries(data.tilesets))if(!isTileset(tileset))throw Error('Invalid tileset '+id);
 if(!Array.isArray(data.dungeons)||!within(data.dungeons.length,1,MAX_DUNGEONS)||new Set(data.dungeons.map(d=>d?.id)).size!==data.dungeons.length)throw Error('Missing dungeons');
 for(const d of data.dungeons)if(!d||!/^[a-z0-9]{1,40}$/.test(d.id)||!text(d.name)||!Object.hasOwn(data.tilesets,d.tileset)||!POOLS.includes(d.pools)||!dexList(d.wild,MAX_WILD))throw Error('Invalid dungeon '+d?.id);
 if(!data.movement||typeof data.movement!=='object'||!Object.entries(data.movement).every(([dex,crossing])=>/^\d{4}$/.test(dex)&&CROSSINGS.includes(crossing))||!dexList(data.levitates,LAST_DEX))throw Error('Invalid movement types');
 return data;
}
export function crossingOf(species:Pick<Species,'dex'|'element'>,data:DungeonData,types?:GameTypes):Crossing {
 const dex=String(species.dex??0).padStart(4,'0'),recorded=data.movement[dex];
 if(recorded)return recorded;
 const own=types?.[dex]??[species.element??''];
 if(own.includes('flying')||data.levitates.includes(species.dex??0))return 'float';
 return own.includes('water')?'swim':own.includes('fire')?'lava':'walk';
}
export const crosses=(crossing:Crossing,pools:Pools)=>ACROSS[crossing].includes(pools);
