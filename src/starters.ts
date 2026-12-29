import roster from '../assets/roster.json';
import {cachedFetch,importSpecies,together,RAW,type ImportRequest} from './importer';
import type {Workshop} from './rescue/workshop';
import type {Species} from './world';
const TOGETHER=4,FONT='https://raw.githubusercontent.com/eifetx/Pixelify-Sans/39df74aba80df8157546034b878e8be1eb565ced/';
const FONT_FILES=[['fonts/webfonts/PixelifySans-Regular.woff2','PixelifySans.woff2','bb28dc5142ee7882fa4e66f787f76a6d6abb697dc644a4ce2cf46182c642a152'],['OFL.txt','PixelifySans-OFL.txt','b66ba46f511a851ab09998b5a5a9fdbb102545a3864cb993095e1745996873a7']];
const starters:ImportRequest[]=roster.map(({name,number,element})=>({id:name.toLowerCase(),name,dex:Number(number.split('/')[0]),path:number,label:'Normal',element}));
export const isStarter=(id:string)=>starters.some(starter=>starter.id===id);
const SUBSTITUTE:ImportRequest={id:'substitute',name:'Substitute',dex:0,path:'0000/0001',label:'Normal',dummy:true};
export async function addStarters(shop:Workshop){
 shop.expect(starters.length+1);
 const names=await shop.text(RAW+'spritebot_credits.txt','spritebot_credits.txt','Unmodified'),get=cachedFetch(shop.root,rel=>shop.download(RAW+rel)),made=new Map<string,Species>();
 await shop.source(RAW+'LICENSE.md','LICENSE.md','Unmodified');
 for(const [path,file,sha256] of FONT_FILES){
  await shop.keep(file,await shop.download(FONT+path),FONT+path,'Unmodified');
  if(shop.receipts.at(-1)!.sha256!==sha256)throw Error('Unexpected download for '+file);
 }
 await together([SUBSTITUTE,...starters],TOGETHER,async request=>{
  const {species,files,written}=await importSpecies(request,get,names);
  for(const [file,bytes] of Object.entries(written))await shop.write(file,bytes);
  shop.receipts.push(...files);made.set(species.id,species);shop.finish();
 });
 return {sprites:starters.map(({id})=>made.get(id)!),dummy:made.get(SUBSTITUTE.id)!};
}
