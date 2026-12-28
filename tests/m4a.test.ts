import test from 'node:test';
import assert from 'node:assert/strict';
import {Synth,type Library,type Song,type Voice} from '../src/m4a';
const RATE=32768;
const sine=Int8Array.from({length:64},(_,n)=>Math.round(100*Math.sin(n*Math.PI/32)));
const sampled=(extra:Partial<Voice>={}):Voice=>({type:0,key:60,length:0,pan:0,sound:'tone',envelope:[255,0,255,0],...extra});
const library=(voices:Voice[]):Library=>({waves:{tone:{pitch:64*440*1024,loop:0,samples:sine},hit:{pitch:8000*1024,samples:sine}},shapes:{ramp:Uint8Array.from({length:32},(_,n)=>n%16)},voices,banks:{main:0},keys:{all:new Uint8Array(128)}});
const song=(code:number[],extra:Partial<Song>={}):Song=>({bank:'main',priority:0,reverb:0,tracks:[0],code:Uint8Array.from(code),...extra});
const TEMPO=0xbb,VOICE=0xbd,VOL=0xbe,PAN=0xbf,BEND=0xc0,LFOS=0xc2,MOD=0xc4,FINE=0xb1,GOTO=0xb2,PATT=0xb3,PEND=0xb4,TIE=0xcf,EOT=0xce,WAIT=0x80,NOTE=0xcf;
const opening=[TEMPO,75,VOICE,0,VOL,127];
const play=(code:number[],{voices=[sampled()],seconds=1,...extra}:Partial<Song>&{voices?:Voice[];seconds?:number}={})=>{
 const synth=new Synth(library(voices),song([...opening,...code],extra),RATE),left=new Float32Array(RATE*seconds),right=new Float32Array(RATE*seconds);
 synth.render(left,right);return {left,right,synth};
};
const loudness=(samples:Float32Array,from=0,to=samples.length/RATE)=>{let sum=0;const part=samples.subarray(from*RATE,to*RATE);for(const s of part)sum+=s*s;return Math.sqrt(sum/part.length);};
const pitch=(samples:Float32Array,from=.1,to=.4)=>{let rises=0;const part=samples.subarray(from*RATE,to*RATE);for(let n=1;n<part.length;n++)if(part[n-1]<0&&part[n]>=0)rises++;return rises/(to-from);};
const near=(actual:number,expected:number,within:number,message?:string)=>assert.ok(Math.abs(actual-expected)<=within,(message??'')+' '+actual+' is not near '+expected);
test('a sampled note has its pitch, length and release',()=>{
 const {left,synth}=play([NOTE+24,69,127,WAIT+24,FINE]);
 near(pitch(left),440*2**(9/12),8);
 assert.ok(loudness(left,.05,.35)>.2);assert.ok(loudness(left,.5,1)<.001,'24 ticks at 150 BPM last 0.4 seconds');assert.ok(synth.finished);
 const soft=play([NOTE+24,69,40,WAIT+24,FINE]).left;assert.ok(loudness(soft,.05,.35)<loudness(left,.05,.35)/2);
});
test('running notes, ties, patterns and jumps follow the sequence',()=>{
 const twice=play([NOTE+6,69,127,WAIT+12,69,WAIT+12,FINE]).left;assert.ok(loudness(twice,.22,.28)>.2,'a key alone repeats the last note');
 const tied=play([TIE,60,127,WAIT+24,WAIT+12,EOT,WAIT+12,FINE]).left;assert.ok(loudness(tied,.4,.55)>.2);assert.ok(loudness(tied,.65,.8)<.001);
 const patterned=play([PATT,16,0,0,0,PATT,16,0,0,0,NOTE+6,60,127,WAIT+6,PEND,FINE]).left;assert.ok(loudness(patterned,.12,.18)>.2,'a pattern can play again');
 const endless=play([NOTE+6,60,127,WAIT+6,GOTO,6,0,0,0],{seconds:3});assert.ok(loudness(endless.left,2.5,3)>.1);assert.equal(endless.synth.finished,false);
});
test('panning, bends and vibrato reach the sound',()=>{
 const {left,right}=play([PAN,0,TIE,60,127,WAIT+48]);assert.ok(loudness(left)>.1);assert.ok(loudness(right)<loudness(left)/20);
 near(pitch(play([BEND,127,TIE,60,127,WAIT+48]).left),440*2**(2/12),8,'the usual range is two semitones');
 const steady=play([TIE,60,127,WAIT+48]).left,wavering=play([LFOS,40,MOD,60,TIE,60,127,WAIT+48]).left;
 const windows=(samples:Float32Array)=>Array.from({length:20},(_,n)=>pitch(samples,.1+n*.02,.12+n*.02));
 assert.ok(Math.max(...windows(wavering))-Math.min(...windows(wavering))>Math.max(...windows(steady))-Math.min(...windows(steady))+50);
});
test('envelopes attack, decay to their sustain and release',()=>{
 const {left}=play([NOTE+24,60,127,WAIT+48,FINE],{voices:[sampled({envelope:[32,200,64,220]})]});
 assert.ok(loudness(left,0,.03)<loudness(left,.1,.13)/3,'attack starts from silence');
 near(loudness(left,.3,.38)/loudness(play([TIE,60,127,WAIT+48]).left,.3,.38),64/255,.05);
 assert.ok(loudness(left,.42,.46)>.005,'release fades');assert.ok(loudness(left,.8,1)<.001);
});
test('a sample without a loop ends by itself',()=>{
 const {left,synth}=play([NOTE+47,60,127,WAIT+48,FINE],{voices:[sampled({sound:'hit'})],seconds:2});
 assert.ok(loudness(left,0,.007)>.1);assert.equal(loudness(left,.05,1),0);assert.ok(synth.finished);
});
test('square, wave and noise voices sound at their pitch',()=>{
 const tone=(type:number,sound:number|string,key=69)=>play([TIE,key,127,WAIT+48],{voices:[sampled({type,sound,envelope:[0,0,15,0]})]}).left;
 near(pitch(tone(1,2)),440,8);near(pitch(tone(2,1)),440,8);near(pitch(tone(3,'ramp',81)),440*2,12);
 const noise=tone(4,0,60);assert.ok(loudness(noise,.1,.4)>.01);assert.ok(pitch(noise)>600);
 for(const samples of [tone(1,2),tone(3,'ramp'),noise])assert.ok(loudness(samples,.1,.4)<.3,'quieter than samples');
});
test('one square channel plays one note at a time',()=>{
 const both=play([TIE,60,127,TIE,72,127,WAIT+48],{voices:[sampled({type:1,sound:2,envelope:[0,0,15,0]})]}).left;near(pitch(both),523,8);
});
test('split and drum voices pick theirs by key',()=>{
 const split:Voice={type:0x40,key:0,length:0,pan:0,sound:'main',keys:'all'},drum:Voice={type:0x80,key:0,length:0,pan:0,sound:'main'};
 const other=sampled({key:69});
 const chosen=(voice:Voice,key:number)=>play([VOICE,1,TIE,key,127,WAIT+48],{voices:[other,voice,sampled({key:72,pan:0x80})]}).left;
 near(pitch(chosen(split,72)),880,8,'a split voice keeps the key');near(pitch(chosen(drum,2)),880,8,'a drum has its own pitch');
});
test('reverb repeats the sound',()=>{
 const code=[NOTE+6,60,127,WAIT+6,WAIT+48,FINE];
 assert.ok(loudness(play(code).left,.2,.3)<.0001);assert.ok(loudness(play(code,{reverb:0x80+50}).left,.2,.3)>.001);
});
test('output never leaves the range a speaker can play',()=>{
 const chord=Array.from({length:12},(_,n)=>[TIE,60+n,127]).flat(),{left}=play([...chord,WAIT+48]);
 assert.ok(left.every(sample=>Math.abs(sample)<=1));
});
test('an unknown command stops the import, not the player',()=>{
 assert.throws(()=>play([0xb9,1,2,3]),/command/);
});
