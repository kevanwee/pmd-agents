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

export function assignSpawns(active:readonly string[],assignments:Record<string,string>,favorites:readonly string[],pack:SpeciesByForm,keepsPokemon:ReadonlySet<string>=new Set(),random:()=>number=Math.random):boolean{
 const formsInUse=new Set<string>(),speciesInUse=new Set<string|number>(),needsPokemon:string[]=[];
 for(const id of [...active.filter(id=>keepsPokemon.has(id)),...active.filter(id=>!keepsPokemon.has(id))]){
  const form=assignments[id],species=pack.get(form);
  if(species===undefined||speciesInUse.has(species)&&!keepsPokemon.has(id)){needsPokemon.push(id);continue;}
  formsInUse.add(form);speciesInUse.add(species);
 }
 let changed=false;
 for(const id of needsPokemon){
  const form=pickSpawn(favorites,pack,formsInUse,random);if(!form)break;
  assignments[id]=form;formsInUse.add(form);changed=true;
 }
 return changed;
}
