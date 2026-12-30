import {DesktopWidget,desktopExecutable} from './desktop';
import {removeLeftoverProfiles} from './profiles';
import {matchLinks,type Shell} from './choices';
import {missingParts,PART_NAMES,type Part} from './artwork';
import {listed,runArtwork} from './artworkSetup';
import {sanitizeFavorites} from './favorites';
import {ensureWidgetIcon,WIDGET_ICON} from './widgetIcon';
import * as vscode from 'vscode';
import {randomUUID} from 'node:crypto';
import {homedir,tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import type {Event} from './core';
import {WorkspaceLease} from './autoconnect';
import {Sessions} from './sessions';
import {guildOf} from './guild';
import {GuildMemory} from './guildMemory';
import {homeOf,notifierOf,type Order,type WindowState} from './host';
import {guildAddress,guildSecret} from './link';
import {folderPlaces,placesOf} from './places';
import {workspaceNames,type Report} from './roll';
import {SharedGuild} from './shared';
import {Stage} from './stage';
import {startReceiver} from './receiver';
import {prepareSetup,installSetup,type HookPlan} from './setup';
import {loadPack,validateSpecies} from './assets';
import {loadCast} from './wild';
import {Remembered} from './remembered';
import {Speaker,speakingView} from './speaker';
import {noticeFor,WaitingNotices} from './waiting';
import {parseSounds} from './sounds';
import {loadDex,trackerFetch} from './catalog';
import {portraitFile,portraitPath,type Dex} from './dex';
import {cachedFetch,ensurePortraits,importSpecies,writeImport} from './importer';
import {allGameAssets,ensureFiles,fetchUrl,gameAssets,loadTypes,LAST_DEX,type GameTypes} from './gamedata';
import type {Pack,Species} from './world';
import {startTranscriptWatcher,type Evidence} from './transcripts';
const CLAIM_TIME=500,LOOK_AGAIN=10000,SHELL_TIME=1000,SHOWN_EARLY:Part[]=['places','menus'];
let leave:(()=>Promise<void>)|undefined;
export const deactivate=()=>leave?.();
export async function activate(context:vscode.ExtensionContext) {
 const sessions=new Sessions(context.workspaceState.get<string[]>('excludedSessions',[]),context.workspaceState.get<string[]>('chosenSessions',[])),store=sessions.store;
 const roots=()=> (vscode.workspace.workspaceFolders||[]).map(f=>f.uri.fsPath);
 const autoEnabled=()=>vscode.workspace.getConfiguration('pmdAgents').get<boolean>('autoConnect',true);
 const autoAttachEnabled=()=>vscode.workspace.getConfiguration('pmdAgents').get<boolean>('autoAttach',true);
 let lease:WorkspaceLease|undefined;
 let folders=folderPlaces(roots());
 const shareable=()=>!vscode.env.remoteName&&vscode.workspace.getConfiguration('pmdAgents').get<boolean>('sharedGuild',true);
 const reconcile=()=>{
  const eligible=guild.shared?new Set(folders.map(({key})=>key)):lease?.eligible;
  sessions.autoConnect(autoEnabled()&&eligible||new Set());sessions.autoAttach(autoAttachEnabled()&&(guild.shared||lease?.state==='single'));relink();
 };
 let panel:vscode.WebviewPanel|undefined;
 let widget:vscode.WebviewView|undefined,desktop:DesktopWidget|undefined,desktopBoot:Record<string,unknown>|undefined;
 let minimizedAt=0,aside=false,desktopBound=false,desktopError='',disposed=false;
 const initializedViews=new Set<vscode.Webview>();
 const handlers=new Map<vscode.Webview,vscode.Disposable>();
 const mounts=new Map<vscode.Webview,symbol>();
 const views=new Map<vscode.Webview,()=>boolean>();
 const post=(message:unknown)=>{for(const webview of views.keys())void webview.postMessage(message);desktop?.send({type:'message',message});};
 let desktopShown=false;
 const remembered=new Remembered(context.globalState);
 const speaker=new Speaker(join(context.globalStorageUri.fsPath,'speaker'),randomUUID());
 const soundSettings=()=>{const c=vscode.workspace.getConfiguration('pmdAgents');return {music:c.get<boolean>('music',true),effects:c.get<boolean>('soundEffects',true),musicVolume:c.get<number>('musicVolume',50),effectsVolume:c.get<number>('soundEffectsVolume',50),speaking:speaker.mine?speakingView({full:!!panel?.visible&&!minimizedAt,desktop:!!desktop&&desktopShown,widget:!!widget?.visible&&!minimizedAt}):undefined};};
 const visibility=()=>{for(const [webview,isVisible] of views)void webview.postMessage({type:'visibility',visible:isVisible()&&!minimizedAt});};
 const marker='PMD Agents widget '+randomUUID();
 const indicator=vscode.window.createStatusBarItem('pmdAgents.widget',vscode.StatusBarAlignment.Left,0);
 indicator.text='$(squirrel) PMD';indicator.name='PMD Agents';indicator.command='pmdAgents.showWidget';indicator.accessibilityInformation={label:marker};indicator.tooltip='Show PMD Agents widget';indicator.show();context.subscriptions.push(indicator);

 let pendingSetup:{id:string;plan:HookPlan}|undefined;
 async function beginSetup(remove=false,choice?:string){
  const provider=choice||(await vscode.window.showQuickPick([{label:'Codex',value:'codex'},{label:'Claude Code',value:'claude'}],{title:remove?'Remove PMD observer hooks':'Connect an agent provider'}))?.value;
  if(provider!=='codex'&&provider!=='claude')return;
  try{
   const plan=await prepareSetup(provider,remove),id=randomUUID();pendingSetup={id,plan};
   void panel?.webview.postMessage({type:'hookSetup',id,provider,remove,file:plan.file,preview:plan.preview,changed:plan.changed});
  }catch(error){void panel?.webview.postMessage({type:'hookResult',error:error instanceof Error?error.message:'Could not prepare setup.'});}
 }
 const terminals=new Map<vscode.Terminal,string>();
 const executions=new Map<vscode.TerminalShellExecution,{tool:string;session:string}>();
 const terminalNames=new Map<string,string>();
 const shellIds=new Map<vscode.Terminal,number>(),keptLinks={...context.workspaceState.get<Record<string,Shell>>('terminalLinks',{})};
 let likelyLinks:Record<string,string>={};
 const shellOf=(terminal:vscode.Terminal):Shell|undefined=>{const pid=shellIds.get(terminal);return pid===undefined?undefined:{name:terminal.name,pid,editor:process.ppid};};
 function relink(){
  const waiting=Object.fromEntries(Object.entries(keptLinks).filter(([agent])=>store.agents.get(agent)?.attached&&!sessions.links.has(agent)));
  const open=new Map([...terminals].flatMap(([terminal,id])=>{const shell=shellOf(terminal);return shell?[[id,shell] as const]:[];}));
  const {certain,likely}=matchLinks(waiting,open);likelyLinks=likely;
  for(const [agent,terminal] of Object.entries(certain))sessions.link(agent,terminal);
 }
 const keepLinks=()=>context.workspaceState.update('terminalLinks',Object.fromEntries(Object.entries(keptLinks).slice(-128)));
 const linkedTo=(terminal:string)=>[...sessions.links].filter(([,id])=>id===terminal).map(([agent])=>agent);
 async function attachByHand(agent:string){sessions.attach(agent);relink();await keepMembership();}
 async function linkTerminal(agent:string,terminal:string){
  if(!sessions.link(agent,terminal))return;
  const shell=[...terminals].filter(([,id])=>id===terminal).map(([open])=>shellOf(open))[0];
  delete keptLinks[agent];if(shell)keptLinks[agent]=shell;
  relink();await keepLinks();
 }
 const keepMembership=async()=>{await context.workspaceState.update('excludedSessions',sessions.exclusions());await context.workspaceState.update('chosenSessions',sessions.chosen());};
 async function forgetLinks(agents:string[]){for(const agent of agents)delete keptLinks[agent];relink();await keepLinks();}
 let terminalSequence=0;
 let stage:Stage|undefined,staged='',reducedMotion=false,framesSent={views:0,desktop:0};
 const packForms=new Map<string,string|number>(),formNames=new Map<string,string>(),favoriteImports=new Set<string>();
 const addToPack=(form:Species)=>{packForms.set(form.id,form.dex??form.id);formNames.set(form.id,form.name);stage?.learn(form);};
 let importFavorites:(()=>void)|undefined;
 const favorites=()=>sanitizeFavorites(vscode.workspace.getConfiguration('pmdAgents').get('favorites',[]));
 let sequence=0;
 let ready=false;
 const evidence=sessions.evidence;
 let watcher:ReturnType<typeof startTranscriptWatcher>|undefined;
 let publishTimer:ReturnType<typeof setTimeout>|undefined;
 let residents=new Map<string,number[]>(),packRoot='';
 const castFor=async({dungeon,seed}:{dungeon?:unknown;seed?:unknown})=>{
  const living=residents.get(String(dungeon))??[];
  return {type:'wild',dungeon,seed,species:Number.isInteger(seed)?await loadCast(packRoot,living,seed as number):[]};
 };
 const soundsFor=async()=>{
  try{
   const data=JSON.parse(await readFile(join(packRoot,'sound','sounds.json'),'utf8'));parseSounds(data);
   return {type:'sounds',data};
  }catch(error){return {type:'sounds',error:(error as NodeJS.ErrnoException).code==='ENOENT'?'This asset pack has no sound yet. Add it in the Team tab of the guild.':'The sound data could not be read: '+(error as Error).message};}
 };
 const setSound=async({music,effects,musicVolume,effectsVolume}:{music?:unknown;effects?:unknown;musicVolume?:unknown;effectsVolume?:unknown})=>{
  const settings=vscode.workspace.getConfiguration('pmdAgents'),current=soundSettings();
  if(typeof music==='boolean'&&music!==current.music)await settings.update('music',music,vscode.ConfigurationTarget.Global);
  if(typeof effects==='boolean'&&effects!==current.effects)await settings.update('soundEffects',effects,vscode.ConfigurationTarget.Global);
  for(const [name,volume,now] of [['musicVolume',musicVolume,current.musicVolume],['soundEffectsVolume',effectsVolume,current.effectsVolume]] as const)
   if(Number.isInteger(volume)&&(volume as number)>=0&&(volume as number)<=100&&volume!==now)await settings.update(name,volume,vscode.ConfigurationTarget.Global);
 };
 const isQuiet=()=>context.workspaceState.get<boolean>('quiet',false);
 const watching=()=>[...views].filter(([,isVisible])=>isVisible()&&!minimizedAt).map(([webview])=>webview);
 const openChat=(agent:string)=>vscode.extensions.getExtension('anthropic.claude-code')?watcher?.chatOf(agent):undefined;
 const report=():Report=>{
  const agents=store.snapshot();
  return {agents,links:Object.fromEntries(sessions.links),likelyLinks,evidence:Object.fromEntries(evidence),terminalNames:Object.fromEntries(terminalNames),journal:sessions.journal.snapshot(),openChats:[...store.agents.keys()].filter(openChat),
   places:placesOf({agents,evidence,membership:sessions.membership,folders,workspace:vscode.workspace.name,window:receiver.registration.id})};
 };
 const ownFile=()=>{const {workspaceFile,workspaceFolders}=vscode.workspace;return workspaceFile?workspaceFile.scheme==='file'?workspaceFile:undefined:workspaceFolders?.[0]?.uri;};
 const windowState=():WindowState=>{
  const {focused,active}=vscode.window.state;
  return {watching:watching().length>0||!!desktop&&desktopShown,still:isQuiet()||reducedMotion,minimized:minimizedAt,inUse:focused&&active,name:vscode.workspace.name??'',canComeForward:!!ownFile(),notifies:!!desktop};
 };
 const presentIn=({agents,links}:typeof guild.state)=>guildOf(agents,links).map(({id})=>id);
 const snapshot=()=>{
  const {state}=guild,{agents,links,places,homes,assignments}=state;
  return {type:'snapshot',hosted:true,sound:soundSettings(),expedition:state.expedition,stage:state.stage,favorites:favorites(),workspaces:(vscode.workspace.workspaceFolders||[]).map(f=>f.name),autoConnect:autoEnabled(),autoAttach:autoAttachEnabled(),autoState:guild.shared?'shared':lease?.state,
   exclusions:[...new Set([...sessions.exclusions(),...state.removed])],membership:Object.fromEntries(sessions.membership),scene:state.scene,quiet:isQuiet(),sequence:++sequence,agents,journal:state.journal,links,likelyLinks:state.likelyLinks,openChats:state.openChats,addingArtwork:!!stopAdding,diagnostics:watcher?.diagnostics,observationEnabled:!!watcher,evidence:state.evidence,terminalNames:state.terminalNames,assignments,
   agentWorkspaces:workspaceNames(places,presentIn(state)),homes,reconnecting:guild.connection==='reconnecting',outdated:shareable()&&!!lease?.outdated};
 };
 const standAside=()=>{const next=guild.shared&&guild.state.popout!==receiver.registration.id;if(next!==aside){aside=next;desktop?.send({type:'aside',aside});}};
 const publish=()=>{if(!publishTimer)publishTimer=setTimeout(()=>{
  publishTimer=undefined;if(disposed)return;
  guild.update(report(),windowState());standAside();post(snapshot());
  const {scene}=guild.state;if(guild.connection!=='joining'&&scene!==context.workspaceState.get('scene'))void context.workspaceState.update('scene',scene);
 },80);};
 const receive=(e:Event,direct:boolean,source:Evidence={source:e.provider==='terminal'?'terminal':'hook'})=>{
  sessions.receive(e,direct,source);reconcile();
  publish();
 };
 const registry=process.env.PMD_AGENTS_REGISTRY||join(homedir(),'.pmd-agents','instances');
 const receiver=await startReceiver(registry,receive);
 const version=String(context.extension.packageJSON.version),lookedFor=new Map<string,number>();
 async function learn(species:string[]){
  const now=Date.now(),sought=species.filter(id=>now-(lookedFor.get(id)??0)>LOOK_AGAIN);if(!sought.length)return;
  for(const id of sought)lookedFor.set(id,now);
  const pack=await loadPack(packRoot||packDirectory()).catch(()=>undefined);
  for(const form of pack?.sprites??[])if(!packForms.has(form.id)){addToPack(form);post({type:'dexImport',id:form.id,species:form});}
  publish();
 }
 const guild=new SharedGuild({id:receiver.registration.id,memory:new GuildMemory(context.globalState),remembered:()=>context.workspaceState.get('characters',{}),favorites,forms:packForms,scene:context.workspaceState.get<string>('scene','forest'),file:join(tmpdir(),'pmd-agents','team.json')},{
  changed(){reconcile();publish();},learn,order:order=>void carryOut(order).catch(problem),
  picture(frame){
   const message={type:'stage',frame};
   for(const webview of watching()){framesSent.views++;void webview.postMessage(message);}
   if(desktop&&desktopShown){framesSent.desktop++;desktop.send({type:'message',message});}
  }
 });
 leave=()=>guild.close();
 let artworkShared='';
 async function joinGuild(){
  artworkShared=packDirectory();if(!shareable()){guild.alone();return;}
  try{const secret=await guildSecret(registry);guild.join(guildAddress(secret,version,resolve(artworkShared).toLowerCase()),secret);}catch{guild.alone();}
 }
 async function carryOut({from,request}:Order){
  const own=from===receiver.registration.id;
  if(request.type==='attach')await attachByHand(request.id);
  if(request.type==='detach'){const unlinked=[request.id,...linkedTo(request.id)];sessions.detach(request.id);await keepMembership();await forgetLinks(unlinked);}
  if(request.type==='link')await linkTerminal(request.id,request.terminal);
  if(request.type==='artwork'&&!own)await showPack();
  if(request.type==='focus'){await showAgent(request.id);const file=ownFile();if(!own&&file)await vscode.commands.executeCommand('vscode.openFolder',file,{forceNewWindow:true});}
  publish();
 }
 async function showAgent(id:string){
  const t=[...terminals.entries()].find(([,terminal])=>terminal===(sessions.links.get(id)||id))?.[0],chat=openChat(id);
  if(t)t.show();
  else if(chat)await vscode.env.openExternal(vscode.Uri.from({scheme:vscode.env.uriScheme,authority:'anthropic.claude-code',path:'/open',query:'session='+encodeURIComponent(chat)}));
  else{
   const provider=store.agents.get(id)?.provider,command=provider==='codex'?'chatgpt.openSidebar':provider==='claude'?'claude-vscode.sidebar.open':null;
   if(command&&(await vscode.commands.getCommands(true)).includes(command))await vscode.commands.executeCommand(command);
   else void vscode.window.showInformationMessage('The source session is no longer available in this window.');
  }
 }
 function focusAgent(id:string){
  const {state}=guild,own=receiver.registration.id,home=homeOf(state,id,own),there=home===own?undefined:state.windows[home??''];
  if(!home)void vscode.window.showInformationMessage('The window of this session is closed.');
  else if(there&&!there.canComeForward)void vscode.window.showInformationMessage(there.name?`This session is in the VS Code window “${there.name}”.`:'This session is in a VS Code window without a folder.');
  guild.ask({type:'focus',id});
 }
 lease=new WorkspaceLease(join(registry,'workspaces'),receiver.registration.id,version);
 await lease.refresh(roots());
 await (vscode.window.state.focused?speaker.claim():speaker.refresh());
 context.subscriptions.push({dispose(){void speaker.release();}});
 const waitingNotices=new WaitingNotices();let noticed=false;
 const remind=()=>{
  if(!desktop)return;
  const {state}=guild,{agents,homes,windows,assignments}=state,own=receiver.registration.id,mine=agents.filter(({id})=>notifierOf(state,id)===own);
  const watching=(id:string)=>!!homes[id]?.some(window=>windows[window]?.inUse);
  const waiting=waitingNotices.due(mine,vscode.workspace.getConfiguration('pmdAgents').get<number>('waitingNotice',0),watching,Date.now());
  if(waiting.length){noticed=true;desktop.send({type:'notice',...noticeFor(waiting,agents,id=>formNames.get(assignments[id]),vscode.workspace.name||'VS Code')});}
  else if(noticed&&(windowState().inUse||mine.some(({id,attention})=>attention!=='none'&&watching(id))||!waitingNotices.unanswered)){noticed=false;desktop.send({type:'noticeSeen'});}
 };
 let toldOutdated=false;
 const renew=async()=>{
  await lease?.refresh(roots());await speaker.refresh();reconcile();publish();remind();
  if(!shareable()||!lease?.outdated||toldOutdated)return;
  toldOutdated=true;const RELOAD='Reload window';
  if(await vscode.window.showInformationMessage('PMD Agents was updated. Reload this window to join the shared guild.',RELOAD)===RELOAD)await vscode.commands.executeCommand('workbench.action.reloadWindow');
 };
 const leaseTimer=setInterval(()=>void renew(),4000);
 context.subscriptions.push({dispose(){clearInterval(leaseTimer);void lease?.dispose();}});
 context.environmentVariableCollection.replace('PMD_AGENTS_INSTANCE',receiver.registration.id);
 context.environmentVariableCollection.description='Associate provider observer events with this VS Code window.';
 context.subscriptions.push({dispose(){context.environmentVariableCollection.clear();void receiver.dispose();}});
 const observe=()=>{
  watcher?.dispose();watcher=undefined;sessions.pauseTranscripts();
  if(vscode.workspace.getConfiguration('pmdAgents').get<boolean>('observeLocalChats',true))
   watcher=startTranscriptWatcher(roots(),(event,source)=>receive(event,false,source),{onState:(id,state)=>{sessions.mark(id,state);publish();},onScan:()=>{reconcile();publish();}});
  publish();
 };
 observe();
 context.subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(()=>{folders=folderPlaces(roots());lease?.eligible.clear();reconcile();observe();void renew();}),vscode.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('pmdAgents.observeLocalChats'))observe();if(e.affectsConfiguration('pmdAgents.sharedGuild'))void guild.separate().then(joinGuild);if(e.affectsConfiguration('pmdAgents.autoConnect')||e.affectsConfiguration('pmdAgents.autoAttach')){reconcile();publish();}if(e.affectsConfiguration('pmdAgents.favorites')){importFavorites?.();publish();}}),{dispose(){watcher?.dispose();stopAdding?.();clearTimeout(publishTimer);}});
 const emit=(session:string,kind:Event['kind'],extra:Partial<Event>={})=>receive({v:1,id:randomUUID(),session,provider:'terminal',kind,at:Date.now(),...extra},true);
 const beforeReload=new Map(Object.entries(context.workspaceState.get<Record<string,Shell>>('terminals',{})).filter(([,{editor}])=>editor===process.ppid).map(([id,{pid}])=>[pid,id]));
 async function welcomeBack(t:vscode.Terminal){
  const pid=beforeReload.size?await Promise.race([t.processId,delay(SHELL_TIME,undefined)]):undefined,id=beforeReload.get(pid!);
  if(id)beforeReload.delete(pid!);
  if(vscode.window.terminals.includes(t))addTerminal(t,id);
 }
 const keepTerminals=()=>context.workspaceState.update('terminals',Object.fromEntries([...terminals].flatMap(([terminal,id])=>{const shell=shellOf(terminal);return shell?[[id,shell]]:[];})));
 function addTerminal(t:vscode.Terminal,id='terminal:'+randomUUID()) {
  if(terminals.has(t))return terminals.get(t)!;
  terminals.set(t,id);
  void t.processId.then(pid=>{if(pid===undefined)return;shellIds.set(t,pid);relink();publish();void keepTerminals();});
  // Terminal titles may contain user paths; display a stable neutral label.
  terminalNames.set(id,'Terminal '+(++terminalSequence));emit(id,'session');return id;
 }
 vscode.window.terminals.forEach(t=>void welcomeBack(t));
 context.subscriptions.push(
  vscode.window.onDidOpenTerminal(welcomeBack),
  vscode.window.onDidCloseTerminal(t=>{const id=terminals.get(t);if(id){const reloads=t.exitStatus?.reason===vscode.TerminalExitReason.Shutdown;if(!reloads)void forgetLinks(linkedTo(id));terminals.delete(t);shellIds.delete(t);if(!reloads)void keepTerminals();emit(id,'end');terminalNames.delete(id);for(const [execution,value] of executions)if(value.session===id)executions.delete(execution);} }),
  vscode.window.onDidStartTerminalShellExecution(e=>{
   const id=addTerminal(e.terminal),tool=randomUUID();executions.set(e.execution,{tool,session:id});
   emit(id,'turn',{turn:tool});emit(id,'tool-start',{tool,turn:tool,activity:'running'});
  }),
  vscode.window.onDidEndTerminalShellExecution(e=>{
   const id=terminals.get(e.terminal),tool=executions.get(e.execution)?.tool;
   if(!tool||!id)return;executions.delete(e.execution);emit(id,'tool-end',{tool,turn:tool});
   if(typeof e.exitCode==='number')emit(id,e.exitCode===0?'finish':'failure',{turn:tool});
  })
 );
 async function openPack(directory:string){
  const pack=await loadPack(directory);
  const contents=JSON.stringify([directory,pack.dungeons,pack.moves]);
  pack.sprites.forEach(addToPack);
  packRoot=directory;residents=new Map(pack.dungeons?.dungeons.map(dungeon=>[dungeon.id,dungeon.wild]));
  if(contents!==staged){staged=contents;stage=new Stage({...pack,sprites:[...pack.sprites]},(dungeon,seed)=>loadCast(directory,residents.get(dungeon)??[],seed),publish);await guild.artwork(stage,[...residents.keys()]);}
  if(directory!==artworkShared&&guild.connection!=='joining'){await guild.separate();await joinGuild();}
  return pack;
 }
 let stopAdding:(()=>void)|undefined;
 const problem=(error:unknown)=>void vscode.window.showErrorMessage('PMD Agents: '+(error instanceof Error?error.message:'Action failed'));
 function packDirectory(){
  const local=join(context.extensionPath,'assets','local');
  return vscode.workspace.getConfiguration('pmdAgents').get<string>('assetPath')||(existsSync(join(local,'manifest.json'))?local:join(homedir(),'.pmd-agents','assets'));
 }
 async function showPack(){
  desktop?.dispose();desktop=undefined;desktopBoot=undefined;
  if(widget)await mount(widget.webview,'widget');
  if(panel)await mount(panel.webview,'full');
  if(!desktopBoot)await bootDesktop();
 }
 async function addMissing(){
  if(stopAdding)return;
  const stop=new AbortController();stopAdding=()=>stop.abort();publish();
  try{
   const root=packDirectory(),parts=await missingParts(root,await loadPack(root).catch(()=>undefined));
   const outcome=await vscode.window.withProgress({location:vscode.ProgressLocation.Notification,title:'PMD Agents artwork',cancellable:true},(progress,token)=>{
    token.onCancellationRequested(()=>stop.abort());
    return runArtwork(join(context.extensionPath,'dist','artwork.cjs'),{root,parts},stop.signal,{onProgress:({part,done,total})=>progress.report({message:`${PART_NAMES[part]}, ${done} of ${total}`}),onPart:part=>{if(SHOWN_EARLY.includes(part))void showPack();}});
   });
   void vscode.window.showInformationMessage(outcome==='stopped'?'PMD Agents: the artwork setup stopped. What arrived so far is kept, and the same button continues.':'PMD Agents: the artwork is complete.');
  }catch(error){void vscode.window.showErrorMessage('PMD Agents: the artwork setup stopped: '+(error instanceof Error?error.message:'unknown error')+'. What arrived so far is kept, and the same button continues.');}
  finally{stopAdding=undefined;if(!disposed){await showPack();guild.ask({type:'artwork'});}}
 }
 async function mount(webview:vscode.Webview,presentation:'full'|'widget') {
  initializedViews.delete(webview);const generation=Symbol();mounts.set(webview,generation);handlers.get(webview)?.dispose();handlers.delete(webview);
  const directory=packDirectory();let pack:Pack|undefined,assetError='',lacks:Part[]=[];
  try{pack=await openPack(directory);}catch(error){assetError='The artwork in '+directory+' could not be used: '+(error instanceof Error?error.message:'unknown error');}
  try{lacks=await missingParts(directory,pack);}catch{}
  const setup=!pack&&(lacks.includes('pokemon')||lacks.includes('places'));
  if(disposed||!views.has(webview)||mounts.get(webview)!==generation)return;
  // The living Pokédex: catalog, box portraits and species imports are pinned SpriteCollab fetches into the local pack, one at a time.
  let dex:Dex|undefined,types:GameTypes|undefined,importQueue=Promise.resolve(),gameImport:Promise<unknown>|undefined;
  const spriteNames=async()=>{try{return new TextDecoder().decode(await cachedFetch(directory)('spritebot_credits.txt'));}catch{return '';}};
  const importForm=async(path:string,id:string)=>{
   if(!pack)throw Error('No asset pack is loaded.');
   const existing=pack.sprites.find(s=>s.id===id);if(existing)return existing;
   dex??=await loadDex(directory,trackerFetch);
   const species=dex.species.find(s=>s.forms.some(f=>f.path===path&&f.id===id)),form=species?.forms.find(f=>f.path===path);
   if(!species||!form||!form.ready)throw Error('That form has no complete Idle, Walk, Attack and Sleep sheets yet.');
   // Move colours follow the species' primary type when the pack or PokeAPI data knows it.
   if(!types)types=await loadTypes(directory).catch(()=>undefined);
   const element=pack.sprites.find(s=>s.dex===species.dex)?.element||types?.[String(species.dex).padStart(4,'0')]?.[0];
   const result=await importSpecies({id,name:species.name,dex:species.dex,path,label:form.label,element,portraitPath:portraitPath(species,path)},cachedFetch(directory),await spriteNames());
   await writeImport(directory,result,validateSpecies);
   pack.sprites.push(result.species);addToPack(result.species);return result.species;
  };
  // Favourites missing from the pack import in the background, one at a time, so they can spawn.
  importFavorites=()=>{
   if(!pack)return;
   for(const id of favorites()){
    if(packForms.has(id)||favoriteImports.has(id))continue;favoriteImports.add(id);
    importQueue=importQueue.then(async()=>{
     try{
      dex??=await loadDex(directory,trackerFetch);
      const form=dex.species.flatMap(s=>s.forms).find(f=>f.id===id);if(!form?.ready)return;
      const species=await importForm(form.path,id);post({type:'dexImport',path:form.path,id,species});publish();
     }catch{favoriteImports.delete(id);}
    });
   }
  };
  importFavorites();
  webview.options={enableScripts:true,localResourceRoots:[vscode.Uri.joinPath(context.extensionUri,'media'),...(pack?[vscode.Uri.file(directory)]:[])]};
  const uri=(...p:string[])=>webview.asWebviewUri(vscode.Uri.joinPath(context.extensionUri,...p)).toString();
  const nonce=randomUUID().replaceAll('-','');
  const assetBase=pack?webview.asWebviewUri(vscode.Uri.file(directory)).toString()+'/':'';
  const boot={pack,assetBase,assetError,setup,lacks:lacks.length?listed(lacks.map(part=>PART_NAMES[part])):'',presentation,zoom:remembered.zoom(presentation),mode:'live',...snapshot(),clients:['openai.chatgpt','anthropic.claude-code'].map(id=>({id,version:vscode.extensions.getExtension(id)?.packageJSON.version||'Not installed'}))};
  desktopBoot={boot:{...boot,presentation:'desktop',assetBase:'https://assets.pmd.local/'},assetDirectory:pack?directory:'',mediaDirectory:join(context.extensionPath,'media')};
  startDesktop();
  webview.html='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
   '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src '+webview.cspSource+'; font-src '+webview.cspSource+'; style-src '+webview.cspSource+' \'nonce-'+nonce+'\'; script-src \'nonce-'+nonce+'\';">'+
   '<link rel="stylesheet" href="'+uri('media','style.css')+'"><style nonce="'+nonce+'">@font-face{font-family:Pixelify;src:url("'+assetBase+'PixelifySans.woff2")}</style></head><body><div id="app"></div>'+
   '<script nonce="'+nonce+'">window.PMD_BOOT='+JSON.stringify(boot).replaceAll('<','\\u003c')+';</script><script nonce="'+nonce+'" src="'+uri('media','app.js')+'"></script></body></html>';
  handlers.set(webview,webview.onDidReceiveMessage(async msg=>{
   try {
    if(!msg||typeof msg!=='object')return;
    if(msg.type==='openGuild'){await open();return;}
    if(msg.type==='desktop'){await showDesktop();return;}
    if(msg.type==='quiet'&&typeof msg.quiet==='boolean'){await context.workspaceState.update('quiet',msg.quiet);publish();return;}
    if(msg.type==='motion'&&typeof msg.reduced==='boolean'){reducedMotion=msg.reduced;publish();return;}
    if(msg.type==='ready'){initializedViews.add(webview);if(presentation==='full')ready=true;visibility();publish();if(pendingSetup){const {id,plan}=pendingSetup;void webview.postMessage({type:'hookSetup',id,provider:plan.provider,remove:plan.remove,file:plan.file,preview:plan.preview,changed:plan.changed});}}
    if((msg.type==='attach'||msg.type==='detach')&&typeof msg.id==='string')guild.ask({type:msg.type,id:msg.id});
    if(msg.type==='link'&&typeof msg.id==='string'&&typeof msg.terminal==='string')guild.ask({type:'link',id:msg.id,terminal:msg.terminal});
    if(msg.type==='scene'&&typeof msg.id==='string'&&pack?.maps.some(m=>m.id===msg.id))guild.ask({type:'scene',id:msg.id});
    if(msg.type==='autoConnect'&&typeof msg.enabled==='boolean'){await vscode.workspace.getConfiguration('pmdAgents').update('autoConnect',msg.enabled,vscode.ConfigurationTarget.Workspace);reconcile();publish();}
    if(msg.type==='autoAttach'&&typeof msg.enabled==='boolean'){await vscode.workspace.getConfiguration('pmdAgents').update('autoAttach',msg.enabled,vscode.ConfigurationTarget.Workspace);reconcile();publish();}
    if(msg.type==='wild')void webview.postMessage(await castFor(msg));
    if(msg.type==='sounds')void webview.postMessage(await soundsFor());
    if(msg.type==='sound')await setSound(msg);
    if(msg.type==='zoom')await remembered.keepZoom(presentation,msg.levels);
    if(msg.type==='rescan')await watcher?.rescan();
    if(msg.type==='addWorkspaceFolder')await vscode.commands.executeCommand('workbench.action.addRootFolder');
    if(msg.type==='character'&&typeof msg.id==='string'&&packForms.has(msg.species))guild.ask({type:'character',id:msg.id,species:msg.species});
    if(msg.type==='focus'&&typeof msg.id==='string')focusAgent(msg.id);
    if(msg.type==='dex'){
     if(!pack)void webview.postMessage({type:'dex',error:'Choose an asset pack first.'});
     else try{dex??=await loadDex(directory,trackerFetch);void webview.postMessage({type:'dex',dex});}
     catch(error){void webview.postMessage({type:'dex',error:'The Pokédex catalog could not be fetched from PMD SpriteCollab: '+(error instanceof Error?error.message:'unknown error')});}
    }
    if(msg.type==='dexPortraits'&&pack&&Array.isArray(msg.paths)){
     const paths=msg.paths.filter((p:unknown)=>typeof p==='string'&&/^[0-9]{4}(\/[0-9]{4}){0,4}$/.test(p)).slice(0,40);
     try{const result=await ensurePortraits(directory,paths,cachedFetch(directory),portraitFile);void webview.postMessage({type:'dexPortraits',...result});}
     catch(error){void webview.postMessage({type:'dexPortraits',failed:paths,error:error instanceof Error?error.message:'Portrait cache could not be saved.'});}
    }
    if(msg.type==='gameTypes'&&pack){
     try{types??=await loadTypes(directory);void webview.postMessage({type:'gameTypes',types});}
     catch(error){void webview.postMessage({type:'gameTypes',error:'Type data could not be fetched from PokeAPI: '+(error instanceof Error?error.message:'unknown error')});}
    }
    if(msg.type==='gameAssets'&&pack&&Array.isArray(msg.dexes)){
     const dexes=msg.dexes.filter((n:unknown)=>Number.isInteger(n)&&(n as number)>=1&&(n as number)<=LAST_DEX).slice(0,40) as number[];
     const items=dexes.flatMap(gameAssets);
     try{const result=await ensureFiles(directory,items,fetchUrl,'game/receipts.json');void webview.postMessage({type:'gameAssets',...result});}
     catch(error){void webview.postMessage({type:'gameAssets',failed:items.map(i=>i.key),error:error instanceof Error?error.message:'Game sprite cache could not be saved.'});}
    }
    if(msg.type==='gameImportAll'&&pack&&!gameImport){
     const items=allGameAssets(),total=items.length;let last=0;
     gameImport=ensureFiles(directory,items,fetchUrl,'game/receipts.json',8,done=>{if(done-last>=50){last=done;void webview.postMessage({type:'gameImport',done,total});}})
      .then(result=>{void webview.postMessage({type:'gameImport',done:total,total,failed:result.failed.length,complete:true});},error=>{void webview.postMessage({type:'gameImport',done:0,total,failed:total,complete:true,error:error instanceof Error?error.message:'Game sprite cache could not be saved.'});})
      .finally(()=>{gameImport=undefined;});
    }
    if(msg.type==='dexImport'&&typeof msg.path==='string'&&typeof msg.id==='string'&&/^[a-z0-9-]{1,48}$/.test(msg.id)){
     const {path,id}=msg;
     importQueue=importQueue.then(async()=>{
      try{const species=await importForm(path,id);post({type:'dexImport',path,id,species});}
      catch(error){void webview.postMessage({type:'dexImport',path,id,error:error instanceof Error?error.message:'Import failed.'});}
     });
    }
    if(msg.type==='favorites'&&Array.isArray(msg.ids)){await vscode.workspace.getConfiguration('pmdAgents').update('favorites',sanitizeFavorites(msg.ids),vscode.ConfigurationTarget.Global);publish();}
    if(msg.type==='setup')await beginSetup(false,msg.provider);
    if(msg.type==='installHooks'&&typeof msg.id==='string'&&pendingSetup?.id===msg.id){
     const {id,plan}=pendingSetup!;pendingSetup=undefined;
     try{const result=await installSetup(plan,context.extensionPath);void panel?.webview.postMessage({type:'hookResult',id,provider:plan.provider,remove:plan.remove,...result});}
     catch(error){void panel?.webview.postMessage({type:'hookResult',id,error:error instanceof Error?error.message:'Hook setup failed.'});}
    }
    if(msg.type==='cancelHooks')pendingSetup=undefined;
    if(msg.type==='artwork')void addMissing();
    if(msg.type==='assets'){
     const pick=await vscode.window.showOpenDialog({canSelectFolders:true,canSelectFiles:false,canSelectMany:false,title:'Select PMD pack folder containing manifest.json'});
     if(pick?.[0]){await loadPack(pick[0].fsPath);await vscode.workspace.getConfiguration('pmdAgents').update('assetPath',pick[0].fsPath,vscode.ConfigurationTarget.Global);await showPack();await open();}
    }
   }catch(error){problem(error);}
  }));
 }
 function removeView(webview:vscode.Webview){initializedViews.delete(webview);views.delete(webview);mounts.delete(webview);handlers.get(webview)?.dispose();handlers.delete(webview);}
 async function open(){
  if(disposed)return;
  if(panel){panel.reveal();return;}
  const current=panel=vscode.window.createWebviewPanel('pmdAgents','PMD Agents',vscode.ViewColumn.Beside,{enableScripts:true,retainContextWhenHidden:true}),{webview}=current;
  views.set(webview,()=>current.visible);
  current.onDidDispose(()=>{removeView(webview);if(panel===current){panel=undefined;pendingSetup=undefined;}publish();});
  current.onDidChangeViewState(()=>{visibility();publish();});
  await mount(webview,'full');
 }
 function configuredSize(){const c=vscode.workspace.getConfiguration('pmdAgents');return {width:c.get<number>('desktopWidgetWidth',460),height:c.get<number>('desktopWidgetHeight',440)};}
 async function bootDesktop(){
  if(process.platform!=='win32'||vscode.env.remoteName)return;
  const directory=packDirectory(),pack=await openPack(directory).catch(()=>undefined);
  if(!pack)return;
  desktopBoot??={boot:{...snapshot(),pack,assetBase:'https://assets.pmd.local/',mode:'live',presentation:'desktop'},assetDirectory:directory,mediaDirectory:join(context.extensionPath,'media')};startDesktop();
 }
 const desktopProfiles=join(context.globalStorageUri.fsPath,'desktop');
 void removeLeftoverProfiles(desktopProfiles);
 function startDesktop(){
  if(disposed||desktop||!desktopBoot||process.platform!=='win32'||process.arch!=='x64'||vscode.env.remoteName||!vscode.workspace.getConfiguration('pmdAgents').get('desktopWidget',true))return;
  indicator.accessibilityInformation={label:marker};desktopBound=false;desktopShown=false;
  desktopError='';
  const current=desktop=new DesktopWidget(desktopExecutable(context.extensionPath),async message=>{
   if(disposed||desktop!==current)return;
   if(message.type==='desktopBound'){desktopBound=true;indicator.accessibilityInformation={label:'PMD Agents widget'};indicator.tooltip='PMD Agents: desktop widget follows this VS Code window';}
   if(message.type==='desktopBounds'&&['left','top','width','height'].every(key=>Number.isFinite(message[key]))){
    await context.workspaceState.update('desktopBounds',{left:message.left,top:message.top});await remembered.keepSize({width:message.width,height:message.height});
   }
   if(message.type==='desktopState'){minimizedAt=message.ownerMinimized===true?minimizedAt||Date.now():0;desktopShown=message.visible===true;visibility();publish();}
   if(message.type==='desktopError'){desktopError=message.error;indicator.tooltip='PMD Agents: '+desktopError;}
   if(message.type==='desktopStopped'){desktop=undefined;desktopBound=false;minimizedAt=0;visibility();publish();}
   if(message.type==='motion'&&typeof message.reduced==='boolean'){reducedMotion=message.reduced;publish();}
   if(message.type==='ready'){desktop?.send({type:'message',message:snapshot()});}
   if(message.type==='openGuild')await open();
   if(message.type==='wild')current.send({type:'message',message:await castFor(message)});
   if(message.type==='sounds')current.send({type:'message',message:await soundsFor()});
   if(message.type==='sound')await setSound(message);
   if(message.type==='zoom')await remembered.keepZoom('desktop',message.levels);
   if(message.type==='scene'&&typeof message.id==='string'){
    const pack=(desktopBoot?.boot as {pack?:Pack})?.pack;
    if(pack?.maps.some(map=>map.id===message.id))guild.ask({type:'scene',id:message.id});
   }
   if(message.type==='quiet'&&typeof message.quiet==='boolean'){await context.workspaceState.update('quiet',message.quiet);publish();}
  });
  desktop.start({...desktopBoot,boot:{...desktopBoot.boot as object,zoom:remembered.zoom('desktop')},marker,applicationPath:process.execPath,bounds:context.workspaceState.get('desktopBounds'),size:remembered.size(configuredSize()),title:'PMD Agents - '+(vscode.workspace.name||'VS Code'),profileDirectory:join(desktopProfiles,randomUUID())});
  aside=false;standAside();
  const iconRoot=typeof desktopBoot.assetDirectory==='string'?desktopBoot.assetDirectory:'';
  if(iconRoot)void ensureWidgetIcon(iconRoot).then(path=>{if(path&&desktop===current)current.send({type:'icon',path,frameWidth:WIDGET_ICON.frameWidth,frameHeight:WIDGET_ICON.frameHeight});}).catch(()=>{/* The generic icon stays. */});
 }
 async function showDesktop(){
  if(process.platform!=='win32'||process.arch!=='x64'||vscode.env.remoteName){void vscode.window.showInformationMessage('The desktop companion is available in local Windows x64 windows. The sidebar widget works here.');return;}
  if(!desktopBoot){await vscode.commands.executeCommand('pmdAgents.widget.focus');}
  startDesktop();if(desktop)desktop.send({type:'show'});else void vscode.window.showInformationMessage('Enable PMD Agents: Desktop Widget and open the sidebar widget first.');
 }
 const bindTimer=setInterval(()=>{if(!desktopBound)desktop?.send({type:'bind'});},2000);
 context.subscriptions.push({dispose(){clearInterval(bindTimer);}});
 context.subscriptions.push(vscode.window.registerWebviewViewProvider('pmdAgents.widget',{
  async resolveWebviewView(view){widget=view;views.set(view.webview,()=>view.visible);view.onDidDispose(()=>{removeView(view.webview);if(widget===view)widget=undefined;});view.onDidChangeVisibility(()=>{visibility();publish();});await mount(view.webview,'widget');}
 },{webviewOptions:{retainContextWhenHidden:true}}),
 vscode.commands.registerCommand('pmdAgents.showWidget',()=>vscode.commands.executeCommand('pmdAgents.widget.focus')),
 vscode.commands.registerCommand('pmdAgents.desktop',showDesktop),
 vscode.window.onDidChangeWindowState(state=>{if(state.focused&&!desktopBound)desktop?.send({type:'bind'});}),
 vscode.window.onDidChangeWindowState(()=>{publish();remind();}),
 vscode.window.onDidChangeWindowState(async state=>{
  if(!state.focused)await delay(CLAIM_TIME);
  await (state.focused?speaker.claim():speaker.refresh());publish();
 }),
 vscode.workspace.onDidChangeConfiguration(event=>{if(['music','soundEffects','musicVolume','soundEffectsVolume'].some(name=>event.affectsConfiguration('pmdAgents.'+name)))publish();}),
 vscode.workspace.onDidChangeConfiguration(event=>{if(event.affectsConfiguration('pmdAgents.desktopWidgetWidth')||event.affectsConfiguration('pmdAgents.desktopWidgetHeight')){void remembered.forgetSize();desktop?.send({type:'size',...configuredSize()});return;}if(event.affectsConfiguration('pmdAgents.desktopWidget')){if(vscode.workspace.getConfiguration('pmdAgents').get('desktopWidget',true))startDesktop();else{desktop?.dispose();desktop=undefined;minimizedAt=0;visibility();publish();}}}),
 {dispose(){disposed=true;desktop?.dispose();for(const handler of handlers.values())handler.dispose();handlers.clear();views.clear();}}
 );
 context.subscriptions.push(vscode.commands.registerCommand('pmdAgents.open',open),
  vscode.commands.registerCommand('pmdAgents.setup',async()=>{await open();await beginSetup();}),
  vscode.commands.registerCommand('pmdAgents.removeHooks',async()=>{await open();await beginSetup(true);}));
 // Start even if Explorer is closed; each extension host owns its own helper.
 void joinGuild().then(bootDesktop);
 // Contribution visibility alone does not reveal Explorer in a fresh window.
 // Do not await the reveal during activation: resolving the view can wait on us.
 if(vscode.workspace.getConfiguration('pmdAgents').get<boolean>('autoShowWidget',true))
  void vscode.commands.executeCommand('pmdAgents.widget.focus',{preserveFocus:true}).then(undefined,()=>{
   if(!disposed)indicator.tooltip='PMD Agents: use Show Sidebar Widget to open the guild.';
  });
 return {snapshot:()=>store.snapshot(),...(context.extensionMode===vscode.ExtensionMode.Test?{registration:receiver.registration,ready:()=>ready,widgetReady:()=>!!widget&&initializedViews.has(widget.webview),desktopState:()=>({bound:desktopBound,error:desktopError,minimized:!!minimizedAt}),sessions,addMissing,stopAdding:()=>stopAdding?.(),assignments:()=>({...guild.state.assignments}),connection:()=>guild.connection,view:snapshot,framesSent:()=>({...framesSent})}: {})};
}
