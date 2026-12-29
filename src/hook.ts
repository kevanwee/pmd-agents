import {homedir} from 'node:os';
import {join} from 'node:path';
import {normalize,sendEvent} from 'dungeon-engine/agents';
async function main() {
 const provider=process.argv[process.argv.indexOf('--provider')+1];
 if(provider!=='codex'&&provider!=='claude')return;
 let input='';let bytes=0;
 for await(const chunk of process.stdin){bytes+=chunk.length;if(bytes>1048576)return;input+=chunk;}
 const event=normalize(provider,JSON.parse(input));if(!event)return;
 const dir=process.env.PMD_AGENTS_REGISTRY||join(homedir(),'.pmd-agents','instances');
 await sendEvent(dir,event,process.env.PMD_AGENTS_INSTANCE);
}
const deadline=setTimeout(()=>process.exit(0),1500);
main().catch(()=>{}).finally(()=>{clearTimeout(deadline);process.exit(0);});
