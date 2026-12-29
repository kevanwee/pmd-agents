import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {addArtwork,missingParts,PART_NAMES,PARTS,type Part} from '../src/artwork';
import {loadPack} from '../src/assets';
import {fetchUrl} from '../src/gamedata';
const {values:{output,redo=[]}}=parseArgs({options:{output:{type:'string'},redo:{type:'string',multiple:true}}});
const unknown=redo.filter(part=>!PARTS.includes(part as Part));
if(unknown.length)throw Error('Unknown part '+unknown.join(', ')+'. Choose from '+PARTS.join(', ')+'.');
const root=resolve(output??'assets/local'),missing=await missingParts(root),parts=PARTS.filter(part=>missing.includes(part)||redo.includes(part));
let told=0;
await addArtwork(root,parts,{download:(url,limit)=>fetchUrl(url,limit,AbortSignal.timeout(120000)),signal:new AbortController().signal,
 onProgress:({part,done,total})=>{if(Date.now()-told>5000){told=Date.now();console.log(`${PART_NAMES[part]}: ${done} of ${total}`);}},
 onPart:part=>console.log('Added '+PART_NAMES[part])});
const {sprites,maps}=await loadPack(root);
console.log(`The pack in ${root} has ${sprites.length} Pokémon and ${maps.length} Friend Areas${parts.length?'':'. Nothing was missing'}.`);
