export interface Memory {get<T>(key:string):T|undefined;update(key:string,value:unknown):PromiseLike<void>}
const CHARACTERS='characters',REMOVED='removed',MOST_REMOVED=512;
const isTerminal=(id:string)=>id.startsWith('terminal:');
export const isChat=(id:string)=>/^(codex|claude):[^:]+$/.test(id);
export class GuildMemory {
 readonly chosen:Record<string,string>;readonly removed:Set<string>;changes=0;
 constructor(private readonly memory:Memory){this.chosen={...this.stored()};this.removed=new Set(memory.get<string[]>(REMOVED));}
 adopt(remembered:Record<string,string>){for(const [id,species] of Object.entries(remembered))this.chosen[id]??=species;}
 refresh(){this.adopt(this.stored());}
 take(chosen:Record<string,string>,removed:string[]){Object.assign(this.chosen,chosen);this.removed.clear();for(const id of removed)this.removed.add(id);this.keep();}
 choose(id:string,species:string){this.chosen[id]=species;this.keep();}
 remove(id:string){this.removed.add(id);this.keepRemoved();}
 restore(id:string,helpers:string[]){for(const one of [id,...helpers])this.removed.delete(one);this.keepRemoved();}
 keep(){this.changes++;void this.memory.update(CHARACTERS,{...this.stored(),...Object.fromEntries(Object.entries(this.chosen).filter(([id])=>!isTerminal(id)))});}
 private keepRemoved(){void this.memory.update(REMOVED,[...this.removed].slice(-MOST_REMOVED));}
 private stored(){return this.memory.get<Record<string,string>>(CHARACTERS)??{};}
}
