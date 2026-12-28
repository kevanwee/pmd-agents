import test from 'node:test';
import assert from 'node:assert/strict';
import {nextMove,playMove} from '../src/battle';
import type {Move,MoveSet} from '../src/moves';
import {moveData} from './fixtures';
const animation={file:'a.png',w:16,h:16,rows:1,durations:[6,6,6],anchors:[[[8,8],[8,8],[8,8]]],hit:1};
const species={animations:{Attack:animation,Charge:animation}},data=moveData();
const waterGun:Move={name:'Water Gun',type:'water',power:7,body:'Attack',attack:'21',projectile:'317',hit:'317',arc:false};
const withCast:Move={...waterGun,cast:'21'};
const set:MoveSet={ordinary:[data.moves.EMBER,data.moves.SCRATCH,data.moves.GROWL],strong:[data.moves.FLAMETHROWER,data.moves.EMBER],ranged:[data.moves.EMBER]};
test('a projectile leaves at the native hit frame and lands before the target reacts',()=>{
 const at=(ms:number)=>playMove(species,waterGun,data,'ordinary',ms);
 assert.deepEqual(at(99).effects,[]);
 assert.deepEqual(at(100).effects.map(e=>[e.at,e.elapsed]),[['user',0],['flight',0]]);
 assert.equal(at(210).effects.find(e=>e.at==='flight')!.progress,.5);
 assert.equal(at(319).hurt,false);assert.equal(at(320).hurt,true);
 assert.deepEqual(at(320).effects.map(e=>e.at),['target']);
 assert.equal(at(550).hurt,false);assert.equal(at(0).length,1600);
});
test('a move without a projectile lands at the hit frame',()=>{
 const contact=playMove(species,data.moves.SCRATCH,data,'ordinary',100);
 assert.equal(contact.hurt,true);assert.equal(contact.hurtTime,0);assert.deepEqual(contact.effects.map(e=>[e.at,e.id]),[['target','317']]);
});
test('a strong move charges first',()=>{
 assert.equal(playMove(species,waterGun,data,'strong',299).body,'Charge');
 assert.equal(playMove(species,waterGun,data,'strong',300).body,'Attack');
 assert.equal(playMove(species,waterGun,data,'strong',620).hurt,true);
});
test('a cast effect delays the body',()=>{
 assert.equal(playMove(species,withCast,data,'ordinary',199).acting,false);
 assert.equal(playMove(species,withCast,data,'ordinary',200).acting,true);
});
test('the body rests once its animation ends',()=>{
 assert.equal(playMove(species,waterGun,data,'ordinary',299).acting,true);
 assert.equal(playMove(species,waterGun,data,'ordinary',300).acting,false);
});
test('missing animations fall back to Attack',()=>{
 const plain={animations:{Attack:animation}};
 assert.equal(playMove(plain,{...waterGun,body:'Swing'},data,'strong',0).body,'Attack');
});
test('a looping effect repeats in flight, and no effect outlasts two seconds',()=>{
 const looping={...data,effects:{...data.effects,'137':{...data.effects['137'],durations:[[3,3]]},'900':{...data.effects['317'],durations:[[600]]}}};
 const flight=playMove(species,{...waterGun,projectile:'137'},looping,'ordinary',250).effects.find(e=>e.at==='flight')!;
 assert.equal(flight.elapsed,150,'elapsed keeps running past one pass');
 assert.deepEqual(playMove(species,{...waterGun,attack:'137',projectile:undefined,hit:undefined},looping,'ordinary',200).effects,[],'one pass on the user');
 const long={...waterGun,projectile:undefined,attack:undefined,hit:'900'};
 assert.equal(playMove(species,long,looping,'ordinary',2099).effects.length,1);assert.equal(playMove(species,long,looping,'ordinary',2100).effects.length,0);
 assert.equal(playMove(species,long,looping,'ordinary',0).length,2600);
});
test('stances pick from the set in turn',()=>{
 assert.deepEqual([0,1,2].map(n=>nextMove(set,'strong',n)),[...set.strong,set.strong[0]]);
 assert.deepEqual([0,1,2,3].map(n=>nextMove(set,'ordinary',n)),[...set.ordinary,set.ordinary[0]]);
});
