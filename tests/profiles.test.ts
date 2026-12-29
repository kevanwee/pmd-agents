import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,open,readdir,rm,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {removeLeftoverProfiles} from '../src/profiles';
const later=()=>Date.now()+120000;
async function profile(directory:string,name:string=randomUUID()){
 await mkdir(join(directory,name,'EBWebView'),{recursive:true});await writeFile(join(directory,name,'EBWebView','lockfile'),'');return name;
}
async function within(run:(directory:string)=>Promise<void>){
 const directory=await mkdtemp(join(tmpdir(),'pmd-profiles-'));
 try{await run(directory);}finally{await rm(directory,{recursive:true,force:true});}
}
test('profiles that a stopped pop-out left behind are removed',()=>within(async directory=>{
 await profile(directory);await profile(directory);
 await removeLeftoverProfiles(directory,later());
 assert.deepEqual(await readdir(directory),[]);
}));
test('the profile of a running pop-out is kept whole',{skip:process.platform!=='win32'&&'only Windows has the pop-out and its file locks'},()=>within(async directory=>{
 const running=await profile(directory);await profile(directory);
 const lock=await open(join(directory,running,'EBWebView','lockfile'),'r+');
 try{await removeLeftoverProfiles(directory,later());assert.deepEqual(await readdir(directory),[running]);assert.deepEqual(await readdir(join(directory,running,'EBWebView')),['lockfile']);}
 finally{await lock.close();}
}));
test('a profile made a moment ago is kept, because its pop-out may still be starting',()=>within(async directory=>{
 const starting=await profile(directory);
 await removeLeftoverProfiles(directory);
 assert.deepEqual(await readdir(directory),[starting]);
}));
test('anything that is not a pop-out profile stays',()=>within(async directory=>{
 await profile(directory,'notes');await writeFile(join(directory,randomUUID()),'a file');
 const before=await readdir(directory);
 await removeLeftoverProfiles(directory,later());
 assert.deepEqual(await readdir(directory),before);
}));
test('a computer that never opened the pop-out has nothing to remove',()=>within(async directory=>{
 await assert.doesNotReject(removeLeftoverProfiles(join(directory,'desktop'),later()));
}));
