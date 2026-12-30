import test from 'node:test';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {folderPlaces,placesOf} from '../src/places';
import {workspaceKey} from '../src/autoconnect';
import {agent} from './artwork-fixture';
const app=resolve('one','app'),site=resolve('two','site'),key=workspaceKey(app);
const evidence=(workspace?:string)=>({source:'transcript' as const,workspace});
const places=(folders:string[],workspace?:string)=>placesOf({agents:[agent('claude:a'),agent('codex:hook'),agent('claude:stray'),agent('terminal:1')],evidence:new Map([['claude:a',evidence(workspaceKey(site))],['codex:hook',evidence()]]),membership:new Map([['codex:hook','window'],['terminal:1','window'],['claude:stray','auto']]),folders:folderPlaces(folders),workspace,window:'w1'});
test('a chat belongs to the project folder it works in, a terminal to its window',()=>{
 assert.deepEqual(places([app,site],'both (Workspace)'),{'claude:a':{key:workspaceKey(site),name:'site',parent:'two'},'codex:hook':{key:'w1',name:'both (Workspace)',parent:''},'terminal:1':{key:'w1',name:'both (Workspace)',parent:''}});
});
test('in a window with one folder a terminal belongs to that folder',()=>{
 const {'terminal:1':terminal,'claude:a':chat}=places([app],'app');assert.deepEqual(terminal,{key,name:'app',parent:'one'});assert.equal(chat,undefined,'a chat of another folder is not claimed');
});
test('a window without a folder claims no workspace',()=>{assert.deepEqual(places([]),{});});
test('folder paths do not leave the window',()=>{assert.ok(!JSON.stringify(places([app,site],'x')).includes(join('one','app').replaceAll('\\','\\\\')));});
