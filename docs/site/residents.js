const TICK=1000/60,PACE=.034,NEAR=64,REACH=30,FACE={down:0,right:2,left:6};
const still=()=>document.documentElement.classList.contains('still');
const between=(least,most)=>least+Math.random()*(most-least),pick=list=>list[Math.floor(Math.random()*list.length)];
const cast=(await (await fetch('site/pmd/residents.json')).json()).sort(()=>Math.random()-.5);
const loaded=new Map(),sheet=file=>{if(!loaded.has(file)){const image=new Image();image.src='site/pmd/'+file;loaded.set(file,image.decode().catch(()=>{}));}return loaded.get(file);};
class Resident {
 constructor(species,ledge){
  Object.assign(this,{species,ledge,x:between(REACH,Math.max(REACH,ledge.width-REACH)),way:pick([-1,1]),clock:0,seconds:0,held:false,met:0,facing:false});
  const button=this.button=document.createElement('button'),sprite=this.sprite=document.createElement('span'),bubble=this.bubble=document.createElement('span');
  button.type='button';button.className='resident';button.setAttribute('aria-label','Say hello to '+species.name);sprite.className='sprite';bubble.className='bubble';bubble.textContent='♥ '+species.name;bubble.hidden=true;button.append(sprite,bubble);
  let pointer=false,keyboard=false;const hold=()=>{this.held=pointer||keyboard;if(this.held&&this.move==='Walk')this.act('Idle',1);};
  button.onpointerenter=event=>{pointer=event.pointerType==='mouse';hold();};button.onpointerleave=()=>{pointer=false;hold();};
  button.onfocus=()=>{keyboard=button.matches(':focus-visible');hold();};button.onblur=()=>{keyboard=false;hold();};
  button.onclick=()=>this.greet();
  for(const {file} of Object.values(species.moves))sheet(file);
  this.act(pick(['Walk','Walk','Idle','Sleep']),between(1,5));
 }
 act(move,seconds){this.move=move;this.seconds=seconds;this.clock=0;}
 length(){return this.species.moves[this.move].durations.reduce((sum,ticks)=>sum+ticks*TICK,0)/1000;}
 greet(){
  this.act('Greet',0);this.seconds=this.length()*2;this.bubble.hidden=false;said.textContent=this.species.name+' is happy to see you.';
  clearTimeout(this.quiet);this.quiet=setTimeout(()=>{this.bubble.hidden=true;},1800);
  if(still())this.act('Idle',2);this.draw();
 }
 decide(){
  if(this.move==='Walk')return Math.random()<.2?this.act('Sleep',between(5,12)):this.act('Idle',between(1.5,4));
  if(Math.random()<.4)this.way*=-1;
  this.act('Walk',between(2,7));
 }
 step(elapsed){
  this.clock+=elapsed;this.met-=elapsed;
  if(this.held&&this.move!=='Greet'&&this.move!=='Sleep')return;
  this.seconds-=elapsed/1000;if(this.seconds<=0)this.decide();
  if(this.move!=='Walk')return;
  this.x+=this.way*PACE*elapsed*this.ledge.scale/2;
  if(this.x<REACH||this.x>this.ledge.width-REACH){this.x=Math.max(REACH,Math.min(this.ledge.width-REACH,this.x));this.way*=-1;}
 }
 draw(){
  const {file,w,h,rows,durations,anchors}=this.species.moves[this.move],{scale}=this.ledge;
  let ticks=still()?0:this.clock/TICK%durations.reduce((sum,length)=>sum+length,0),frame=0;while(ticks>=durations[frame]){ticks-=durations[frame];frame++;}
  const facing=this.move==='Walk'||this.facing?(this.way>0?FACE.right:FACE.left):FACE.down,row=rows===1?0:facing,[left,top]=anchors[row][frame];
  this.button.style.transform=`translate(${Math.round(this.x)}px,0)`;
  const half=this.bubble.offsetWidth/2;this.bubble.style.left=REACH-4+Math.max(half-this.x,Math.min(0,this.ledge.width-half-this.x))+'px';
  Object.assign(this.sprite.style,{width:w*scale+'px',height:h*scale+'px',left:-left*scale+'px',top:-top*scale+'px',backgroundImage:`url(site/pmd/${file})`,backgroundSize:`${w*durations.length*scale}px ${h*rows*scale}px`,backgroundPosition:`${-frame*w*scale}px ${-row*h*scale}px`});
 }
}
class Ledge {
 constructor(home,most){
  this.element=document.createElement('div');this.element.className='ledge';home.prepend(this.element);this.near=false;this.residents=[];
  this.measure();const count=this.width&&Math.max(1,Math.min(most,Math.floor(this.width/170)));
  for(const species of cast.splice(0,count)){const resident=new Resident(species,this);this.residents.push(resident);this.element.append(resident.button);resident.draw();}
  new ResizeObserver(()=>{this.measure();for(const resident of this.residents){resident.x=Math.max(REACH,Math.min(this.width-REACH,resident.x));resident.draw();}}).observe(this.element);
  new IntersectionObserver(([entry])=>{this.near=entry.isIntersecting;},{rootMargin:'120px'}).observe(this.element);
 }
 measure(){this.width=this.element.clientWidth;this.scale=innerWidth<=640?2:3;}
 meet(){
  for(const one of this.residents)for(const other of this.residents){
   const gap=other.x-one.x;
   if(one===other||gap<0||gap>NEAR||one.met>0||other.met>0||one.move!=='Walk'||other.move!=='Walk'||one.way<0||other.way>0)continue;
   for(const friend of [one,other]){friend.act('Idle',between(1.4,2.6));friend.facing=true;friend.met=9000;}
   if(Math.random()<.5)setTimeout(()=>{one.act('Greet',one.length());},500);
  }
 }
 step(elapsed){
  for(const resident of this.residents){resident.step(elapsed);if(resident.move==='Walk')resident.facing=false;}
  this.meet();for(const resident of this.residents)resident.draw();
 }
}
await document.fonts.ready;
const ledges=[...document.querySelectorAll('section>.box')].map(box=>new Ledge(box,2));
ledges.push(new Ledge(document.querySelector('footer'),4));
const outside=document.createElement('div');outside.id='ground';document.body.append(outside);ledges.push(new Ledge(outside,3));
let last=0;
function frame(now){
 const elapsed=Math.min(64,now-last);last=now;
 if(!still()&&!document.querySelector('dialog[open]'))for(const ledge of ledges)if(ledge.near)ledge.step(elapsed);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
