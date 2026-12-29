import {cp,readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {mergeFiles,atomicWrite,locked} from './storage';
import {validDex,type Dex} from './dex';
import type {DungeonData} from 'dungeon-engine/dungeon';
import {addDungeons,addMenus,addMoves,addPlaces,RESCUE_PLACES} from './rescue/parts';
import {Workshop,type Download} from './rescue/workshop';
import type {Receipt} from './importer';
import {addSound} from './soundpack';
import {addStarters,isStarter} from './starters';
import {addWild,present} from './wild';
import type {Pack,SceneMap,Species} from './world';
export const PARTS=['pokemon','places','moves','dungeons','menus','wild','sound'] as const;
export type Part=typeof PARTS[number];
export const PART_NAMES:Record<Part,string>={pokemon:'Pokémon for your agents',places:'Friend Areas',moves:'moves',dungeons:'dungeons',menus:'menus',wild:'wild Pokémon',sound:'sound'};
export interface Progress {part:Part;done:number;total:number}
interface Manifest {version:1;revision?:string;sprites:Species[];dummy?:Species;maps:SceneMap[];credits?:unknown[];files?:Receipt[];moves?:string;dungeons?:string;ui?:string;sound?:string}
const FOLDERS:Partial<Record<Part,string>>={places:'maps',moves:'moves',dungeons:'dungeons',menus:'ui',sound:'sound'},MANIFEST_LIMIT=16_000_000;
const EMPTY:Manifest={version:1,sprites:[],maps:[],credits:[]};
const readJson=async<T>(root:string,file:string):Promise<T|undefined>=>{
 try{return JSON.parse(await readFile(resolve(root,file),'utf8')) as T;}
 catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return;throw error;}
};
const readManifest=(root:string)=>readJson<Manifest>(root,'manifest.json');
export async function wildWaiting(root:string,{dungeons}:Pick<DungeonData,'dungeons'>){
 const imported=await present(root),dex=await readJson<Dex>(root,'dex.json'),drawn=validDex(dex)?new Set(dex.species.filter(({forms:[form]})=>form?.ready&&form.portrait).map(({dex:number})=>number)):undefined;
 return [...new Set(dungeons.flatMap(({wild})=>wild))].filter(number=>!imported.has(number)&&(!drawn||drawn.has(number)));
}
export async function missingParts(root:string,pack?:Pack):Promise<Part[]>{
 const manifest=await readManifest(root)??EMPTY,places=new Set(manifest.maps.map(({id})=>id)),dungeons=manifest.dungeons===undefined?undefined:await readJson<DungeonData>(root,manifest.dungeons);
 const missing:Record<Part,boolean>={
  pokemon:!manifest.sprites.length||manifest.sprites.some(({id,animations})=>isStarter(id)&&!animations.Hurt),places:RESCUE_PLACES.some(({id})=>!places.has(id)),moves:!manifest.moves||!!pack?.movesError,dungeons:!dungeons?.trap||!!pack?.dungeonsError&&!pack.dungeons,
  menus:!manifest.ui||!!pack?.uiError,wild:!dungeons||(await wildWaiting(root,dungeons)).length>0,sound:!manifest.sound,
 };
 return PARTS.filter(part=>missing[part]);
}
async function backUp(root:string,parts:readonly Part[]){
 const exists=(file:string)=>stat(resolve(root,file)).then(()=>true,()=>false);
 if(!await exists('manifest.json'))return;
 const backup='backups/'+new Date().toISOString().replaceAll(/[:.]/g,'-');
 for(const file of ['manifest.json',...parts.flatMap(part=>FOLDERS[part]??[])])if(await exists(file))await cp(resolve(root,file),resolve(root,backup,file),{recursive:true});
}
export function withStarters(kept:Species[],starters:Species[]){
 const fresh=new Map(starters.map(species=>[species.id,species]));
 return kept.length?kept.map(species=>fresh.get(species.id)??species):starters;
}
async function make(part:Part,shop:Workshop):Promise<(manifest:Manifest)=>Partial<Manifest>>{
 switch(part){
  case 'pokemon':{const {sprites,dummy}=await addStarters(shop);return manifest=>({sprites:withStarters(manifest.sprites,sprites),dummy});}
  case 'places':{const maps=await addPlaces(shop),made=new Set(maps.map(({id})=>id));return manifest=>({maps:[...maps,...manifest.maps.filter(({id})=>!made.has(id))]});}
  case 'moves':{const moves=await addMoves(shop);return ()=>({moves});}
  case 'dungeons':{const dungeons=await addDungeons(shop);return ()=>({dungeons});}
  case 'menus':{const ui=await addMenus(shop);return ()=>({ui});}
  case 'wild':{
   const file=(await readManifest(shop.root))?.dungeons;if(!file)throw Error('The dungeons come before their wild Pokémon');
   await addWild(shop,async()=>wildWaiting(shop.root,(await readJson<DungeonData>(shop.root,file))!));return ()=>({});
  }
  case 'sound':{const sound=await addSound(shop,(await readManifest(shop.root))?.maps??[]);return ()=>({sound});}
 }
}
async function record(root:string,change:(manifest:Manifest)=>Partial<Manifest>,receipts:Receipt[]){
 const path=resolve(root,'manifest.json');
 await locked(path,async()=>{
  const manifest=await readManifest(root)??EMPTY,json=JSON.stringify({...manifest,...change(manifest),files:mergeFiles(manifest.files??[],receipts)})+'\n';
  if(Buffer.byteLength(json)>MANIFEST_LIMIT)throw Error('The pack has reached its supported size limit.');
  await atomicWrite(path,json);
 });
}
export async function addArtwork(root:string,parts:readonly Part[],{download,signal,onProgress,onPart}:{download:Download;signal:AbortSignal;onProgress?:(progress:Progress)=>void;onPart?:(part:Part)=>void}){
 if(parts.length)await backUp(root,parts);
 for(const part of PARTS.filter(name=>parts.includes(name))){
  const shop=new Workshop(root,download,signal,(done,total)=>onProgress?.({part,done,total}));
  const change=await make(part,shop);
  signal.throwIfAborted();
  await record(root,change,shop.receipts);onPart?.(part);
 }
}
