import {chromium} from 'playwright';
import {mkdir,readFile} from 'node:fs/promises';
const PACK='assets/local/',OUT='docs/screenshots/menus/',DOWN=0,RIGHT=2,UP=4,LEFT=6;
const embed=async file=>`data:${file.endsWith('.ttf')?'font/ttf':'image/png'};base64,${(await readFile(PACK+file)).toString('base64')}`;
const {sprites}=JSON.parse(await readFile(PACK+'manifest.json','utf8'));
const team=id=>sprites.find(species=>species.id===id);
const wild=async dex=>{const entry=JSON.parse(await readFile(`${PACK}wild/${dex}.json`,'utf8'));return entry.species??entry;};
const [caterpie,rattata,jigglypuff]=await Promise.all(['0010','0019','0039'].map(wild));
const pose=async(species,action,row,frame)=>{const {file,w,h,rows,hit}=species.animations[action];return {src:await embed(file),w,h,row:rows===1?0:row,frame:frame??hit};};
const tile=async name=>({src:await embed(`dungeons/${name}.png`),w:24,h:24,row:0,frame:0});
const ROWS=[
 ['Thinks','Explores from room to room',[await pose(team('charmander'),'Walk',RIGHT,1)]],
 ['Reads or searches files','Scouts one room',[await pose(team('squirtle'),'Walk',LEFT,0)]],
 ['Edits','Battles with moves from the game',[await pose(team('riolu'),'Attack',RIGHT),await pose(rattata,'Idle',LEFT,0)]],
 ['Runs a command','Battles with its strongest moves',[await pose(team('ceruledge'),'Strike',RIGHT),await pose(caterpie,'Hurt',LEFT,0)]],
 ['Works with a subagent','Is followed by a partner',[await pose(team('bulbasaur'),'Walk',RIGHT,1),await pose(team('eevee'),'Walk',RIGHT,1)]],
 ['Gets an error from a tool','Steps on a trap',[await tile('trap'),await pose(team('squirtle'),'Hurt',DOWN,0)]],
 ['Needs approval or an answer','Stops where it is with ! or ?',[await pose(team('eevee'),'Idle',DOWN,0)]],
 ['Finishes its turn','Takes the stairs back to base',[await pose(team('charmander'),'Walk',RIGHT,1),await tile('stairs')]]
];
const ICONS={
 storage:await pose(team('charizard'),'Idle',DOWN,0),
 dungeons:await tile('stairs'),
 areas:await pose(team('bulbasaur'),'Sleep',DOWN,0),
 sound:await pose(jigglypuff,'Idle',DOWN,0)
};
const BUTTONS={install:'Install',see:'What you see',guide:'Technical guide',roadmap:'Roadmap',help:'Troubleshooting'};
const art=Object.fromEntries(await Promise.all(['window-blue','choice-blue','choice-red','cursor'].map(async name=>[name,await embed(`ui/${name}.png`)])));
const style=`
@font-face{font-family:Rescue;src:url(${await embed('ui/menu.ttf')})}
*{box-sizing:border-box;margin:0}
body{width:max-content;font:24px/32px Rescue;color:#fff;background:none}
#menu{width:800px;border:24px solid;border-image:url(${art['window-blue']}) 8 fill/24px;image-rendering:pixelated}
.row{position:relative;display:grid;grid-template-columns:108px 290px 1fr;align-items:center;height:62px;padding-left:20px;white-space:nowrap}
.row.head{height:36px;color:#0ff}
.row.urgent{margin:4px -6px;padding:0 6px 0 26px;border-image:url(${art['choice-red']}) 4 fill/8px;border-style:solid;border-width:0}
.row.urgent:before{content:"";position:absolute;left:12px;top:23px;width:10px;height:16px;background:url(${art.cursor}) 0 0/100% 100%}
.row b{font-weight:400;color:#ffff07}
.scene{display:flex;align-items:flex-end;gap:2px;height:52px}
.scene canvas,.icon canvas{image-rendering:pixelated}
.scene.stacked canvas+canvas{margin-left:-46px}
.scene i{align-self:flex-start;font-style:normal;font-size:36px;color:#ffff07;margin-left:6px}
.button{display:inline-flex;align-items:center;height:44px;padding:0 24px 0 30px;position:relative;border-image:url(${art['choice-blue']}) 4 fill/12px;border-style:solid;border-width:0;image-rendering:pixelated;white-space:nowrap}
.button:before{content:"";position:absolute;left:13px;top:14px;width:10px;height:16px;background:url(${art.cursor}) 0 0/100% 100%}
.icon{display:grid;place-items:center;width:88px;height:88px;border-image:url(${art['window-blue']}) 8 fill/16px;border-style:solid;border-width:0;image-rendering:pixelated}`;
const browser=await chromium.launch({headless:true});
try{
 await mkdir(OUT,{recursive:true});
 const page=await browser.newPage({viewport:{width:900,height:700},deviceScaleFactor:2});
 await page.setContent(`<style>${style}</style><body>
<div id="menu"><div class="row head"><span></span><span>Your agent</span><span>Its Pokémon</span></div>${ROWS.map(([agent,pokemon],i)=>`<div class="row ${agent.startsWith('Needs')?'urgent':''}"><div class="scene ${agent.startsWith('Gets')?'stacked':''}" data-row="${i}"></div><b>${agent}</b><span>${pokemon}</span></div>`).join('')}</div>
${Object.entries(BUTTONS).map(([id,label])=>`<div><span class="button" id="button-${id}">${label}</span></div>`).join('')}
${Object.keys(ICONS).map(id=>`<div class="icon" id="icon-${id}"></div>`).join('')}`);
 await page.evaluate(async({scenes,icons})=>{
  const draw=async({src,w,h,row,frame})=>{
   const sheet=new Image();sheet.src=src;await sheet.decode();
   const cell=new OffscreenCanvas(w,h).getContext('2d');cell.drawImage(sheet,-frame*w,-row*h);
   const {data}=cell.getImageData(0,0,w,h),xs=[],ys=[];
   for(let i=3;i<data.length;i+=4)if(data[i]){xs.push((i>>2)%w);ys.push(Math.floor((i>>2)/w));}
   const left=Math.min(...xs),top=Math.min(...ys),canvas=document.createElement('canvas');
   canvas.width=Math.max(...xs)-left+1;canvas.height=Math.max(...ys)-top+1;
   canvas.style.width=canvas.width*2+'px';canvas.style.height=canvas.height*2+'px';
   canvas.getContext('2d').drawImage(cell.canvas,-left,-top);return canvas;
  };
  for(const [i,poses] of scenes.entries()){
   const scene=document.querySelector(`[data-row="${i}"]`);
   for(const one of poses)scene.append(await draw(one));
   if(scene.parentElement.classList.contains('urgent'))scene.insertAdjacentHTML('beforeend','<i>!</i>');
  }
  for(const [id,one] of Object.entries(icons))document.querySelector('#icon-'+id).append(await draw(one));
  await document.fonts.load('24px Rescue');await document.fonts.ready;
 },{scenes:ROWS.map(([,,poses])=>poses),icons:ICONS});
 const capture=(selector,name)=>page.locator(selector).screenshot({path:`${OUT}${name}.png`,omitBackground:true});
 await capture('#menu','activity');
 for(const id of Object.keys(BUTTONS))await capture('#button-'+id,'button-'+id);
 for(const id of Object.keys(ICONS))await capture('#icon-'+id,'icon-'+id);
 console.log('Drew the README menus from the local artwork pack.');
}finally{await browser.close();}
