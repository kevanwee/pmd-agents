import test from 'node:test';
import assert from 'node:assert/strict';
import {Canvas} from '../src/rescue/canvas';
import {decodePng,encodePng,indexPng} from '../src/png';
import {GroundMap,palettesOf,pictureOf} from '../src/rescue/ground';
import {Archive,at4p} from '../src/rescue/archive';
import {atlasOf,colorLoops,levitating,movementTypes,residentsOf,trapPicture,type Loop} from '../src/rescue/tiles';
import {Effects,effectTable,learnsetsOf,moveIds,movesFrom,toppedUp,type EffectRow} from '../src/rescue/effects';
import {characterOf,frameOf,glyphsOf,repeated,tileOf} from '../src/rescue/menuart';
import {outline,trueType} from '../src/rescue/font';
import configured from '../assets/dungeons.json';
const le=(kind:'u16'|'u32',...values:number[])=>{const size=kind==='u16'?2:4,bytes=Buffer.alloc(size*values.length);values.forEach((value,n)=>size===2?bytes.writeUInt16LE(value,n*2):bytes.writeUInt32LE(value,n*4));return bytes;};
const pixel=(picture:{width:number;data:Uint8Array},x:number,y:number)=>[...picture.data.subarray((y*picture.width+x)*4,(y*picture.width+x)*4+4)];

test('a picture survives being written as a PNG, with few colours or with many',async()=>{
 const few=new Canvas(3,2);few.set(0,0,[255,0,0]);few.set(2,1,[0,0,255]);
 const many=new Canvas(20,20);for(let n=0;n<400;n++)many.set(n%20,Math.floor(n/20),[n%256,n>>8,7]);
 for(const picture of [few,many]){const back=decodePng(await encodePng(picture));assert.deepEqual([back.width,back.height],[picture.width,picture.height]);assert.deepEqual(back.data,picture.data);}
 assert.equal((await encodePng(few))[25],3,'few colours are stored as a palette');assert.equal((await encodePng(many))[25],6);
});
test('palette numbers can be read back without their colours',async()=>{
 const picture=new Canvas(2,1);picture.set(0,0,[9,9,9]);picture.set(1,0,[1,2,3]);
 assert.deepEqual([...indexPng(await encodePng(picture)).data],[0,1]);
});

const ground=()=>({
 bpc:Buffer.concat([le('u16',2,2,2,0,0,0,0,2),Buffer.from(Array(8).fill([0x21,0x43,0x65,0x87]).flat()),le('u16',1,1|1024|4096,1|2048,1|4096)]),
 bma:Buffer.concat([Buffer.from([4,4,2,2,2,2]),le('u16',1,0,0),Buffer.from([192,1,16,0,0])]),
});
test('map tiles follow the chunk rows, flips and palettes of the game',()=>{
 const {bpc,bma}=ground(),map=new GroundMap(bpc,bma,[]),{indices}=map.render();
 assert.deepEqual([map.width,map.height],[32,32]);
 assert.deepEqual([...indices.subarray(0,8)],[1,2,3,4,5,6,7,8]);
 assert.deepEqual([...indices.subarray(8,16)],[24,23,22,21,20,19,18,17]);
 assert.deepEqual(indices.subarray(0,512),indices.subarray(512),'a row of zero steps repeats the row above');
});
test('a palette cycle becomes a layer of only the pixels that change',()=>{
 const color=(...rgb:number[])=>Buffer.from(Array(15).fill([...rgb,0]).flat());
 const bpl=Buffer.concat([le('u16',2,1),color(255,0,0),color(0,255,0),le('u16',0,0,3,2),color(0,255,0),color(0,0,255)]);
 assert.deepEqual(palettesOf(bpl).cycles.map(({bank,ticks,frames})=>[bank,ticks,frames.length]),[[1,3,2]]);
 const {bpc,bma}=ground(),{background,layers}=pictureOf(bpl,bpc,bma,[]),[{picture,x,y,w,durations}]=layers;
 assert.deepEqual(durations,[3,3]);
 const shown=(frame:number,px:number,py:number)=>{const over=px>=x&&py>=y&&px<x+w?pixel(picture,frame*w+px-x,py-y):[0,0,0,0];return over[3]?over:pixel(background,px,py);};
 for(let n=0;n<32;n++)assert.deepEqual(shown(0,n,0),pixel(background,n,0),'frame zero must not introduce seams');
 assert.deepEqual(shown(1,0,0),[255,0,0,255],'a bank that is not animated stays');assert.deepEqual(shown(1,8,0),[0,0,255,255]);
});

