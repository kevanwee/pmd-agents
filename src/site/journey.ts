import type {Point} from 'dungeon-engine/dungeon';
export interface View {center:Point;scale:number}
const LINGER=.15,ARRIVAL=1.1,FAR=900,MOST_PULL=.9;
const eased=(t:number)=>t*t*(3-2*t);
export function passage(bottom:number,ends:number[],screen:number){
 const next=ends.findIndex(end=>bottom<end),to=next<0?ends.length-1:next;
 if(!to)return {from:0,to:0,share:1};
 const start=ends[to-1]+screen*LINGER,length=Math.min(ends[to]-ends[to-1],screen*ARRIVAL)-screen*LINGER;
 return {from:to-1,to,share:eased(Math.max(0,Math.min(1,(bottom-start)/length)))};
}
export function between(from:View,to:View,share:number,widest:number):View{
 if(share===0)return from;
 if(share===1)return to;
 const along=(one:number,other:number)=>one+(other-one)*share;
 const distance=Math.hypot(to.center.x-from.center.x,to.center.y-from.center.y),pull=Math.min(MOST_PULL,distance/FAR)*Math.sin(Math.PI*share);
 const scale=Math.exp(along(Math.log(from.scale),Math.log(to.scale))-pull);
 return {center:{x:along(from.center.x,to.center.x),y:along(from.center.y,to.center.y)},scale:Math.max(scale,Math.min(from.scale,to.scale,widest))};
}
export interface Label {text:string;x:number;y:number;width:number;height:number}
export function apart<L extends Label>(labels:L[]):L[]{
 return labels.reduce<L[]>((placed,label)=>placed.some(({x,y,width,height})=>Math.abs(x-label.x)<(width+label.width)/2&&Math.abs(y-label.y)<(height+label.height)/2)?placed:[...placed,label],[]);
}
