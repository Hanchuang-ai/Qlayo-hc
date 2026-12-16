import {registerProjectExtension} from './project-extras';
import {MAX_FLAT_TABLE_ROWS} from './project-limits';
import type {RoofDesign} from './roof-project';

export const initialLayoutDefaults={tableRows:2,maxColumns:18,tilt:20,gap:.6};
export type ProjectLayoutDefaults=typeof initialLayoutDefaults & {
 alignEnds?:boolean;
 excludeDetachedSingles?:boolean;
};
declare module './project-extras' {interface ProjectExtras {layoutDefaults?:ProjectLayoutDefaults}}
export function applyGlobalLayoutSwitches(r:RoofDesign,defaults?:ProjectLayoutDefaults):RoofDesign{
 if(!defaults||r.carport||r.shadingOnly)return r;
 const {alignEnds,excludeDetachedSingles}=defaults;
 const options=r.layoutOptions;
 const canAlign=!r.pitch&&r.moduleSpec.kind!=='lightweight';
 const nextAlign=alignEnds!==undefined?(canAlign&&alignEnds?true:undefined):!canAlign&&options.alignEnds?undefined:options.alignEnds;
 const nextSingles=excludeDetachedSingles!==undefined?(excludeDetachedSingles?true:undefined):options.excludeDetachedSingles;
 if(options.alignEnds===nextAlign&&options.excludeDetachedSingles===nextSingles)return r;
 return {...r,layoutOptions:{...options,alignEnds:nextAlign,excludeDetachedSingles:nextSingles}};
}
export function legacyGlobalSwitches(roofs:readonly RoofDesign[]){
 const singleEligible=roofs.filter(r=>!r.carport&&!r.shadingOnly);
 const alignEligible=singleEligible.filter(r=>!r.pitch&&r.moduleSpec.kind!=='lightweight');
 return {
  alignEnds:alignEligible.length>0&&alignEligible.every(r=>!!r.layoutOptions.alignEnds),
  excludeDetachedSingles:singleEligible.length>0&&singleEligible.every(r=>!!r.layoutOptions.excludeDetachedSingles),
 };
}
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
