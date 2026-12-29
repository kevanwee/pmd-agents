import {Worker} from 'node:worker_threads';
import type {Part,Progress} from './artwork';
export interface ArtworkJob {root:string;parts:Part[]}
export interface ArtworkNews {progress?:Progress;added?:Part;failed?:string;stopped?:boolean}
export type Outcome='complete'|'stopped';
export function runArtwork(script:string,job:ArtworkJob,signal:AbortSignal,{onProgress,onPart}:{onProgress:(progress:Progress)=>void;onPart:(part:Part)=>void}):Promise<Outcome>{
 return new Promise((resolve,reject)=>{
  const worker=new Worker(script,{workerData:job}),stop=()=>worker.postMessage('stop');let outcome:Outcome='complete';
  worker.on('message',({progress,added,failed,stopped}:ArtworkNews)=>{
   if(progress)onProgress(progress);
   if(added)onPart(added);
   if(stopped)outcome='stopped';
   if(failed!==undefined)reject(Error(failed));
  });
  worker.once('error',reject);
  worker.once('exit',()=>{signal.removeEventListener('abort',stop);resolve(outcome);});
  signal.addEventListener('abort',stop,{once:true});
 });
}
export const listed=(names:string[])=>names.length<2?names.join(''):names.slice(0,-1).join(', ')+' and '+names.at(-1);
