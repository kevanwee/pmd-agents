import {agent,report,storage} from './artwork-fixture';
import {guildAddress} from '../src/link';
import {openWindow} from './shared-fixture';
const [artwork,secret,id,file]=process.argv.slice(2);
const agents=()=>report([agent('claude:'+id,'running'),agent('codex:'+id,'delegating',{tools:{one:'delegating'}})]);
const window=openWindow(id,{own:agents(),memory:storage(),file});
window.guild.join(guildAddress(secret,'1.2.0',artwork),secret);window.publish();
setInterval(()=>window.report(agents()),500);
process.on('message',async message=>{
 if(message==='close'){await window.close();process.exit(0);}
 const {state,connection}=window.guild;
 process.send!({connection,floor:state.expedition,assignments:state.assignments,frame:window.pictures.at(-1)??state.stage,agents:state.agents.map(({id})=>id).sort()});
});
process.on('disconnect',()=>process.exit(0));
