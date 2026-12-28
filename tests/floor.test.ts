import test from 'node:test';
import assert from 'node:assert/strict';
import {generateFloor,maskAt,reach,route,sizeFor,GROUND,POOL,WALL,type Floor,type FloorSize,type Tile} from '../src/floor';
const SIZES:[FloorSize,number,number,number][]=[['small',28,20,4],['medium',42,26,6],['large',56,32,12]];
const at=(floor:Floor,tile:Tile)=>floor.tiles[tile.y*floor.w+tile.x];
const steps=(from:Tile,path:Tile[])=>path.map((tile,n)=>[n?path[n-1]:from,tile] as const);
const length=(from:Tile,path:Tile[])=>steps(from,path).reduce((sum,[a,b])=>sum+Math.hypot(a.x-b.x,a.y-b.y),0);
const inRoom=(floor:Floor,tile:Tile)=>floor.rooms.some(r=>tile.x>=r.x&&tile.x<r.x+r.w&&tile.y>=r.y&&tile.y<r.y+r.h);
for(const [size,w,h,rooms] of SIZES)test('2,000 '+size+' floors connect every room, battle site and staircase by ordinary ground',()=>{
 let pools=0;
 for(let seed=0;seed<2000;seed++){
  const floor=generateFloor(seed,size),label=size+' seed '+seed;
  assert.deepEqual([floor.w,floor.h,floor.rooms.length,floor.tiles.length],[w,h,rooms,w*h],label);
  const reached=reach(floor,floor.stairs,false);
  for(const room of floor.rooms){
   assert.ok(room.w>=7&&room.h>=5,label);
   for(let y=room.y;y<room.y+room.h;y++)for(let x=room.x;x<room.x+room.w;x++)if(at(floor,{x,y})!==GROUND||!Number.isFinite(reached.cost({x,y})))assert.fail(label+' has unreachable room ground at '+x+','+y);
   assert.ok(floor.sites.filter(s=>s.x>=room.x&&s.x<room.x+room.w&&s.y>=room.y&&s.y<room.y+room.h).length>=2,label);
  }
  for(const [n,site] of floor.sites.entries()){
   if(at(floor,site)!==GROUND||at(floor,{x:site.x+1,y:site.y})!==GROUND||!inRoom(floor,site))assert.fail(label+' has a bad site');
   if(floor.sites.slice(0,n).some(other=>Math.abs(other.x-site.x)<4&&Math.abs(other.y-site.y)<2))assert.fail(label+' has crowded sites');
  }
  assert.ok(inRoom(floor,floor.stairs)&&!floor.sites.some(s=>s.y===floor.stairs.y&&(s.x===floor.stairs.x||s.x+1===floor.stairs.x)),label);
  for(let x=0;x<w;x++)for(let y=0;y<h;y++)if((x<2||y<2||x>=w-2||y>=h-2)&&at(floor,{x,y})!==WALL)assert.fail(label+' reaches the edge');
  if(floor.tiles.includes(POOL))pools++;
 }
 assert.ok(pools>=1800,pools+' of 2,000 floors have a pool');
});
test('a seed always gives the same floor and another seed a different one',()=>{
 assert.deepEqual(generateFloor(7,'medium'),generateFloor(7,'medium'));
 assert.notDeepEqual(generateFloor(7,'medium').tiles,generateFloor(8,'medium').tiles);
});
test('routes respect pools, never cut corners and only get shorter when pools can be crossed',()=>{
 let shortcuts=0;
 for(let seed=0;seed<200;seed++){
  const floor=generateFloor(seed,SIZES[seed%3][0]),from=floor.stairs;
  for(const to of [floor.sites[0],floor.sites.at(-1)!,floor.sites[seed%floor.sites.length]]){
   const dry=route(floor,from,to,false),wet=route(floor,from,to,true);
   for(const [path,allowed] of [[dry,[GROUND]],[wet,[GROUND,POOL]]] as const){
    assert.deepEqual(path.at(-1),to);
    for(const [a,b] of steps(from,path)){
     assert.ok((allowed as readonly number[]).includes(at(floor,b)),'seed '+seed);assert.ok(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))===1,'seed '+seed);
     for(const side of [{x:a.x,y:b.y},{x:b.x,y:a.y}])assert.ok((allowed as readonly number[]).includes(at(floor,side)),'corner cut, seed '+seed);
    }
   }
   assert.ok(length(from,wet)<=length(from,dry)+1e-6);if(length(from,wet)<length(from,dry)-1)shortcuts++;
  }
 }
 assert.ok(shortcuts>=30,'pools are useful shortcuts: '+shortcuts);
});
test('a route leaves a pool for someone standing in it, and standing still needs no steps',()=>{
 const floor=generateFloor(Array.from({length:50},(_,n)=>n).find(seed=>generateFloor(seed,'small').tiles.includes(POOL))!,'small');
 assert.deepEqual(route(floor,floor.stairs,floor.stairs,false),[]);
 const wall={x:0,y:0};assert.deepEqual(route(floor,floor.stairs,wall,true),[]);
});
test('tile masks follow the game\'s neighbour order',()=>{
 const floor=(rows:string[]):Floor=>({w:rows[0].length,h:rows.length,tiles:Uint8Array.from(rows.join('').split('').map(Number)),rooms:[],stairs:{x:0,y:0},sites:[]});
 assert.equal(maskAt(floor(['000','010','000']),1,1),0x200);
 assert.equal(maskAt(floor(['111','111','111']),1,1),0x2ff);
 assert.equal(maskAt(floor(['222','222','222']),1,1),0x1ff);
 assert.equal(maskAt(floor(['000','000','000']),0,0),0xff,'outside the floor counts as wall');
 assert.equal(maskAt(floor(['111','101','111']),1,1),0);
 assert.equal(maskAt(floor(['000','010','010']),1,1),0x201);
 assert.equal(maskAt(floor(['000','011','000']),1,1),0x204);
 assert.equal(maskAt(floor(['002','010','000']),1,1),0x208);
 assert.equal(maskAt(floor(['000','021','000']),1,1),0x100);
});
test('the floor grows with the team',()=>assert.deepEqual([1,2,3,5,6,12].map(sizeFor),['small','small','medium','medium','large','large']));
