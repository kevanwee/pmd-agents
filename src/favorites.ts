/** Favourites: an ordered list of Pokédex form ids the guild spawns first. Pure, so the host and tests share it. */
const ID=/^[a-z0-9-]{1,48}$/;
export const MAX_FAVORITES=200;

/** A clean favourites list: known id shape, no repeats, original order kept. */
export function sanitizeFavorites(value:unknown):string[]{
 if(!Array.isArray(value))return [];
 const out:string[]=[];
 for(const id of value)if(typeof id==='string'&&ID.test(id)&&!out.includes(id)&&out.length<MAX_FAVORITES)out.push(id);
 return out;
}

export type SpeciesByForm=ReadonlyMap<string,string|number>;

export function pickSpawn(favorites:readonly string[],pack:SpeciesByForm,formsInUse:Iterable<string>,random:()=>number=Math.random):string|undefined{
 const usedForms=new Set(formsInUse),usedSpecies=new Set([...usedForms].map(form=>pack.get(form)));
 const forms=[...pack.keys()],ofUnusedSpecies=forms.filter(form=>!usedSpecies.has(pack.get(form)));
 const favorite=favorites.find(form=>ofUnusedSpecies.includes(form));if(favorite)return favorite;
 const pool=[ofUnusedSpecies,forms.filter(form=>!usedForms.has(form)),forms].find(candidates=>candidates.length);
 return pool?.[Math.min(pool.length-1,Math.floor(random()*pool.length))];
}

const hasUnusedSpecies=(pack:SpeciesByForm,forms:readonly string[])=>new Set(forms.map(form=>pack.get(form))).size<new Set(pack.values()).size;

export function assignSpawns(active:readonly string[],assignments:Record<string,string>,favorites:readonly string[],pack:SpeciesByForm,mayReturn:(id:string)=>boolean=()=>false,random:()=>number=Math.random):boolean{
 const held=(ids:readonly string[])=>ids.map(id=>assignments[id]).filter(form=>pack.has(form));
 const newAgents=active.filter(id=>!pack.has(assignments[id]));
 const away=Object.keys(assignments).filter(id=>!active.includes(id)&&mayReturn(id));
 for(const id of newAgents){
  const onTeam=held(active);
  let reserved=held(away);
  while(reserved.length&&!hasUnusedSpecies(pack,[...onTeam,...reserved]))reserved=reserved.slice(1);
  const form=pickSpawn(favorites,pack,[...onTeam,...reserved],random);if(!form)return false;
  assignments[id]=form;
 }
 return newAgents.length>0;
}
