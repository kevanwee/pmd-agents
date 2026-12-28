import test from 'node:test';
import assert from 'node:assert/strict';
import {Director,edgeMarker,glide,origin,type Candidate} from '../src/camera';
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