const stream=(control:number,body:number[])=>Uint8Array.from([...Buffer.from('AT4P'),0,...le('u16',18+1+body.length),0,1,2,3,4,5,6,7,8,0,0,control,...body]);
test('packed game data expands literals, copies and repeated nibbles',()=>{
 assert.deepEqual([...at4p(stream(0b10000000,[0x41,0x9f,0xff,0x05]))],[...Array(13).fill(0x41),0x55,0x55]);
});
test('the archive follows wrappers and joins split labels',()=>{
 const text=['StartOfDungeonTable:','.4byte name','.4byte wrapped','name:','.string "b14pal\\0"','wrapped:','.string "SIRO"','.4byte real','real:','.byte 1, 0x02','.byte 3 @ note'].join('\n');
 assert.deepEqual([...new Archive(text,'StartOfDungeonTable').blob('b14pal').slice(0,3)],[1,2,3]);
});
const tiles=(...values:number[])=>Uint8Array.from(values.flatMap(value=>Array(32).fill(value*17)));
const chunks=(...entries:number[])=>[...entries.flatMap(entry=>Array(9).fill(entry)),...Array(9*(250-entries.length)).fill(0)];
const still=():Loop[]=>Array.from({length:32},()=>({count:0,ticks:0,colors:[]}));
const loopOf=(ticks:number,colors:number[][]):Loop=>({count:colors.length,ticks,colors});
test('the dungeon lookup keeps its order and numbers live chunks last',()=>{
 const loops=still();loops[1]=loopOf(6,[[9,9,9],[200,0,0]]);
 const lookup=new Uint8Array(784*3);lookup[0]=2;lookup[1]=1;lookup[2]=0;
 const palette=Uint8Array.from(Array.from({length:192},(_,n)=>[n,n,n,0]).flat());
 const {picture,meta}=atlasOf(tiles(1,1),chunks(0|3<<12,1|10<<12,1|3<<12),lookup,palette,loops);
 assert.deepEqual([meta.still,meta.live,meta.frames,meta.frameMs],[2,1,2,100]);assert.deepEqual(meta.lookup.slice(0,4),[1,2,0,0]);assert.equal(meta.lookup.length,2304);
 assert.deepEqual([0,1,2,3].map(cell=>pixel(picture,cell*24,0).slice(0,3)),[[49,49,49],[49,49,49],[9,9,9],[200,0,0]]);
});
test('a trap picture reads the nine tiles of its number',()=>{
 const blank=Array(32*9*19+4+64).fill('0'),third=Array(32).fill('0x21');
 const picture=trapPicture(['trappat:','.byte '+[...blank,...third,...Array(32*6).fill('0')].join(','),'gUnknown_84F4520:','.byte 0,0,0,0,10,11,12,0,20,21,22,0'].join('\n'),19);
 assert.deepEqual([pixel(picture,16,0),pixel(picture,17,7),pixel(picture,0,0)],[[10,11,12,255],[20,21,22,255],[0,0,0,0]]);
});
test('colour loops of different speeds share the shortest step, up to a limit',()=>{
 const count=(n:number)=>Array.from({length:n},(_,at)=>[at,0,0]);
 assert.deepEqual(colorLoops([loopOf(6,count(4)),loopOf(12,count(2))]),{step:6,frames:4});
 assert.deepEqual(colorLoops([loopOf(3,count(16)),loopOf(60,count(16))]),{step:3,frames:32});
});
test('movement uses the National Dex and the first record of a species',()=>{
 const monster=(dex:number,movementType?:string)=>({name:'',dexInternal:[dex,dex],movementType});
 assert.deepEqual(movementTypes([monster(16),monster(7,'MOVEMENT_TYPE_WATER'),monster(6,'MOVEMENT_TYPE_LAVA'),monster(12,'MOVEMENT_TYPE_CHASM'),monster(94,'MOVEMENT_TYPE_WALL'),monster(94),monster(0)]),{'0016':'walk','0007':'swim','0006':'lava','0012':'float','0094':'float'});
});
test('residents come from the lists of the game, then by type',()=>{
 const table=(chances:Record<string,number>)=>({pokemon:Object.entries(chances).map(([name,probability])=>({species:'MONSTER_'+name,probability}))});
 const species='id,identifier,is_legendary,is_mythical\n1,nidoran-f,0,0\n2,zubat,0,0\n3,zapdos,1,0\n4,shinx,0,0\n5,gible,0,0\n6,manaphy,0,1\n7,rotom,0,0\n10001,rotom-heat,0,0\n';
 const types='pokemon_id,type_id,slot\n1,4,1\n2,4,1\n3,13,1\n4,13,1\n5,16,1\n5,5,2\n6,11,1\n7,13,1\n7,8,2\n10001,13,1\n',names='id,identifier\n4,poison\n5,ground\n8,ghost\n11,water\n13,electric\n16,dragon\n';
 const config=[{id:'cave',types:{electric:4,ghost:4}},{id:'canyon',types:{ground:5,dragon:1}},{id:'woods',types:{ghost:4,electric:4}}];
 const found={cave:[table({NIDORAN_F:5,ZAPDOS:5,ZUBAT:0})],canyon:[table({ZUBAT:5}),table({NIDORAN_F:1})],woods:[]};
 assert.deepEqual(residentsOf(config,found,species,types,names),{cave:[1,4,7],canyon:[1,2,5],woods:[4,7]});
});
test('every configured dungeon names regions and types',()=>{for(const {id,regions,types} of configured)assert.ok(regions.length&&Object.keys(types).length,id);});
test('levitating species leave out forms',()=>{assert.deepEqual(levitating('pokemon_id,ability_id,is_hidden,slot\n92,26,0,1\n93,27,0,1\n487,26,0,1\n10007,26,0,1\n'),[92,487]);});

