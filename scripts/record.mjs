import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {startPreview} from '../tests/preview-server.mjs';
const SETTLE=300,OUT='artifacts/takes';
const TEAM={fern:['charmander','claude'],moss:['squirtle','codex'],reed:['eevee','claude'],sage:['riolu','codex'],dune:['bulbasaur','claude']};
const floor=(dungeon,seed,size='medium',number=1)=>({dungeon,floor:number,seed,size});
const everyone=(activity,changed={})=>Object.fromEntries(Object.keys(TEAM).map(id=>[id,changed[id]??activity]));
const waiting=activity=>({activity,attention:'approval'}),helping={activity:'delegating',tools:{helper:'delegating'}},failing=activity=>({activity,errors:1,erred:true});
const woods=floor('tinywoods',5),SCENE_ONLY='.widget-toolbar,.scene-heading,.second-screen,.world-tools,#place,#empty{display:none!important}.compact .canvas-wrap{margin:0!important;border-radius:0!important}';
const run=[
 [0,undefined,everyone('idle')],
 [1.2,woods,everyone('idle',{fern:'working',moss:'reading'})],
 [2.2,woods,everyone('idle',{fern:'working',moss:'reading',reed:'editing'})],
 [4.2,woods,{fern:'editing',moss:'reading',reed:'editing',sage:helping,dune:'idle'}],
 [8,woods,{fern:'editing',moss:'reading',reed:waiting('editing'),sage:helping,dune:'running'}],
 [11,woods,{fern:'running',moss:'editing',reed:'editing',sage:helping,dune:'running'}]
];
const scene={width:960,height:540,fps:30,presentation:'desktop',style:SCENE_ONLY,zoom:{base:1,dungeon:2},film:true};
const takes={
 guild:{width:1160,height:720,fps:12,length:13.5,presentation:'full',steps:run},
 widget:{width:460,height:440,fps:12,length:13.5,presentation:'desktop',steps:run},
 close:{width:460,height:440,scale:2,fps:30,film:true,lead:7,length:4,presentation:'desktop',steps:run},
 base:{...scene,length:8,map:'forest',steps:[[0,undefined,everyone('idle')]]},
 battle:{...scene,length:8,lead:5,follow:'fern',steps:[[0,woods,everyone('working')],[2,woods,everyone('working',{fern:'editing',reed:'editing',dune:'running'})]]},
 waiting:{...scene,length:8,lead:5,steps:[[0,floor('mtblaze',3),everyone('working')],[2,floor('mtblaze',3),everyone('editing')],[6,floor('mtblaze',3),everyone('editing',{sage:waiting('editing')})]]},
 helper:{...scene,length:8,lead:5,follow:'sage',steps:[[0,floor('sinisterwoods',8),everyone('working')],[2,floor('sinisterwoods',8),everyone('working',{sage:helping})]]},
 trap:{...scene,length:8,lead:4,follow:'reed',steps:[[0,floor('frostyforest',12),everyone('working')],[6,floor('frostyforest',12),everyone('working',{reed:failing('working')})]]},
 deeper:{...scene,length:8,lead:5,follow:'dune',steps:[[0,floor('skytower',9),everyone('working')],[2,floor('skytower',9),everyone('working',{dune:'running'})],[8,floor('skytower',14,'medium',2),everyone('working',{dune:'running'})]]}
};
const show=([,expedition,team],{map='forest'})=>[{type:'snapshot',scene:map,quiet:false,expedition,assignments:Object.fromEntries(Object.entries(TEAM).map(([id,[species]])=>[id,species]))},Object.entries(team).map(([id,state],n)=>({id,provider:TEAM[id][1],attached:true,activity:'idle',attention:'none',outcome:'',ended:false,tools:{},started:0,finished:0,errors:0,erred:false,ago:n*400,...typeof state==='string'?{activity:state}:state}))];
function encoder(name,{fps,film}){
 const output=OUT+'/'+name+(film?'.mp4':'.gif');
 const child=spawn(process.env.PMD_FFMPEG??'ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-i','-',...film?['-c:v','libx264','-crf','20','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart']:['-vf','split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle'],output],{stdio:['pipe','inherit','inherit'],windowsHide:true});
 return {output,child};
}
async function record(browser,url,name){
 const take=takes[name],{width,height,scale=1,fps,length,lead=0,presentation,style='body{}',zoom,steps,follow}=take;
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:scale});
 await page.clock.install();
 await page.addInitScript(()=>{let seed=7;Math.random=()=>(seed=seed*16807%2147483647)/2147483647;});
 await page.route(url,async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace('<script src="/media/app.js">',`<script>Object.assign(window.PMD_BOOT,${JSON.stringify({presentation,zoom})})</script><script src="/media/app.js">`)});});
 await page.goto(url);await page.addStyleTag({content:style});
 const send=step=>page.evaluate(([message,agents])=>window.postMessage({...message,agents:agents.map(({ago,...agent})=>({...agent,lastSeen:Date.now()-ago}))},'*'),show(step,take));
 await send(steps[0]);await page.clock.runFor(SETTLE);await page.waitForLoadState('networkidle');
 if(follow)await page.evaluate(id=>document.querySelector('.card[data-id='+id+']')?.click(),follow);
 const {output,child}=encoder(name,take),step=1000/fps;let next=1;
 for(let frame=0;frame<(lead+length)*fps;frame++){
  while(steps[next]&&steps[next][0]*fps<=frame)await send(steps[next++]);
  await page.clock.runFor(Math.round((frame+1)*step)-Math.round(frame*step));
  if(frame<lead*fps){if(frame%fps===0)await page.waitForLoadState('networkidle');continue;}
  if(!child.stdin.write(await page.screenshot({type:'png'})))await once(child.stdin,'drain');
 }
 child.stdin.end();const [code]=await once(child,'close');await page.close();
 if(code)throw Error('Encoding '+name+' failed');
 console.log(output);
}
await mkdir(OUT,{recursive:true});
const preview=await startPreview({dungeons:true}),browser=await chromium.launch({headless:true});
try{
 const wanted=process.argv.slice(2);
 const results=await Promise.allSettled((wanted.length?wanted:Object.keys(takes)).map(name=>record(browser,preview.url,name)));
 for(const {reason} of results)if(reason){console.error(reason);process.exitCode=1;}
}finally{await browser.close();preview.close();}
