import {readdir,readFile,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
const DAMAGED_AFTER_MS=60000;
export function processGone(pid:number){
 try{process.kill(pid,0);return false;}catch(error){return (error as NodeJS.ErrnoException).code==='ESRCH';}
}
function ownerOf(text:string):number|undefined{
 try{const pid=JSON.parse(text)?.pid;return Number.isInteger(pid)&&pid>0?pid:undefined;}catch{return;}
}
async function abandoned(path:string){
 const owner=path.endsWith('.tmp')?undefined:ownerOf(await readFile(path,'utf8'));
 return owner?processGone(owner):Date.now()-(await stat(path)).mtimeMs>DAMAGED_AFTER_MS;
}
export async function removeAbandoned(directory:string){
 const files=(await readdir(directory)).filter(name=>/^[a-f0-9-]+\.json(\.tmp)?$/.test(name)).map(name=>join(directory,name));
 await Promise.allSettled(files.map(async path=>{if(await abandoned(path))await rm(path,{force:true});}));
}
