import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {terrainSizes} from '../src/navigation';
import type {MoveData} from '../src/moves';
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
function pngHeader(width:number,height:number){
 const bytes=Buffer.alloc(33);Buffer.from('89504e470d0a1a0a','hex').copy(bytes);bytes.writeUInt32BE(13,8);bytes.write('IHDR',12);bytes.writeUInt32BE(width,16);bytes.writeUInt32BE(height,20);return bytes;
}
export async function writePack(root:string,moves?:unknown){
 const save=async(file:string,data:Buffer|string)=>{await mkdir(dirname(join(root,file)),{recursive:true});await writeFile(join(root,file),data);};
 const animation={file:'mon.png',w:16,h:16,rows:1,durations:[6],anchors:[[[8,8]]],hit:0},size=terrainSizes.forest;
 await save('mon.png',pngHeader(16,16));await save('map.png',pngHeader(size.width,size.height));await save('PixelifySans.woff2','');
 for(const id of [21,137,317])await save('moves/'+id+'.png',pngHeader(20,20));
 if(moves!==undefined)await save('moves/moves.json',typeof moves==='string'?moves:JSON.stringify(moves));
 await save('manifest.json',JSON.stringify({version:1,sprites:[{id:'mon',name:'Mon',dex:4,element:'fire',portrait:'mon.png',artists:[],portraitCredits:[],animations:{Idle:animation,Walk:animation,Attack:animation,Sleep:animation}}],
  maps:[{id:'forest',name:'Forest',subtitle:'',file:'map.png',...size,credit:''}],...(moves===undefined?{}:{moves:'moves/moves.json'})}));
}
