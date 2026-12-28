import test from 'node:test';
import assert from 'node:assert/strict';
import {Expedition,RETURN_TIME,SILENT_TIME,atWork} from '../src/expedition';
import type {Activity} from '../src/core';
const team=(...activities:Activity[])=>activities.map(activity=>({activity,lastSeen:0}));
const DUNGEONS=['tinywoods','mtblaze','skytower'];
const clock=()=>{let time=0;return {now:()=>time,pass:(milliseconds:number)=>{time+=milliseconds;}};};
test('an expedition starts with the first worker, stays while anyone works and ends when all are back at base',()=>{
 const time=clock(),expedition=new Expedition(Math.random,time.now);
 assert.equal(expedition.update(team('idle','idle'),DUNGEONS),undefined);
 const first=expedition.update(team('idle','reading'),DUNGEONS)!;
 assert.ok(DUNGEONS.includes(first.dungeon));assert.deepEqual([first.floor,first.size],[1,'small']);assert.ok(Number.isInteger(first.seed)&&first.seed>=0);
 assert.deepEqual(expedition.update(team('running','idle'),DUNGEONS),first);
 assert.deepEqual(expedition.update(team('idle','idle'),DUNGEONS),first,'they are still walking out');time.pass(RETURN_TIME);
 assert.equal(expedition.update(team('idle','idle'),DUNGEONS),undefined);
 assert.notEqual(expedition.update(team('working'),DUNGEONS)!.seed,first.seed);
});
test('a prompt during the walk back continues the same expedition, a later one starts another',()=>{
 const time=clock(),expedition=new Expedition(Math.random,time.now),first=expedition.update(team('working'),DUNGEONS)!;
 expedition.update(team('idle'),DUNGEONS);time.pass(RETURN_TIME-1);
 assert.deepEqual(expedition.update(team('running'),DUNGEONS),first);
 time.pass(RETURN_TIME*2);assert.deepEqual(expedition.update(team('running'),DUNGEONS),first,'time at work does not end it');
 expedition.update(team('idle'),DUNGEONS);time.pass(RETURN_TIME);
 assert.notEqual(expedition.update(team('running'),DUNGEONS)!.seed,first.seed,'even when nobody asked in between');
});
test('an agent without an event for half an hour no longer holds the floor',()=>{
 const time=clock(),expedition=new Expedition(Math.random,time.now),server={activity:'running' as const,lastSeen:0};
 const first=expedition.update([server],DUNGEONS)!;time.pass(SILENT_TIME-1);
 assert.ok(atWork(server,time.now()));assert.deepEqual(expedition.update([server],DUNGEONS),first,'a long build keeps its floor');
 time.pass(1);assert.ok(!atWork(server,time.now()));
 const next=expedition.update([server,{activity:'working',lastSeen:time.now()}],DUNGEONS)!;
 assert.notEqual(next.dungeon,first.dungeon,'also when no snapshot was asked for in between');
 time.pass(SILENT_TIME);assert.equal(expedition.update([server],DUNGEONS),undefined,'silence alone does not start one');
});
test('the size is fixed when the floor is created',()=>{
 const time=clock(),expedition=new Expedition(Math.random,time.now);
 assert.equal(expedition.update(team('working'),DUNGEONS)!.size,'small');
 assert.equal(expedition.update(team('working','working','working','idle','idle','idle'),DUNGEONS)!.size,'small');
 expedition.update([],DUNGEONS);time.pass(RETURN_TIME);
 assert.equal(expedition.update(team('working','idle','idle','idle','idle','idle'),DUNGEONS)!.size,'large');
});
test('partners count towards the size',()=>{
 const size=(...helpers:number[])=>new Expedition(Math.random,()=>0).update(helpers.map(n=>({activity:'delegating' as const,lastSeen:0,helpers:n})),DUNGEONS)!.size;
 assert.deepEqual([size(0,0),size(1,0),size(2,2),size(1,3)],['small','medium','large','large']);
});
test('the same dungeon is never picked twice in a row unless it is the only one',()=>{
 for(const pick of [0,.5,.999]){
  const time=clock(),expedition=new Expedition(()=>pick,time.now);let previous='';
  for(let n=0;n<20;n++){const now=expedition.update(team('working'),DUNGEONS)!.dungeon;assert.notEqual(now,previous);previous=now;expedition.update([],DUNGEONS);time.pass(RETURN_TIME);}
 }
 const time=clock(),only=new Expedition(Math.random,time.now);
 assert.equal(only.update(team('working'),['tinywoods'])!.dungeon,'tinywoods');only.update([],['tinywoods']);time.pass(RETURN_TIME);
 assert.equal(only.update(team('working'),['tinywoods'])!.dungeon,'tinywoods');
});
test('there is no expedition without dungeons, and a pack that lost the current one starts another',()=>{
 const expedition=new Expedition(Math.random,clock().now);
 assert.equal(expedition.update(team('working'),[]),undefined);
 const first=expedition.update(team('working'),['tinywoods'])!;assert.equal(first.dungeon,'tinywoods');
 assert.equal(expedition.update(team('working'),['mtblaze'])!.dungeon,'mtblaze');
});
