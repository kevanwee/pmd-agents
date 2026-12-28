export const COLOURS=['blue','red','yellow','pink','green'] as const;
export type Colour=typeof COLOURS[number];
const POINTERS=['cursor','spent','left','right','down','brackets','star','mail','orb'] as const;
export type Picture=`window-${Colour}`|`choice-${Colour}`|typeof POINTERS[number];
export const PICTURES:readonly Picture[]=[...COLOURS.flatMap(colour=>[`window-${colour}`,`choice-${colour}`] as const),...POINTERS];
export interface MenuPicture {file:string;width:number;height:number}
export interface MenuArt {version:1;credit:string;font:string;pictures:Record<Picture,MenuPicture>}
const LARGEST=64,size=(value:unknown)=>Number.isInteger(value)&&(value as number)>0&&(value as number)<=LARGEST;
export function parseMenu(value:unknown):MenuArt{
 const art=value as MenuArt;
 if(art?.version!==1||typeof art.credit!=='string'||typeof art.font!=='string'||!art.pictures)throw Error('Unsupported menu artwork');
 for(const name of PICTURES){const picture=art.pictures[name];if(typeof picture?.file!=='string'||!size(picture.width)||!size(picture.height))throw Error('Missing or invalid picture '+name);}
 return art;
}
