import test from 'node:test';
import assert from 'node:assert/strict';
import {SILENT_TIME} from '../src/expedition';
import {spreadMarkers} from '../src/webview/dungeon';
import {Director,Zoom,candidateOf,edgeMarker,glide,origin,type Candidate} from '../src/camera';
const one=(id:string,lastSeen:number,needsYou=false,busy=true):Candidate=>({id,lastSeen,needsYou,busy});
test('Auto follows whoever acted last and stays at least four seconds',()=>{
 const director=new Director();
 assert.equal(director.choose([one('a',10),one('b',20)],0),'b');
 const moved=[one('a',30),one('b',20)];
 assert.equal(director.choose(moved,3999),'b');assert.equal(director.choose(moved,4000),'a');
 assert.equal(director.choose([one('a',30),one('b',40)],7999),'a');assert.equal(director.choose([one('a',30),one('b',40)],8000),'b');
 assert.equal(director.choose([],9000),undefined);
});
test('Auto prefers someone at work over someone who has just finished',()=>{
 const director=new Director();assert.equal(director.choose([one('a',10),one('b',99,false,false)],0),'a');
 assert.equal(director.choose([one('a',100,false,false),one('b',20)],3999),'a','it sees the finish');
 assert.equal(director.choose([one('a',100,false,false),one('b',20)],4000),'b');
 assert.equal(new Director().choose([one('a',1,false,false),one('b',2,false,false)],0),'b');
});
test('someone who needs you comes first and at once, longest waiting first',()=>{
 const director=new Director();director.choose([one('a',10),one('b',5)],0);
 assert.equal(director.choose([one('a',10),one('b',5,true)],100),'b');
 assert.equal(director.choose([one('a',50),one('b',5,true)],9000),'b','activity elsewhere does not pull the camera away');
 assert.equal(director.choose([one('a',3,true),one('b',5,true)],9100),'a','longest waiting');
 assert.equal(director.choose([one('a',60),one('b',61)],9200),'a','once answered it holds for the usual time');
});
test('a picked agent is never left, even when another needs you',()=>{
 const director=new Director();director.pick('a');
 assert.equal(director.choose([one('a',1),one('b',9,true)],0),'a');assert.equal(director.choose([one('a',1),one('b',9,true)],60000),'a');assert.equal(director.picked,'a');
 director.auto();assert.equal(director.picked,undefined);assert.equal(director.choose([one('a',1),one('b',9,true)],60001),'b');
});
test('when a picked agent leaves the team the camera returns to Auto',()=>{
 const director=new Director();director.pick('gone');
 assert.equal(director.choose([one('a',1)],0),'a');assert.equal(director.picked,undefined);
 assert.equal(director.choose([one('a',1),one('gone',2)],1),'a','it does not jump back by itself');
});
test('Auto drops a followed agent that leaves the team at once',()=>{
 const director=new Director();director.choose([one('a',9),one('b',1)],0);assert.equal(director.choose([one('b',1)],10),'b');
});
test('an approval in a session silent for half an hour no longer holds the camera',()=>{
 const agent=(id:string,changes:object)=>({id,provider:'claude' as const,attached:true,activity:'running' as const,attention:'none' as const,outcome:'' as const,ended:false,lastSeen:0,tools:{},started:0,finished:0,errors:0,erred:false,...changes});
 const asked=agent('dead',{attention:'approval'}),active=agent('live',{lastSeen:SILENT_TIME-1000}),choose=(now:number)=>new Director().choose([asked,active].map(a=>candidateOf(a,now)),now);
 assert.equal(choose(SILENT_TIME-1),'dead');assert.equal(choose(SILENT_TIME),'live');
 assert.equal(candidateOf(agent('question',{activity:'idle',attention:'input'}),1000).needsYou,true);assert.equal(candidateOf(agent('failed',{attention:'error'}),1000).needsYou,false);
});
test('markers never overlap or leave the view, wherever they crowd together',()=>{
 const screen={width:270,height:230},size=24,margin=14.4,spots=[[margin,100],[margin,margin],[margin,screen.height-margin],[screen.width-margin,120],[130,margin],[screen.width-margin,screen.height-margin]];
 for(const [x,y] of spots)for(const count of [1,8,16]){
  const placed=spreadMarkers(Array.from({length:count},(_,n)=>({id:'m'+n,x:x+(x===130?n:0),y:y+(y===100||y===120?n:0)})),size,margin,screen);
  assert.equal(placed.length,count);assert.deepEqual([placed[0].x,placed[0].y],[x,y],'the first stays where it points');
  for(const [n,one] of placed.entries()){
   assert.ok(one.x>=margin-.01&&one.y>=margin-.01&&one.x<=screen.width-margin+.01&&one.y<=screen.height-margin+.01,`${count} at ${x}:${y} left the view at ${one.x}:${one.y}`);
   for(const other of placed.slice(n+1))assert.ok(Math.max(Math.abs(one.x-other.x),Math.abs(one.y-other.y))>=size-.01,`${count} at ${x}:${y} overlap`);
  }
 }
});
test('the view stays inside the world and centres a small one',()=>{
 const world={width:1000,height:600},screen={width:400,height:200};
 assert.deepEqual(origin({x:500,y:300},world,screen,2),{x:400,y:250});
 assert.deepEqual(origin({x:0,y:0},world,screen,2),{x:0,y:0});assert.deepEqual(origin({x:1000,y:600},world,screen,2),{x:800,y:500});
 assert.deepEqual(origin({x:0,y:0},{width:100,height:50},screen,2),{x:-50,y:-25});
});
test('the camera glides without overshooting',()=>{
 const from={x:0,y:0},to={x:100,y:50},soon=glide(from,to,300);
 assert.ok(soon.x>=90&&soon.x<100);assert.ok(glide(from,to,16).x>0&&glide(from,to,16).x<20);assert.deepEqual(glide(to,to,16),to);assert.deepEqual(glide({x:99.9,y:50},to,300),to);
});
test('edge markers point to someone outside the view',()=>{
 const screen={width:400,height:200},at=(x:number,y:number)=>edgeMarker({x,y},{x:100,y:100},screen,2,20);
 assert.equal(at(200,150),undefined);assert.equal(at(100,100),undefined);
 assert.deepEqual(at(50,150),{x:20,y:100});assert.deepEqual(at(400,150),{x:380,y:100});
 assert.deepEqual(at(200,50),{x:200,y:20});assert.deepEqual(at(200,400),{x:200,y:180});
 assert.deepEqual([at(0,0),at(900,0),at(0,900),at(900,900)],[{x:20,y:20},{x:380,y:20},{x:20,y:180},{x:380,y:180}]);
});
test('the closest dungeon view is two screen pixels to one, and it opens farther out',()=>{
 const zoom=new Zoom();assert.equal(zoom.scale('dungeon'),1.5);
 zoom.by('dungeon',1);assert.equal(zoom.scale('dungeon'),2);assert.equal(zoom.can('dungeon',1),false);
 zoom.by('dungeon',1);assert.equal(zoom.scale('dungeon'),2);
 zoom.by('dungeon',-1);zoom.by('dungeon',-1);assert.equal(zoom.scale('dungeon'),1);assert.equal(zoom.can('dungeon',-1),false);
});
test('a view opens at the zoom it was left at',()=>{
 const zoom=new Zoom();zoom.by('base',1);zoom.by('dungeon',-1);
 const reopened=new Zoom(zoom.levels);assert.equal(reopened.scale('base'),zoom.scale('base'));assert.equal(reopened.scale('dungeon'),1);
 for(const unusable of [{base:9,dungeon:-1},{},{base:.5,dungeon:.5}]){const fresh=new Zoom(unusable);assert.equal(fresh.scale('base'),1);assert.equal(fresh.scale('dungeon'),1.5);}
});
test('the base opens on the whole map and keeps its own zoom',()=>{
 const zoom=new Zoom();assert.equal(zoom.scale('base'),1);assert.equal(zoom.can('base',-1),false);
 zoom.by('base',1);assert.ok(zoom.scale('base')>1);assert.equal(zoom.scale('dungeon'),1.5);
});
