import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {connect,createServer,type AddressInfo,type Server,type Socket} from 'node:net';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {atomicWrite} from './storage';
export interface LinkEvents {host():void;guest():void;lost():void;alone():void;silent(silent:boolean):void;fromHost(message:unknown):void;fromWindow(id:string,message:unknown):boolean;left(id:string):void}
export const LONGEST=2*1024*1024,SILENCE=4000;
const GREETING_TIME=2000,RETRY=25,ALONE_AFTER=3000,RETRY_ALONE=4000,FAREWELL_TIME=500,PATIENCE=1024*1024,STUCK=8*1024*1024;
const SECRET=/^[a-f0-9]{64}$/,WINDOW=/^[a-zA-Z0-9-]{1,64}$/;
export async function guildSecret(directory:string):Promise<string>{
 const file=join(directory,'guild.key'),made=randomBytes(32).toString('hex');
 await mkdir(directory,{recursive:true,mode:0o700});
 try{await writeFile(file,made,{flag:'wx',mode:0o600});return made;}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
 for(let tries=0;tries<40;tries++){const kept=await readFile(file,'utf8').catch(()=>'');if(SECRET.test(kept))return kept;await delay(25);}
 await atomicWrite(file,made);return made;
}
export function guildAddress(secret:string,version:string,artwork:string):string|undefined{
 const name='pmd-agents-'+createHash('sha256').update(JSON.stringify([secret,version,artwork])).digest('hex').slice(0,32);
 return process.platform==='win32'?'\\\\.\\pipe\\'+name:process.platform==='linux'?'\0'+name:undefined;
}
export const proofOf=(secret:string,address:string,role:'host'|'window',challenge:string,id:string)=>createHmac('sha256',secret).update(JSON.stringify([address,role,challenge,id])).digest('hex');
const matches=(proof:unknown,expected:string)=>typeof proof==='string'&&SECRET.test(proof)&&timingSafeEqual(Buffer.from(proof),Buffer.from(expected));
const newChallenge=()=>randomBytes(32).toString('hex'),isChallenge=(value:unknown):value is string=>typeof value==='string'&&SECRET.test(value);
interface Greeting {type?:unknown;id?:unknown;challenge?:unknown;proof?:unknown}
function listen(socket:Socket,receive:(message:unknown)=>void){
 let rest='';socket.setEncoding('utf8');
 socket.on('data',text=>{
  const lines=(rest+text).split('\n');rest=lines.pop()!;
  if(rest.length>LONGEST||lines.some(line=>line.length>LONGEST)){socket.destroy();return;}
  for(const line of lines){
   if(socket.destroyed)return;
   let message:unknown;try{message=JSON.parse(line);}catch{socket.destroy();return;}
   receive(message);
  }
 });
 socket.on('error',()=>socket.destroy());
}
const line=(message:unknown)=>JSON.stringify(message)+'\n';
export class Link {
 role?:'host'|'guest';
 private door?:Server;private server?:Server;private socket?:Socket;private readonly windows=new Map<string,Socket>();private readonly strangers=new Set<Socket>();
 private closed=false;private failingSince?:number;private aloneTold=false;private retrying?:ReturnType<typeof setTimeout>;private silence?:ReturnType<typeof setTimeout>;private isSilent=false;
 constructor(private readonly address:string,private readonly secret:string,private readonly id:string,private readonly events:LinkEvents){}
 get connected(){return [...this.windows.keys()];}
 queued(id:string){return this.windows.get(id)?.writableLength??0;}
 start(){
  if(this.closed)return;
  const door=createServer(socket=>this.showTheWay(socket)),taken=(error:Error)=>{if((error as NodeJS.ErrnoException).code==='EADDRINUSE')this.findHost();else this.retry();};
  door.once('error',taken);
  door.listen(this.address,()=>{
   door.off('error',taken).on('error',()=>{});
   const server=createServer(socket=>this.greet(socket));server.once('error',()=>{door.close();this.retry();});
   server.listen(0,'127.0.0.1',()=>{
    if(this.closed){door.close();server.close();return;}
    this.door=door;this.server=server;for(const socket of this.strangers)this.showTheWay(socket);
    this.found('host');this.events.host();
   });
  });
 }
 ask(message:unknown){this.socket?.write(line(message));}
 tell(id:string,message:unknown){this.some([id],message,false);}
 everyone(message:unknown){this.some(this.connected,message,false);}
 async close(farewell?:unknown){
  if(this.closed)return;
  if(farewell!==undefined)this.everyone(farewell);
  this.closed=true;clearTimeout(this.retrying);clearTimeout(this.silence);
  const open=[...this.windows.values(),...this.strangers,...this.socket?[this.socket]:[]];
  const ended=Promise.all([...open.map(socket=>new Promise<void>(resolve=>{if(socket.destroyed)resolve();else socket.once('close',()=>resolve()).end();})),...[this.door,this.server].flatMap(server=>server?[new Promise<void>(resolve=>server.close(()=>resolve()))]:[])]);
  const timer=setTimeout(()=>{for(const socket of open)socket.destroy();},FAREWELL_TIME);
  await ended;clearTimeout(timer);this.role=undefined;
 }
 some(ids:string[],message:unknown,skippable=true){
  let text:string|undefined;
  for(const id of ids){
   const socket=this.windows.get(id);if(!socket||skippable&&socket.writableLength>PATIENCE)continue;
   if(socket.writableLength>STUCK){socket.destroy();continue;}
   socket.write(text??=line(message));
  }
 }
 private found(role:'host'|'guest'){this.role=role;this.failingSince=undefined;this.aloneTold=false;}
 private retry(){
  if(this.closed)return;
  this.failingSince??=Date.now();
  if(!this.aloneTold&&Date.now()-this.failingSince>=ALONE_AFTER){this.aloneTold=true;this.events.alone();}
  this.retrying=setTimeout(()=>this.start(),this.aloneTold?RETRY_ALONE:RETRY);
 }
 private showTheWay(socket:Socket){
  this.strangers.add(socket);socket.on('error',()=>socket.destroy()).once('close',()=>this.strangers.delete(socket));
  if(!this.server)return;
  socket.end(line({port:(this.server.address() as AddressInfo).port}));setTimeout(()=>socket.destroy(),GREETING_TIME).unref();
 }
 private findHost(){
  if(this.closed)return;
  const socket=connect(this.address),timer=setTimeout(()=>socket.destroy(),GREETING_TIME);let port:unknown;this.socket=socket;
  listen(socket,message=>{port=(message as {port?:unknown}|null)?.port;socket.end();});
  socket.once('close',()=>{clearTimeout(timer);this.socket=undefined;if(Number.isInteger(port)&&!this.closed)this.join(port as number);else this.retry();});
 }
 private join(port:number){
  const socket=connect(port,'127.0.0.1'),timer=setTimeout(()=>socket.destroy(),GREETING_TIME);this.socket=socket;
  const {address,secret,id}=this,challenge=newChallenge();let greeted=false;
  listen(socket,message=>{
   if(this.role==='guest'){this.hear();this.events.fromHost(message);return;}
   const greeting=message as Greeting|null;
   if(!greeted&&isChallenge(greeting?.challenge)){greeted=true;socket.write(line({type:'hello',id,challenge,proof:proofOf(secret,address,'window',greeting.challenge,id)}));return;}
   if(!greeted||!matches(greeting?.proof,proofOf(secret,address,'host',challenge,id))){socket.destroy();return;}
   clearTimeout(timer);this.found('guest');this.hear();this.events.guest();
  });
  socket.once('close',()=>{
   clearTimeout(timer);clearTimeout(this.silence);this.isSilent=false;this.socket=undefined;
   const joined=this.role==='guest';this.role=undefined;
   if(this.closed)return;
   if(joined){this.events.lost();this.start();}else this.retry();
  });
 }
 private hear(){
  clearTimeout(this.silence);if(this.isSilent){this.isSilent=false;this.events.silent(false);}
  this.silence=setTimeout(()=>{this.isSilent=true;this.events.silent(true);},SILENCE);
 }
 private greet(socket:Socket){
  const {address,secret}=this,challenge=newChallenge();let id:string|undefined;const timer=setTimeout(()=>socket.destroy(),GREETING_TIME);this.strangers.add(socket);
  listen(socket,message=>{
   if(id!==undefined){if(!this.events.fromWindow(id,message))socket.destroy();return;}
   const hello=message as Greeting|null;
   if(hello?.type!=='hello'||typeof hello.id!=='string'||!WINDOW.test(hello.id)||!isChallenge(hello.challenge)||!matches(hello.proof,proofOf(secret,address,'window',challenge,hello.id))){socket.destroy();return;}
   clearTimeout(timer);this.strangers.delete(socket);id=hello.id;this.windows.get(id)?.destroy();this.windows.set(id,socket);
   socket.write(line({type:'welcome',proof:proofOf(secret,address,'host',hello.challenge,id)}));
  });
  socket.write(line({challenge}));
  socket.once('close',()=>{
   clearTimeout(timer);this.strangers.delete(socket);
   if(id!==undefined&&this.windows.get(id)===socket){this.windows.delete(id);if(!this.closed)this.events.left(id);}
  });
 }
}