const effectSource=(sequences=1,[y,x,tile]=[512,256,0])=>{
 let text=`const ax_pose gPose[] = {\n    { -1, { 0, 0 }, ${y}, ${x}, ${tile} },\n    { -1, { 255, -1 }, 65535, 65535, 65535 },\n};\nconst ax_pose *const gPoses[] = {\n    gPose,\n};\n`;
 for(let n=0;n<sequences;n++)text+=`const ax_anim gAnim${n}[] = {\n    { ${3+n},   0,   0, { 0, 0 }, { 0, 0 } },\n    { 0,   0,   0, { 0, 0 }, { 0, 0 } },\n};\nconst ax_anim *const gList${n}[] = {\n    gAnim${n},\n};\n`;
 return text+'const ax_anim *const *const gTable[] = {\n'+Array.from({length:sequences},(_,n)=>`    gList${n},\n`).join('')+'};\n';
};
const jasc=(color:number[])=>'JASC-PAL\n0100\n16\n0 0 0\n'+(color.join(' ')+'\n').repeat(15);
const sheet=(...cells:[number,number][][])=>{const data=new Uint8Array(64*cells.length);cells.forEach((cell,n)=>cell.forEach(([x,y])=>{data[n*64+y*8+x]=1;}));return {width:8,height:8*cells.length,data};};
const RED=[255,0,0],GREEN=[0,255,0],row=(changes:Partial<EffectRow>={}):EffectRow=>({kind:3,file:5,palette:14,sequence:0,attach:0,loop:0,...changes});
const effects=(text:string,cells:[number,number][][],table:Record<number,EffectRow>,asked:number[]=[])=>new Effects(table,async()=>({text,palette:jasc(GREEN),sheet:sheet(...cells)}),async number=>{asked.push(number);return jasc(RED);});
test('an effect pose follows the tile order and flips',async()=>{
 const {picture,meta}=(await effects(effectSource(1,[512|2<<14,256|0x1000,0]),[[[0,0]],[[1,2]]],{1:row()}).render(1))!;
 assert.deepEqual([meta.w,meta.h,meta.origin],[2,11,[-6,0]]);
 const lit=[];for(let y=0;y<picture.height;y++)for(let x=0;x<picture.width;x++)if(pixel(picture,x,y)[3])lit.push([x,y]);
 assert.deepEqual(lit,[[1,0],[0,10]]);
});
test('effects use their own palette, a shared one, or the one a piece asks for',async()=>{
 const both=effects(effectSource(),[[[0,0]]],{1:row(),2:row({palette:3})});
 assert.deepEqual(pixel((await both.render(1))!.picture,0,0),[...GREEN,255]);assert.deepEqual(pixel((await both.render(2))!.picture,0,0),[...RED,255]);
 const asked:number[]=[],flagged=effects(effectSource(1,[512,256|0x400,3<<12]),[[[0,0]]],{1:row()},asked);
 assert.deepEqual(pixel((await flagged.render(1))!.picture,0,0),[...RED,255]);assert.deepEqual(asked,[3]);
});
test('effects far from their attachment, backgrounds and blanks are left out',async()=>{
 assert.equal(await effects(effectSource(1,[512-200,256,0]),[[[0,0]]],{1:row()}).render(1),undefined);
 const blank=effects(effectSource(),[[]],{0:row(),1:row({kind:4}),2:row()});
 for(const number of [0,1,2])assert.equal(await blank.render(number),undefined);
 const ember={cast:0,attack:0,hit:1,projectile:2,arc:false,body:3};
 assert.deepEqual(await movesFrom({MOVE_EMBER:ember},{MOVE_EMBER:0},[{basePower:7,type:'TYPE_FIRE'}],new Set(['MOVE_EMBER']),blank),{EMBER:{name:'Ember',type:'fire',power:7,body:'Shoot',arc:false}});
});
test('an effect with a direction has eight rows',async()=>{
 const eight=(await effects(effectSource(8),[[[0,0]]],{1:row()}).render(1))!.meta;assert.deepEqual([eight.rows,eight.durations],[8,Array.from({length:8},(_,n)=>[3+n])]);
 const three=(await effects(effectSource(3),[[[0,0]]],{1:row({sequence:2})}).render(1))!.meta;assert.deepEqual([three.rows,three.durations],[1,[[5]]]);
});
test('moves match by number, not by name',async()=>{
 const bite={cast:0,attack:0,hit:0,projectile:0,arc:true,body:2};
 assert.deepEqual((await movesFrom({MOVE_BITE:bite},moveIds('#define MOVE_NOTHING 0x0\n#define MOVE_BITE 0x1\n'),[{basePower:0,type:'TYPE_NORMAL'},{basePower:7,type:'TYPE_DARK'}],new Set(['MOVE_BITE']),effects('',[],{}))).BITE,{name:'Bite',type:'dark',power:7,body:'Strike',arc:true});
});
test('move lists use the National Dex and drop repeats',()=>{
 assert.deepEqual(learnsetsOf([{name:'MonsterNameHoOh',dexInternal:[250,277]}],[{pokemon:'HoOh',levelUpMoves:[{move:'MOVE_GUST'},{move:'MOVE_GUST'},{move:'MOVE_WISH'}],HMTMMoves:['MOVE_CUT']}]),{'0250':['GUST','WISH']});
});
test('a short move list is topped up from the main games, a full one takes no machines',()=>{
 const attack=(type:string,power=7)=>({name:'',type,power,body:'Attack',arc:false}),hits=(count:number)=>Object.fromEntries(Array.from({length:count},(_,n)=>['HIT_'+n,attack('normal')]));
 const moves={...hits(8),GROWL:attack('normal',2),SOLARBEAM:attack('grass'),SURF:attack('water'),FAINT_ATTACK:attack('dark')};
 const names=new Map<number,string>([...Array.from({length:8},(_,n)=>[n+1,'hit-'+n] as [number,string]),[20,'growl'],[21,'solar-beam'],[22,'surf'],[23,'feint-attack'],[24,'apple-acid']]);
 const known=[[842,1,1],[842,20,1],[842,23,1],[842,24,1],[842,22,4],[842,21,4],[25,1,1],[25,2,1],...Array.from({length:8},(_,n)=>[9,n+1,1])].map(([species,move,method])=>({species,move,method}));
 const full=Array.from({length:8},(_,n)=>'HIT_'+n);
 assert.deepEqual(toppedUp({'0025':['HIT_5'],'0009':full},moves,names,known,new Map([[842,new Set(['grass','dragon'])]])),{'0009':full,'0025':['HIT_5','HIT_0','HIT_1'],'0842':['HIT_0','FAINT_ATTACK','SOLARBEAM','SURF']});
 const learned=Array.from({length:9},(_,n)=>({species:900,move:n,method:n<8?1:4}));
 assert.equal(toppedUp({},hits(9),new Map(Array.from({length:9},(_,n)=>[n,'hit-'+n])),learned,new Map())['0900'].length,8);
});
test('an effect table that cannot be read is an error',()=>{assert.throws(()=>effectTable('static const x y[448] = {\n};'),/Expected 448 effects/);});

