import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadPack} from '../src/assets';
import {crosses,crossingOf,parseDungeons,type Crossing,type Pools} from 'dungeon-engine/dungeon';
import {dungeonData,writePack} from './fixtures';
const data=dungeonData();
const species=(dex:number,element='normal')=>({dex,element});
const cases:[string,number,string[],Crossing][]=[
 ['Eevee',133,['normal'],'walk'],['Bulbasaur',1,['grass','poison'],'walk'],['Pidgey',16,['normal','flying'],'walk'],
 ['Squirtle',7,['water'],'swim'],['Totodile',158,['water'],'swim'],['Dratini',147,['dragon'],'swim'],
 ['Charmander',4,['fire'],'lava'],['Charizard',6,['fire','flying'],'lava'],['Torchic',255,['fire'],'lava'],
 ['Butterfree',12,['bug','flying'],'float'],['Zubat',41,['poison','flying'],'float'],['Gyarados',130,['water','flying'],'float'],['Latias',380,['dragon','psychic'],'float'],
 ['Rowlet',722,['grass','flying'],'float'],['Yveltal',717,['dark','flying'],'float'],['Froakie',656,['water'],'swim'],['Ceruledge',937,['fire','ghost'],'lava'],['Appletun',842,['grass','dragon'],'walk'],
 ['Eelektross, which levitates',604,['electric'],'float']
];
for(const [name,dex,types,crossing] of cases)test(name+' has the movement '+crossing,()=>{
 assert.equal(crossingOf(species(dex),data,{[String(dex).padStart(4,'0')]:types}),crossing);
});
test('without type data the species\' own element decides, and a form follows its species',()=>{
 assert.equal(crossingOf(species(656,'water'),data),'swim');
 assert.equal(crossingOf({dex:6,element:'dragon'},data,{'0006':['fire','dragon']}),'lava');
 assert.equal(crossingOf({element:'fire'},data),'lava');
});
test('each movement crosses only its own terrain',()=>{
 const allowed:Record<Crossing,Pools[]>={walk:[],swim:['water'],lava:['lava'],float:['water','lava','sky']};
 for(const crossing of Object.keys(allowed) as Crossing[])for(const pools of ['water','lava','sky'] as Pools[])assert.equal(crosses(crossing,pools),allowed[crossing].includes(pools),crossing+' over '+pools);
});
const broken:[string,(d:any)=>void][]=[
 ['a lookup beyond the sheet',d=>{d.tilesets['14'].lookup[5]=3;}],
 ['a short lookup',d=>{d.tilesets['14'].lookup.pop();}],
 ['a tileset outside its folder',d=>{d.tilesets['14'].file='../14.png';}],
 ['too many frames',d=>{d.tilesets['14'].frames=33;}],
 ['an unknown tileset',d=>{d.dungeons[0].tileset='99';}],
 ['an unknown pool',d=>{d.dungeons[0].pools='acid';}],
 ['a repeated dungeon',d=>{d.dungeons[1].id=d.dungeons[0].id;}],
 ['no dungeons',d=>{d.dungeons=[];}],
 ['an unknown movement',d=>{d.movement['0001']='burrow';}],
 ['stairs outside their folder',d=>{d.stairs='map.png';}],['a trap outside its folder',d=>{d.trap='map.png';}],
 ['another version',d=>{d.version=2;}]
];
for(const [name,damage] of broken)test('dungeon data with '+name+' is rejected',()=>{
 const copy=dungeonData();damage(copy);assert.throws(()=>parseDungeons(copy));
});
test('dungeon data loads with a pack, and damage leaves the rest usable',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-dungeons-'));
 try{
  await writePack(dir);
  const old=await loadPack(dir);assert.deepEqual([old.dungeons,old.dungeonsError,old.wild],[undefined,undefined,undefined]);
  await writePack(dir,undefined,dungeonData());
  const pack=await loadPack(dir);
  assert.equal(pack.dungeonsError,undefined);assert.equal(pack.dungeons!.dungeons[0].name,'Tiny Woods');assert.deepEqual(pack.wild!.map(s=>s.id),['wild-0016','wild-0191']);
  await writePack(dir,undefined,'{broken');
  const damaged=await loadPack(dir);
  assert.equal(damaged.dungeons,undefined);assert.match(damaged.dungeonsError!,/^Dungeons unavailable: /);assert.equal(damaged.sprites.length,1);
  const wrongSize=dungeonData();wrongSize.tilesets['14'].frames=32;
  await writePack(dir,undefined,wrongSize);assert.match((await loadPack(dir)).dungeonsError!,/size/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('one damaged wild Pokémon is dropped on its own and named',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-dungeons-'));
 try{
  await writePack(dir,undefined,dungeonData(),wild=>{wild[0].animations.Idle.w=99;});
  const pack=await loadPack(dir);assert.deepEqual(pack.wild!.map(s=>s.id),['wild-0191']);assert.equal(pack.dungeons!.dungeons.length,2);assert.equal(pack.dungeonsError,'Some wild Pokémon are unavailable: wild-0016');
 }finally{await rm(dir,{recursive:true,force:true});}
});
