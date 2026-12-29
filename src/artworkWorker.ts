import {parentPort,workerData} from 'node:worker_threads';
import {addArtwork} from './artwork';
import type {ArtworkJob,ArtworkNews} from './artworkSetup';
import {fetchUrl} from './gamedata';
const PATIENCE=120000,stop=new AbortController(),{root,parts}=workerData as ArtworkJob,tell=(news:ArtworkNews)=>parentPort!.postMessage(news);
parentPort!.once('message',()=>stop.abort());
addArtwork(root,parts,{download:(url,limit,signal)=>fetchUrl(url,limit,AbortSignal.any([signal,AbortSignal.timeout(PATIENCE)])),signal:stop.signal,onProgress:progress=>tell({progress}),onPart:added=>tell({added})})
 .catch(error=>tell({failed:stop.signal.aborted?undefined:error instanceof Error?error.message:String(error),stopped:stop.signal.aborted}))
 .finally(()=>parentPort!.close());
