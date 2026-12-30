import {readdir,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
const LIFETIME_MS=30000;
export const RENEW_MS=10000;
export const expired=(renewedAt:number)=>Date.now()-renewedAt>LIFETIME_MS;
export const renewed=async(path:string)=>!expired((await stat(path)).mtimeMs);
export async function removeAbandoned(directory:string){
 const files=(await readdir(directory)).filter(name=>/^[a-f0-9-]+\.json(\.tmp)?$/.test(name)).map(name=>join(directory,name));
 await Promise.allSettled(files.map(async path=>{if(!await renewed(path))await rm(path,{force:true});}));
}
