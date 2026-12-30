import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {connect,createServer,type AddressInfo,type Socket} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {guildAddress,guildSecret,Link,LONGEST,proofOf,SILENCE} from '../src/link';
const secret='ab'.repeat(32);
const until=async(holds:()=>unknown,why:string,limit=6000)=>{const end=Date.now()+limit;while(!holds()&&Date.now()<end)await delay(5);assert.ok(holds(),why);};
function windows(t:TestContext,address=guildAddress(secret,'1.2.0',randomUUID())!){
 const all:Link[]=[];t.after(()=>Promise.all(all.map(link=>link.close())));
 const open=(id:string,accepts=(_:unknown)=>true)=>{
  const heard:unknown[]=[],events:string[]=[];
  const link=new Link(address,secret,id,{host:()=>events.push('host'),guest:()=>events.push('guest'),lost:()=>events.push('lost'),alone:()=>events.push('alone'),silent:silent=>events.push(silent?'silent':'speaks'),fromHost:message=>heard.push(message),fromWindow:(from,message)=>{heard.push([from,message]);return accepts(message);},left:from=>events.push('left '+from)});
  all.push(link);link.start();return {link,heard,events};
 };
 const door=()=>new Promise<string>((resolve,reject)=>{let text='';connect(address).setEncoding('utf8').on('data',part=>{text+=part;}).on('error',reject).on('close',()=>resolve(text));});
 const raw=async()=>{const socket=connect(JSON.parse(await door()).port,'127.0.0.1');let closed=false;socket.on('close',()=>{closed=true;}).on('error',()=>{}).setEncoding('utf8');
  const {challenge}=JSON.parse(await new Promise<string>(resolve=>socket.once('data',resolve)));socket.resume();
  const greeting=(id:string,changes:Record<string,unknown>={})=>({type:'hello',id,challenge:'ef'.repeat(32),proof:proofOf(secret,address,'window',challenge,id),...changes});
  return {socket,greeting,challenge,closed:()=>closed};
 };
 return {open,raw,door,address};
}
const say=(socket:Socket,message:unknown)=>socket.write(JSON.stringify(message)+'\n');
test('one window hosts, and messages go both ways in order',async t=>{
 const {open}=windows(t),one=open('one');await until(()=>one.link.role,'no role');const two=open('two'),three=open('three');
 await until(()=>two.link.role&&three.link.role,'nobody joined');assert.deepEqual([one,two,three].map(({link})=>link.role),['host','guest','guest']);
 for(let n=0;n<50;n++)two.link.ask({n});one.link.everyone({text:'ümlaut\n'});one.link.tell('three',{only:3});
 await until(()=>one.heard.length===50&&two.heard.length===1&&three.heard.length===2,'messages are missing');
 assert.deepEqual(one.heard.map(([from,{n}]:any)=>from+n),Array.from({length:50},(_,n)=>'two'+n));assert.deepEqual(two.heard,[{text:'ümlaut\n'}]);assert.deepEqual(three.heard,[{text:'ümlaut\n'},{only:3}]);
});
test('when the host closes, its farewell arrives and exactly one other hosts',async t=>{
 const {open}=windows(t),one=open('one');await until(()=>one.link.role,'no role');const two=open('two'),three=open('three');await until(()=>two.link.role&&three.link.role,'nobody joined');
 await one.link.close({bye:true});await until(()=>two.link.role&&three.link.role&&(two.link.role!==three.link.role),'nobody took over');
 for(const {heard,events} of [two,three]){assert.deepEqual(heard,[{bye:true}]);assert.deepEqual(events.slice(0,2),['guest','lost']);assert.equal(events.length,3);}
 const [host,guest]=two.link.role==='host'?[two,three]:[three,two];guest.link.ask('hello');await until(()=>host.heard.length===2,'the new host hears nobody');
 await guest.link.close();await until(()=>host.events.some(event=>event.startsWith('left')),'the host did not notice');
});
test('strangers and senders of nonsense are disconnected, the others stay',async t=>{
 const {open,raw}=windows(t),host=open('one',message=>message!=='nonsense');await until(()=>host.link.role,'no role');const guest=open('two');await until(()=>guest.link.role,'nobody joined');
 const earlier=(await raw()).greeting('three').proof,changes:[Record<string,unknown>,...unknown[]][]=[[{proof:'cd'.repeat(32)}],[{proof:'short'}],[{proof:earlier}],[{type:'report'}],[{id:5}],[{id:'four'}],[{challenge:5}],[{},'nonsense']];
 for(const [change,...rest] of changes){const {socket,greeting,closed}=await raw();for(const message of [greeting('three',change),...rest])say(socket,message);await until(closed,'still connected: '+JSON.stringify([change,...rest]));}
 const broken=await raw();broken.socket.write('{"type":\n');await until(broken.closed,'broken text was accepted');
 const endless=await raw();say(endless.socket,endless.greeting('three'));endless.socket.write('x'.repeat(LONGEST+10));await until(endless.closed,'an endless line was accepted');
 const mute=await raw();await until(mute.closed,'a connection without a greeting stayed open');
 assert.deepEqual(host.heard,[['three','nonsense']]);guest.link.ask('fine');await until(()=>host.heard.length===2,'the guest was disconnected too');
});
test('the name that others can see gives away nothing but the local port',async t=>{
 const {open,door}=windows(t),host=open('one');await until(()=>host.link.role,'no role');
 assert.match(await door(),/^\{"port":\d+\}\n$/);assert.deepEqual(host.heard,[]);assert.deepEqual(host.link.connected,[]);
});
test('a program that takes the guild\'s name learns no secret and is not believed',async t=>{
 const {open,address}=windows(t);let heard='',joined=0;
 const impostor=createServer(socket=>{joined++;socket.on('error',()=>{}).setEncoding('utf8').on('data',text=>{heard+=text;say(socket,{type:'welcome',proof:JSON.parse(String(text)).proof??'0'.repeat(64)});say(socket,{type:'team',state:{}});});say(socket,{challenge:'ef'.repeat(32)});});
 await new Promise<void>(resolve=>impostor.listen(0,'127.0.0.1',resolve));
 const door=createServer(socket=>socket.on('error',()=>{}).end(JSON.stringify({port:(impostor.address() as AddressInfo).port})+'\n'));await new Promise<void>(resolve=>door.listen(address,resolve));
 t.after(()=>{impostor.close();door.close();});
 const window=open('one');await until(()=>joined>1&&heard.includes('hello'),'did not try to join');
 assert.ok(!heard.includes(secret),'the secret was sent');assert.deepEqual([window.link.role,window.events.includes('guest'),window.heard],[undefined,false,[]]);
});
test('other versions, artwork folders and secrets have a guild of their own',()=>{
 const addresses=[guildAddress(secret,'1.2.0','C:/a'),guildAddress(secret,'1.2.1','C:/a'),guildAddress(secret,'1.2.0','C:/b'),guildAddress('cd'.repeat(32),'1.2.0','C:/a')];
 assert.equal(new Set(addresses).size,4);assert.ok(addresses.every(address=>!address!.includes(secret)));
});
test('a host that falls silent is noticed, and so is its return',async t=>{
 const {open}=windows(t),host=open('one');await until(()=>host.link.role,'no role');const guest=open('two');await until(()=>guest.link.role,'nobody joined');
 host.link.everyone(1);await delay(SILENCE-500);assert.deepEqual(guest.events,['guest']);await until(()=>guest.events.includes('silent'),'silence was not noticed');
 host.link.everyone(2);await until(()=>guest.events.includes('speaks'),'the return was not noticed');assert.equal(guest.link.role,'guest');
});
test('a window that does not read gets fewer pictures instead of a growing queue',async t=>{
 const {open,raw}=windows(t),host=open('one');await until(()=>host.link.role,'no role');
 const slow=await raw();say(slow.socket,slow.greeting('slow'));slow.socket.pause();await until(()=>host.link.connected.includes('slow'),'not joined');
 const picture={text:'x'.repeat(100_000)};for(let n=0;n<200;n++)host.link.some(['slow'],picture);
 assert.ok(host.link.queued('slow')<2_000_000,'queued '+host.link.queued('slow'));
 let heard='';slow.socket.setEncoding('utf8');slow.socket.on('data',text=>{heard=(heard+text).slice(-1000);});slow.socket.resume();
 await until(()=>host.link.queued('slow')===0,'the queue stays');host.link.some(['slow'],{last:true});await until(()=>heard.includes('"last":true'),'no pictures after it reads again');
});
test('a window that can neither host nor join works alone',async t=>{
 const {open}=windows(t,join(tmpdir(),'no','such','place'));const {events}=open('one');await until(()=>events.length,'waits for ever');assert.deepEqual(events,['alone']);
});
test('the secret is made once and kept',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'pmd-secret-'));t.after(()=>rm(directory,{recursive:true}));
 const made=await Promise.all(Array.from({length:5},()=>guildSecret(directory)));
 assert.match(made[0],/^[a-f0-9]{64}$/);assert.equal(new Set([...made,await guildSecret(directory)]).size,1);assert.deepEqual(await readdir(directory),['guild.key']);
});
