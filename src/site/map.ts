import {status,type Agent} from '../core';
import {Crew,type Foe,type Member} from '../crew';
import {TILE,generateFloor,type Floor} from '../floor';
import {drawLive,paintFloor} from '../webview/dungeon';
import {Painter,type Standing} from '../webview/painter';
import type {Pack,Point,Species} from '../world';
import {apart,between,passage,type Label,type View} from './journey';
const EDGE=40,LONGEST_STEP=50,WARM_UP=9000,FOLLOW=130,PHONE=900,LABELLED=1.9,ERROR_EVERY=7000,ERROR_SHOWN=3500,GREETING=1800,REACH=28,CLOSEST=20,PLATE=32;
const FOLDER='site/pmd/world/';
type World=Pack&{seed:number;wild:Species[]};
type Greeted={on:Member|Foe;name:string};
const ROLES:[string,string,Partial<Agent>][]=[
 ['editor','charmander',{activity:'editing'}],['reader','squirtle',{activity:'reading'}],['waiting','eevee',{activity:'editing'}],['helped','riolu',{activity:'delegating',tools:{helper:'delegating'}}],
 ['careless','bulbasaur',{activity:'working'}],['runner','ceruledge',{activity:'running'}],['painter','blastoise',{activity:'editing'}],['tester','charizard',{activity:'running'}]
];
const canvas=document.querySelector<HTMLCanvasElement>('#map')!,ctx=canvas.getContext('2d')!,said=document.querySelector('#said')!;
const sections=[...document.querySelectorAll<HTMLElement>('section')],reduced=matchMedia('(prefers-reduced-motion: reduce)'),still=()=>reduced.matches;
const world:World=await (await fetch(FOLDER+'world.json')).json(),data=world.dungeons!,[dungeon]=data.dungeons,tileset=data.tilesets[dungeon.tileset];
const pictures=new Map<string,HTMLImageElement>(),broken=new Set<string>();
function load(file:string){
 if(!pictures.has(file)){const picture=new Image();picture.onerror=()=>broken.add(file);picture.src=FOLDER+file;pictures.set(file,picture);}
 const picture=pictures.get(file)!;return picture.complete&&picture.naturalWidth?picture:undefined;
}
load(tileset.file);
const sheet=pictures.get(tileset.file)!;await Promise.all([sheet.decode(),document.fonts.load('24px Rescue')]);
const floor=generateFloor(world.seed,'large'),size={width:floor.w*TILE,height:floor.h*TILE},border=EDGE*TILE;
const surrounded:Floor={...floor,w:floor.w+EDGE*2,h:floor.h+EDGE*2,tiles:new Uint8Array((floor.w+EDGE*2)*(floor.h+EDGE*2))};
for(let y=0;y<floor.h;y++)surrounded.tiles.set(floor.tiles.subarray(y*floor.w,(y+1)*floor.w),(y+EDGE)*surrounded.w+EDGE);
const ground=paintFloor(surrounded,tileset,sheet,world.seed),painter=new Painter(ctx,world,load,still,broken);
const team=ROLES.map(([id,name,role])=>({species:world.sprites.find(species=>species.id===name)!,agent:{id,provider:'claude',attached:true,activity:'idle',attention:'none',outcome:'',ended:false,lastSeen:0,tools:{},started:0,finished:0,errors:0,erred:false,...role} as Agent}));
const agentOf=(id:string)=>team.find(({agent})=>agent.id===id)!.agent;
const crew=new Crew(floor,dungeon.pools,world,world.wild);
const report=()=>crew.sync(team.map(({agent,species})=>({agent:Object.assign(agent,{lastSeen:Date.now()}),species,uncertain:false,helpers:Object.keys(agent.tools).length})));
const pass=(time:number)=>{for(let left=time;left>0;left-=LONGEST_STEP)crew.step(LONGEST_STEP);};
report();crew.settle();pass(WARM_UP);agentOf('waiting').attention='approval';report();pass(WARM_UP);
let here=sections[0],camera:View|undefined,time=0,erredAt=-ERROR_EVERY,greeted:Greeted&{until:number}|undefined,last=0;
const covering=(w:number,h:number)=>Math.max(w/size.width,h/size.height);
function viewOf({dataset:{focus,zoom='1'}}:HTMLElement,w:number,h:number):View{
 const member=focus&&crew.members.get(focus);
 if(!member)return {center:{x:size.width/2,y:size.height/2},scale:covering(w,h)*Number(zoom)};
 const phone=w<PHONE,scale=phone?2:Math.max(3,Math.round(w/540)),[across,down]=phone?[0,.2]:[-.21,0];
 return {center:{x:member.p.x+across*w/scale,y:member.p.y-12+down*h/scale},scale};
}
function stumble(){
 const careless=agentOf('careless');careless.errors++;careless.erred=true;erredAt=time;report();
}
function follow(delta:number,w:number,h:number):View{
 const {from,to,share}=passage(scrollY+innerHeight,sections.map(section=>section.offsetTop+section.offsetHeight),innerHeight);
 here=sections[share>.5?to:from];
 if(here.dataset.focus==='careless'&&time-erredAt>ERROR_EVERY)stumble();
 const goal=between(viewOf(sections[from],w,h),viewOf(sections[to],w,h),share,covering(w,h));
 if(!camera||still())return goal;
 const closer=1-Math.exp(-delta/FOLLOW),near=(one:number,other:number)=>one+(other-one)*closer,scale=Math.exp(near(Math.log(camera.scale),Math.log(goal.scale)));
 return {center:{x:near(camera.center.x,goal.center.x),y:near(camera.center.y,goal.center.y)},scale:Math.abs(scale-goal.scale)<.002?goal.scale:scale};
}
function label(text:string,x:number,y:number,dpr:number,color='#fff'):Label&{color:string}{
 ctx.font=24*dpr+'px Rescue';return {text,x,y,width:ctx.measureText(text).width+20*dpr,height:PLATE*dpr,color};
}
function plate({text,x,y,width,height,color}:ReturnType<typeof label>,dpr:number){
 const rim=3*dpr;ctx.font=24*dpr+'px Rescue';ctx.textAlign='center';
 ctx.fillStyle='#6787ff';ctx.fillRect(x-width/2-rim,y-rim,width+rim*2,height+rim*2);
 ctx.fillStyle='#274f6f';ctx.fillRect(x-width/2,y,width,height);
 ctx.fillStyle=color;ctx.fillText(text,x,y+24*dpr);
}
function draw(delta:number){
 const dpr=devicePixelRatio||1,w=canvas.clientWidth,h=canvas.clientHeight,width=Math.round(w*dpr),height=Math.round(h*dpr);
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
 camera=follow(delta,w,h);
 const scale=camera.scale*dpr,left=camera.center.x-w/camera.scale/2+border,top=camera.center.y-h/camera.scale/2+border;
 ctx.setTransform(scale,0,0,scale,Math.round(-left*scale),Math.round(-top*scale));ctx.imageSmoothingEnabled=false;
 const x=Math.max(0,Math.floor(left)),y=Math.max(0,Math.floor(top)),across=Math.min(ground.canvas.width-x,Math.ceil(w/camera.scale)+2),down=Math.min(ground.canvas.height-y,Math.ceil(h/camera.scale)+2);
 ctx.drawImage(ground.canvas,x,y,across,down,x,y,across,down);
 drawLive(ctx,ground,tileset,sheet,time,{left,top,right:left+w/camera.scale,bottom:top+h/camera.scale});
 ctx.translate(border,border);
 const standing:Standing[]=[...crew.members.values()].map(member=>({member,species:member.species,bubble:'!'}));
 painter.floor(floor.stairs,standing,crew.foes.filter(({species})=>species));
 ctx.setTransform(1,0,0,1,0,0);
 const spot=({x,y}:Point)=>({x:(x+border-left)*scale,y:(y+border-top)*scale});
 const about=here.dataset.focus,labels=camera.scale>LABELLED?apart([...crew.members.values()].sort((a,b)=>Number(b.id===about)-Number(a.id===about)).map(({id,species,partnerOf,p})=>{
  const at=spot(p),agent=partnerOf?undefined:agentOf(id);
  return label(species.name+': '+(agent?status(agent):'Subagent'),at.x,at.y+10*dpr,dpr,agent&&(agent.attention!=='none'||agent.erred)?'#ffb0a0':'#fff');
 })):[];
 for(const one of labels)plate(one,dpr);
 if(greeted&&greeted.until>performance.now()){const at=spot(greeted.on.p);plate(label('♥ '+greeted.name,at.x,at.y-CLOSEST*2*scale-PLATE*dpr/2,dpr),dpr);}
 canvas.dataset.labels=JSON.stringify(labels.map(({text})=>text));canvas.dataset.scale=camera.scale.toFixed(2);canvas.dataset.team=JSON.stringify(team.map(({agent})=>{const member=crew.members.get(agent.id)!,at=spot(member.p);return {id:agent.id,x:Math.round(at.x/dpr),y:Math.round(at.y/dpr),act:member.scene.act,trap:member.trap};}));
}
function under({target,clientX,clientY}:MouseEvent):Greeted|undefined{
 if(!camera||(target as Element).closest('.box,header,footer,dialog'))return;
 const p={x:(clientX-innerWidth/2)/camera.scale+camera.center.x,y:(clientY-innerHeight/2)/camera.scale+camera.center.y};
 const everyone=[...[...crew.members.values()].map(member=>({on:member,name:member.species.name})),...crew.foes.flatMap(foe=>foe.species?[{on:foe,name:foe.species.name}]:[])];
 const nearest=everyone.map(one=>({...one,away:Math.hypot(one.on.p.x-p.x,one.on.p.y-10-p.y)})).sort((a,b)=>a.away-b.away)[0];
 return nearest.away<Math.max(CLOSEST,REACH/camera.scale)?nearest:undefined;
}
addEventListener('pointermove',event=>{document.documentElement.style.cursor=under(event)?'pointer':'';});
addEventListener('click',event=>{
 const found=under(event);if(!found)return;
 greeted={...found,until:performance.now()+GREETING};said.textContent=found.name+' is happy to see you.';
});
function frame(now:number){
 const delta=still()?0:Math.min(LONGEST_STEP,now-last);last=now;
 if(!document.querySelector('dialog[open]')){
  time+=delta;crew.step(delta);
  if(agentOf('careless').erred&&time-erredAt>ERROR_SHOWN){agentOf('careless').erred=false;report();}
  draw(delta);
 }
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
for(const {animations} of [...world.sprites,...world.wild])load(animations.Idle.file);
for(const file of [...world.sprites.flatMap(({animations})=>Object.values(animations)),...Object.values(world.moves!.effects)].map(({file})=>file))load(file);
