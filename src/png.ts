import {promisify} from 'node:util';
import {crc32,deflate,inflateSync} from 'node:zlib';
const compress=promisify(deflate);
/** A decoded PNG as 8-bit RGBA rows. Only the non-interlaced sheets SpriteCollab publishes are supported. */
export interface Png {width:number;height:number;data:Uint8Array}
const SIGNATURE='89504e470d0a1a0a';
function unpack(bytes:Uint8Array){
 const buffer=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(buffer.length<33||buffer.toString('hex',0,8)!==SIGNATURE)throw Error('Not a PNG');
 let width=0,height=0,depth=0,type=0,palette:Buffer|undefined,alpha:Buffer|undefined;const idat:Buffer[]=[];
 for(let offset=8;offset+8<=buffer.length;){
  const length=buffer.readUInt32BE(offset),name=buffer.toString('latin1',offset+4,offset+8),start=offset+8;
  if(length>buffer.length-start-4)throw Error('Truncated PNG chunk');
  const chunk=buffer.subarray(start,start+length);
  if(name==='IHDR'){if(length!==13||width||offset!==8)throw Error('Invalid PNG header');if(chunk[10]!==0||chunk[11]!==0)throw Error('Unsupported PNG encoding');width=chunk.readUInt32BE(0);height=chunk.readUInt32BE(4);depth=chunk[8];type=chunk[9];if(chunk[12]!==0)throw Error('Interlaced PNG is not supported');}
  else if(name==='PLTE')palette=chunk;else if(name==='tRNS')alpha=chunk;else if(name==='IDAT')idat.push(chunk);else if(name==='IEND')break;
  offset=start+length+4;
 }
 const channels={0:1,2:3,3:1,4:2,6:4}[type];
 if(!channels||!width||!height||width*height>16_777_216||![1,2,4,8,16].includes(depth)||(type===3&&depth===16)||(type!==0&&type!==3&&depth<8))throw Error('Unsupported PNG format');
 const bitsPerPixel=channels*depth,stride=Math.ceil(width*bitsPerPixel/8),step=Math.max(1,bitsPerPixel>>3);
 const raw=inflateSync(Buffer.concat(idat),{maxOutputLength:(stride+1)*height});
 if(raw.length!==(stride+1)*height)throw Error('PNG image data is incomplete');
 const rows=Buffer.alloc(stride*height);
 for(let y=0;y<height;y++){
  const filter=raw[y*(stride+1)],line=raw.subarray(y*(stride+1)+1,(y+1)*(stride+1)),out=rows.subarray(y*stride,(y+1)*stride),up=y?rows.subarray((y-1)*stride,y*stride):undefined;
  for(let i=0;i<stride;i++){
   const a=i>=step?out[i-step]:0,b=up?up[i]:0,c=i>=step&&up?up[i-step]:0;let v=line[i];
   if(filter===1)v+=a;else if(filter===2)v+=b;else if(filter===3)v+=(a+b)>>1;else if(filter===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c;}else if(filter!==0)throw Error('Unknown PNG filter');
   out[i]=v&255;
  }
 }
 const max=(1<<depth)-1;
 const sample=(row:Buffer,index:number)=>{
  if(depth===8)return row[index];
  if(depth===16)return row.readUInt16BE(index*2);
  const bit=index*depth,byte=row[bit>>3];return (byte>>(8-depth-(bit&7)))&max;
 };
 return {width,height,type,palette,alpha,max,sample,rowOf:(y:number)=>rows.subarray(y*stride,(y+1)*stride)};
}
export function indexPng(bytes:Uint8Array):Png {
 const {width,height,type,sample,rowOf}=unpack(bytes),data=new Uint8Array(width*height);
 if(type!==0&&type!==3)throw Error('This PNG has no palette numbers');
 for(let y=0;y<height;y++){const row=rowOf(y);for(let x=0;x<width;x++)data[y*width+x]=sample(row,x);}
 return {width,height,data};
}
/** Decode a PNG (colour types 0, 2, 3, 4 and 6; bit depths 1–16; no interlace) without native dependencies. */
export function decodePng(bytes:Uint8Array):Png {
 const {width,height,type,palette,alpha,max,sample,rowOf}=unpack(bytes),data=new Uint8Array(width*height*4);
 const u8=(row:Buffer,index:number)=>Math.round(sample(row,index)*255/max);
 for(let y=0;y<height;y++){
  const row=rowOf(y);
  for(let x=0;x<width;x++){
   const o=(y*width+x)*4;
   if(type===3){const i=sample(row,x);if(!palette||i*3+2>=palette.length)throw Error('Palette index out of range');data[o]=palette[i*3];data[o+1]=palette[i*3+1];data[o+2]=palette[i*3+2];data[o+3]=alpha&&i<alpha.length?alpha[i]:255;}
   else if(type===0){const g=u8(row,x);data[o]=data[o+1]=data[o+2]=g;data[o+3]=alpha?.length===2&&sample(row,x)===alpha.readUInt16BE(0)?0:255;}
   else if(type===4){data[o]=data[o+1]=data[o+2]=u8(row,x*2);data[o+3]=u8(row,x*2+1);}
   else if(type===2){data[o]=u8(row,x*3);data[o+1]=u8(row,x*3+1);data[o+2]=u8(row,x*3+2);data[o+3]=alpha?.length===6&&[0,1,2].every(i=>sample(row,x*3+i)===alpha!.readUInt16BE(i*2))?0:255;}
   else {data[o]=u8(row,x*4);data[o+1]=u8(row,x*4+1);data[o+2]=u8(row,x*4+2);data[o+3]=u8(row,x*4+3);}
  }
 }
 return {width,height,data};
}
/** Width and height from the header alone, for cheap geometry checks. */
export function pngSize(header:Buffer){
 if(header.length<24||header.toString('hex',0,8)!==SIGNATURE)return undefined;
 return {width:header.readUInt32BE(16),height:header.readUInt32BE(20)};
}
const PALETTE_LIMIT=256;
function chunkOf(name:string,data:Uint8Array){
 const chunk=Buffer.alloc(data.length+12);
 chunk.writeUInt32BE(data.length,0);chunk.write(name,4,'latin1');chunk.set(data,8);chunk.writeUInt32BE(crc32(chunk.subarray(4,data.length+8)),data.length+8);
 return chunk;
}
function paletteIn(pixels:Uint32Array){
 const numbers=new Map<number,number>(),indices=new Uint8Array(pixels.length);
 for(let n=0;n<pixels.length;n++){
  let number=numbers.get(pixels[n]);
  if(number===undefined){if(numbers.size===PALETTE_LIMIT)return;numbers.set(pixels[n],number=numbers.size);}
  indices[n]=number;
 }
 return {indices,colors:Buffer.from(Uint32Array.from(numbers.keys()).buffer)};
}
export async function encodePng({width,height,data}:Png){
 const pixels=new Uint32Array(Uint8Array.from(data).buffer),few=paletteIn(pixels),source=few?.indices??data,stride=width*(few?1:4);
 const header=Buffer.alloc(13);header.writeUInt32BE(width,0);header.writeUInt32BE(height,4);header[8]=8;header[9]=few?3:6;
 const lines=Buffer.alloc((stride+1)*height);
 for(let y=0;y<height;y++)lines.set(source.subarray(y*stride,(y+1)*stride),y*(stride+1)+1);
 const colors=few?[chunkOf('PLTE',few.colors.filter((_,n)=>n%4!==3)),chunkOf('tRNS',few.colors.filter((_,n)=>n%4===3))]:[];
 return Buffer.concat([Buffer.from(SIGNATURE,'hex'),chunkOf('IHDR',header),...colors,chunkOf('IDAT',await compress(lines,{level:9})),chunkOf('IEND',new Uint8Array())]);
}
