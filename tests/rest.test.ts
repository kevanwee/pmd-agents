import test from 'node:test';
import assert from 'node:assert/strict';
import {restAction} from '../src/rest';
const animation={file:'a.png',w:16,h:16,rows:1,durations:[6],anchors:[[[8,8]]],hit:0};
const withAnimations=(...names:string[])=>({animations:Object.fromEntries(['Idle','Walk','Attack','Sleep',...names].map(name=>[name,animation]))});
test('a resting Pokémon idles for eight seconds, then holds a pose for four',()=>{
 const species=withAnimations('Sit','Eat');
 assert.deepEqual(restAction(species,7999,0),{action:'Idle',elapsed:7999});
 assert.deepEqual(restAction(species,8000,0),{action:'Sit',elapsed:0});
 assert.deepEqual(restAction(species,11999,0),{action:'Sit',elapsed:3999});
 assert.deepEqual(restAction(species,12000,0),{action:'Idle',elapsed:0});
 assert.equal(restAction(species,20000,0).action,'Eat');
});
test('neighbours do not hold the same pose together',()=>{
 const species=withAnimations('Sit','Eat','LookUp','DeepBreath','Pose');
 assert.equal(new Set([0,1,2,3,4].map(seed=>restAction(species,8000,seed).action)).size,5);
});
test('a sprite with only the required animations idles, then sleeps',()=>{
 const species=withAnimations();
 assert.equal(restAction(species,8000,3).action,'Idle');assert.equal(restAction(species,59999,3).action,'Idle');
 assert.deepEqual(restAction(species,60000,3),{action:'Sleep',elapsed:0});
});
test('the curled-up sleep is preferred when the sprite has it',()=>{
 assert.deepEqual(restAction(withAnimations('EventSleep'),61500,0),{action:'EventSleep',elapsed:1500});
});
