import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,rm,writeFile,cp} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadMenu,loadPack} from '../src/assets';
import {PICTURES,parseMenu,type MenuArt} from '../src/menu';
const art=():MenuArt=>({version:1,credit:'Red Rescue Team',font:'ui/menu.ttf',pictures:Object.fromEntries(PICTURES.map(name=>[name,{file:'ui/'+name+'.png',width:8,height:8}])) as MenuArt['pictures']});
test('menu artwork needs every picture, a font and a credit',()=>{
 assert.equal(parseMenu(art()).font,'ui/menu.ttf');
 const {cursor,...rest}=art().pictures;assert.ok(cursor);
 for(const broken of [{...art(),version:2},{...art(),credit:undefined},{...art(),font:7},{...art(),pictures:rest},{...art(),pictures:{...art().pictures,cursor:{file:'ui/cursor.png',width:0,height:8}}}])assert.throws(()=>parseMenu(broken));
});
test('menu artwork that does not match its description is refused',{skip:!existsSync('assets/local/ui/ui.json')},async()=>{
 const root=await mkdtemp(join(tmpdir(),'pmd-menu-'));
 try{
  await cp('assets/local/ui',join(root,'ui'),{recursive:true});assert.equal((await loadMenu(root,'ui/ui.json')).pictures['window-blue'].width,24);
  await writeFile(join(root,'ui/menu.ttf'),'<html>');await assert.rejects(loadMenu(root,'ui/ui.json'),/font/);
  await cp('assets/local/ui/menu.ttf',join(root,'ui/menu.ttf'));await cp('assets/local/ui/star.png',join(root,'ui/window-blue.png'));await assert.rejects(loadMenu(root,'ui/ui.json'),/window-blue/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('a pack without menu artwork, or with damaged artwork, still loads',{skip:!existsSync('assets/local/ui/ui.json')},async()=>{
 const root=await mkdtemp(join(tmpdir(),'pmd-menu-pack-'));
 try{
  const manifest=JSON.parse(await readFile('assets/local/manifest.json','utf8')),{ui,moves,dungeons,wild,...plain}={...manifest,sprites:manifest.sprites.filter((s:{id:string})=>s.id==='eevee'),maps:manifest.maps.slice(0,1)};
  for(const file of ['PixelifySans.woff2','eevee','dex/eevee','maps','substitute'].filter(file=>existsSync('assets/local/'+file)))await cp('assets/local/'+file,join(root,file),{recursive:true});await mkdir(join(root,'ui'));
  const load=async(changes:object)=>{await writeFile(join(root,'manifest.json'),JSON.stringify({...plain,...changes}));return loadPack(root);};
  const old=await load({});assert.equal(old.ui,undefined);assert.equal(old.uiError,undefined);
  const damaged=await load({ui});assert.equal(damaged.ui,undefined);assert.match(damaged.uiError!,/Menu artwork unavailable/);
 }finally{await rm(root,{recursive:true,force:true});}
});
test('the local pack carries the menu artwork',{skip:!existsSync('assets/local/ui/ui.json')},async()=>{
 const {ui}=await loadPack('assets/local');assert.deepEqual(Object.keys(ui!.pictures).sort(),[...PICTURES].sort());
});
