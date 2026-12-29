import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {loadPack} from '../src/assets.ts';
import {loadCast} from '../src/wild.ts';
const VSCODE_DEFAULTS='@layer vscode-default{body{overscroll-behavior-x:none;background-color:transparent;color:#cccccc;font-family:"Segoe WPC","Segoe UI",sans-serif;font-weight:normal;font-size:13px;margin:0;padding:0 20px}img,video{max-width:100%;max-height:100%}a{color:#4daafc}a:hover{color:#4daafc}a:focus,input:focus,select:focus,textarea:focus{outline:1px solid -webkit-focus-ring-color;outline-offset:-1px}::-webkit-scrollbar{width:10px;height:10px}}';
const root=resolve('.');
const port=Number(process.env.PMD_PREVIEW_PORT||5188);
const server=createServer(async(req,res)=>{
 try{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/'){
   let pack;try{pack=await loadPack('assets/local');}catch{}
   if(pack&&process.env.PMD_PREVIEW_DUNGEONS==='off'){delete pack.dungeons;delete pack.wild;}
   if(pack?.dungeons)pack.wild=[...new Map((await Promise.all(pack.dungeons.dungeons.map(d=>loadCast(resolve('assets/local'),d.wild,1)))).flat().map(s=>[s.id,s])).values()];
   const boot={pack,assetBase:'/assets/local/',mode:'preview',agents:[],clients:[]};
   res.setHeader('Content-Type','text/html');
   res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+VSCODE_DEFAULTS+'</style><link rel="stylesheet" href="/media/style.css"><style>@font-face{font-family:Pixelify;src:url("/assets/local/PixelifySans.woff2")}</style></head><body><div id="app"></div><script>window.PMD_BOOT='+JSON.stringify(boot).replaceAll('<','\\u003c')+'</script><script src="/media/app.js"></script></body></html>');return;
  }
  const file=resolve(root,'.'+decodeURIComponent(pathname));
  if(!file.startsWith(root+sep)||!['/media/','/assets/local/'].some(p=>pathname.startsWith(p))){res.writeHead(404).end();return;}
  const mime={'.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2','.json':'application/json'};
  res.setHeader('Content-Type',mime[extname(file)]||'application/octet-stream');res.end(await readFile(file));
 }catch{res.writeHead(404).end();}
});
server.listen(port,'127.0.0.1',()=>console.log('PMD replay preview: http://127.0.0.1:'+server.address().port));
