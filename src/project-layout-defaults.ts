import {registerProjectExtension} from './project-extras';
import {MAX_FLAT_TABLE_ROWS} from './project-limits';

export const initialLayoutDefaults={tableRows:1,maxColumns:18,tilt:20,gap:1};
export type ProjectLayoutDefaults=typeof initialLayoutDefaults & {
 alignEnds?:boolean;
 excludeDetachedSingles?:boolean;
};
declare module './project-extras' {interface ProjectExtras {layoutDefaults?:ProjectLayoutDefaults}}
function readDefaults(raw:unknown){
 const result:ProjectLayoutDefaults={...initialLayoutDefaults};
 if(raw&&typeof raw==='object'){
  for(const key of ['alignEnds','excludeDetachedSingles'] as const){
   const flag=(raw as ProjectLayoutDefaults)[key];
   if(typeof flag==='boolean')result[key]=flag;
  }
  for(const [key,min,max,integer] of [['tableRows',1,MAX_FLAT_TABLE_ROWS,true],['maxColumns',1,100,true],['tilt',0,60,false],['gap',0,20,false]] as const){
   const n=(raw as Partial<ProjectLayoutDefaults>)[key];
   if(typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max&&(!integer||Number.isInteger(n)))result[key]=n;
  }
 }
 return result;
}
registerProjectExtension({key:'layoutDefaults',blank:()=>({...initialLayoutDefaults}),read:readDefaults,open:readDefaults});
