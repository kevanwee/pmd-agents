import {Canvas,boundsOf,nibblesOf} from './canvas';
const TILE=8,TILE_BYTES=32,BANK=16,FLIP_X=1024,FLIP_Y=2048,COLORS=15,ANIMATED_SLOTS=2;
const BLANK=new Uint8Array(TILE*TILE);
type Palette=number[][];
interface TileLoop {frames:Uint8Array[][];durations:number[]}
export interface GroundLayer {name:string;picture:Canvas;x:number;y:number;w:number;h:number;frames:number;durations:number[]}
const viewOf=(bytes:Uint8Array)=>Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
const tilesIn=(bytes:Uint8Array,start:number,count:number)=>Array.from({length:count},(_,n)=>nibblesOf(bytes.subarray(start+n*TILE_BYTES,start+(n+1)*TILE_BYTES)));
const triple=(bytes:Uint8Array,at:number)=>{const value=bytes[at]|bytes[at+1]<<8|bytes[at+2]<<16;return [value&4095,value>>12];};
function chunkRows(bytes:Uint8Array,start:number,width:number,height:number){
 const rows:number[][]=[];let at=start,previous=Array<number>(Math.ceil(width/2)*2).fill(0);
 for(let y=0;y<height;y++){
  const row:number[]=[];
  while(row.length<width){
   const command=bytes[at++];
   if(command>=192)for(let n=0;n<command-191;n++){row.push(...triple(bytes,at));at+=3;}
   else if(command>=128){const pair=triple(bytes,at);at+=3;for(let n=0;n<command-127;n++)row.push(...pair);}
   else for(let n=0;n<=command;n++)row.push(0,0);
  }
  previous=row.map((value,x)=>value^previous[x]);rows.push(previous.slice(0,width));
 }
 return {rows,end:at};
}
function tileLoop(bytes:Uint8Array,slotTiles:number):TileLoop{
 const view=viewOf(bytes),count=view.readInt16LE(2),start=4+4*count;
 return {frames:Array.from({length:count},(_,frame)=>tilesIn(bytes,start+frame*slotTiles*TILE_BYTES,slotTiles)),durations:Array.from({length:count},(_,frame)=>view.readInt32LE(4+4*frame)+1)};
}
export class GroundMap{
 readonly width:number;readonly height:number;readonly loops:(TileLoop|undefined)[];
 private readonly slots:number[];private readonly still:Uint8Array[];private readonly chunks:number[][];private readonly layers:number[][][]=[];
 private readonly across:number;private readonly down:number;
 constructor(bpc:Uint8Array,bma:Uint8Array,bpas:Uint8Array[]){
  const tiles=viewOf(bpc),map=viewOf(bma),half=(n:number)=>tiles.readUInt16LE(n*2);
  this.across=half(0);this.down=half(1);this.slots=[3,4,5,6].map(half);
  const count=half(2),cells=this.across*this.down,start=16+(count-1)*TILE_BYTES;
  this.still=[BLANK,...tilesIn(bpc,16,count-1)];
  this.chunks=[Array<number>(cells).fill(0),...Array.from({length:half(7)-1},(_,chunk)=>Array.from({length:cells},(_,cell)=>tiles.readUInt16LE(start+(chunk*cells+cell)*2)))];
  const [width,height,across,down,columns,rows]=map;
  if(across!==this.across||down!==this.down)throw Error('Unexpected chunk size');
  this.width=width*TILE;this.height=height*TILE;
  let at=12;
  for(let n=0;n<map.readUInt16LE(6);n++){const layer=chunkRows(bma,at,columns,rows);at=layer.end;this.layers.push(layer.rows);}
  this.loops=bpas.map((bytes,slot)=>this.slots[slot]?tileLoop(bytes,this.slots[slot]):undefined);
 }
 render(frames:Record<number,number>={},slot?:number){
  const tiles=[...this.still],starts:number[]=[];
  this.slots.forEach((count,n)=>{starts.push(tiles.length);const loop=this.loops[n];tiles.push(...loop?loop.frames[(frames[n]??0)%loop.frames.length]:Array<Uint8Array>(count).fill(BLANK));});
  const indices=new Uint8Array(this.width*this.height),mask=new Uint8Array(slot===undefined?0:indices.length),layered=this.layers.length>1;
  const first=slot===undefined?0:starts[slot],last=slot===undefined?0:first+this.slots[slot];
  for(const layer of [...this.layers].reverse())layer.forEach((row,cy)=>row.forEach((chunk,cx)=>this.chunks[chunk].forEach((entry,cell)=>{
   const number=entry&1023,tile=tiles[number]??BLANK,bank=(entry>>12)*BANK,moving=number>=first&&number<last;
   const left=(cx*this.across+cell%this.across)*TILE,top=(cy*this.down+Math.floor(cell/this.across))*TILE;
   for(let y=0;y<TILE;y++)for(let x=0;x<TILE;x++){
    if(left+x>=this.width||top+y>=this.height)continue;
    const value=tile[(entry&FLIP_Y?TILE-1-y:y)*TILE+(entry&FLIP_X?TILE-1-x:x)],at=(top+y)*this.width+left+x;
    if(layered&&!value)continue;
    indices[at]=value?value+bank:0;
    if(slot!==undefined)mask[at]=moving?1:0;
   }
  })));
  return {indices,mask};
 }
}
export function palettesOf(bytes:Uint8Array){
 const view=viewOf(bytes),count=view.readUInt16LE(0),size=COLORS*4;
 const palette=(start:number):Palette=>[[0,0,0],...Array.from({length:COLORS},(_,n)=>[0,1,2].map(part=>{const five=bytes[start+n*4+part]>>3;return five<<3|five>>2;}))];
 const base=Array.from({length:count},(_,n)=>palette(4+n*size)),cycles:{bank:number;ticks:number;frames:Palette[]}[]=[];
 let at=4+count*size;
 if(view.readUInt16LE(2)){
  const list=at;at+=count*4;
  for(let bank=0;bank<count;bank++){
   const ticks=view.readUInt16LE(list+bank*4),frames=view.readUInt16LE(list+bank*4+2);
   if(!frames)continue;
   if(!ticks)throw Error('A palette cycle without a duration');
   cycles.push({bank,ticks,frames:Array.from({length:frames},(_,n)=>palette(at+n*size))});at+=frames*size;
  }
 }
 if(at!==bytes.length)throw Error('Unexpected palette size');
 return {base,cycles};
}
function colored(width:number,height:number,indices:Uint8Array,palettes:Palette[]){
 const canvas=new Canvas(width,height),colors=palettes.flat();
 indices.forEach((index,n)=>{const [r,g,b]=colors[index],at=n*4;canvas.data[at]=r;canvas.data[at+1]=g;canvas.data[at+2]=b;canvas.data[at+3]=255;});
 return canvas;
}
function layerOf(name:string,images:Canvas[],moving:(pixel:number)=>unknown,durations:number[]):GroundLayer[]{
 const {width,height}=images[0],box=boundsOf(width,height,(x,y)=>moving(y*width+x));
 if(!box)return [];
 const picture=new Canvas(box.w*images.length,box.h);
 images.forEach((image,frame)=>{for(let y=0;y<box.h;y++)for(let x=0;x<box.w;x++){
  const pixel=(box.y+y)*width+box.x+x;
  if(moving(pixel))picture.set(frame*box.w+x,y,image.data.subarray(pixel*4,pixel*4+3));
 }});
 return [{name,picture,...box,frames:images.length,durations}];
}
export function pictureOf(bpl:Uint8Array,bpc:Uint8Array,bma:Uint8Array,bpas:Uint8Array[]){
 const map=new GroundMap(bpc,bma,bpas),{base,cycles}=palettesOf(bpl),{indices}=map.render();
 for(const {bank,frames} of cycles)base[bank]=frames[0];
 const draw=(shown:Uint8Array,palettes:Palette[])=>colored(map.width,map.height,shown,palettes);
 const palettes=cycles.filter(({frames})=>frames.length>1).flatMap(({bank,ticks,frames})=>
  layerOf('palette-'+bank,frames.map(palette=>draw(indices,base.map((still,n)=>n===bank?palette:still))),pixel=>indices[pixel]>>4===bank&&indices[pixel]&15,frames.map(()=>ticks)));
 const tiles=map.loops.slice(0,ANIMATED_SLOTS).flatMap((loop,slot)=>{
  if(!loop||loop.frames.length<2)return [];
  const {mask}=map.render({},slot);
  return layerOf('tiles-'+slot,loop.frames.map((_,frame)=>draw(map.render({[slot]:frame}).indices,base)),pixel=>mask[pixel],loop.durations);
 });
 return {background:draw(indices,base),layers:[...palettes,...tiles]};
}
