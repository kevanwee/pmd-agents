import {copyFile,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {loadPack} from '../src/assets';
import {loadDex,trackerFetch} from '../src/catalog';
import {cachedFetch,importSpecies,REV,together} from '../src/importer';
import {movesFor} from 'dungeon-engine/dungeon';
import {loadCast} from '../src/wild';
import type {Species} from '../src/world';
const PACK='assets/local',OUT='docs/site/pmd',TOGETHER=6;
const CAST=[1,4,7,25,39,52,54,104,133,143,152,155,158,175,216,252,255,258,300,302,393,446,447,570,702,778];
const GREETINGS=['Hop','Pose','Rotate','Charge'];
const MENU=['menu.ttf','window-blue.png','choice-blue.png','cursor.png'];
const DUNGEON='tinywoods',SEED=5,WILD=18,TEAM=['charmander','squirtle','eevee','riolu','bulbasaur','ceruledge','blastoise','charizard'];
const TEAM_ACTIONS=['Idle','Walk','Attack','Sleep','Hurt','Charge'],WILD_ACTIONS=['Idle','Walk','Attack','Hurt','Faint'];
interface Move {file:string;w:number;h:number;rows:number;durations:number[];anchors:number[][][]}
interface Resident {dex:number;name:string;artists:string[];moves:Record<string,Move>}
const dexOf=(dex:number)=>String(dex).padStart(4,'0');
await rm(OUT,{recursive:true,force:true});await mkdir(OUT,{recursive:true});
for(const file of MENU)await copyFile(join(PACK,'ui',file),join(OUT,file));
const catalog=await loadDex(PACK,trackerFetch),get=cachedFetch(PACK),names=new TextDecoder().decode(await get('spritebot_credits.txt'));
const residents:Resident[]=[];
await together(CAST,TOGETHER,async dex=>{
 const entry=catalog.species.find(species=>species.dex===dex)!,id=entry.name.toLowerCase().replace(/[^a-z]+/g,'-');
 const {species,written}=await importSpecies({id,name:entry.name,dex,path:entry.forms[0].path,label:'Normal',optional:GREETINGS},get,names);
 const greeting=GREETINGS.find(action=>species.animations[action])??'Idle',moves:Resident['moves']={};
 for(const [use,action] of [['Idle','Idle'],['Walk','Walk'],['Sleep','Sleep'],['Greet',greeting]]){
  const {file,w,h,rows,durations,anchors}=species.animations[action],name=id+'-'+file.split('/').at(-1);
  await writeFile(join(OUT,name),written[file]);moves[use]={file:name,w,h,rows,durations,anchors};
 }
 residents.push({dex,name:entry.name,artists:species.artists,moves});
});
residents.sort((a,b)=>a.dex-b.dex);
await writeFile(join(OUT,'residents.json'),JSON.stringify(residents)+'\n');
const {sprites,wild,credits}=await exportWorld();
const published=(text:string)=>text.replace(' Local reference only.','');
const {credit}=JSON.parse(await readFile(join(PACK,'ui/ui.json'),'utf8'));
const folder=(path:string)=>`https://github.com/PMDCollab/SpriteCollab/tree/${REV}/sprite/${path}`;
const drawn=[...residents.map(({dex,name,artists})=>({name,artists,path:dexOf(dex)})),...[...sprites,...wild].map(({name,artists,dex,form})=>({name,artists,path:form?.path||dexOf(dex!)}))];
const credited=[...new Map(drawn.map(one=>[one.path,one])).values()].sort((a,b)=>a.path.localeCompare(b.path));
await writeFile(join(OUT,'CREDITS.md'),`# Artwork on the site

An unofficial, non-commercial fan project. Pokémon and the game artwork belong to their owners. The project's
code licence does not cover the files in this folder.

- ${MENU.map(file=>'`'+file+'`').join(', ')}: ${published(credit)}
${credits.map(text=>'- `world`: '+published(text)).join('\n')}
- The Pokémon come unchanged from [PMD SpriteCollab](https://sprites.pmdcollab.org/), under
  [CC BY-NC 4.0](https://github.com/PMDCollab/SpriteCollab/blob/master/LICENSE.md):

| Pokémon | Artists |
| --- | --- |
${credited.map(({name,artists,path})=>`| [${name}](${folder(path)}) | ${artists.join(', ')} |`).join('\n')}
`);
console.log(residents.length+' residents: '+residents.map(({name,moves})=>name+' '+moves.Greet.file.split('-').at(-1)).join(', '));
async function exportWorld(){
 const root=resolve(PACK),pack=await loadPack(root),moves=pack.moves!,dungeons=pack.dungeons!,dungeon=dungeons.dungeons.find(({id})=>id===DUNGEON)!,tileset=dungeons.tilesets[dungeon.tileset];
 const team=TEAM.map(id=>pack.sprites.find(species=>species.id===id)!),wild=(await loadCast(root,dungeon.wild,SEED)).slice(0,WILD);
 const learnsets:Record<string,string[]>={},used=new Set<string>(),idOf=new Map(Object.entries(moves.moves).map(([id,move])=>[move,id]));
 const only=(species:Species,actions:string[])=>({...species,animations:Object.fromEntries(Object.entries(species.animations).filter(([action])=>actions.includes(action)))});
 const fighter=(species:Species,actions:string[])=>{
  const set=movesFor(species,moves,pack.types)!,known=[...new Set([...set.ordinary,...set.strong,...set.ranged])],ids=known.map(move=>idOf.get(move)!);
  learnsets[dexOf(species.dex!)]=ids;for(const id of ids)used.add(id);
  return only(species,[...actions,...known.map(({body})=>body)]);
 };
 const sprites=team.map(species=>fighter(species,TEAM_ACTIONS)),cast=wild.map(species=>fighter(species,WILD_ACTIONS));
 const keep=<T>(table:Record<string,T>,ids:Iterable<string>)=>Object.fromEntries([...ids].filter(id=>table[id]).map(id=>[id,table[id]]));
 const chosen=keep(moves.moves,used),effects=keep(moves.effects,new Set(Object.values(chosen).flatMap(({cast,attack,projectile,hit})=>[cast,attack,projectile,hit].filter(id=>id!==undefined))));
 const world={seed:SEED,sprites,wild:cast,types:keep(pack.types??{},[...sprites,...cast].map(({dex})=>dexOf(dex!))),moves:{...moves,moves:chosen,effects,learnsets,byType:{}},dungeons:{...dungeons,dungeons:[dungeon],tilesets:{[dungeon.tileset]:tileset}}};
 const files=[...[...sprites,...cast].flatMap(({animations})=>Object.values(animations)),...Object.values(effects),tileset].map(({file})=>file);
 for(const file of new Set([...files,dungeons.stairs,dungeons.trap!])){const to=join(OUT,'world',file);await mkdir(dirname(to),{recursive:true});await copyFile(join(root,file),to);}
 await writeFile(join(OUT,'world/world.json'),JSON.stringify(world)+'\n');
 return {sprites,wild:cast,credits:[moves.credit,dungeons.credit]};
}
