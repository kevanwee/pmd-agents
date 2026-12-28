export interface Wave {pitch:number;loop?:number;samples:Int8Array|Uint8Array}
export interface Voice {type:number;key:number;length:number;pan:number;sound:string|number;envelope?:number[];keys?:string}
export interface Song {bank:string;priority:number;reverb:number;tracks:number[];code:Uint8Array}
export interface Library {waves:Record<string,Wave>;shapes:Record<string,Uint8Array>;voices:Voice[];banks:Record<string,number>;keys:Record<string,Uint8Array>}
type Phase='attack'|'decay'|'sustain'|'release';
interface Track {index:number;at:number;wait:number;calls:number[];running:number;playing:boolean;voice?:Voice;key:number;velocity:number;priority:number;volume:number;pan:number;bend:number;bendRange:number;tune:number;keyShift:number;depth:number;wobbles:number;speed:number;delay:number;delayLeft:number;swing:number;level:number}
interface Note {track:Track;voice:Voice;key:number;velocity:number;priority:number;drumPan:number;gate:number;released:boolean;phase?:Phase;envelope:number;left:number;right:number}
interface Sampled extends Note {wave:Wave;position:number;step:number}
interface Generated extends Note {kind:number;register:number;counter:number;goal:number;sustain:number;time:number;shift:number;sweeps:number;pending:number;heard:number}
export const FRAME=59.7275;
const CLOCK=[...Array.from({length:25},(_,n)=>n),28,30,32,36,40,42,44,48,52,54,56,60,64,66,68,72,76,78,80,84,88,90,92,96];
const TICKS=150,MIDDLE=60,CENTER=64,GENERATED=7,FIXED=8,SPLIT=0x40,DRUMS=0x80,FIXED_RATE=18157,LOUDEST=15,HARDWARE=.25;
const ECHO=0x80,ECHO_FAR=5,ECHO_NEAR=4,FULL=255;
const REGISTERS=[-2004,-1891,-1785,-1685,-1591,-1501,-1417,-1337,-1262,-1192,-1125,-1062];
const DUTIES=[.125,.25,.5,.75],WAVE_LEVELS=[0,0,.25,.25,.25,.25,.5,.5,.5,.5,.75,.75,.75,.75,1,1];
const FINER=4,SUSTAIN_CHECK=7,CATCH_UP=15,LENGTH_RATE=256,SWEEP_RATE=128;
const signed=(byte:number)=>byte<<24>>24;
function registerOf(kind:number,key:number,fine:number){
 if(kind===4){const n=key<=20?0:Math.min(59,key-21);return n<56?(13-(n>>2))<<4|7-(n&3):59-n;}
 const n=key<=35?0:Math.min(130,key-36),part=key<=35?0:fine,at=(m:number)=>REGISTERS[m%12]>>Math.floor(m/12);
 return at(n)+(part*(at(n+1)-at(n))>>8)+2048;
}
export class Synth {
 private readonly tracks:Track[];
 private sampled:Sampled[]=[];private generated:(Generated|undefined)[]=[];
 private tempo=TICKS;private ticks=0;private frames=0;private left=0;
 private readonly echo:Float32Array;private echoAt=0;private readonly echoFrame:number;private readonly echoing:number;
 constructor(private readonly library:Library,private readonly song:Song,private readonly rate:number){
  this.tracks=song.tracks.map((at,index)=>({index,at,wait:0,calls:[],running:0,playing:true,key:0,velocity:0,priority:0,volume:0,pan:0,bend:0,bendRange:2,tune:0,keyShift:0,depth:0,wobbles:0,speed:22,delay:0,delayLeft:0,swing:0,level:0}));
  this.echoFrame=Math.round(rate/FRAME);this.echo=new Float32Array(this.echoFrame*ECHO_FAR);
  this.echoing=song.reverb&ECHO?(song.reverb&~ECHO)/512:0;
 }
 get finished(){return !this.tracks.some(track=>track.playing)&&!this.sampled.length&&!this.generated.some(Boolean);}
 render(left:Float32Array,right:Float32Array){
  left.fill(0);right.fill(0);
  for(let at=0;at<left.length;){
   if(this.left<1){this.advance();this.left+=this.rate/FRAME;}
   const length=Math.min(Math.floor(this.left),left.length-at);
   this.mix(left.subarray(at,at+length),right.subarray(at,at+length));
   at+=length;this.left-=length;
  }
 }
 private advance(){
  this.ticks+=this.tempo;
  for(;this.ticks>=TICKS;this.ticks-=TICKS)for(const track of this.tracks)if(track.playing)this.tick(track);
  for(const note of this.notes()){this.balance(note);this.tune(note);}
  this.frames++;
  this.sampled=this.sampled.filter(note=>this.shape(note));
  this.generated=this.generated.map(note=>note&&this.step(note)&&(this.frames%CATCH_UP||this.step(note))?note:undefined);
 }
 private notes():(Sampled|Generated)[]{return [...this.sampled,...this.generated.filter(note=>note!==undefined)];}
 private tick(track:Track){
  for(const note of this.notes())if(note.track===track&&note.gate&&!--note.gate)note.released=true;
  while(track.playing&&!track.wait)this.command(track);
  if(!track.playing)return;
  track.wait--;
  if(!track.speed||!track.depth)return;
  if(track.delayLeft){track.delayLeft--;return;}
  track.swing=track.swing+track.speed&255;
  const rising=signed(track.swing-CENTER&255)<0,swing=rising?signed(track.swing):128-track.swing;
  track.level=signed(track.depth*swing>>6&255);
 }
 private command(track:Track){
  const {code}=this.song;
  if(track.at>=code.length)throw Error('A track runs past its end');
  let command=code[track.at];
  if(command<0x80)command=track.running;
  else{track.at++;if(command>=0xbd)track.running=command;}
  const next=()=>code[track.at++],pointer=()=>{const at=track.at;track.at+=4;return code[at]|code[at+1]<<8|code[at+2]<<16|code[at+3]<<24;};
  const settle=()=>{track.level=0;track.swing=0;};
  if(command>=0xcf){this.strike(track,command-0xcf);return;}
  if(command>=0x80&&command<=0xb0){track.wait=CLOCK[command-0x80];return;}
  switch(command){
   case 0xb1:track.playing=false;for(const note of this.notes())if(note.track===track)note.released=true;return;
   case 0xb2:track.at=pointer();return;
   case 0xb3:{const to=pointer();track.calls.push(track.at);track.at=to;return;}
   case 0xb4:track.at=track.calls.pop()??track.at;return;
   case 0xba:track.priority=next();return;
   case 0xbb:this.tempo=next()*2;return;
   case 0xbc:track.keyShift=signed(next());return;
   case 0xbd:track.voice=this.library.voices[this.library.banks[this.song.bank]+next()];return;
   case 0xbe:track.volume=next();return;
   case 0xbf:track.pan=next()-CENTER;return;
   case 0xc0:track.bend=next()-CENTER;return;
   case 0xc1:track.bendRange=next();return;
   case 0xc2:track.speed=next();if(!track.speed)settle();return;
   case 0xc3:track.delay=next();return;
   case 0xc4:track.depth=next();if(!track.depth)settle();return;
   case 0xc5:track.wobbles=next();return;
   case 0xc8:track.tune=next()-CENTER;return;
   case 0xce:{
    if(code[track.at]<0x80)track.key=next();
    const held=this.notes().reverse().find(note=>note.track===track&&note.key===track.key&&!note.released);
    if(held)held.released=true;return;
   }
   default:throw Error('Unknown music command '+command);
  }
 }
 private strike(track:Track,length:number){
  const {code}=this.song,{voices,keys,banks}=this.library;
  let gate=CLOCK[length];
  if(code[track.at]<0x80){track.key=code[track.at++];if(code[track.at]<0x80){track.velocity=code[track.at++];if(code[track.at]<0x80)gate+=code[track.at++];}}
  let voice=track.voice,key=track.key,drumPan=0;
  if(voice&&voice.type&(SPLIT|DRUMS)){
   const drums=!!(voice.type&DRUMS);
   voice=voices[banks[voice.sound]+(drums?key:keys[voice.keys!][key])];
   if(voice&&drums){key=voice.key;if(voice.pan&0x80)drumPan=(voice.pan-0xc0)*2;}
  }
  if(!voice||voice.type&(SPLIT|DRUMS))return;
  track.delayLeft=track.delay;if(track.delay){track.level=0;track.swing=0;}
  const note={track,voice,key,velocity:track.velocity,priority:Math.min(FULL,this.song.priority+track.priority),drumPan,gate,released:false,envelope:0,left:0,right:0};
  const kind=voice.type&GENERATED;
  if(!kind){
   const wave=this.library.waves[voice.sound];
   if(wave)this.sampled.push({...note,wave,position:0,step:0});
   return;
  }
  const busy=this.generated[kind];
  if(busy&&!busy.released&&(busy.priority>note.priority||busy.priority===note.priority&&busy.track.index<track.index))return;
  this.generated[kind]={...note,kind,register:0,counter:0,goal:0,sustain:0,time:0,shift:0x7fff,sweeps:0,pending:0,heard:0};
 }
 private balance(note:Note){
  const {volume,pan,wobbles,level}=note.track,loud=wobbles===1?volume*2*(level+128)>>7:volume*2;
  const side=Math.max(-128,Math.min(127,2*pan+(wobbles===2?level:0))),right=(side+128)*loud>>8,left=(127-side)*loud>>8;
  note.right=Math.min(FULL,(128+note.drumPan)*note.velocity*right>>14);note.left=Math.min(FULL,(127-note.drumPan)*note.velocity*left>>14);
 }
 private tune(note:Sampled|Generated){
  const {tune,bend,bendRange,keyShift,wobbles,level}=note.track;
  const shift=(tune+bend*bendRange)*4+(keyShift<<8)+(wobbles===0?16*level:0),key=Math.max(0,note.key+(shift>>8)),fine=shift&255;
  if('wave' in note)note.step=(note.voice.type&FIXED?FIXED_RATE:note.wave.pitch/1024*2**((key+fine/256-MIDDLE)/12))/this.rate;
  else note.register=registerOf(note.kind,key,fine);
 }
 private shape(note:Sampled){
  const [attack,decay,sustain,release]=note.voice.envelope!;
  if(!note.phase){if(note.released)return false;note.phase='attack';}
  else if(note.released){note.envelope=note.envelope*release>>8;return note.envelope>0;}
  if(note.phase==='attack'){note.envelope+=attack;if(note.envelope>=FULL){note.envelope=FULL;note.phase='decay';}}
  else if(note.phase==='decay'){
   note.envelope=note.envelope*decay>>8;
   if(note.envelope<=sustain){note.envelope=sustain;note.phase='sustain';}
  }
  return note.envelope>0||note.phase==='attack';
 }
 private step(note:Generated):boolean{
  const [attack,decay,sustain,release]=note.voice.envelope!;
  const measure=()=>{note.goal=Math.min(LOUDEST,note.left+note.right>>4);note.sustain=note.goal*sustain+15>>4;};
  const hold=()=>{note.phase='sustain';note.envelope=note.sustain;note.counter=SUSTAIN_CHECK;return sustain>0;};
  const fall=()=>{note.phase='decay';note.envelope=note.goal;note.counter=decay;return decay>0||hold();};
  if(!note.phase){
   if(note.released)return false;
   measure();note.phase='attack';note.counter=attack;
   if(!attack&&!fall())return false;
  }else if(note.released&&note.phase!=='release'){
   if(!release)return false;
   note.phase='release';note.counter=release;
  }else if(!note.counter){
   measure();
   if(note.phase==='release'){if(--note.envelope<=0)return false;note.counter=release;}
   else if(note.phase==='sustain')hold();
   else if(note.phase==='decay'){if(--note.envelope<=note.sustain){if(!hold())return false;}else note.counter=decay;}
   else if(++note.envelope>=note.goal){if(!fall())return false;}
   else note.counter=attack;
  }
  note.counter--;return true;
 }
 private mix(left:Float32Array,right:Float32Array){
  for(const note of this.sampled)this.addSample(note,left,right);
  this.sampled=this.sampled.filter(note=>note.position<note.wave.samples.length);
  if(this.echoing)this.reverberate(left,right);
  for(const [kind,note] of this.generated.entries())if(note&&!this.addTone(note,left,right))this.generated[kind]=undefined;
  for(let n=0;n<left.length;n++){left[n]=Math.max(-1,Math.min(1,left[n]));right[n]=Math.max(-1,Math.min(1,right[n]));}
 }
 private addSample(note:Sampled,left:Float32Array,right:Float32Array){
  const {samples,loop}=note.wave,end=samples.length,level=(note.envelope*LOUDEST>>4)/256/128,toLeft=(note.left/256)*level,toRight=(note.right/256)*level;
  let {position}=note;const {step}=note;
  for(let n=0;n<left.length&&position<end;n++){
   const at=Math.floor(position),here=signed(samples[at]),ahead=signed(samples[at+1<end?at+1:loop??at]),sample=here+(ahead-here)*(position-at);
   left[n]+=sample*toLeft;right[n]+=sample*toRight;position+=step;
   if(position>=end&&loop!==undefined)position=loop+(position-end)%(end-loop);
  }
  note.position=position;
 }
 private reverberate(left:Float32Array,right:Float32Array){
  const {echo,echoFrame}=this,size=echo.length;
  for(let n=0;n<left.length;n++){
   const again=(echo[this.echoAt]+echo[(this.echoAt+echoFrame*(ECHO_FAR-ECHO_NEAR))%size])*this.echoing;
   left[n]+=again;right[n]+=again;echo[this.echoAt]=left[n]+right[n];this.echoAt=(this.echoAt+1)%size;
  }
 }
 private addTone(note:Generated,left:Float32Array,right:Float32Array){
  const {kind,voice}=note,level=(kind===3?WAVE_LEVELS[note.envelope]:note.envelope/LOUDEST)*HARDWARE;
  const toLeft=note.left>=note.right>>1?level:0,toRight=note.right>=note.left>>1?level:0;
  const next=kind===4?this.noise(note):kind===3?this.shaped(note):this.square(note);
  const longest=voice.length?((kind===3?LENGTH_RATE:64)-voice.length)/LENGTH_RATE:Infinity;
  for(let n=0;n<left.length;n++){
   const value=next();left[n]+=value*toLeft;right[n]+=value*toRight;
  }
  note.heard+=left.length/this.rate;
  return note.heard<longest&&(kind!==1||this.sweep(note,left.length/this.rate));
 }
 private sweep(note:Generated,seconds:number){
  const {pan}=note.voice,pace=pan&0x80||!(pan&0x70)?0:pan>>4&7;
  if(!pace)return true;
  note.sweeps+=seconds*SWEEP_RATE/pace;
  for(;note.sweeps>=1;note.sweeps--)note.pending+=(pan&8?-1:1)*(note.register+note.pending>>(pan&7));
  return note.register+note.pending<2048;
 }
 private square(note:Generated){
  const duty=DUTIES[Number(note.voice.sound)&3],step=131072/(2048-Math.min(2047,note.register+note.pending))/this.rate/FINER,bias=2*duty-1;
  return ()=>{let sum=0;for(let n=0;n<FINER;n++){note.time=(note.time+step)%1;sum+=note.time<duty?1:-1;}return sum/FINER-bias;};
 }
 private shaped(note:Generated){
  const shape=this.library.shapes[note.voice.sound],step=2097152/(2048-note.register)/this.rate/FINER;
  return ()=>{let sum=0;for(let n=0;n<FINER;n++){note.time=(note.time+step)%shape.length;sum+=shape[Math.floor(note.time)]/7.5-1;}return sum/FINER;};
 }
 private noise(note:Generated){
  const divisor=note.register&7||.5,step=524288/divisor/2**((note.register>>4)+1)/this.rate,narrow=!!(Number(note.voice.sound)&1);
  const value=()=>note.shift&1?-1:1;
  return ()=>{
   let sum=0,count=0;
   for(note.time+=step;note.time>=1;note.time--){
    const bit=(note.shift^note.shift>>1)&1;note.shift=note.shift>>1|bit<<14;if(narrow)note.shift=note.shift&~64|bit<<6;
    sum+=value();count++;
   }
   return count?sum/count:value();
  };
 }
}
