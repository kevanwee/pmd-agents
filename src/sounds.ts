import type {Library,Song,Voice,Wave} from './m4a';
export const CUES=['hit','foeFaint','faint','trap','down','up','warp','attention'] as const;
export type Cue=typeof CUES[number];
type Numbers=Record<string,number>;
export interface Sounds {credit:string;base:number;dungeons:Numbers;places:Numbers;effects:Numbers;moves:Numbers;cues:Record<Cue,number>;songs:Record<string,Song>;library:Library}
type Written<T>={[Key in keyof T]:T[Key] extends Uint8Array|Int8Array?string:T[Key]};
export interface SoundFile extends Omit<Sounds,'songs'|'library'> {version:1;revision:string;songs:Record<string,Written<Song>>;library:Omit<Library,'waves'|'shapes'|'keys'>&{waves:Record<string,Omit<Wave,'samples'>&{samples:string}>;shapes:Record<string,string>;keys:Record<string,string>}}
const SHAPE=32,KEYS=128,GROUPED=0xc0;
const mapped=<T,U>(record:Record<string,T>,change:(value:T,key:string)=>U)=>Object.fromEntries(Object.entries(record).map(([key,value])=>[key,change(value,key)]));
function encode(bytes:Uint8Array|Int8Array){let text='';for(const byte of bytes)text+=String.fromCharCode(byte&255);return btoa(text);}
const decode=(text:string)=>Uint8Array.from(atob(text),letter=>letter.charCodeAt(0));
const whole=(value:unknown,limit=Number.MAX_SAFE_INTEGER)=>Number.isInteger(value)&&(value as number)>=0&&(value as number)<limit;
export function encodeSounds({songs,library,...rest}:Sounds,revision:string):SoundFile{
 return {version:1,revision,...rest,songs:mapped(songs,song=>({...song,code:encode(song.code)})),library:{...library,waves:mapped(library.waves,wave=>({...wave,samples:encode(wave.samples)})),shapes:mapped(library.shapes,encode),keys:mapped(library.keys,encode)}};
}
export function parseSounds(value:unknown):Sounds{
 const {version,revision:_,songs,library,...rest}=value as SoundFile;
 if(version!==1||typeof rest.credit!=='string'||!songs||!library)throw Error('Unsupported sound data');
 const {voices,banks}=library;
 const waves=mapped(library.waves,({samples,...wave},name)=>{
  const read={...wave,samples:decode(samples)};
  if(!whole(read.pitch)||!read.samples.length||read.loop!==undefined&&!whole(read.loop,read.samples.length))throw Error('Invalid sample '+name);
  return read;
 });
 const shapes=mapped(library.shapes,decode),keys=mapped(library.keys,decode);
 if(Object.values(shapes).some(shape=>shape.length!==SHAPE)||Object.values(keys).some(list=>!list.length||list.length>KEYS))throw Error('Invalid sound tables');
 const usable=(voice:Voice)=>voice.type&GROUPED?Object.hasOwn(banks,voice.sound)&&(voice.keys===undefined||Object.hasOwn(keys,voice.keys)):
  Array.isArray(voice.envelope)&&voice.envelope.length===4&&voice.envelope.every(level=>whole(level,256))&&(voice.type&7?(voice.type&7)!==3||Object.hasOwn(shapes,voice.sound):typeof voice.sound==='number'||Object.hasOwn(waves,voice.sound));
 if(!Array.isArray(voices)||!voices.every(usable)||!Object.values(banks).every(start=>whole(start,voices.length)))throw Error('Invalid voices');
 const read=mapped(songs,(song,number)=>{
  const code=decode(song.code);
  if(!Object.hasOwn(banks,song.bank)||!Array.isArray(song.tracks)||!song.tracks.every(at=>whole(at,code.length)))throw Error('Invalid song '+number);
  return {...song,code};
 });
 for(const number of [rest.base,...[rest.dungeons,rest.places,rest.effects,rest.moves,rest.cues].flatMap(numbers=>Object.values(numbers))])if(!Object.hasOwn(read,number))throw Error('Missing song '+number);
 return {...rest,songs:read,library:{waves,shapes,voices,banks,keys}};
}
export const songFor=({base,places,dungeons}:Sounds,place:string,dungeon='')=>dungeons[dungeon]??places[place]??base;
