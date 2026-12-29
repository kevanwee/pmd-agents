import {parseSounds,songFor,type Cue,type Sounds} from '../sounds';
import type {Noise} from 'dungeon-engine/dungeon';
import type {View} from '../speaker';
import {Player} from './player';
export interface SoundSettings {music:boolean;effects:boolean;musicVolume:number;effectsVolume:number;speaking?:View}
const VIEWS:Record<View,string>={full:'full guild',desktop:'desktop widget',widget:'Explorer widget'};
export class SoundPanel {
 private settings:SoundSettings={music:false,effects:false,musicVolume:50,effectsVolume:50};
 private player?:Player;private sounds?:Sounds;private requested=false;private error='';private quiet=false;private shown=true;
 private readonly panel=document.createElement('section');
 private readonly music:HTMLInputElement;private readonly effects:HTMLInputElement;private readonly musicVolume:HTMLInputElement;private readonly effectsVolume:HTMLInputElement;private readonly state:HTMLElement;private readonly begin:HTMLButtonElement;
 constructor(app:HTMLElement,private readonly buttons:HTMLElement[],private readonly view:View,private readonly send:(message:unknown)=>void){
  this.panel.id='sound-panel';this.panel.className='sound-panel';this.panel.hidden=true;this.panel.setAttribute('aria-label','Sound');
  this.panel.innerHTML='<label><input type="checkbox" id="music"> Music</label><input type="range" id="music-volume" aria-label="Music volume" min="0" max="100" step="5"><label><input type="checkbox" id="effects"> Sound effects</label><input type="range" id="effects-volume" aria-label="Sound effects volume" min="0" max="100" step="5"><p id="sound-state" role="status"></p><button id="start-sound" hidden>Start sound</button>';
  app.append(this.panel);
  this.music=this.panel.querySelector('#music')!;this.effects=this.panel.querySelector('#effects')!;this.musicVolume=this.panel.querySelector('#music-volume')!;this.effectsVolume=this.panel.querySelector('#effects-volume')!;this.state=this.panel.querySelector('#sound-state')!;this.begin=this.panel.querySelector('#start-sound')!;
  for(const button of buttons)button.addEventListener('click',()=>{this.panel.hidden=!this.panel.hidden;this.refresh();});
  for(const input of [this.music,this.effects,this.musicVolume,this.effectsVolume])input.addEventListener('change',()=>this.choose());
  for(const dial of [this.musicVolume,this.effectsVolume])dial.addEventListener('input',()=>{this.settings={...this.settings,...this.volumes};this.refresh();});
  this.begin.addEventListener('click',()=>this.player?.wake());
  for(const gesture of ['pointerdown','keydown'])document.addEventListener(gesture,()=>{if(this.player?.blocked)this.player.wake();});
  this.panel.addEventListener('keydown',event=>{if(event.key==='Escape'){this.panel.hidden=true;this.refresh();buttons.find(button=>button.offsetParent)?.focus();}});
 }
 get song(){return this.player?.song;}
 get credit(){return this.sounds?.credit;}
 update(settings:SoundSettings){this.settings=settings;this.refresh();}
 mute(quiet:boolean,shown:boolean){if(quiet===this.quiet&&shown===this.shown)return;this.quiet=quiet;this.shown=shown;this.refresh();}
 receive({data,error}:{data?:unknown;error?:string}){
  this.error=error??'';
  if(data)try{this.sounds=parseSounds(data);this.player=new Player(this.sounds,()=>this.refresh());}catch(problem){this.error=(problem as Error).message;}
  this.refresh();
 }
 scene(place:string,dungeon?:string){if(this.sounds)this.player!.want(songFor(this.sounds,place,dungeon));}
 hear(noise:Omit<Noise,'by'>,loudness:number){this.player?.hear(noise,loudness);}
 cue(cue:Cue){this.hear({cue},1);}
 private get on(){return this.settings.music||this.settings.effects;}
 private get volumes(){return {musicVolume:Number(this.musicVolume.value),effectsVolume:Number(this.effectsVolume.value)};}
 private choose(){
  const chosen={music:this.music.checked,effects:this.effects.checked,...this.volumes};
  this.settings={...this.settings,...chosen};if(this.error)this.requested=false;
  this.send({type:'sound',...chosen});this.refresh();
 }
 private refresh(){
  const {music,effects,musicVolume,effectsVolume,speaking}=this.settings,active=speaking===this.view&&!this.quiet&&this.shown;
  if(this.on&&speaking===this.view&&!this.requested){this.requested=true;this.send({type:'sounds'});}
  this.player?.apply({music,effects,musicVolume,effectsVolume,active});
  this.music.checked=music;this.effects.checked=effects;this.musicVolume.value=String(musicVolume);this.effectsVolume.value=String(effectsVolume);
  for(const button of this.buttons){button.setAttribute('aria-expanded',String(!this.panel.hidden));button.setAttribute('aria-pressed',String(this.on));}
  this.begin.hidden=!this.player?.blocked;
  this.state.textContent=!this.on?'Sound is off.':this.quiet?'Quiet is on, so nothing plays.':!speaking?'Another VS Code window is playing. Click into this one to hear it here.':speaking!==this.view?'Playing in the '+VIEWS[speaking]+'.':this.error||(!this.player?'Loading sound…':this.player.blocked?'Sound needs one click to start.':'Playing here.');
 }
}
