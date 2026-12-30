import {runTests,resolveCliPathFromVSCodeExecutablePath} from '@vscode/test-electron';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {mkdir,writeFile,mkdtemp,readFile,readdir,utimes} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
delete process.env.ELECTRON_RUN_AS_NODE;
const packaged=process.argv.includes('--package');
await mkdir('artifacts',{recursive:true});
const base=packaged?await mkdtemp(resolve('artifacts/package-install-')):resolve('artifacts');
const profile=join(base,'vscode-profile'),extensions=join(base,'test-extensions');
const executable=process.env.PMD_VSCODE_EXECUTABLE||(process.env.LOCALAPPDATA&&join(process.env.LOCALAPPDATA,'Programs/Microsoft VS Code/Code.exe'))||undefined;
let extensionPath=resolve('.');
if(packaged){
 if(!executable)throw Error('Set PMD_VSCODE_EXECUTABLE for the installed VS Code executable.');
 const {version}=JSON.parse(await readFile('package.json','utf8'));
 const vsix=resolve(`artifacts/pmd-agents-${version}.vsix`);
 execFileSync('python',['scripts/verify-package.py',vsix],{stdio:'inherit',windowsHide:true});
 if(process.platform!=='win32')throw Error('The packaged-install test targets local Windows.');
 // Use the installed CLI wrapper: newer VS Code builds keep cli.js in a versioned directory.
 // Pass paths as environment values, not shell-interpolated command text.
 execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','& $env:PMD_TEST_CLI --user-data-dir $env:PMD_TEST_PROFILE --extensions-dir $env:PMD_TEST_EXTENSIONS --install-extension $env:PMD_TEST_VSIX --force; exit $LASTEXITCODE'],{stdio:'inherit',windowsHide:true,env:{...process.env,PMD_TEST_CLI:resolveCliPathFromVSCodeExecutablePath(executable),PMD_TEST_PROFILE:profile,PMD_TEST_EXTENSIONS:extensions,PMD_TEST_VSIX:vsix}});
 const installed=(await readdir(extensions)).filter(name=>name===`kevanwee.pmd-agents-${version}`||name.startsWith(`kevanwee.pmd-agents-${version}-`));
 if(installed.length!==1)throw Error('Expected exactly one installed release package.');
 extensionPath=join(extensions,installed[0]);
}
await mkdir(profile+'/User',{recursive:true});
await mkdir('artifacts/test-workspace',{recursive:true});
const codexHome=join(base,'test-codex'),date=new Date(),logs=codexHome+'/sessions/'+date.toISOString().slice(0,10).replaceAll('-','/');
await mkdir(logs,{recursive:true});
await writeFile(logs+'/fixture.jsonl',[
 {type:'session_meta',payload:{id:'automatic-test-session',cwd:resolve('artifacts/test-workspace'),cli_version:'0.162.0-alpha.17.2',source:'vscode'}},
 {timestamp:date.toISOString(),type:'event_msg',payload:{type:'task_started',turn_id:'fixture-turn'}}
].map(r=>JSON.stringify(r)).join('\n')+'\n');
const claudeHome=join(base,'test-claude');
const claudeLogs=join(claudeHome,'projects',resolve('artifacts/test-workspace').replace(/[^a-zA-Z0-9-]/g,'-'));
await mkdir(claudeLogs,{recursive:true});
const claudeTurn=()=>JSON.stringify({type:'user',sessionId:'automatic-claude-session',cwd:resolve('artifacts/test-workspace'),version:'2.1.358',entrypoint:'claude-vscode',uuid:'claude-fixture-turn',timestamp:new Date().toISOString(),message:{role:'user',content:'Synthetic integration fixture'}})+'\n';
await writeFile(claudeLogs+'/fixture.jsonl',claudeTurn());
const registry=join(base,'test-registry'),crashedLease=join(registry,'workspaces','dead.json'),yesterday=new Date(Date.now()-86400000);
await mkdir(join(registry,'workspaces'),{recursive:true});
await writeFile(crashedLease,Buffer.alloc(576));await utimes(crashedLease,yesterday,yesterday);
const emptyPack=join(base,'empty-pack');if(packaged)await mkdir(emptyPack);
const settings={'security.workspace.trust.enabled':false,'terminal.integrated.shellIntegration.enabled':true,'terminal.integrated.defaultProfile.windows':'PowerShell','workbench.startupEditor':'none',...(packaged?{'pmdAgents.assetPath':emptyPack}:{'pmdAgents.favorites':['squirtle','missingno','charmander']})};
await writeFile(profile+'/User/settings.json',JSON.stringify(settings));
const run=(profile,env={})=>runTests({
 vscodeExecutablePath:executable,
 extensionDevelopmentPath:extensionPath,
 extensionTestsPath:resolve('dist/extension-test.cjs'),
 launchArgs:[resolve('artifacts/test-workspace'),'--user-data-dir',profile,'--extensions-dir',extensions,'--disable-extensions','--mute-audio','--skip-welcome','--skip-release-notes','--disable-workspace-trust'],
 extensionTestsEnv:{PMD_AGENTS_REGISTRY:registry,CODEX_HOME:codexHome,CLAUDE_CONFIG_DIR:claudeHome,...env}
});
if(process.argv.includes('--shared')){
 const meeting=await mkdtemp(resolve('artifacts/shared-windows-')),window=async role=>{const own=join(meeting,'profile-'+role);await mkdir(own+'/User',{recursive:true});await writeFile(own+'/User/settings.json',JSON.stringify(settings));return run(own,{PMD_TEST_SHARED:role+'|'+meeting});};
 const first=window('one');first.catch(()=>{});const limit=Date.now()+60000;while(!existsSync(join(meeting,'one-here'))&&Date.now()<limit)await new Promise(r=>setTimeout(r,100));
 await Promise.all([first,window('two')]);process.exit(0);
}
const manifest='assets/local/manifest.json',packBefore=existsSync(manifest)&&await readFile(manifest,'utf8');
await run(profile);
if(!packaged&&process.platform==='win32'&&existsSync('assets/local/dungeons')){
 const closed=await mkdtemp(resolve('artifacts/closed-widget-'));await mkdir(closed+'/User',{recursive:true});
 await writeFile(closed+'/User/settings.json',JSON.stringify({...settings,'pmdAgents.autoShowWidget':false}));
 await writeFile(claudeLogs+'/fixture.jsonl',claudeTurn());
 await run(closed);
}
if(!packaged){
 const bare=await mkdtemp(resolve('artifacts/no-artwork-'));await mkdir(bare+'/User',{recursive:true});
 await writeFile(bare+'/User/settings.json',JSON.stringify({...settings,'pmdAgents.assetPath':join(bare,'assets'),'pmdAgents.desktopWidget':false}));
 await run(bare,{PMD_TEST_SETUP:join(bare,'assets')});
}
if(packBefore)assert.ok(await readFile(manifest,'utf8')===packBefore,'The run changed the local artwork pack that the other suites share');
if(packaged)console.log('Installed VSIX passed in a fresh profile with an explicitly empty asset pack: '+base);
