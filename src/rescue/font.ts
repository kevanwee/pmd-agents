export interface Glyph {rows:number[][];width:number}
export const ROWS=12;
type Point=[number,number];
const PIXEL=128,EM=ROWS*PIXEL,FAMILY='Rescue Team Menu',MISSING_WIDTH=8;
const WRITERS={h:[2,(bytes:Buffer,value:number,at:number)=>bytes.writeInt16BE(value,at)],H:[2,(bytes:Buffer,value:number,at:number)=>bytes.writeUInt16BE(value,at)],I:[4,(bytes:Buffer,value:number,at:number)=>bytes.writeUInt32BE(value,at)],B:[1,(bytes:Buffer,value:number,at:number)=>bytes.writeUInt8(value,at)]} as const;
function pack(kinds:string,...values:number[]){
 return Buffer.concat(values.map((value,n)=>{const [size,write]=WRITERS[(kinds.length===1?kinds:kinds[n]) as keyof typeof WRITERS],bytes=Buffer.alloc(size);write(bytes,value,0);return bytes;}));
}
const padded=(bytes:Buffer)=>Buffer.concat([bytes,Buffer.alloc(-bytes.length&3)]);
const largestPower=(limit:number)=>2**Math.floor(Math.log2(limit));
export function outline(rows:number[][]):Point[][]{
 const filled=(x:number,y:number)=>!!rows[y]?.[x],key=([x,y]:Point)=>x+','+y,edges=new Map<string,{from:Point;ways:Point[]}>();
 rows.forEach((row,y)=>row.forEach((_,x)=>{
  if(!filled(x,y))return;
  const sides:[Point,Point,Point][]=[[[x,y],[x+1,y],[x,y-1]],[[x+1,y],[x+1,y+1],[x+1,y]],[[x+1,y+1],[x,y+1],[x,y+1]],[[x,y+1],[x,y],[x-1,y]]];
  for(const [from,to,near] of sides)if(!filled(...near)){if(!edges.has(key(from)))edges.set(key(from),{from,ways:[]});edges.get(key(from))!.ways.push(to);}
 }));
 const loops:Point[][]=[];
 for(let next=edges.values().next().value;next;next=edges.values().next().value){
  const start=next.from,loop:Point[]=[];let at=start,heading:Point|undefined;
  do{
   const {ways}=edges.get(key(at))!,right=heading&&key([at[0]-heading[1],at[1]+heading[0]]),turn=ways.findIndex(way=>key(way)===right),[to]=ways.splice(Math.max(0,turn),1);
   if(!ways.length)edges.delete(key(at));
   const turned:Point=[to[0]-at[0],to[1]-at[1]];
   if(!heading||key(turned)!==key(heading))loop.push(at);
   heading=turned;at=to;
  }while(key(at)!==key(start));
  loops.push(loop);
 }
 return loops;
}
function drawing(rows:number[][],baseline:number){
 const loops=outline(rows),points=loops.flat().map(([x,y]):Point=>[x*PIXEL,(baseline-y)*PIXEL]);
 if(!points.length)return {body:Buffer.alloc(0),box:[0,0,0,0],loops:0,points:0};
 const xs=points.map(([x])=>x),ys=points.map(([,y])=>y),box=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
 let count=0;const ends=loops.map(loop=>(count+=loop.length)-1),steps=(values:number[])=>pack('h',...values.map((value,n)=>value-(n?values[n-1]:0)));
 return {body:padded(Buffer.concat([pack('h',loops.length,...box),pack('H',...ends),Buffer.alloc(2),Buffer.alloc(count,1),steps(xs),steps(ys)])),box,loops:loops.length,points:count};
}
function checksum(bytes:Buffer){
 const words=padded(bytes);let sum=0;
 for(let at=0;at<words.length;at+=4)sum=sum+words.readUInt32BE(at)>>>0;
 return sum;
}
function letterMap(letters:string[]){
 const codes=letters.map(letter=>letter.codePointAt(0)!),segments=codes.length+1,reach=largestPower(segments);
 const table=Buffer.concat([pack('H',4,16+segments*8,0,segments*2,reach*2,Math.log2(reach),(segments-reach)*2),pack('H',...codes,0xffff),Buffer.alloc(2),pack('H',...codes,0xffff),pack('H',...codes.map((code,n)=>n+1-code&0xffff),1),Buffer.alloc(segments*2)]);
 return Buffer.concat([pack('HHHHI',0,1,3,1,12),table]);
}
function namesOf(version:string){
 const entries:[number,string][]=[[1,FAMILY],[2,'Regular'],[3,FAMILY+' '+version],[4,FAMILY],[6,FAMILY.replaceAll(' ','')]];
 const texts=entries.map(([,text])=>Buffer.from(text,'utf16le').swap16()),starts=texts.map((_,n)=>texts.slice(0,n).reduce((sum,{length})=>sum+length,0));
 return Buffer.concat([pack('H',0,entries.length,6+entries.length*12),...entries.map(([number],n)=>pack('H',3,1,0x409,number,texts[n].length,starts[n])),...texts]);
}
export function trueType(shapes:Map<string,Glyph>,baseline:number,version=''){
 const letters=[...shapes.keys()].sort((a,b)=>a.codePointAt(0)!-b.codePointAt(0)!),missing:Glyph={rows:Array.from({length:ROWS},()=>Array<number>(ROWS).fill(0)),width:MISSING_WIDTH};
 const glyphs=[missing,...letters.map(letter=>shapes.get(letter)!)],outlines=glyphs.map(({rows})=>drawing(rows,baseline)),widths=glyphs.map(({width})=>width*PIXEL),drawn=outlines.filter(({points})=>points);
 const edge=(place:number,pick:(...values:number[])=>number)=>pick(...drawn.map(({box})=>box[place])),bounds=[edge(0,Math.min),edge(1,Math.min),edge(2,Math.max),edge(3,Math.max)];
 const starts=[0];for(const {body} of outlines)starts.push(starts.at(-1)!+body.length);
 const up=baseline*PIXEL,down=(ROWS-baseline)*PIXEL,half=EM/2,code=(letter:string)=>letter.codePointAt(0)!;
 const tables:Record<string,Buffer>={
  'OS/2':Buffer.concat([pack('HhHHHhhhhhhhhhhh',4,Math.floor(widths.reduce((a,b)=>a+b)/widths.length),400,5,0,half,half,0,EM/8,half,half,0,Math.floor(EM/3),PIXEL,EM/4,0),Buffer.alloc(10),pack('I',1,0,0,0),Buffer.from('PRET'),pack('HHHhhhHHIIhhHHH',0x40,code(letters[0]),Math.min(0xffff,code(letters.at(-1)!)),up,-down,0,up,down,1,0,5*PIXEL,7*PIXEL,0,32,1)]),
  cmap:letterMap(letters),
  glyf:Buffer.concat(outlines.map(({body})=>body)),
  head:Buffer.concat([pack('IIIIHH',0x10000,0x10000,0,0x5F0F3CF5,0b1011,EM),Buffer.alloc(16),pack('hhhhHHhhh',...bounds,0,ROWS,2,1,0)]),
  hhea:pack('IhhhHhhhhhhhhhhhH',0x10000,up,-down,0,Math.max(...widths),0,0,bounds[2],1,0,0,0,0,0,0,0,widths.length),
  hmtx:Buffer.concat(widths.map((width,n)=>pack('Hh',width,outlines[n].box[0]))),
  loca:pack('I',...starts),
  maxp:pack('IHHHHHHHHHHHHHH',0x10000,outlines.length,Math.max(...drawn.map(({points})=>points)),Math.max(...drawn.map(({loops})=>loops)),0,0,2,0,0,0,0,0,0,0,0),
  name:namesOf(version),
  post:pack('IIhhIIIII',0x30000,0,-PIXEL,PIXEL,0,0,0,0,0),
 };
 const names=Object.keys(tables),reach=largestPower(names.length),first=12+16*names.length;let at=first,headAt=0;
 const directory=names.map(name=>{const data=tables[name],entry=Buffer.concat([Buffer.from(name),pack('I',checksum(data),at,data.length)]);if(name==='head')headAt=at;at+=padded(data).length;return entry;});
 const font=Buffer.concat([pack('IHHHH',0x10000,names.length,reach*16,Math.log2(reach),(names.length-reach)*16),...directory,...Object.values(tables).map(padded)]);
 font.writeUInt32BE(0xB1B0AFBA-checksum(font)>>>0,headAt+8);
 return font;
}
