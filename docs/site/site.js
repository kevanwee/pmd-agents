const $=id=>document.getElementById(id);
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
