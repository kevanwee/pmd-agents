import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {terrainSizes} from '../src/navigation';
import type {MoveData} from '../src/moves';
import type {DungeonData} from '../src/dungeons';
import type {Species} from '../src/world';
const effect=(file:string,attach:'head'|'body'|'ground'='body',loop=false)=>({file,w:10,h:20,rows:1,durations:[[6,6]],origin:[5,10],attach,loop});
export const moveData=():MoveData=>({
 version:1,revision:'test',credit:'Test credit',
 effects:{'21':effect('moves/21.png','head'),'137':effect('moves/137.png','head',true),'317':effect('moves/317.png')},
 moves:{
  EMBER:{name:'Ember',type:'fire',power:7,body:'Shoot',attack:'21',projectile:'137',hit:'317',arc:false},
  FLAMETHROWER:{name:'Flamethrower',type:'fire',power:18,body:'Shoot',attack:'21',hit:'317',arc:false},
  SCRATCH:{name:'Scratch',type:'normal',power:8,body:'Strike',hit:'317',arc:false},
  GROWL:{name:'Growl',type:'normal',power:2,body:'Attack',attack:'21',arc:false}
 },
 learnsets:{'0004':['GROWL','SCRATCH','EMBER','FLAMETHROWER']},byType:{fire:['EMBER','FLAMETHROWER'],normal:['SCRATCH']}
});
const tileset=(file:string)=>({file,columns:32,still:2,live:1,frames:4,frameMs:100,lookup:Array.from({length:2304},(_,n)=>n%3)});
export const dungeonData=():DungeonData=>({
 version:1,revision:'test',credit:'Test credit',
 dungeons:[{id:'tinywoods',name:'Tiny Woods',tileset:'14',pools:'water',wild:[16,191]},{id:'mtblaze',name:'Mt. Blaze',tileset:'46',pools:'lava',wild:[16]}],
 tilesets:{'14':tileset('dungeons/14.png'),'46':tileset('dungeons/46.png')},stairs:'dungeons/stairs.png',
 movement:{'0001':'walk','0004':'lava','0006':'lava','0007':'swim','0012':'float','0016':'walk','0041':'float','0130':'float','0133':'walk','0147':'swim','0158':'swim','0255':'lava','0380':'float'},levitates:[380,604]
});
function pngHeader(width:number,height:number){
 const bytes=Buffer.alloc(33);Buffer.from('89504e470d0a1a0a','hex').copy(bytes);bytes.writeUInt32BE(13,8);bytes.write('IHDR',12);bytes.writeUInt32BE(width,16);bytes.writeUInt32BE(height,20);return bytes;
}
export function wildSpecies(dex:number):Species{
 const animation={file:'mon.png',w:16,h:16,rows:1,durations:[6],anchors:[[[8,8]]],hit:0};
 return {id:'wild-'+String(dex).padStart(4,'0'),name:'Wild',dex,portrait:'mon.png',artists:[],portraitCredits:[],animations:{Idle:{...animation},Walk:animation,Attack:animation,Sleep:animation}};
}
export async function writePack(root:string,moves?:unknown,dungeons?:unknown,damageWild:(wild:Species[])=>void=()=>{}){
 const save=async(file:string,data:Buffer|string)=>{await mkdir(dirname(join(root,file)),{recursive:true});await writeFile(join(root,file),data);};
 const animation={file:'mon.png',w:16,h:16,rows:1,durations:[6],anchors:[[[8,8]]],hit:0},size=terrainSizes.forest;
 await save('mon.png',pngHeader(16,16));await save('map.png',pngHeader(size.width,size.height));await save('PixelifySans.woff2','');
 for(const id of [21,137,317])await save('moves/'+id+'.png',pngHeader(20,20));
 if(moves!==undefined)await save('moves/moves.json',typeof moves==='string'?moves:JSON.stringify(moves));
 const wild=[16,191].map(wildSpecies);
 damageWild(wild);
 for(const id of [14,46])await save('dungeons/'+id+'.png',pngHeader(768,24));
 await save('dungeons/stairs.png',pngHeader(24,24));
 if(dungeons!==undefined)await save('dungeons/dungeons.json',typeof dungeons==='string'?dungeons:JSON.stringify(dungeons));
 await save('manifest.json',JSON.stringify({version:1,sprites:[{id:'mon',name:'Mon',dex:4,element:'fire',portrait:'mon.png',artists:[],portraitCredits:[],animations:{Idle:animation,Walk:animation,Attack:animation,Sleep:animation}}],
  maps:[{id:'forest',name:'Forest',subtitle:'',file:'map.png',...size,credit:''}],...(moves===undefined?{}:{moves:'moves/moves.json'}),...(dungeons===undefined?{}:{dungeons:'dungeons/dungeons.json',wild})}));
}
