import type {MenuArt} from '../menu';
export const MENU_FONT='Rescue,Pixelify,monospace';
export function applyTheme(menu:MenuArt|undefined,assetBase:string){
 if(!menu)return;
 const source=(file:string)=>'url("'+new URL(assetBase+file,document.baseURI).href+'")';
 for(const [name,{file}] of Object.entries(menu.pictures))document.documentElement.style.setProperty('--'+name,source(file));
 document.fonts.add(new FontFace('Rescue',source(menu.font)));
 document.body.classList.add('rescue');
}
