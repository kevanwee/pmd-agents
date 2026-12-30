import {existsSync} from 'node:fs';
import {readFile,writeFile,unlink,appendFile} from 'node:fs/promises';
import {join} from 'node:path';
import * as vscode from 'vscode';
import assert from 'node:assert/strict';
async function setupRunsAndStops(api:any,assets:string){
 const until=async(holds:()=>unknown,why:string)=>{const deadline=Date.now()+30000;while(!holds()&&Date.now()<deadline)await new Promise(r=>setTimeout(r,50));assert.ok(holds(),why);};
 await until(()=>api.widgetReady(),'The widget did not open without artwork');
 const setup=api.addMissing();await until(()=>existsSync(join(assets,'sources','spritebot_credits.txt')),'Setup downloaded nothing');
 assert.equal(api.view().addingArtwork,true);api.stopAdding();await setup;
 assert.equal(api.view().addingArtwork,false);assert.ok(!existsSync(join(assets,'manifest.json')),'A stopped setup must not leave half a pack that looks whole');
 console.log('PMD extension: the artwork setup runs in the background, stops and keeps what arrived.');
}
async function sharesOneGuild(api:any,role:string){
 const [name,directory]=role.split('|'),other=name==='one'?'two':'one',said=(what:string)=>join(directory,what),say=(what:string,value:unknown)=>writeFile(said(what),JSON.stringify(value));
 const until=async(holds:()=>unknown,why:string,limit=30000)=>{const deadline=Date.now()+limit;while(!holds()&&Date.now()<deadline)await new Promise(r=>setTimeout(r,25));assert.ok(holds(),name+': '+why);};
 const terminal=vscode.window.createTerminal({name:'PMD shared '+name}),view=()=>api.view(),present=()=>view().agents.filter((a:any)=>a.attached&&!a.ended);
 await until(()=>api.connection()===(name==='one'?'host':'guest'),'has the wrong part: '+api.connection());await say(name+'-here',{});
 await until(()=>present().filter((a:any)=>a.provider==='terminal').length>=2&&view().expedition&&view().stage?.members.length,'does not see both terminals and the dungeon');
 const chats=present().filter((a:any)=>a.id==='claude:automatic-claude-session');assert.equal(chats.length,1,'a chat that both windows see is one Pokémon');
 await until(()=>view().homes[chats[0].id].length===2,'the chat has one home only');
 const seen=()=>({floor:view().stage.floor,assignments:view().assignments,agents:present().map((a:any)=>a.id).sort()});
 await say(name+'-saw',seen());await until(()=>existsSync(said(other+'-saw')),'the other window saw nothing');
 const theirs=JSON.parse(await readFile(said(other+'-saw'),'utf8'));assert.deepEqual(theirs,seen(),'the windows show different guilds');
 assert.equal(new Set(Object.values(theirs.assignments)).size,Object.keys(theirs.assignments).length,'two agents share a Pokémon');
 await say(name+'-agrees',{});await until(()=>existsSync(said(other+'-agrees')),'the other window disagrees');
 if(name==='one')return;
 const before=view();await until(()=>api.connection()==='host','does not take over from the closed window');
 await until(()=>view().stage?.at>before.stage.at,'the dungeon stands still');const after=view();
 assert.deepEqual(after.expedition,before.expedition);for(const {id} of present())assert.equal(after.assignments[id],before.assignments[id]);
 terminal.dispose();console.log('PMD extension: two windows show one guild, and the second continues it when the first closes.');
}
export async function run(){
 const extension=vscode.extensions.getExtension('kevanwee.pmd-agents');assert.ok(extension);
 // Do not activate or reveal the extension here: startup itself must do both.
 const activationDeadline=Date.now()+15000;
 while(!extension.isActive&&Date.now()<activationDeadline)await new Promise(r=>setTimeout(r,100));
 assert.ok(extension.isActive,'PMD did not activate automatically in a fresh window');
 const api=extension.exports;
 if(process.env.PMD_TEST_SHARED){await sharesOneGuild(api,process.env.PMD_TEST_SHARED);return;}
 if(process.env.PMD_TEST_SETUP){await setupRunsAndStops(api,process.env.PMD_TEST_SETUP);return;}
 if(!vscode.workspace.getConfiguration('pmdAgents').get('autoShowWidget')){
  const expeditionDeadline=Date.now()+20000;
  while(!api.view().expedition&&Date.now()<expeditionDeadline)await new Promise(r=>setTimeout(r,100));
  assert.ok(!api.widgetReady(),'The Explorer widget was opened, so this run proves nothing');
  assert.ok(api.view().expedition,'The desktop widget has no expedition while the Explorer widget is closed');
  return;
 }
 const startupDeadline=Date.now()+15000;
 while(!api.widgetReady()&&Date.now()<startupDeadline)await new Promise(r=>setTimeout(r,100));
 assert.ok(api.widgetReady(),'Explorer widget did not initialize automatically without Show Widget');
 const t=vscode.window.createTerminal({name:'PMD integration test'});
 try{
  await new Promise(r=>setTimeout(r,700));
  assert.ok(api.snapshot().some((a:any)=>a.provider==='terminal'&&a.attached&&!a.ended));
  const widgetDeadline=Date.now()+10000;while(!api.widgetReady()&&Date.now()<widgetDeadline)await new Promise(r=>setTimeout(r,100));
  assert.ok(api.widgetReady(),'Explorer widget did not resolve');
  await vscode.commands.executeCommand('pmdAgents.open');
  const webDeadline=Date.now()+10000;
  while(!api.ready()&&Date.now()<webDeadline)await new Promise(r=>setTimeout(r,100));
  assert.ok(api.ready(),'Webview JavaScript failed to initialize');
  if(process.platform==='win32'){
   const desktopDeadline=Date.now()+20000;while(!api.desktopState().bound&&!api.desktopState().error&&Date.now()<desktopDeadline)await new Promise(r=>setTimeout(r,200));
   assert.equal(api.desktopState().error,'','Native widget startup failed');
   assert.ok(api.desktopState().bound,'Native widget did not identify its VS Code window');
  }
  const autoDeadline=Date.now()+8000;
  while(!api.snapshot().some((a:any)=>a.provider==='codex'&&a.attached)&&Date.now()<autoDeadline)await new Promise(r=>setTimeout(r,100));
  const automatic=api.snapshot().find((a:any)=>a.provider==='codex'&&a.attached);
  assert.ok(automatic,'Local chat did not automatically connect');assert.equal(api.sessions.membership.get(automatic.id),'workspace');
  const claude=api.snapshot().find((a:any)=>a.provider==='claude'&&a.attached);
  assert.ok(claude,'Claude 2.1.358 chat did not automatically connect');assert.equal(api.sessions.membership.get(claude.id),'workspace');
  if(api.assignments){
   const team=()=>api.snapshot().filter((a:any)=>a.attached&&!a.ended).map((a:any)=>api.assignments()[a.id]);
   const spawnDeadline=Date.now()+8000;while(team().some((s:any)=>!s)&&Date.now()<spawnDeadline)await new Promise(r=>setTimeout(r,100));
   const species=team();console.log('Spawned: '+species.join(', '));
   if(species.length&&species.every(Boolean)){
    assert.equal(new Set(species).size,species.length,'Teammates share a Pokémon: '+species.join(', '));
    assert.ok(species.includes('squirtle')&&(species.length<2||species.includes('charmander')),'Favourites spawn first, skipping one that is not in the pack: '+species.join(', '));
   }
  }
  const cwd=vscode.workspace.workspaceFolders![0].uri.fsPath;
  const claudeFile=join(process.env.CLAUDE_CONFIG_DIR!,'projects',cwd.replace(/[^a-zA-Z0-9-]/g,'-'),'fixture.jsonl');
  if(existsSync(join(extension.extensionPath,'assets','local','dungeons'))){
   const line=(type:string,content:unknown,extra={})=>JSON.stringify({type,sessionId:'automatic-claude-session',cwd,version:'2.1.358',entrypoint:'claude-vscode',timestamp:new Date().toISOString(),...extra,message:{role:type,content}})+'\n';
   const secrets=['PRIVATE_PROMPT','PRIVATE_COMMAND','PRIVATE_PATH'];
   await appendFile(claudeFile,line('user',secrets[0],{uuid:'claude-private-turn'})+line('assistant',[{type:'tool_use',id:'private-tool',name:'Bash',input:{command:secrets[1],path:secrets[2]}}]));
   const runningDeadline=Date.now()+5000;
   while(!(api.view().agents.find((a:any)=>a.id===claude.id)?.activity==='running'&&api.view().stage?.members.some((m:any)=>m.id===claude.id))&&Date.now()<runningDeadline)await new Promise(r=>setTimeout(r,100));
   const view=api.view(),sent=JSON.stringify(view);
   assert.equal(view.agents.find((a:any)=>a.id===claude.id).activity,'running');
   assert.deepEqual(Object.keys(view.expedition).sort(),['dungeon','floor','seed','size'],'A working agent starts an expedition');
   assert.deepEqual(api.view().expedition,view.expedition,'Every view gets the same floor');
   const crew=()=>api.view().stage.members.map((m:any)=>m.id);assert.equal(view.stage.floor,JSON.stringify(view.expedition),'The scene belongs to the floor that every view gets');assert.ok(crew().includes(claude.id),'The host plays the working agent');
   const frames=api.framesSent(),moment=api.view().stage.at,framesDeadline=Date.now()+5000;
   while(api.framesSent().views<frames.views+20&&Date.now()<framesDeadline)await new Promise(r=>setTimeout(r,100));
   assert.ok(api.framesSent().views>=frames.views+20&&api.view().stage.at>moment,'Visible views receive the scene from the host');
   assert.ok(api.view().stage.foes.some((foe:any)=>foe.species),'The host chose the wild Pokémon for every view');
   for(const secret of secrets)assert.ok(!sent.includes(secret),secret+' reached a view');
   const finished=()=>api.view().agents.find((a:any)=>a.id===claude.id).finished,before=finished(),finishedDeadline=Date.now()+5000;
   await appendFile(claudeFile,line('user',[{type:'tool_result',tool_use_id:'private-tool',content:'done'}]));
   while(finished()===before&&Date.now()<finishedDeadline)await new Promise(r=>setTimeout(r,100));
   assert.equal(finished(),before+1,'A finished tool takes the team closer to the next floor');
  }
  await appendFile(claudeFile,JSON.stringify({type:'assistant',sessionId:'automatic-claude-session',cwd,version:'2.1.358',timestamp:new Date().toISOString(),message:{content:[{type:'text',text:'Synthetic fixture complete'}],stop_reason:'end_turn'}})+'\n');
  const claudeDeadline=Date.now()+5000;
  while(api.snapshot().find((a:any)=>a.id===claude.id)?.outcome!=='finished'&&Date.now()<claudeDeadline)await new Promise(r=>setTimeout(r,100));
  assert.equal(api.snapshot().find((a:any)=>a.id===claude.id)?.outcome,'finished','Claude turn end did not stream into the guild');
  // Shell integration arrives asynchronously. Verify actual start/end through a harmless command.
  const deadline=Date.now()+15000;
  while(!t.shellIntegration&&Date.now()<deadline)await new Promise(r=>setTimeout(r,200));
  assert.ok(t.shellIntegration,'Shell integration unavailable in test terminal');
  t.shellIntegration.executeCommand('echo PMD-integration');
  const end=Date.now()+10000;
  while(!api.snapshot().some((a:any)=>a.provider==='terminal'&&a.outcome==='finished')&&Date.now()<end)await new Promise(r=>setTimeout(r,100));
  assert.ok(api.snapshot().some((a:any)=>a.provider==='terminal'&&a.outcome==='finished'));
  const r=api.registration;
  const response=await fetch('http://127.0.0.1:'+r.port+'/event',{method:'POST',headers:{Authorization:'Bearer '+r.token},body:JSON.stringify({window:null,event:{v:1,id:'probe',session:'codex:probe',provider:'codex',kind:'session',at:Date.now()}})});
  assert.equal(response.status,204);
  // Auto-attach (default on) spawns an unbound hook session; its membership records how it joined.
  const probeDeadline=Date.now()+3000;while(!api.snapshot().find((a:any)=>a.id==='codex:probe')?.attached&&Date.now()<probeDeadline)await new Promise(r=>setTimeout(r,100));
  assert.equal(api.snapshot().find((a:any)=>a.id==='codex:probe').attached,true);assert.equal(api.sessions.membership.get('codex:probe'),'auto');
  assert.equal(api.sessions.journal.snapshot()['codex:probe'][0].kind,'session');
  assert.ok(Object.values(api.sessions.journal.snapshot()).some((entries:any)=>entries.some((e:any)=>e.kind==='finish'&&e.source==='terminal')));
  assert.equal(api.connection(),'host','One window alone runs the shared guild');
  const badLease=join(process.env.PMD_AGENTS_REGISTRY!,'workspaces','bad.json');
  const settings=vscode.workspace.getConfiguration('pmdAgents');
  try{
   await writeFile(badLease,'invalid');await new Promise(r=>setTimeout(r,5000));
   assert.equal(api.snapshot().find((a:any)=>a.id==='codex:probe').attached,true,'A shared guild claims no window, so nothing pauses');
   await settings.update('sharedGuild',false,vscode.ConfigurationTarget.Global);
   const paused=Date.now()+6500;
   while(api.snapshot().find((a:any)=>a.id==='codex:probe')?.attached&&Date.now()<paused)await new Promise(r=>setTimeout(r,100));
   assert.equal(api.snapshot().find((a:any)=>a.id==='codex:probe').attached,false,'Unavailable lease must pause auto-attach');
   assert.ok(api.snapshot().some((a:any)=>a.provider==='terminal'&&a.attached),'Direct terminal binding survives');
  }finally{await unlink(badLease);}
  const resumed=Date.now()+6500;
  while(!api.snapshot().find((a:any)=>a.id==='codex:probe')?.attached&&Date.now()<resumed)await new Promise(r=>setTimeout(r,100));
  assert.equal(api.snapshot().find((a:any)=>a.id==='codex:probe').attached,true,'Auto-attach resumes after the lease recovers');
  await settings.update('sharedGuild',undefined,vscode.ConfigurationTarget.Global);
  const sharedAgain=Date.now()+5000;while(api.connection()!=='host'&&Date.now()<sharedAgain)await new Promise(r=>setTimeout(r,50));assert.equal(api.connection(),'host');
  api.sessions.attach('codex:probe');
  const terminal=api.snapshot().find((a:any)=>a.provider==='terminal'&&!a.ended);
  assert.equal(api.sessions.link('codex:probe',terminal.id),true);
  api.sessions.detach('codex:probe');assert.equal(api.sessions.links.size,0);
  assert.equal(api.snapshot().find((a:any)=>a.id==='codex:probe').ended,false);
  api.sessions.attach('codex:probe');assert.equal(api.sessions.link('codex:probe',terminal.id),true);
  const speaking=()=>api.view().sound.speaking,speaks=async(view:string,why:string)=>{
   const heard=Date.now()+8000;while(speaking()!==view&&Date.now()<heard)await new Promise(r=>setTimeout(r,100));
   assert.equal(speaking(),view,why);
  };
  const guildTabs=()=>vscode.window.tabGroups.all.flatMap(group=>group.tabs).filter(tab=>tab.input instanceof vscode.TabInputWebview&&tab.input.viewType.includes('pmdAgents'));
  await vscode.commands.executeCommand('pmdAgents.open');await speaks('full','The open guild plays');
  await vscode.window.tabGroups.close(guildTabs());
  await speaks('widget','The Explorer widget takes over when the guild tab closes');
  await vscode.commands.executeCommand('pmdAgents.open');
  const listed=Date.now()+5000;while(!guildTabs().length&&Date.now()<listed)await new Promise(r=>setTimeout(r,50));
  assert.equal(guildTabs().length,1,'The guild opens again after it was closed');
  await speaks('full','The reopened guild plays');await vscode.window.tabGroups.close(guildTabs());
  if(process.platform==='win32'){
   await vscode.commands.executeCommand('pmdAgents.desktop');await speaks('desktop','The pop-out plays while it is shown');
   await settings.update('desktopWidget',false,vscode.ConfigurationTarget.Global);await speaks('widget','The Explorer widget takes over when the pop-out goes away');
   await settings.update('desktopWidget',true,vscode.ConfigurationTarget.Global);
   const rebound=Date.now()+20000;while(!api.desktopState().bound&&Date.now()<rebound)await new Promise(r=>setTimeout(r,200));
   assert.ok(api.desktopState().bound,'The pop-out did not restart');await speaks('widget','A restarted pop-out that nobody opened does not take the sound');
  }
 }finally{t.dispose();}
 await new Promise(r=>setTimeout(r,400));
 assert.ok(api.snapshot().some((a:any)=>a.provider==='terminal'&&a.ended));
 assert.equal(api.sessions.links.size,0);assert.equal(api.snapshot().find((a:any)=>a.id==='codex:probe').ended,false);
 console.log('PMD extension: automatic widget startup, Codex/Claude transcript attachment, real terminal lifecycle, shell command, webview and candidate routing passed.');
}
