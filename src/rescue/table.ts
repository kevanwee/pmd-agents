export function rowsOf(csv:string):Record<string,string>[]{
 const [head,...lines]=csv.trim().split(/\r?\n/),names=head.split(',');
 return lines.map(line=>{const cells=line.split(',');return Object.fromEntries(names.map((name,n)=>[name,cells[n]]));});
}
export const dexKey=(dex:number)=>String(dex).padStart(4,'0');
export const listIn=<T>(value:T[]|Record<string,T[]>)=>Array.isArray(value)?value:Object.values(value)[0];
