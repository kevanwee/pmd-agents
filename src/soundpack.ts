import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import chosen from '../assets/sounds.json';
import {constantsOf,effectSounds,bytesOf,moveSounds,musicNumbers,songOf,tablesOf,voicesOf,waveOf} from './assembly';
import {together,type Receipt} from './importer';
import type {Library} from './m4a';
import {GAME,receiptOf,REVISION,type Workshop} from './rescue/workshop';
import {encodeSounds,parseSounds} from './sounds';
const CREDIT='Pokemon Mystery Dungeon: Red Rescue Team; music by Arata Iiyoshi and Atsuhiro Ishizuna, sound effects by Misaki Okibe, sound director Kojiro Nakashima. Played from the sequences and samples in pinned pret/pmd-red. Local reference only.';
const TOGETHER=12,FILE='sound/sounds.json';
async function each<T>(names:string[],read:(name:string)=>Promise<T>){
 const found=new Map<string,T>();
 await together(names,TOGETHER,async name=>{found.set(name,await read(name));});
 return Object.fromEntries(names.map(name=>[name,found.get(name)!]));
}
const included=(text:string)=>[...text.matchAll(/\.include "sound\/\w+\/(\w+)\.s"/g)].map(([,name])=>name);
export async function addSound(shop:Workshop,maps:{id:string;file:string}[]){
 const files:Receipt[]=[];
 async function get(path:string){
  const bytes=await shop.download(GAME+path);
  files.push(receiptOf(FILE,GAME+path,bytes,'Assembled into song, voice and sample data'));shop.finish();
  return new TextDecoder().decode(bytes);
 }
 const gather=<T>(names:string[],read:(name:string)=>Promise<T>)=>{shop.expect(names.length);return each(names,read);};
 shop.expect(8);
 const [play,voice,effectTable,music,groups,waves,shapes]=await Promise.all(['MPlayDef.s','VoiceDef.s','src/effect_data.c','include/constants/bg_music.h','sound/voice_groups.inc','sound/waves.inc','sound/gb_waves.inc'].map(get));
 const constants=constantsOf(play,voice),numbers=musicNumbers(music);
 const numbered=(names:Record<string,string>)=>Object.fromEntries(Object.entries(names).map(([id,name])=>{if(!Object.hasOwn(numbers,name))throw Error('Unknown music '+name);return [id,numbers[name]];}));
 const picture=new Map(maps.map(({id,file})=>[id,file]));
 const themes=await gather([...picture.keys()],async id=>{
  const {sources}=JSON.parse(await readFile(resolve(shop.root,picture.get(id)!.replace(/\.png$/,'-source.json')),'utf8')) as {sources:{url:string}[]};
  const station=sources.map(({url})=>url.match(/pmd-red\/.*\/map_bg\/(H\d+P\d+)\.bpl$/)?.[1]).find(Boolean);
  return station?(await get('src/data/ground/ground_data_'+station.toLowerCase()+'_station.h')).match(/BGM_SWITCH\((MUS_\w+)\)/)![1]:chosen.base;
 });
 const {base,...picked}=numbered({base:chosen.base,...themes}),dungeons=numbered(chosen.dungeons);
 const songFile=(number:number)=>'seq_'+String(number).padStart(3,'0');
 const moves=moveSounds(effectTable),effects=effectSounds(effectTable);
 const wanted=[...new Set([base,...[picked,dungeons,moves,effects,chosen.cues].flatMap(list=>Object.values(list))])];
 const listed=new Set([...(await get('sound/song_table.inc')).matchAll(/song (seq_\d+),/g)].map(([,name])=>name)),existing=wanted.filter(number=>listed.has(songFile(number)));
 const written=await gather(existing.map(String),async number=>{const name=songFile(Number(number));return songOf(await get('sound/songs/'+name+'.s'),name,constants);});
 const songs=Object.fromEntries(Object.entries(written).filter(([,song])=>song.tracks.length));
 const known=(sounds:Record<string,number>)=>Object.fromEntries(Object.entries(sounds).filter(([,number])=>Object.hasOwn(songs,number)));
 const groupTexts=await gather(included(groups),name=>get('sound/voicegroups/'+name+'.s'));
 const library:Library={voices:[],banks:{},
  keys:Object.assign({},...Object.values(groupTexts).map(text=>tablesOf(text,constants))),
  waves:await gather(included(waves),async name=>waveOf(await get('sound/wave/'+name+'.s'))),
  shapes:await gather(included(shapes),async name=>bytesOf(await get('sound/wave/'+name+'.s')).reduce((shape,byte,n)=>{shape[2*n]=byte>>4;shape[2*n+1]=byte&15;return shape;},new Uint8Array(32)))};
 for(const [name,text] of Object.entries(groupTexts))if(!name.startsWith('map_')){library.banks[name]=library.voices.length;library.voices.push(...voicesOf(text,constants));}
 const data=encodeSounds({credit:CREDIT,base,dungeons,places:picked,effects:known(effects),moves:known(moves),cues:chosen.cues,songs,library},REVISION);
 parseSounds(JSON.parse(JSON.stringify(data)));
 await shop.write(FILE,JSON.stringify(data)+'\n');
 await shop.write('sound/receipts.json',JSON.stringify(files.sort((a,b)=>a.source<b.source?-1:1))+'\n');
 return FILE;
}
