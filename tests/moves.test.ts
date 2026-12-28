import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadPack} from '../src/assets';
import {DATA_REV} from '../src/gamedata';
import {parseMoves} from '../src/moves';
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
