import {terrains,canStand,segment} from './navigation';
import type {Animation,DungeonData,MoveData,Point} from 'dungeon-engine/dungeon';
import type {GameTypes} from './gamedata';
import type {MenuArt} from './menu';
/** `form` and `dex` identify a SpriteCollab form; `shadow` is AnimData's ShadowSize (0 small, 1 medium, 2 large). */
export interface Species {id:string;name:string;portrait:string;artists:string[];portraitCredits:string[];element?:string;dex?:number;form?:{path:string;label:string};shadow?:number;portraitFrom?:string;animations:Record<string,Animation>}
export interface MapLayer {file:string;x:number;y:number;w:number;h:number;frames:number;frameMs?:number;durations?:number[];credit:string}
export interface SceneMap {id:string;name:string;subtitle:string;file:string;width:number;height:number;credit:string;layers?:MapLayer[]}
export interface Pack {version:number;sprites:Species[];wild?:Species[];dummy?:Species;maps:SceneMap[];moves?:MoveData;movesError?:string;dungeons?:DungeonData;dungeonsError?:string;ui?:MenuArt;uiError?:string;types?:GameTypes}
export const polygon=terrains.meadow.ground;
export const slots=terrains.meadow.stations;
export const walkable=(p:Point)=>canStand(p,terrains.meadow);
export const clearPath=(a:Point,b:Point)=>segment(a,b,terrains.meadow);
