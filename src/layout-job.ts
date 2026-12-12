import {DEFAULT_WORKBENCH_ALIGNMENT} from './auto-layout';
import {roofLayoutEdges,type Edges} from './layout-state';
import {layoutShadowSources,neighborShadowCasters} from './neighbor-shadows';
import {MAX_PROJECT_PANELS} from './project-limits';
import {layoutRoof} from './roof-canopy-layout';
import {geographicYaw,totals,type RoofDesign} from './roof-project';

export type LayoutJob={roofs:RoofDesign[];edges:Edges;activeId?:string};
export type LayoutResult=ReturnType<typeof layoutRoof>;
export type LayoutReply={results:Map<string,LayoutResult>}|{error:string};

// Use one immutable snapshot and a shared panel budget, including for multi-roof layouts.
export function planLayout({roofs,edges,activeId}:LayoutJob){
 const sources=layoutShadowSources(roofs,true);
 let remaining=MAX_PROJECT_PANELS;
 if(activeId!==undefined)remaining-=totals(roofs.filter(r=>r.id!==activeId)).count;
 const results=new Map<string,LayoutResult>();
 for(const r of roofs){
  if(r.shadingOnly||(activeId!==undefined&&r.id!==activeId))continue;
  const options=r.layoutOptions;
  const result=layoutRoof(r,{...options,removeIsolated:true,
   alignment:options.alignment??DEFAULT_WORKBENCH_ALIGNMENT,...roofLayoutEdges(r,edges),
   carport:r.carport,pitch:r.pitch,module:r.moduleSpec,wallHeight:r.wallHeight,
   roofYaw:geographicYaw(r),limit:remaining},neighborShadowCasters(r,sources));
  remaining-=result.count;
  results.set(r.id,result);
 }
 return results;
}
