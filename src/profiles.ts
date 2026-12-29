import {randomUUID} from 'node:crypto';
import {readdir,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
const STARTING_FOR_MS=60000,PROFILE=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
async function removeUnlessInUse(directory:string,name:string,now:number){
 const profile=join(directory,name);
 if(now-(await stat(profile)).birthtimeMs<STARTING_FOR_MS)return;
 const aside=join(directory,randomUUID());
 await rename(profile,aside);
 await rm(aside,{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
export async function removeLeftoverProfiles(directory:string,now=Date.now()){
 const entries=await readdir(directory,{withFileTypes:true}).catch(()=>[]);
 for(const entry of entries)if(entry.isDirectory()&&PROFILE.test(entry.name))await removeUnlessInUse(directory,entry.name,now).catch(()=>{});
}
