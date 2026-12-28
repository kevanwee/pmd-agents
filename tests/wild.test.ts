import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,join} from 'node:path';
import {CAST,castOf,loadCast,writeWild,moveListed} from '../src/wild';
import {loadPack} from '../src/assets';
import {dungeonData,wildSpecies,writePack} from './fixtures';
const many=Array.from({length:120},(_,n)=>n+1),all=new Set(many);
test('each floor draws its own cast from everyone who lives there',()=>{
 const first=castOf(many,5,all),second=castOf(many,6,all);
 assert.equal(first.length,CAST);assert.equal(new Set(first).size,CAST);assert.deepEqual(castOf(many,5,all),first,'every view sees the same');
 assert.notDeepEqual([...second].sort(),[...first].sort());
 assert.equal(new Set(Array.from({length:40},(_,seed)=>castOf(many,seed,all)).flat()).size,many.length,'nobody is left out');
 assert.deepEqual(castOf(many,5,new Set([3,9])).sort(),[3,9],'only those the pack has');
});
const inPack=async(work:(dir:string)=>Promise<void>)=>{const dir=await mkdtemp(join(tmpdir(),'pmd-wild-'));try{await writePack(dir,undefined,dungeonData());await work(dir);}finally{await rm(dir,{recursive:true,force:true});}};
const save=(dir:string,dex:number)=>writeWild(dir,{species:wildSpecies(dex),files:[],written:{},skipped:[]});
test('a cast loads from the pack without its damaged members',()=>inPack(async dir=>{
 for(const dex of [16,191,265])await save(dir,dex);
 assert.deepEqual((await loadCast(dir,[16,191,265,300],1)).map(species=>species.dex).sort((a,b)=>a!-b!),[16,191,265]);
 await writeFile(join(dir,'wild','0191.json'),'{broken');const wrong=wildSpecies(265);wrong.animations.Idle.w=99;await writeFile(join(dir,'wild','0265.json'),JSON.stringify({species:wrong,files:[]}));
 assert.deepEqual((await loadCast(dir,[16,191,265],1)).map(species=>species.dex),[16]);
}));
test('a cast loads through a linked folder and a path written another way',()=>inPack(async dir=>{
 await save(dir,16);const link=dir+'-link';await symlink(dir,link,'junction');
 try{for(const root of [link,dir+'/../'+basename(dir)])assert.equal((await loadCast(root,[16],1)).length,1,root);}finally{await rm(link,{recursive:true,force:true});}
}));
test('wild Pokémon stay out of the manifest, and those listed there move out',()=>inPack(async dir=>{
 await moveListed(dir);assert.deepEqual(await readdir(join(dir,'wild')),['0016.json','0191.json']);
 const pack=await loadPack(dir);assert.deepEqual(pack.wild,[]);assert.equal(pack.dungeonsError,undefined);
 const before=await readFile(join(dir,'manifest.json'),'utf8');await save(dir,265);await moveListed(dir);assert.equal(await readFile(join(dir,'manifest.json'),'utf8'),before);
}));
test('a pack without wild Pokémon has an empty cast',()=>inPack(async dir=>assert.deepEqual(await loadCast(dir,[16],1),[])));
