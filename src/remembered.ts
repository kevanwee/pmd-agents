import type {Levels} from './camera';
import type {View} from './speaker';
export interface Size {width:number;height:number}
interface Memory {get<T>(key:string):T|undefined;update(key:string,value:unknown):PromiseLike<void>}
const SIZE='desktopSize',zoomKey=(view:View)=>'zoom.'+view;
export class Remembered {
 constructor(private readonly memory:Memory){}
 zoom(view:View){return this.memory.get<Levels>(zoomKey(view));}
 async keepZoom(view:View,levels:unknown){
  const {base,dungeon}=(levels??{}) as Partial<Levels>;
  if(Number.isInteger(base)&&Number.isInteger(dungeon))await this.memory.update(zoomKey(view),{base,dungeon});
 }
 size(configured:Size){return this.memory.get<Size>(SIZE)??configured;}
 async keepSize({width,height}:Size){await this.memory.update(SIZE,{width,height});}
 async forgetSize(){await this.memory.update(SIZE,undefined);}
}
