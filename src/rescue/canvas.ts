import type {Png} from '../png';
export type Color=ArrayLike<number>;
export interface Box {x:number;y:number;w:number;h:number}
export class Canvas implements Png{
 readonly data:Uint8Array;
 constructor(readonly width:number,readonly height:number,data?:Uint8Array){this.data=data??new Uint8Array(width*height*4);}
 static filled(width:number,height:number,[r,g,b]:number[]){
  const canvas=new Canvas(width,height);
  for(let at=0;at<canvas.data.length;at+=4){canvas.data[at]=r;canvas.data[at+1]=g;canvas.data[at+2]=b;canvas.data[at+3]=255;}
  return canvas;
 }
 set(x:number,y:number,color:Color){const at=(y*this.width+x)*4;this.data[at]=color[0];this.data[at+1]=color[1];this.data[at+2]=color[2];this.data[at+3]=255;}
 clear(x:number,y:number){return !this.data[(y*this.width+x)*4+3];}
 paste(from:Png,left:number,top:number){
  for(let y=0;y<from.height;y++)this.data.set(from.data.subarray(y*from.width*4,(y+1)*from.width*4),((top+y)*this.width+left)*4);
 }
 crop({x,y,w,h}:Box){
  const part=new Canvas(w,h);
  for(let row=0;row<h;row++)part.data.set(this.data.subarray(((y+row)*this.width+x)*4,((y+row)*this.width+x+w)*4),row*w*4);
  return part;
 }
 flipped(axis:'x'|'y'){
  const turned=new Canvas(this.width,this.height);
  for(let y=0;y<this.height;y++)for(let x=0;x<this.width;x++){
   const from=(y*this.width+x)*4,to=((axis==='y'?this.height-1-y:y)*this.width+(axis==='x'?this.width-1-x:x))*4;
   turned.data.set(this.data.subarray(from,from+4),to);
  }
  return turned;
 }
 bounds(){return boundsOf(this.width,this.height,(x,y)=>!this.clear(x,y));}
}
export function boundsOf(width:number,height:number,filled:(x:number,y:number)=>unknown):Box|undefined{
 let left=width,top=height,right=-1,bottom=-1;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(filled(x,y)){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=y;}
 return right<0?undefined:{x:left,y:top,w:right-left+1,h:bottom-top+1};
}
export const nibblesOf=(bytes:Uint8Array)=>Uint8Array.from({length:bytes.length*2},(_,n)=>n%2?bytes[n>>1]>>4:bytes[n>>1]&15);
