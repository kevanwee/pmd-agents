import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {validateSpecies} from './assets';
import {loadDex} from './catalog';
import {cachedFetch,importSpecies,together,RAW,type ImportResult,type Receipt} from './importer';
import type {Workshop} from './rescue/workshop';
import {seeded} from 'dungeon-engine/dungeon';
import {atomicWrite,locked} from './storage';
import type {Species} from './world';
export const CAST=48;
const TOGETHER=10;
const FOLDER='wild',MEASURED=/-(Shadow|Offsets)\.png$|\/AnimData\.xml$/;
const fileOf=(root:string,dex:number)=>resolve(root,FOLDER,String(dex).padStart(4,'0')+'.json');
export async function present(root:string):Promise<Set<number>>{
 const names=await readdir(resolve(root,FOLDER)).catch(()=>[]);
 return new Set(names.filter(name=>/^\d{4}\.json$/.test(name)).map(name=>parseInt(name)));
}
export function castOf(dexes:number[],seed:number,available:Set<number>):number[]{
 const random=seeded(seed),bag=dexes.filter(dex=>available.has(dex));
 for(let n=bag.length-1;n>0;n--){const other=Math.floor(random()*(n+1));[bag[n],bag[other]]=[bag[other],bag[n]];}
 return bag.slice(0,CAST);
}
export async function loadCast(root:string,dexes:number[],seed:number):Promise<Species[]>{
 const cast=await Promise.all(castOf(dexes,seed,await present(root)).map(async dex=>{
  try{const {species}=JSON.parse(await readFile(fileOf(root,dex),'utf8')) as {species:Species};await validateSpecies(root,species);return [species];}catch{return [];}
 }));
 return cast.flat();
}
const record=(root:string,species:Species,files:Receipt[])=>atomicWrite(fileOf(root,species.dex!),JSON.stringify({species,files})+'\n');
export async function writeWild(root:string,{species,files,written}:ImportResult){
 const kept=(file:string)=>!MEASURED.test(file);
 for(const [file,bytes] of Object.entries(written))if(kept(file))await atomicWrite(resolve(root,file),bytes);
 await validateSpecies(root,species);
 await record(root,species,files.filter(({file})=>kept(file)));
}
export async function moveListed(root:string){
 const path=resolve(root,'manifest.json');
 await locked(path,async()=>{
  const {wild,...manifest}=JSON.parse(await readFile(path,'utf8')) as {wild?:Species[];files?:Receipt[]};
  if(!wild)return;
  for(const species of wild)await record(root,species,(manifest.files??[]).filter(({file})=>file.startsWith('dex/'+species.id+'/')));
  await atomicWrite(path,JSON.stringify(manifest)+'\n');
 });
}
export async function addWild(shop:Workshop,waiting:()=>Promise<number[]>){
 const get=cachedFetch(shop.root,rel=>shop.download(RAW+rel));
 await moveListed(shop.root);
 const {species:catalog}=await loadDex(shop.root,get),dexes=await waiting(),names=await shop.text(RAW+'spritebot_credits.txt','spritebot_credits.txt','Unmodified');
 shop.expect(dexes.length);
 await together(dexes,TOGETHER,async dex=>{
  const {name,forms:[form]}=catalog.find(entry=>entry.dex===dex)!;
  await writeWild(shop.root,await importSpecies({id:'wild-'+String(dex).padStart(4,'0'),name,dex,path:form.path,label:'Normal',optional:['Hurt','Faint']},get,names));
  shop.finish();
 });
}
