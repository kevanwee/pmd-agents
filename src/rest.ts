import type {Species} from './world';
export const ASLEEP_AFTER=60000;
const POSES=['Sit','Eat','LookUp','DeepBreath','Pose'],IDLE_TIME=8000,CYCLE=12000;
export function restAction(species:Pick<Species,'animations'>,restingFor:number,seed:number):{action:string;elapsed:number}{
 if(restingFor>=ASLEEP_AFTER)return {action:species.animations.EventSleep?'EventSleep':'Sleep',elapsed:restingFor-ASLEEP_AFTER};
 const poses=POSES.filter(pose=>species.animations[pose]),time=restingFor%CYCLE;
 if(!poses.length)return {action:'Idle',elapsed:restingFor};
 return time<IDLE_TIME?{action:'Idle',elapsed:time}:{action:poses[(Math.floor(restingFor/CYCLE)+seed)%poses.length],elapsed:time-IDLE_TIME};
}
