import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {constantsOf,effectSounds,bytesOf,moveSounds,musicNumbers,songOf,tablesOf,voicesOf,waveOf} from '../src/assembly';
import {fetchUrl} from '../src/gamedata';
import {together,type Receipt} from '../src/importer';
import type {Library} from '../src/m4a';
import {encodeSounds,parseSounds,type Sounds} from '../src/sounds';
import {atomicWrite,locked} from '../src/storage';
const REVISION='013475aa04f5be3191e5527c186d9bfceae7cae0',SOURCE='https://raw.githubusercontent.com/pret/pmd-red/'+REVISION+'/';
const CREDIT='Pokemon Mystery Dungeon: Red Rescue Team; music by Arata Iiyoshi and Atsuhiro Ishizuna, sound effects by Misaki Okibe, sound director Kojiro Nakashima. Played from the sequences and samples in pinned pret/pmd-red. Local reference only.';
const TOGETHER=12,FILE='sound/sounds.json';
const output=process.argv.indexOf('--output');
if(output>=0&&!process.argv[output+1])throw Error('--output needs a pack directory');
const root=resolve(output>=0?process.argv[output+1]:'assets/local'),manifestPath=resolve(root,'manifest.json');
const manifest=JSON.parse(await readFile(manifestPath,'utf8')) as {maps:{id:string;file:string}[]};
const files:Receipt[]=[];
async function get(path:string){
 const bytes=await fetchUrl(SOURCE+path);
 files.push({file:FILE,source:SOURCE+path,sha256:createHash('sha256').update(bytes).digest('hex'),distribution:'local-reference-only',changes:'Assembled into song, voice and sample data'});
 return new TextDecoder().decode(bytes);
}
async function each<T>(names:string[],read:(name:string)=>Promise<T>){
 const found=new Map<string,T>();
 await together(names,TOGETHER,async name=>{found.set(name,await read(name));});
 return Object.fromEntries(names.map(name=>[name,found.get(name)!]));
}
const included=(text:string)=>[...text.matchAll(/\.include "sound\/\w+\/(\w+)\.s"/g)].map(([,name])=>name);
const [play,voice,effectTable,music,groups,waves,shapes]=await Promise.all(['MPlayDef.s','VoiceDef.s','src/effect_data.c','include/constants/bg_music.h','sound/voice_groups.inc','sound/waves.inc','sound/gb_waves.inc'].map(get));
const constants=constantsOf(play,voice),numbers=musicNumbers(music);
const chosen=JSON.parse(await readFile(new URL('../assets/sounds.json',import.meta.url),'utf8')) as {base:string;dungeons:Record<string,string>;cues:Sounds['cues']};
const numbered=(names:Record<string,string>)=>Object.fromEntries(Object.entries(names).map(([id,name])=>{if(!Object.hasOwn(numbers,name))throw Error('Unknown music '+name);return [id,numbers[name]];}));
const picture=new Map(manifest.maps.map(({id,file})=>[id,file]));
const themes=await each([...picture.keys()],async id=>{
 const {sources}=JSON.parse(await readFile(resolve(root,picture.get(id)!.replace(/\.png$/,'-source.json')),'utf8')) as {sources:{url:string}[]};
 const station=sources.map(({url})=>url.match(/pmd-red\/.*\/map_bg\/(H\d+P\d+)\.bpl$/)?.[1]).find(Boolean);
 return station?(await get('src/data/ground/ground_data_'+station.toLowerCase()+'_station.h')).match(/BGM_SWITCH\((MUS_\w+)\)/)![1]:chosen.base;
});
const {base,...picked}=numbered({base:chosen.base,...themes}),dungeons=numbered(chosen.dungeons);
const songFile=(number:number)=>'seq_'+String(number).padStart(3,'0');
const moves=moveSounds(effectTable),effects=effectSounds(effectTable);
const wanted=[...new Set([base,...[picked,dungeons,moves,effects,chosen.cues].flatMap(list=>Object.values(list))])];
const listed=new Set([...(await get('sound/song_table.inc')).matchAll(/song (seq_\d+),/g)].map(([,name])=>name)),existing=wanted.filter(number=>listed.has(songFile(number)));
const written=await each(existing.map(String),async number=>{const name=songFile(Number(number));return songOf(await get('sound/songs/'+name+'.s'),name,constants);});
const songs=Object.fromEntries(Object.entries(written).filter(([,song])=>song.tracks.length));
const known=(sounds:Record<string,number>)=>Object.fromEntries(Object.entries(sounds).filter(([,number])=>Object.hasOwn(songs,number)));
const groupTexts=await each(included(groups),name=>get('sound/voicegroups/'+name+'.s'));
const library:Library={voices:[],banks:{},
 keys:Object.assign({},...Object.values(groupTexts).map(text=>tablesOf(text,constants))),
 waves:await each(included(waves),async name=>waveOf(await get('sound/wave/'+name+'.s'))),
 shapes:await each(included(shapes),async name=>bytesOf(await get('sound/wave/'+name+'.s')).reduce((shape,byte,n)=>{shape[2*n]=byte>>4;shape[2*n+1]=byte&15;return shape;},new Uint8Array(32)))};
for(const [name,text] of Object.entries(groupTexts))if(!name.startsWith('map_')){library.banks[name]=library.voices.length;library.voices.push(...voicesOf(text,constants));}
const data=encodeSounds({credit:CREDIT,base,dungeons,places:picked,effects:known(effects),moves:known(moves),cues:chosen.cues,songs,library},REVISION);
parseSounds(JSON.parse(JSON.stringify(data)));
await atomicWrite(resolve(root,FILE),JSON.stringify(data)+'\n');
await atomicWrite(resolve(root,'sound/receipts.json'),JSON.stringify(files.sort((a,b)=>a.source<b.source?-1:1))+'\n');
await locked(manifestPath,async()=>{const current=JSON.parse(await readFile(manifestPath,'utf8'));await atomicWrite(manifestPath,JSON.stringify({...current,sound:FILE})+'\n');});
console.log(Object.keys(songs).length+' songs and sound effects, '+Object.keys(library.waves).length+' samples and '+library.voices.length+' voices added from '+files.length+' pinned files.');