const packed=(rows:number[][])=>Uint8Array.from(rows.flatMap(cells=>Array.from({length:cells.length/2},(_,n)=>cells[n*2]|cells[n*2+1]<<4)));
const drawn=(cells:number[][])=>Array.from({length:12},(_,y)=>Array.from({length:12},(_,x)=>cells.some(([cx,cy])=>cx===x&&cy===y)?1:0));
const GREYS=Array.from({length:16},(_,n)=>[n,n,n]),zeros=(count:number)=>Array<number>(count).fill(0);
test('menu tiles read the low nibble first and keep colour zero clear',()=>{
 const picture=tileOf(Uint8Array.from([0x21,...zeros(31)]),0,GREYS);
 assert.deepEqual([0,1,2].map(x=>pixel(picture,x,0)),[[1,1,1,255],[2,2,2,255],[0,0,0,0]]);
});
test('a window frame mirrors its corner, fills the inside and leaves the outside clear',()=>{
 const corner=packed([zeros(8),[0,...Array(7).fill(13)],...Array(6).fill([0,13,...zeros(6)])]),edge=packed([zeros(8),Array(8).fill(13),...Array(6).fill(zeros(8))]),side=packed(Array(8).fill([0,13,...zeros(6)]));
 const picture=frameOf(corner,edge,side,GREYS);assert.deepEqual([picture.width,picture.height],[24,24]);
 for(const [x,y] of [[0,0],[23,0],[0,23],[23,23],[12,0],[0,12]])assert.equal(pixel(picture,x,y)[3],0,[x,y].join());
 for(const [x,y] of [[1,1],[22,1],[1,22],[22,22],[12,1],[1,12],[22,12],[12,22]])assert.deepEqual(pixel(picture,x,y),[13,13,13,255],[x,y].join());
 for(const [x,y] of [[2,2],[12,12],[21,21]])assert.deepEqual(pixel(picture,x,y),[1,1,1,255],[x,y].join());
});
test('letters follow the character map of the game',()=>{
 assert.deepEqual([0x41,0xE9,0x92,0x85,0xBD,0xBE,0x81A9,0x81A8].map(characterOf),['A','é','’','…','♂','♀','←','→']);
 assert.deepEqual([0x96,0x97,0x9D,0xB7,0xBC,0x82A0,0x8740].map(characterOf),Array(7).fill(undefined),'superscripts, blanks, duplicates, inverted kana and coloured icons are left out');
});
test('letter outlines are closed loops and holes run the other way',()=>{
 const area=(loop:number[][])=>loop.reduce((sum,[x,y],n)=>{const [nx,ny]=loop[(n+1)%loop.length];return sum+x*ny-nx*y;},0)/2;
 assert.deepEqual(outline(drawn([[0,0],[1,0],[0,1],[1,1]])).map(loop=>loop.length),[4]);
 assert.deepEqual(outline(drawn([0,1,2].flatMap(x=>[0,1,2].map(y=>[x,y])).filter(([x,y])=>x!==1||y!==1))).map(area).sort((a,b)=>a-b),[-1,9]);
 assert.equal(outline(drawn([[0,0],[1,1]])).length,2,'pixels that touch at a corner stay apart');
});
test('an ellipsis is the full stop three times',()=>{assert.deepEqual(repeated({rows:drawn([[1,8]]),width:3},3),{rows:drawn([[1,8],[4,8],[7,8]]),width:9});});
test('letters come from the named font file, and the font holds one glyph for each',()=>{
 const raw=[...packed(drawn([[0,0],[11,11]]))];
 const text='DataRootTable:\n.4byte nameA\n.4byte wrap\nnameA:\n.string "kanji_a\\0"\nwrap:\n.string "SIRO"\n.4byte head\nhead:\n.4byte 1\n.4byte list\nlist:\n.4byte shape\n.byte 0x41, 0, 6, 0, 0, 0, 2, 0\nshape:\n.byte '+raw.join(', ')+'\n';
 const found=glyphsOf(new Archive(text,'DataRootTable'));assert.deepEqual([...found],[[0x41,{rows:drawn([[0,0],[11,11]]),width:6}]]);
 const font=trueType(new Map([['A',found.get(0x41)!]]),9),tables=font.readUInt16BE(4),entry=Array.from({length:tables},(_,n)=>12+n*16).find(at=>font.toString('latin1',at,at+4)==='maxp')!;
 assert.equal(font.readUInt32BE(0),0x10000);assert.equal(font.readUInt16BE(font.readUInt32BE(entry+8)+4),2,'the letter and the glyph for a missing one');
});
