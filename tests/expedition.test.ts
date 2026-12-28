import test from 'node:test';
import assert from 'node:assert/strict';
import {Expedition} from '../src/expedition';
import type {Activity} from '../src/core';
const team=(...activities:Activity[])=>activities.map(activity=>({activity}));
const DUNGEONS=['tinywoods','mtblaze','skytower'];
test('an expedition starts with the first worker, stays while anyone works and ends when all are at base',()=>{
 const expedition=new Expedition();
 assert.equal(expedition.update(team('idle','idle'),DUNGEONS),undefined);
 const first=expedition.update(team('idle','reading'),DUNGEONS)!;
 assert.ok(DUNGEONS.includes(first.dungeon));assert.deepEqual([first.floor,first.size],[1,'small']);assert.ok(Number.isInteger(first.seed)&&first.seed>=0);
 assert.deepEqual(expedition.update(team('running','idle'),DUNGEONS),first);
 assert.equal(expedition.update(team('idle','idle'),DUNGEONS),undefined);
 assert.notEqual(expedition.update(team('working'),DUNGEONS)!.seed,first.seed);
});
test('the size is fixed when the floor is created',()=>{
 const expedition=new Expedition();
 assert.equal(expedition.update(team('working'),DUNGEONS)!.size,'small');
 assert.equal(expedition.update(team('working','working','working','idle','idle','idle'),DUNGEONS)!.size,'small');
 expedition.update([],DUNGEONS);
 assert.equal(expedition.update(team('working','idle','idle','idle','idle','idle'),DUNGEONS)!.size,'large');
});
test('the same dungeon is never picked twice in a row unless it is the only one',()=>{
 for(const pick of [0,.5,.999]){
  const expedition=new Expedition(()=>pick);let previous='';
  for(let n=0;n<20;n++){const now=expedition.update(team('working'),DUNGEONS)!.dungeon;assert.notEqual(now,previous);previous=now;expedition.update([],DUNGEONS);}
 }
 const only=new Expedition();
 assert.equal(only.update(team('working'),['tinywoods'])!.dungeon,'tinywoods');only.update([],['tinywoods']);
 assert.equal(only.update(team('working'),['tinywoods'])!.dungeon,'tinywoods');
});
test('there is no expedition without dungeons, and a pack that lost the current one starts another',()=>{
 const expedition=new Expedition();
 assert.equal(expedition.update(team('working'),[]),undefined);
 const first=expedition.update(team('working'),['tinywoods'])!;assert.equal(first.dungeon,'tinywoods');
 assert.equal(expedition.update(team('working'),['mtblaze'])!.dungeon,'mtblaze');
});
