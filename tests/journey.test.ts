import test from 'node:test';
import assert from 'node:assert/strict';
import {apart,between,passage} from '../src/site/journey';
const SCREEN=900,ENDS=[900,2520,4140];
test('the camera stays with a section until the next one has come into view',()=>{
 assert.deepEqual(passage(900,ENDS,SCREEN),{from:0,to:1,share:0});
 assert.deepEqual(passage(1000,ENDS,SCREEN),{from:0,to:1,share:0});
 const half=passage(1462.5,ENDS,SCREEN);assert.ok(Math.abs(half.share-.5)<.001,'and is half way when the next one is');
 assert.deepEqual(passage(2000,ENDS,SCREEN),{from:0,to:1,share:1});
});
test('the camera starts on the first section and ends on the last',()=>{
 assert.deepEqual(passage(700,ENDS,SCREEN),{from:0,to:0,share:1});
 assert.deepEqual(passage(9000,ENDS,SCREEN),{from:1,to:2,share:1});
});
test('a journey begins and ends exactly at its two views',()=>{
 const one={center:{x:100,y:100},scale:3},other={center:{x:1200,y:600},scale:1};
 assert.deepEqual(between(one,other,0,.5),one);assert.deepEqual(between(one,other,1,.5),other);
});
test('the camera pulls back on the way to a distant agent, but never past the whole map',()=>{
 const one={center:{x:100,y:100},scale:3},near={center:{x:120,y:100},scale:3},far={center:{x:1200,y:600},scale:3};
 assert.ok(between(one,far,.5,.5).scale<2);assert.ok(between(one,near,.5,.5).scale>2.8);
 assert.equal(between(one,far,.5,2.5).scale,2.5);
});
test('a label gives way to an earlier one that it would cover',()=>{
 const label=(text:string,x:number,y:number)=>({text,x,y,width:100,height:30});
 assert.deepEqual(apart([label('first',0,0),label('covered',60,20),label('beside',101,0),label('below',0,31)]).map(({text})=>text),['first','beside','below']);
});
