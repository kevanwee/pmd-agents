import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {loadDex,trackerFetch} from '../src/catalog';
import {cachedFetch,importSpecies,together,type ImportResult} from '../src/importer';
import {moveListed,present,writeWild} from '../src/wild';
const TOGETHER=10;
const output=process.argv.indexOf('--output');
if(output>=0&&!process.argv[output+1])throw Error('--output needs a pack directory');
const root=resolve(output>=0?process.argv[output+1]:'assets/local');
const manifest=JSON.parse(await readFile(resolve(root,'manifest.json'),'utf8'));
if(!manifest.dungeons)throw Error('This pack has no dungeons yet. Run npm run import:scenery first.');
const {dungeons}=JSON.parse(await readFile(resolve(root,manifest.dungeons),'utf8')) as {dungeons:{wild:number[]}[]};
await moveListed(root);
const imported=await present(root);
const idOf=(dex:number)=>'wild-'+String(dex).padStart(4,'0');
const waiting=[...new Set(dungeons.flatMap(dungeon=>dungeon.wild))].filter(dex=>!imported.has(dex));
const catalog=await loadDex(root,trackerFetch),get=cachedFetch(root);
const names=new TextDecoder().decode(await get('spritebot_credits.txt'));
let added=0;const unusable:string[]=[];
await together(waiting,TOGETHER,async dex=>{
 const species=catalog.species.find(entry=>entry.dex===dex),form=species?.forms[0];
 if(!species||!form?.ready||!form.portrait){unusable.push(idOf(dex)+' (not drawn)');return;}
 let result:ImportResult,failedDownload=false;
 const download=async(rel:string)=>{try{return await get(rel);}catch(error){failedDownload=true;throw error;}};
 try{result=await importSpecies({id:idOf(dex),name:species.name,dex,path:form.path,label:'Normal',optional:['Hurt','Faint']},download,names);}
 catch(error){
  if(failedDownload)throw error;
  unusable.push(idOf(dex)+' ('+(error as Error).message+')');return;
 }
 await writeWild(root,result);added++;
 if(added%50===0)console.log(added+' of '+waiting.length);
});
console.log(`${added} wild Pokémon added, ${imported.size} already present.`+(unusable.length?' Skipped: '+unusable.join(', '):''));
