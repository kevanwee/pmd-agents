import {Synth} from '../m4a';
import type {Noise} from 'dungeon-engine/dungeon';
import type {Sounds} from '../sounds';
const RATE=32768,CHUNK=8192,AHEAD=1.5,PUMP=250,STEADY=1200,FADE=.8,REPEAT=.08,LONGEST=2.5,TAIL=.5;
interface Playing {song:number;synth:Synth;gain:GainNode;next:number}
export interface Mix {music:boolean;effects:boolean;musicVolume:number;effectsVolume:number;active:boolean}
export class Player {
 private readonly context=new AudioContext({sampleRate:RATE});
 private readonly musicDial=this.context.createGain();private readonly effectsDial=this.context.createGain();
 private readonly songs=new Map<number,Synth>();private readonly effects=new Map<number,AudioBuffer>();private readonly lastHeard=new Map<number,number>();
 private playing?:Playing;private wanted=0;private wantedSince=0;
 private mix:Mix={music:false,effects:false,musicVolume:0,effectsVolume:0,active:false};
 constructor(private readonly sounds:Sounds,changed:()=>void){
  for(const dial of [this.musicDial,this.effectsDial])dial.connect(this.context.destination);
  this.context.addEventListener('statechange',changed);
  setInterval(()=>this.pump(),PUMP);
 }
 get song(){return this.playing?.song;}
 get blocked(){return this.audible&&this.context.state!=='running';}
 private get audible(){const {active,music,effects}=this.mix;return active&&(music||effects);}
 apply(mix:Mix){
  this.mix=mix;
  for(const [dial,volume] of [[this.musicDial,mix.musicVolume],[this.effectsDial,mix.effectsVolume]] as const)dial.gain.setTargetAtTime((volume/100)**2,this.context.currentTime,.02);
  this.wake();
  if(!mix.music)this.stop();
  this.pump();
 }
 wake(){void (this.audible?this.context.resume():this.context.suspend());}
 want(song:number){if(song!==this.wanted){this.wanted=song;this.wantedSince=performance.now();}}
 hear(noise:Omit<Noise,'by'>,loudness:number){
  const {cues,moves,effects}=this.sounds,number=noise.cue?cues[noise.cue]:noise.move?moves[noise.move]:effects[noise.effect!];
  if(number===undefined||!loudness||!this.mix.effects||!this.audible||this.context.state!=='running')return;
  const now=this.context.currentTime;
  if(now-(this.lastHeard.get(number)??-1)<REPEAT)return;
  this.lastHeard.set(number,now);
  if(!this.effects.has(number))this.effects.set(number,this.rendered(number));
  this.start(this.effects.get(number)!,this.gain(loudness,this.effectsDial),now);
 }
 private gain(level:number,dial:GainNode){const gain=this.context.createGain();gain.gain.value=level;gain.connect(dial);return gain;}
 private start(buffer:AudioBuffer,gain:GainNode,at:number){const source=this.context.createBufferSource();source.buffer=buffer;source.connect(gain);source.start(at);return source;}
 private rendered(number:number){
  const synth=new Synth(this.sounds.library,this.sounds.songs[number],RATE),length=LONGEST*RATE,left=new Float32Array(length),right=new Float32Array(length);
  let end=0;
  while(end<length&&!synth.finished){synth.render(left.subarray(end,end+CHUNK/8),right.subarray(end,end+CHUNK/8));end+=CHUNK/8;}
  if(!synth.finished)for(let n=0;n<TAIL*RATE;n++){const level=n/(TAIL*RATE);left[length-1-n]*=level;right[length-1-n]*=level;}
  const buffer=this.context.createBuffer(2,Math.max(CHUNK/8,Math.min(length,end)),RATE);
  buffer.copyToChannel(left,0);buffer.copyToChannel(right,1);
  return buffer;
 }
 private stop(){
  if(!this.playing)return;
  const {gain}=this.playing,now=this.context.currentTime;
  gain.gain.setValueAtTime(gain.gain.value,now);gain.gain.linearRampToValueAtTime(0,now+FADE);
  setTimeout(()=>gain.disconnect(),(FADE+.1)*1000);
  this.playing=undefined;
 }
 private begin(song:number){
  const now=this.context.currentTime,gain=this.gain(0,this.musicDial);
  gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(1,now+FADE);
  if(!this.songs.has(song))this.songs.set(song,new Synth(this.sounds.library,this.sounds.songs[song],RATE));
  this.playing={song,synth:this.songs.get(song)!,gain,next:now+.05};
 }
 private pump(){
  if(!this.wanted||!this.mix.music||!this.audible||this.context.state!=='running')return;
  if(!this.playing)this.begin(this.wanted);
  else if(this.playing.song!==this.wanted&&performance.now()-this.wantedSince>STEADY){this.stop();this.begin(this.wanted);}
  const playing=this.playing!,now=this.context.currentTime;
  if(playing.next<now)playing.next=now+.05;
  while(playing.next<now+AHEAD){
   const buffer=this.context.createBuffer(2,CHUNK,RATE);
   playing.synth.render(buffer.getChannelData(0),buffer.getChannelData(1));
   this.start(buffer,playing.gain,playing.next);playing.next+=CHUNK/RATE;
  }
 }
}
