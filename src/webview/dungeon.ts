import {GROUND,TILE,WALL,type Floor,type Painted,type Point,type Pools} from 'dungeon-engine/dungeon';
export interface Marker extends Point {id:string}
const PLAIN={wall:'#33433b',ground:'#a8946a',water:'#3f86b8',lava:'#c9502c',sky:'#7fb7dd'};
const blank=(floor:Floor)=>{const canvas=document.createElement('canvas');canvas.width=floor.w*TILE;canvas.height=floor.h*TILE;return canvas;};
export function plainFloor(floor:Floor,pools:Pools):Painted{
 const canvas=blank(floor),ctx=canvas.getContext('2d')!;
 floor.tiles.forEach((tile,n)=>{ctx.fillStyle=PLAIN[tile===WALL?'wall':tile===GROUND?'ground':pools];ctx.fillRect(n%floor.w*TILE,Math.floor(n/floor.w)*TILE,TILE,TILE);});
 return {canvas,live:[]};
}
export function spreadMarkers(markers:Marker[],size:number,margin:number,screen:{width:number;height:number}):Marker[]{
 const w=screen.width-margin*2,h=screen.height-margin*2,around=(w+h)*2,step=size/8,placed:Marker[]=[];
 const distanceTo=({x,y}:Point)=>y<=margin?x-margin:x>=margin+w?w+y-margin:y>=margin+h?w+h+margin+w-x:around-(y-margin);
 const pointAt=(distance:number):Point=>{
  const d=(distance%around+around)%around;
  return d<w?{x:margin+d,y:margin}:d<w+h?{x:margin+w,y:margin+d-w}:d<w*2+h?{x:margin+w-(d-w-h),y:margin+h}:{x:margin,y:margin+h-(d-w*2-h)};
 };
 const free=(spot:Point)=>placed.every(other=>Math.max(Math.abs(other.x-spot.x),Math.abs(other.y-spot.y))>=size);
 for(const marker of markers){
  let spot:Point=marker;const start=distanceTo(marker);
  for(let shift=step;!free(spot)&&shift<=around/2;shift+=step)spot=[pointAt(start+shift),pointAt(start-shift)].find(free)??spot;
  placed.push({id:marker.id,x:spot.x,y:spot.y});
 }
 return placed;
}
