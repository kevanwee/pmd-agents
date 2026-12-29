import type {Colour,Picture} from '../menu';
import type {Archive} from './archive';
import {Canvas,nibblesOf} from './canvas';
import {ROWS,trueType,type Glyph} from './font';
const CELL=8,TILE_BYTES=32,ROW_BYTES=6,RECORD=12,FIRST_TILE=0x278,FILL=1,THIN_EDGE=4,BASELINE=9,LAST_WIDE=0x81FF,RAW_COLOURS=1;
const PALETTES:Record<Colour,number>={blue:0,red:2,yellow:3,pink:4,green:6};
const WINDOW=[0x2D8,0x2D9,0x2DA],THIN=[0x2DC,0x2DD,0x2DE],BRACKETS=[8,9,10,11];
const ARROWS={cursor:[4],spent:[5],left:[2],right:[3],down:[0,1]},ICONS={star:0x8742,mail:0x8487,orb:0x874F};
const NOT_LETTERS=new Set([0x81,0x8D,0x8F,0x90,0x9D,0x96,0x97,0xAD,0xB7,0xB8,0xBC,0x7F]);
const RENAMED:Record<number,string>={0x85:'…',0xBA:'⁰',0xBD:'♂',0xBE:'♀',0x8145:'·',0x815B:'—',0x817C:'–',0x819B:'○',0x81A8:'→',0x81A9:'←',0x81AA:'↑',0x81AB:'↓',0x81F4:'♪',0x8187:'∞'};
const FIRST_WINDOWS=0x80,WINDOWS='€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
export function tileOf(bytes:Uint8Array,number:number,palette:number[][]){
 const tile=new Canvas(CELL,CELL);
 nibblesOf(bytes.subarray(number*TILE_BYTES,(number+1)*TILE_BYTES)).forEach((value,n)=>{if(value)tile.set(n%CELL,Math.floor(n/CELL),palette[value]);});
 return tile;
}
export function frameOf(corner:Uint8Array,edge:Uint8Array,side:Uint8Array,palette:number[][]){
 const size=CELL*3,far=CELL*2,frame=new Canvas(size,size);
 [corner,edge,side].forEach((bytes,n)=>frame.paste(tileOf(bytes,0,palette),n===1?CELL:0,n===2?CELL:0));
 frame.paste(frame.crop({x:0,y:0,w:CELL,h:far}).flipped('x'),far,0);
 frame.paste(frame.crop({x:0,y:0,w:size,h:CELL}).flipped('y'),0,far);
 const outside=new Set<number>(),reach=(x:number,y:number)=>{if(x>=0&&y>=0&&x<size&&y<size&&frame.clear(x,y))outside.add(y*size+x);};
 for(let n=0;n<size;n++){reach(n,0);reach(n,size-1);reach(0,n);reach(size-1,n);}
 for(const at of outside){const x=at%size,y=Math.floor(at/size);reach(x+1,y);reach(x-1,y);reach(x,y+1);reach(x,y-1);}
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(frame.clear(x,y)&&!outside.has(y*size+x))frame.set(x,y,palette[FILL]);
 return frame;
}
export function glyphsOf(archive:Archive,coloured=false){
 const head=archive.labelOf('kanji_a'),records=archive.pointersOf(head).at(-1)!,list=Buffer.from(archive.bytesOf(records)),glyphs=new Map<number,Glyph>(),count=Buffer.from(archive.bytesOf(head)).readUInt32LE(0);
 for(let number=0;number<count;number++){
  const at=number*RECORD,code=list.readUInt16LE(at+4),width=list.readInt16LE(at+6),raw=!!(list[at+10]&RAW_COLOURS)||code>LAST_WIDE;
  if(raw!==coloured)continue;
  const bytes=archive.bytesOf(archive.pointersOf(records)[number]);
  glyphs.set(code,{rows:Array.from({length:ROWS},(_,y)=>[...nibblesOf(bytes.subarray(y*ROW_BYTES,(y+1)*ROW_BYTES))]),width});
 }
 return glyphs;
}
export function characterOf(code:number):string|undefined{
 if(NOT_LETTERS.has(code))return;
 return RENAMED[code]??(code<256?WINDOWS[code-FIRST_WINDOWS]??String.fromCharCode(code):undefined);
}
export const repeated=({rows,width}:Glyph,times:number):Glyph=>({rows:rows.map(row=>[...Array.from({length:times},()=>row.slice(0,width)).flat(),...row.map(()=>0)].slice(0,Math.max(row.length,width*times))),width:width*times});
const trimmed=(picture:Canvas)=>picture.crop(picture.bounds()!);
function together(bytes:Uint8Array,numbers:number[],columns:number,palette:number[][]){
 const picture=new Canvas(CELL*columns,CELL*numbers.length/columns);
 numbers.forEach((number,n)=>picture.paste(tileOf(bytes,number,palette),n%columns*CELL,Math.floor(n/columns)*CELL));
 return picture;
}
function iconOf({rows}:Glyph,palette:number[][]){
 const icon=new Canvas(ROWS,ROWS);
 rows.forEach((row,y)=>row.forEach((value,x)=>{if(value)icon.set(x,y,palette[value]);}));
 return trimmed(icon);
}
export function menuArt(archive:Archive,version:string){
 const tiles=archive.blob('font').subarray(4),sprites=archive.blob('fontsp').subarray(4),colours=archive.blob('fontpal'),pointers=archive.blob('fontsppa');
 const paletteOf=(bytes:Uint8Array,number=0)=>Array.from({length:16},(_,n)=>[...bytes.subarray((number*16+n)*4,(number*16+n)*4+3)]);
 const framed=([corner,edge,side]:number[],palette:number[][])=>{const part=(number:number)=>tiles.subarray((number-FIRST_TILE)*TILE_BYTES,(number-FIRST_TILE+1)*TILE_BYTES);return frameOf(part(corner),part(edge),part(side),palette);};
 const pictures=new Map<Picture,Canvas>();
 for(const [colour,number] of Object.entries(PALETTES) as [Colour,number][]){
  const palette=paletteOf(colours,number),thin=framed(THIN,palette);
  pictures.set(`window-${colour}`,framed(WINDOW,palette));pictures.set(`choice-${colour}`,thin.crop({x:THIN_EDGE,y:THIN_EDGE,w:thin.width-2*THIN_EDGE,h:thin.height-2*THIN_EDGE}));
 }
 for(const [name,numbers] of Object.entries(ARROWS) as [keyof typeof ARROWS,number[]][])pictures.set(name,trimmed(together(sprites,numbers,numbers.length,paletteOf(pointers))));
 pictures.set('brackets',together(sprites,BRACKETS,2,paletteOf(pointers)));
 const icons=glyphsOf(archive,true);
 for(const [name,code] of Object.entries(ICONS) as [keyof typeof ICONS,number][])pictures.set(name,iconOf(icons.get(code)!,paletteOf(colours)));
 const shapes=new Map([...glyphsOf(archive)].flatMap(([code,glyph])=>{const letter=characterOf(code);return letter?[[letter,glyph] as const]:[];}));
 shapes.set('…',repeated(shapes.get('.')!,3));
 return {pictures,font:trueType(shapes,BASELINE,version)};
}
