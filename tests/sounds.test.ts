import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeSounds,parseSounds,songFor,type Sounds} from '../src/sounds';
import {Synth} from '../src/m4a';
const sounds=():Sounds=>({
 credit:'Test credit',base:1,dungeons:{tinywoods:125},places:{forest:121},effects:{'21':620},moves:{TACKLE:344},cues:{hit:609,foeFaint:343,faint:342,trap:348,down:341,up:340,warp:884,attention:304},
 songs:Object.fromEntries([1,125,121,620,344,609,343,342,348,341,340,884,304].map(number=>[number,{bank:'main',priority:1,reverb:0,tracks:[0],code:Uint8Array.from([0xbb,75,0xbd,0,0xbe,127,0xcf+6,60,127,0x86,0xb1])}])),
 library:{waves:{tone:{pitch:9000*1024,loop:0,samples:Uint8Array.from([0,90,200])}},shapes:{ramp:new Uint8Array(32)},voices:[{type:0,key:60,length:0,pan:0,sound:'tone',envelope:[255,0,255,0]}],banks:{main:0},keys:{all:new Uint8Array(128)}}
});
test('sound data survives being written to a pack and still plays',()=>{
 const read=parseSounds(JSON.parse(JSON.stringify(encodeSounds(sounds(),'test'))));assert.deepEqual(read,sounds());
 const filler=encodeSounds(sounds(),'test');filler.library.voices.push({type:0,key:0,length:0,pan:0,sound:0,envelope:[0,0,0,0]});assert.equal(parseSounds(filler).library.voices.length,2,'a filler voice has no sample');
 const left=new Float32Array(1000);new Synth(read.library,read.songs[125],32768).render(left,new Float32Array(1000));assert.ok(left.some(sample=>sample!==0));
});
test('damaged sound data is refused',()=>{
 const broken=(change:(data:any)=>void)=>{const data=JSON.parse(JSON.stringify(encodeSounds(sounds(),'test')));change(data);return ()=>parseSounds(data);};
 assert.throws(broken(data=>{data.version=2;}),/Unsupported/);assert.throws(broken(data=>{delete data.songs['125'];}),/125/);
 assert.throws(broken(data=>{data.songs['125'].tracks=[900];}),/125/);assert.throws(broken(data=>{data.songs['125'].bank='other';}),/125/);
 assert.throws(broken(data=>{data.library.waves.tone.loop=3;}),/tone/);assert.throws(broken(data=>{data.cues.trap=9999;}),/9999/);
 assert.throws(broken(data=>{data.library.voices[0].envelope=[1];}),/voice/i);
});
test('each dungeon and Friend Area has its song',()=>{
 const data=sounds();
 assert.equal(songFor(data,'forest','tinywoods'),125);assert.equal(songFor(data,'forest'),121);
 assert.equal(songFor(data,'crystalcrossing'),1);assert.equal(songFor(data,'forest','unknown'),121);
});
