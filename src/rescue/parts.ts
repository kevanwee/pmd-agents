import areas from '../../assets/friend-areas.json';
import configured from '../../assets/dungeons.json';
import type {DungeonData} from '../dungeons';
import {DATA_RAW} from '../gamedata';
import {together} from '../importer';
import type {MenuArt} from '../menu';
import type {Effect,MoveData} from '../moves';
import {indexPng} from '../png';
import type {SceneMap} from '../world';
import {Archive,at4p} from './archive';
import {attacksByType,BACKGROUND,Effects,effectTable,learnsetsOf,moveIds,movesFrom,moveTable,PLACES,toppedUp,type Learner} from './effects';
import {pictureOf} from './ground';
import {menuArt} from './menuart';
import {listIn,rowsOf} from './table';
import {atlasOf,CHUNKS,levitating,LIVE_COLORS,movementTypes,residentsOf,trapPicture,type Found,type Monster} from './tiles';
import {GAME,REVISION,type Workshop} from './workshop';
const GAME_NAME='Pokemon Mystery Dungeon: Red Rescue Team; original ';
const PLACES_CREDIT=GAME_NAME+'game artwork, decoded from pinned pret/pmd-red map data. Local reference only.';
const DUNGEONS_CREDIT=GAME_NAME+'dungeon tilesets, stairs, trap, movement types and wild Pokemon lists, decoded from pinned pret/pmd-red. Later species are sorted by type. Local reference only.';
const MOVES_CREDIT=GAME_NAME+'move effects and move data, decoded from pinned pret/pmd-red. Move lists shorter than eight attacks are completed from PokeAPI (BSD-3-Clause). Local reference only.';
const MENU_CREDIT=GAME_NAME+'menu window frames, cursors, icons and font, decoded from pinned pret/pmd-red. Local reference only.';
const TOGETHER=8,STAIRS_DOWN=22,SPIKES=19,MAP_LIST='src/map_files_table.c';
const SAVED_IDS:Record<string,string>={transformforest:'forest',thundermeadow:'meadow'};
interface Place {id:string;area:string;name:string}
export const RESCUE_PLACES:Place[]=[{id:'meadow',area:'thundermeadow',name:'Thunder Meadow'},{id:'forest',area:'transformforest',name:'Transform Forest'},...areas.filter(area=>!('map' in area)).map(({id,name})=>({id:SAVED_IDS[id]??id,area:id,name}))];
export async function addPlaces(shop:Workshop){
 const changes='Unmodified native map data',decoded='Decoded tiles, RGB555 palette cycles, tile animation and native frame durations; source hashes in map receipt';
 shop.expect(RESCUE_PLACES.length);
 const table=await shop.text(GAME+MAP_LIST,'scenery/map_files_table.c',changes),maps=new Map<string,SceneMap>();
 const listed=new Map([...table.matchAll(/\[MAP_FILE_ID_FRIEND_AREA_(\w+)\] = \{\s*\.bplFileName = "(\w+)",\s*\.bpcFileName = "(\w+)",\s*\.bmaFileName = "(\w+)",\s*\.bpaFileNames = \{([^}]*)\}/g)].map(([,key,...files])=>[key.replaceAll('_','').toLowerCase(),files]));
 await together(RESCUE_PLACES,TOGETHER,async({id,area,name})=>{
  const files=listed.get(area);
  if(!files)throw Error('No map files for '+name);
  const [bpl,bpc,bma,loops]=files,urls=[bpl+'.bpl',bpc+'.bpc',bma+'.bma',...[...loops.matchAll(/"(\w+)"/g)].map(([,loop])=>loop+'.bpa')].map(file=>GAME+'data/map_bg/'+file);
  const [colors,chunks,tiles,...moving]=await Promise.all(urls.map(url=>shop.source(url,'scenery/'+url.split('/').at(-1),changes)));
  const {background,layers}=pictureOf(colors,chunks,tiles,moving),credit=PLACES_CREDIT;
  await shop.picture(`maps/${area}.png`,background,urls[0],decoded);
  for(const layer of layers)await shop.picture(`maps/${area}-${layer.name}.png`,layer.picture,urls[0],decoded);
  await shop.json(`maps/${area}-source.json`,{sourceRevision:REVISION,sources:urls.map(url=>({url}))},urls[0],'List of the native files behind this map');
  maps.set(id,{id,name,subtitle:'Original Friend Area',file:`maps/${area}.png`,width:background.width,height:background.height,credit,layers:layers.map(({name:part,picture:_,...layer})=>({file:`maps/${area}-${part}.png`,...layer,credit}))});
  shop.finish();
 });
 return RESCUE_PLACES.map(({id})=>maps.get(id)!);
}
export async function addDungeons(shop:Workshop){
 const text=(base:string,path:string)=>shop.text(base+path,'dungeons/'+path,'Unmodified native dungeon data'),decoded='Decoded tiles, palettes, palette loops and game data',game='data/dungeon_sbin.s';
 shop.expect(configured.length+1);
 const [code,monsters,abilities,pictures,...tables]=await Promise.all([text(GAME,game),text(GAME,'data/monster/monster_data.json'),text(DATA_RAW,'pokemon_abilities.csv'),text(GAME,'data/dungeon/trappat.inc'),...['pokemon_species.csv','pokemon_types.csv','types.csv'].map(name=>text(DATA_RAW,name))]);
 const found:Record<string,Found[]>={};
 await together(configured,TOGETHER,async({id,regions})=>{found[id]=(await Promise.all(regions.map(region=>text(GAME,`data/dungeon/${region}/pokemon_found.json`)))).flatMap(json=>(JSON.parse(json) as {tables:Found[]}).tables);});
 const living=residentsOf(configured,found,tables[0],tables[1],tables[2]),archive=new Archive(code,'StartOfDungeonTable');
 const data:DungeonData={version:1,revision:REVISION,credit:DUNGEONS_CREDIT,dungeons:[],tilesets:{},stairs:'dungeons/stairs.png',trap:'dungeons/trap.png',movement:movementTypes(listIn(JSON.parse(monsters) as Monster[])),levitates:levitating(abilities)};
 await shop.picture(data.stairs,trapPicture(pictures,STAIRS_DOWN),GAME+game,decoded);await shop.picture(data.trap!,trapPicture(pictures,SPIKES),GAME+game,decoded);
 shop.finish();
 for(const {id,name,tileset,pools} of configured){
  shop.signal.throwIfAborted();
  const file=`dungeons/${tileset}.png`,bank='b'+String(tileset).padStart(2,'0'),cel=new Uint16Array(at4p(archive.blob(bank+'cel')).slice(0,CHUNKS*18).buffer);
  const {picture,meta}=atlasOf(at4p(archive.blob(bank+'fon')),cel,at4p(archive.blob(bank+'cex')),archive.blob(bank+'pal'),archive.loops(bank+'canm',LIVE_COLORS));
  await shop.picture(file,picture,GAME+game,decoded);
  data.tilesets[tileset]={file,...meta};data.dungeons.push({id,name,tileset:String(tileset),pools:pools as DungeonData['dungeons'][number]['pools'],wild:living[id]});
  shop.finish();
 }
 await shop.json('dungeons/dungeons.json',data,GAME+game,decoded);
 return 'dungeons/dungeons.json';
}
export async function addMenus(shop:Workshop){
 const url=GAME+'data/system_sbin.s',decoded='Decoded window frames, cursors, icons and font shapes';
 shop.expect(1);
 const {pictures,font}=menuArt(new Archive(await shop.text(url,'ui/data/system_sbin.s','Unmodified native menu data'),'DataRootTable'),REVISION.slice(0,7));
 for(const [name,picture] of pictures)await shop.picture(`ui/${name}.png`,picture,url,decoded);
 await shop.keep('ui/menu.ttf',font,url,decoded);
 const art:MenuArt={version:1,credit:MENU_CREDIT,font:'ui/menu.ttf',pictures:Object.fromEntries([...pictures].map(([name,{width,height}])=>[name,{file:`ui/${name}.png`,width,height}])) as MenuArt['pictures']};
 await shop.json('ui/ui.json',{...art,revision:REVISION},url,decoded);shop.finish();
 return 'ui/ui.json';
}
async function mainGames(read:(url:string)=>Promise<string>){
 const rows=async(name:string)=>rowsOf(await read(DATA_RAW+name+'.csv')),[pokemon,kinds,speciesTypes,learned,names]=await Promise.all(['pokemon','types','pokemon_types','pokemon_moves','moves'].map(rows));
 const species=new Map(pokemon.filter(row=>row.is_default==='1').map(row=>[row.id,Number(row.species_id)])),typeNames=new Map(kinds.map(row=>[row.id,row.identifier])),types=new Map<number,Set<string>>();
 for(const row of speciesTypes){const dex=species.get(row.pokemon_id);if(dex)types.set(dex,(types.get(dex)??new Set()).add(typeNames.get(row.type_id)!));}
 const known=learned.flatMap(row=>{const dex=species.get(row.pokemon_id);return dex?[{species:dex,move:Number(row.move_id),method:Number(row.pokemon_move_method_id)}]:[];});
 return {names:new Map(names.map(row=>[Number(row.id),row.identifier])),known,types};
}
export async function addMoves(shop:Workshop){
 const changes='Unmodified native move data',decoded='Decoded effect frames, palettes and native frame durations',source=GAME+'src/effect_data.c';
 const bytes=(url:string)=>shop.source(url,'moves/'+url.split('/').at(-1),changes),read=async(url:string)=>new TextDecoder().decode(await bytes(url)),game=(path:string)=>read(GAME+path);
 const [tables,learning,monsterList,moveList,idList]=await Promise.all(['src/effect_data.c','data/monster/learnset/learnset_data.json','data/monster/monster_data.json','data/move/move_data.json','include/constants/move_id.h'].map(game));
 const table=effectTable(tables),rows=moveTable(tables),learners=listIn(JSON.parse(learning) as Learner[]);
 const learnable=new Set(learners.flatMap(({levelUpMoves,HMTMMoves})=>[...levelUpMoves.map(({move})=>move),...HMTMMoves]));
 const used=[...new Set([...learnable].flatMap(name=>PLACES.map(place=>rows[name][place])))].filter(Boolean).sort((a,b)=>a-b);
 const paths=(file:number)=>{const name='efob'+String(file).padStart(3,'0');return [`src/data/effects/${name}.c`,`data/effects/${name}.pal`,`data/effects/${name}.png`];};
 const files=[...new Set(used.map(number=>table[number]).filter(({kind})=>kind!==BACKGROUND).map(({file})=>file))].flatMap(paths);
 shop.expect(files.length+used.length);
 await together(files,TOGETHER,async path=>{await bytes(GAME+path);shop.finish();});
 const effects=new Effects(table,async file=>{const [text,palette,image]=paths(file);return {text:await game(text),palette:await game(palette),sheet:indexPng(await bytes(GAME+image))};},number=>game(`graphics/ax/pal/${number}.pal`));
 const drawn:Record<string,Effect>={};
 for(const number of used){
  shop.signal.throwIfAborted();
  const effect=await effects.render(number),file=`moves/${number}.png`;
  if(effect){await shop.picture(file,effect.picture,source,decoded);drawn[number]={file,...effect.meta};}
  shop.finish();
 }
 const moves=await movesFrom(rows,moveIds(idList),JSON.parse(moveList),learnable,effects),{names,known,types}=await mainGames(read);
 const data:MoveData={version:1,revision:REVISION,credit:MOVES_CREDIT,effects:drawn,moves,learnsets:toppedUp(learnsetsOf(JSON.parse(monsterList) as Monster[],learners),moves,names,known,types),byType:attacksByType(moves)};
 await shop.json('moves/moves.json',data,source,decoded);
 return 'moves/moves.json';
}
