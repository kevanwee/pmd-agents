import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {addArtwork,missingParts,PARTS,withStarters,type Part,type Progress} from '../src/artwork';
import {loadPack} from '../src/assets';
import {writeWild} from '../src/wild';
import type {Species} from '../src/world';
import {dungeonData,moveData,wildSpecies,writePack} from './fixtures';
const inFolder=async(work:(root:string)=>Promise<void>)=>{const root=await mkdtemp(join(tmpdir(),'pmd-artwork-'));try{await work(root);}finally{await rm(root,{recursive:true,force:true});}};
const read=async(root:string,file='manifest.json')=>JSON.parse(await readFile(join(root,file),'utf8'));
const amend=async(root:string,changes:object)=>writeFile(join(root,'manifest.json'),JSON.stringify({...await read(root),...changes}));
const offline=async()=>{throw Error('offline');},running=()=>new AbortController().signal;
test('a folder without a pack lacks every part, and setup can start there',()=>inFolder(async root=>{
 assert.deepEqual(await missingParts(root),[...PARTS]);assert.deepEqual(await missingParts(join(root,'none')),[...PARTS]);
}));
test('a pack names only what it lacks',()=>inFolder(async root=>{
 await writePack(root,moveData(),{...dungeonData(),trap:'dungeons/stairs.png'});
 assert.deepEqual(await missingParts(root),['places','menus','wild','sound'],'the fixture has one Friend Area and nobody in its dungeons');
 for(const dex of [16,191])await writeWild(root,{species:wildSpecies(dex),files:[],written:{},skipped:[]});
 await amend(root,{ui:'ui/ui.json',sound:'sound/sounds.json'});
 assert.deepEqual(await missingParts(root),['places']);
}));
test('dungeons from before the traps count as missing',()=>inFolder(async root=>{
 await writePack(root,moveData(),dungeonData());assert.ok((await missingParts(root)).includes('dungeons'));
}));
test('Pokémon that nobody has drawn yet are not called missing',()=>inFolder(async root=>{
 await writePack(root,moveData(),{...dungeonData(),trap:'dungeons/stairs.png'});await writeWild(root,{species:wildSpecies(16),files:[],written:{},skipped:[]});
 assert.ok((await missingParts(root)).includes('wild'));
 const form={path:'0191',label:'Normal',id:'sunkern',ready:false,portrait:false,complete:0,credit:'',actions:0};
 await writeFile(join(root,'dex.json'),JSON.stringify({version:1,revision:'47e5b9920bc5b2b491c53b18076300dc6813f103',species:[{dex:191,name:'Sunkern',forms:[form]}]}));
 assert.ok(!(await missingParts(root)).includes('wild'));
}));
test('starting Pokémon without the newer animations count as missing, those you added do not',()=>inFolder(async root=>{
 await writePack(root,moveData(),dungeonData());assert.ok(!(await missingParts(root)).includes('pokemon'));
 const {sprites:[added]}=await read(root),old={...added,id:'eevee',name:'Eevee',dex:133};
 await amend(root,{sprites:[added,old]});assert.ok((await missingParts(root)).includes('pokemon'));
 await amend(root,{sprites:[added,{...old,animations:{...old.animations,Hurt:old.animations.Idle}}]});assert.ok(!(await missingParts(root)).includes('pokemon'));
}));
test('refreshed starters replace the old ones and nothing else',()=>{
 const species=(id:string,note:string)=>({id,name:note}) as unknown as Species;
 assert.deepEqual(withStarters([species('mine','kept'),species('eevee','old')],[species('eevee','new'),species('riolu','new')]).map(({id,name})=>[id,name]),[['mine','kept'],['eevee','new']]);
 assert.deepEqual(withStarters([],[species('eevee','new'),species('riolu','new')]).map(({id})=>id),['eevee','riolu']);
});
test('damaged files are offered again',()=>inFolder(async root=>{
 await writePack(root,'{broken',{...dungeonData(),trap:'dungeons/stairs.png'});
 assert.ok(!(await missingParts(root)).includes('moves'));assert.ok((await missingParts(root,await loadPack(root))).includes('moves'));
}));
test('a failed download changes nothing in the pack, and leaves the old state in a backup',()=>inFolder(async root=>{
 await writePack(root,moveData(),dungeonData());const before=await readFile(join(root,'manifest.json'),'utf8');
 await assert.rejects(addArtwork(root,['menus'],{download:offline,signal:running()}),/offline/);
 assert.equal(await readFile(join(root,'manifest.json'),'utf8'),before);
 const [backup]=await readdir(join(root,'backups'));assert.equal(await readFile(join(root,'backups',backup,'manifest.json'),'utf8'),before);
 await assert.rejects(addArtwork(root,['moves'],{download:offline,signal:running()}),/offline/);
 const redone=(await readdir(join(root,'backups'))).find(name=>name!==backup)!;assert.ok(existsSync(join(root,'backups',redone,'moves','moves.json')),'a part that is made again is backed up first');
}));
test('stopping keeps what was downloaded and says that it stopped',()=>inFolder(async root=>{
 const stop=new AbortController(),asked:string[]=[];
 const download=async(url:string)=>{asked.push(url);stop.abort();return new TextEncoder().encode('kept');};
 await assert.rejects(addArtwork(root,['pokemon'],{download,signal:stop.signal}),{name:'AbortError'});
 assert.equal(asked.length,1);assert.equal(await readFile(join(root,'sources','spritebot_credits.txt'),'utf8'),'kept');assert.ok(!existsSync(join(root,'manifest.json')));
}));
const LOCAL='assets/local',hasPack=existsSync(LOCAL+'/sources/ui')&&existsSync(LOCAL+'/sources/dungeons');
test('the parts made from the cached game files match the pack made before',{skip:!hasPack},()=>inFolder(async root=>{
 const made=new Set<Part>(),progress:Progress[]=[];
 for(const folder of ['ui','dungeons'])await cp(join(LOCAL,'sources',folder),join(root,'sources',folder),{recursive:true});
 await mkdir(dirname(join(root,'manifest.json')),{recursive:true});await writeFile(join(root,'manifest.json'),JSON.stringify({version:1,sprites:[],maps:[],files:[{file:'kept',source:'x'}]}));
 await addArtwork(root,['menus','dungeons'],{download:offline,signal:running(),onProgress:step=>{progress.push(step);made.add(step.part);}});
 assert.deepEqual([...made],['dungeons','menus'],'dungeons come before the parts that need them');assert.deepEqual(progress.filter(({done,total})=>done>total),[]);
 assert.deepEqual(await readFile(join(root,'ui/menu.ttf')),await readFile(join(LOCAL,'ui/menu.ttf')));
 const strip=(data:any)=>{const {revision:_,...rest}=data;return rest;};
 assert.deepEqual(strip(await read(root,'ui/ui.json')),strip(await read(LOCAL,'ui/ui.json')));
 const [now,before]=[await read(root,'dungeons/dungeons.json'),await read(LOCAL,'dungeons/dungeons.json')];
 assert.deepEqual([now.dungeons,now.movement,now.levitates,now.credit],[before.dungeons,before.movement,before.levitates,before.credit]);
 const manifest=await read(root);assert.deepEqual([manifest.ui,manifest.dungeons,manifest.files[0]],['ui/ui.json','dungeons/dungeons.json',{file:'kept',source:'x'}]);
 assert.ok(manifest.files.some((receipt:any)=>receipt.file==='sources/ui/data/system_sbin.s')&&manifest.files.some((receipt:any)=>receipt.file==='dungeons/stairs.png'));
}));
