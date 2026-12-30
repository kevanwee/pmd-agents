import {basename,dirname} from 'node:path';
import {workspaceKey} from './autoconnect';
import type {Agent} from './core';
import type {Place} from './roll';
import type {Evidence} from './transcripts';
export const folderPlaces=(folders:string[]):Place[]=>folders.map(folder=>({key:workspaceKey(folder),name:basename(folder),parent:basename(dirname(folder))}));
export function placesOf({agents,evidence,membership,folders,workspace,window}:{agents:Agent[];evidence:ReadonlyMap<string,Evidence>;membership:ReadonlyMap<string,string>;folders:Place[];workspace?:string;window:string}):Record<string,Place>{
 const known=new Map(folders.map(place=>[place.key,place]));
 const own=known.size===1?folders[0]:workspace?{key:window,name:workspace,parent:''}:undefined;
 return Object.fromEntries(agents.flatMap(({id})=>{const place=known.get(evidence.get(id)?.workspace??'')??(membership.get(id)==='window'?own:undefined);return place?[[id,place]]:[];}));
}
