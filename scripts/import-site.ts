import {copyFile,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {loadDex,trackerFetch} from '../src/catalog';
import {cachedFetch,importSpecies,together} from '../src/importer';
const PACK='assets/local',OUT='docs/site/pmd',TOGETHER=6;
const CAST=[1,4,7,25,39,52,54,104,133,143,152,155,158,175,216,252,255,258,300,302,393,446,447,570,702,778];
const GREETINGS=['Hop','Pose','Rotate','Charge'];
const MENU=['menu.ttf','window-blue.png','choice-blue.png','choice-green.png','cursor.png'];
interface Move {file:string;w:number;h:number;rows:number;durations:number[];anchors:number[][][]}
interface Resident {dex:number;name:string;artists:string[];source:string;moves:Record<string,Move>}
await rm(OUT,{recursive:true,force:true});await mkdir(OUT,{recursive:true});
for(const file of MENU)await copyFile(join(PACK,'ui',file),join(OUT,file));
const catalog=await loadDex(PACK,trackerFetch),get=cachedFetch(PACK),names=new TextDecoder().decode(await get('spritebot_credits.txt'));
const residents:Resident[]=[];
await together(CAST,TOGETHER,async dex=>{
 const entry=catalog.species.find(species=>species.dex===dex)!,id=entry.name.toLowerCase().replace(/[^a-z]+/g,'-');
 const {species,written,files}=await importSpecies({id,name:entry.name,dex,path:entry.forms[0].path,label:'Normal',optional:GREETINGS},get,names);
 const greeting=GREETINGS.find(action=>species.animations[action])??'Idle',moves:Resident['moves']={};
 for(const [use,action] of [['Idle','Idle'],['Walk','Walk'],['Sleep','Sleep'],['Greet',greeting]]){
  const {file,w,h,rows,durations,anchors}=species.animations[action],name=id+'-'+file.split('/').at(-1);
  await writeFile(join(OUT,name),written[file]);moves[use]={file:name,w,h,rows,durations,anchors};
 }
 residents.push({dex,name:entry.name,artists:species.artists,source:files[0].source,moves});
});
residents.sort((a,b)=>a.dex-b.dex);
await writeFile(join(OUT,'residents.json'),JSON.stringify(residents)+'\n');
const {credit}=JSON.parse(await readFile(join(PACK,'ui/ui.json'),'utf8'));
const folder=(source:string)=>source.replace('raw.githubusercontent.com/PMDCollab/SpriteCollab/','github.com/PMDCollab/SpriteCollab/tree/').replace(/\/[^/]+$/,'');
await writeFile(join(OUT,'CREDITS.md'),`# Artwork on the site

An unofficial, non-commercial fan project. Pokémon and the game artwork belong to their owners. The project's
code licence does not cover the files in this folder.

- ${MENU.map(file=>'`'+file+'`').join(', ')}: ${credit}
- The Pokémon come unchanged from [PMD SpriteCollab](https://sprites.pmdcollab.org/), under
  [CC BY-NC 4.0](https://github.com/PMDCollab/SpriteCollab/blob/master/LICENSE.md):

| Pokémon | Artists |
| --- | --- |
${residents.map(({name,artists,source})=>`| [${name}](${folder(source)}) | ${artists.join(', ')} |`).join('\n')}
`);
console.log(residents.length+' residents: '+residents.map(({name,moves})=>name+' '+moves.Greet.file.split('-').at(-1)).join(', '));
