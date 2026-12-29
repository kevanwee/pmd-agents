import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadPack} from '../src/assets';
import {DATA_REV} from '../src/gamedata';
import {movesFor,parseMoves} from 'dungeon-engine/dungeon';
import {moveData,writePack} from './fixtures';
async function withPack(moves:unknown,check:(root:string)=>Promise<void>){
 const root=await mkdtemp(join(tmpdir(),'pmd-moves-'));
 try{await writePack(root,moves);await check(root);}finally{await rm(root,{recursive:true,force:true});}
}
test('move data with an unknown effect, bad geometry or unsafe path is rejected',()=>{
 assert.equal(parseMoves(moveData()).moves.EMBER.hit,'317');
 const spoils:Record<string,(data:any)=>void>={
  'unknown effect':d=>{d.moves.EMBER.hit='999';},'empty cell':d=>{d.effects['317'].w=0;},'path outside the pack':d=>{d.effects['317'].file='../x.png';},
  'unknown move in a learnset':d=>{d.learnsets['0004']=['NOPE'];},'unknown move in a type list':d=>{d.byType.fire=['NOPE'];},'zero duration':d=>{d.effects['317'].durations=[[0]];},
  'missing direction':d=>{d.effects['317'].rows=8;},'other version':d=>{d.version=2;},'unknown attachment':d=>{d.effects['317'].attach='tail';}
 };
 for(const [damage,spoil] of Object.entries(spoils)){const data=moveData();spoil(data);assert.throws(()=>parseMoves(data),damage);}
 assert.throws(()=>parseMoves(null));
});
test('move data and cached types load with the pack',()=>withPack(moveData(),async root=>{
 const plain=await loadPack(root);
 assert.equal(plain.moves?.moves.EMBER.name,'Ember');assert.equal(plain.movesError,undefined);assert.equal(plain.types,undefined);
 const types=Object.fromEntries(Array.from({length:1000},(_,n)=>[String(n+1).padStart(4,'0'),['fire']]));
 await mkdir(join(root,'game'));await writeFile(join(root,'game/types.json'),JSON.stringify({revision:DATA_REV,types}));
 assert.deepEqual((await loadPack(root)).types?.['0004'],['fire']);
}));
test('a damaged move file or missing strip leaves the pack usable and says why',async()=>{
 const expectPlain=async(root:string)=>{
  const pack=await loadPack(root);
  assert.equal(pack.sprites.length,1);assert.equal(pack.moves,undefined);assert.match(pack.movesError!,/Move effects unavailable/);
 };
 await withPack('{"version":1',expectPlain);
 await withPack(moveData(),async root=>{await rm(join(root,'moves/317.png'));await expectPlain(root);});
 const wrongSize=moveData();wrongSize.effects['317'].w=11;await withPack(wrongSize,expectPlain);
});
test('a pack without move data loads as before',()=>withPack(undefined,async root=>{
 const pack=await loadPack(root);
 assert.equal(pack.sprites.length,1);assert.equal(pack.moves,undefined);assert.equal(pack.movesError,undefined);
}));
const spread=(type:string,count:number,effect=true)=>Object.fromEntries(Array.from({length:count},(_,n)=>[type.toUpperCase()+n,{name:type+' '+n,type,power:4+n,body:'Shoot',arc:false,...(effect?{hit:'317'}:{})}]));
function library(){
 const data=moveData();
 Object.assign(data.moves,spread('water',8),spread('psychic',4),spread('rock',3),spread('normal',3),{
  BITE:{name:'Bite',type:'dark',power:7,body:'Strike',attack:'21',arc:false},TACKLE:{name:'Tackle',type:'normal',power:7,body:'Attack',arc:false},
  TAKE_DOWN:{name:'Take Down',type:'normal',power:8,body:'Attack',arc:false},TELEPORT:{name:'Teleport',type:'psychic',power:2,body:'Attack',cast:'21',arc:false}});
 Object.assign(data.learnsets,{'0133':['TACKLE','BITE','TAKE_DOWN'],'0063':['TELEPORT']});
 for(const type of ['water','psychic','rock','normal'])data.byType[type]=Object.keys(data.moves).filter(id=>new RegExp('^'+type+'\\d','i').test(id));
 return data;
}
const all=(set:ReturnType<typeof movesFor>)=>[...set!.ordinary,...set!.strong];
test('Charmander uses its own attacking moves, strongest for commands',()=>{
 const set=movesFor({dex:4,element:'fire'},library())!;
 assert.deepEqual(set.strong.map(m=>m.name),['Flamethrower']);assert.deepEqual(set.ordinary.map(m=>m.name),['Ember','Scratch']);
 assert.deepEqual(movesFor({dex:4,element:'dragon'},library()),set,'a mega form uses its species\' learnset');
});
test('long-range moves are the strongest ones that fly',()=>{
 const data=library();assert.deepEqual(movesFor({dex:4,element:'fire'},data)!.ranged.map(m=>m.name),['Ember']);assert.deepEqual(movesFor({dex:133,element:'normal'},data)!.ranged,[]);
 data.moves.FLAMETHROWER.projectile='137';assert.deepEqual(movesFor({dex:4,element:'fire'},data)!.ranged.map(m=>m.name),['Ember','Flamethrower']);
});
test('Eevee mixes Bite with moves that have no effect',()=>{
 const set=movesFor({dex:133,element:'normal'},library())!;
 assert.deepEqual(set.strong.map(m=>m.name),['Bite']);assert.deepEqual(set.ordinary.map(m=>m.name),['Tackle','Take Down']);
});
test('a Pokémon without attacks of its own uses its types',()=>{
 assert.ok(all(movesFor({dex:63,element:'psychic'},library())).every(m=>m.type==='psychic'&&m.power>=3),'Abra');
 const types={'0719':['rock','fairy']};
 assert.deepEqual(new Set(all(movesFor({dex:719,element:'normal'},library(),types)).map(m=>m.type)),new Set(['rock','normal']),'Diancie');
});
test('Pokémon without a move list start their type\'s moves at different places',()=>{
 const [froakie,drizzile]=[656,817].map(dex=>movesFor({dex,element:'water'},library())!);
 assert.ok([...all(froakie),...all(drizzile)].every(m=>m.type==='water'));assert.notDeepEqual(froakie.ordinary,drizzile.ordinary);
 for(const set of [froakie,drizzile]){assert.equal(new Set(all(set)).size,8);assert.deepEqual(set.strong.map(m=>m.name),['water 5','water 6','water 7']);}
});
test('a Pokémon with many attacks varies both its ordinary and its strong moves',()=>{
 const data=library();data.learnsets['0842']=[...data.byType.water,...data.byType.normal,'SCRATCH'];const set=movesFor({dex:842,element:'grass'},data)!;
 assert.equal(set.strong.length,3);assert.equal(set.ordinary.length,5);assert.equal(new Set(all(set)).size,8);
 assert.ok(Math.min(...set.strong.map(m=>m.power))>=Math.max(...set.ordinary.map(m=>m.power)));
});
test('move lists for every species fit',()=>{
 const data=library();for(let dex=1;dex<=1025;dex++)data.learnsets[String(dex).padStart(4,'0')]=['SCRATCH'];assert.equal(parseMoves(data),data);
});
test('a single attack serves both stances and none at all gives nothing',()=>{
 const data=library();data.byType.ghost=['BITE'];
 const single=movesFor({dex:900,element:'ghost'},data)!;assert.deepEqual(single.ordinary,single.strong);
 assert.equal(movesFor({dex:900,element:'bug'},data),undefined);assert.equal(movesFor({},data),undefined);
});
