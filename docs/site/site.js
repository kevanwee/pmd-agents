const $=id=>document.getElementById(id),world=$('world'),quiet=$('quiet'),sections=[...document.querySelectorAll('section')];
const films=new Map([...new Set(sections.map(section=>section.dataset.film))].map(name=>{
 const film=Object.assign(document.createElement('video'),{src:`site/${name}.mp4`,poster:`site/${name}.jpg`,muted:true,loop:true,playsInline:true,preload:name==='base'?'auto':'none'});
 world.append(film);return [name,film];
}));
let here,still=matchMedia('(prefers-reduced-motion: reduce)').matches;
function play(){
 for(const film of films.values()){if(film.classList.contains('here')&&!still)film.play().catch(()=>{});else film.pause();}
 quiet.setAttribute('aria-pressed',String(still));document.documentElement.classList.toggle('still',still);quiet.textContent=still?'Resume motion':'Quiet';
}
function enter(section){
 if(section===here)return;
 const {film,place,floor}=section.dataset,first=!here;here=section;
 for(const [name,video] of films)video.classList.toggle('here',name===film);
 if(!first)films.get(film).currentTime=0;
 $('floor').textContent=floor?`${place} · Floor ${floor}`:place;
 const title=$('title');title.classList.remove('shown');
 if(!first&&!still){title.textContent=floor?`${place}\nFloor ${floor}`:place;void title.offsetWidth;title.classList.add('shown');}
 play();
}
const look=()=>enter(sections.findLast(section=>section.getBoundingClientRect().top<innerHeight*.45)??sections[0]);
addEventListener('scroll',look,{passive:true});addEventListener('resize',look);look();
quiet.onclick=()=>{still=!still;play();};
const film=$('film');
$('tour').onclick=()=>{film.showModal();film.querySelector('video').play().catch(()=>{});};
film.onclose=()=>film.querySelector('video').pause();
film.onclick=event=>{if(event.target===film)film.close();};
for(const command of document.querySelectorAll('.command')){
 const text=command.querySelector('pre'),button=command.querySelector('button');
 button.onclick=async()=>{
  try{await navigator.clipboard.writeText(text.textContent);button.textContent='Copied';}
  catch{getSelection().selectAllChildren(text);button.textContent='Press Ctrl+C';}
  setTimeout(()=>{button.textContent='Copy';},2000);
 };
}
