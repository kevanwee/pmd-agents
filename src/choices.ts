export interface Shell {name:string;pid:number;editor:number}
export interface LinkMatches {certain:Record<string,string>;likely:Record<string,string>}
export function matchLinks(kept:Record<string,Shell>,open:ReadonlyMap<string,Shell>):LinkMatches{
 const matches:LinkMatches={certain:{},likely:{}},shells=[...open];
 for(const [agent,shell] of Object.entries(kept)){
  const same=shells.find(([,{pid,editor}])=>pid===shell.pid&&editor===shell.editor),namesakes=shells.filter(([,{name}])=>name===shell.name);
  if(same)matches.certain[agent]=same[0];
  else if(namesakes.length===1)matches.likely[agent]=namesakes[0]![0];
 }
 return matches;
}
