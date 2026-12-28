import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Speaker,speakingView} from '../src/speaker';
test('the window used last plays, and another takes over when it closes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'pmd-speaker-')),file=join(dir,'speaker');
 try{
  const first=new Speaker(file,'first'),second=new Speaker(file,'second');
  await first.refresh();await second.refresh();assert.deepEqual([first.mine,second.mine],[true,false],'nobody had it');
  await second.claim();await first.refresh();assert.deepEqual([first.mine,second.mine],[false,true]);
  await first.release();await second.refresh();assert.equal(second.mine,true,'only the holder can give it up');
  await second.release();assert.equal(second.mine,false);await first.refresh();assert.equal(first.mine,true);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('one view plays: the guild, then the desktop widget, then the Explorer widget',()=>{
 assert.equal(speakingView({full:true,desktop:true,widget:true}),'full');assert.equal(speakingView({full:false,desktop:true,widget:true}),'desktop');
 assert.equal(speakingView({full:false,desktop:false,widget:true}),'widget');assert.equal(speakingView({full:false,desktop:false,widget:false}),undefined);
});
