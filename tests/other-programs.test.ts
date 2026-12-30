import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
const widget=await readFile('src/native/PmdWidget.cs','utf8');
const WINDOWS_CALLS=['EnumWindows','GetForegroundWindow','GetProp','GetWindowThreadProcessId','IsIconic','IsWindow','IsWindowVisible','RemoveProp','SetForegroundWindow','SetProp','ShowWindow'];
async function sources(folder:string){const names=await readdir(folder,{recursive:true});return Promise.all(names.filter(name=>/\.(ts|mjs|js|cs|ps1)$/.test(name)).map(async name=>({name:join(folder,name),text:await readFile(join(folder,name),'utf8')})));}
test('nothing here opens, lists or questions another program, because it could be a game with an anti-cheat',async()=>{
 const asks=/process\.kill\(|Win32_Process|Get-Process|tasklist|taskkill|GetProcess(es|ById|esByName)|\bOpenProcess|MainModule|wmic/;
 for(const {name,text} of (await Promise.all(['src','scripts','tests'].map(sources))).flat())if(name!==join('tests','other-programs.test.ts'))assert.doesNotMatch(text,asks,name);
});
test('the desktop companion asks Windows only for these things, none of which opens a program',()=>{
 assert.deepEqual([...widget.matchAll(/DllImport[^\n]*extern \w+ (\w+)\(/g)].map(([,name])=>name).sort(),WINDOWS_CALLS);assert.equal(widget.match(/DllImport/g)!.length,WINDOWS_CALLS.length);
});
test('the desktop companion looks inside a window only after its number shows that it belongs to this VS Code',()=>{
 assert.equal(widget.match(/AutomationElement\.FromHandle/g)!.length,1);
 assert.match(widget,/GetWindowThreadProcessId\(window,out pid\);if\(pid!=editor\)continue;[^;]*\n[^\n]*AutomationElement\.FromHandle\(window\)/);
});
test('the browser engine of the pop-out does not have Windows report how other programs move their windows',()=>{
 assert.match(widget,/new CoreWebView2EnvironmentOptions\("[^"]*--disable-features=CalculateNativeWinOcclusion[^"]*"\)/);
});
