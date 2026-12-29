import test from 'node:test';
import assert from 'node:assert/strict';
import {Remembered} from '../src/remembered';
const memory=()=>{const kept=new Map<string,unknown>();return {get:<T>(key:string)=>kept.get(key) as T|undefined,update:async(key:string,value:unknown)=>{if(value===undefined)kept.delete(key);else kept.set(key,JSON.parse(JSON.stringify(value)));}};};
test('each view gets its own zoom back in the next window',async()=>{
 const store=memory(),before=new Remembered(store);
 await before.keepZoom('full',{base:2,dungeon:0});await before.keepZoom('desktop',{base:0,dungeon:2});
 const after=new Remembered(store);
 assert.deepEqual(after.zoom('full'),{base:2,dungeon:0});assert.deepEqual(after.zoom('desktop'),{base:0,dungeon:2});assert.equal(after.zoom('widget'),undefined);
});
test('a malformed zoom from a view is not kept',async()=>{
 const kept=new Remembered(memory());
 for(const levels of [undefined,null,'far',{base:1},{base:'1',dungeon:1},{base:1.5,dungeon:1}])await kept.keepZoom('full',levels);
 assert.equal(kept.zoom('full'),undefined);
});
test('the pop-out opens at the size it was left at, until its settings change',async()=>{
 const store=memory(),configured={width:460,height:440};
 assert.deepEqual(new Remembered(store).size(configured),configured);
 await new Remembered(store).keepSize({width:820,height:610});assert.deepEqual(new Remembered(store).size(configured),{width:820,height:610});
 await new Remembered(store).forgetSize();assert.deepEqual(new Remembered(store).size(configured),configured);
});
