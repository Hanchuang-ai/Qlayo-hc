import { MAX_PROJECT_PANELS } from './project-limits';
import {defaultModule,initial,overlaps,validModule,type ModuleSpec,type Obstacle,type Point,type PVArray} from './domain';
import {MIN_ROOF_SIDE,MAX_ROOF_SIDE} from './roof-limits';
import {tx} from './i18n';
import {solarCanopyLayout,validSolarCanopy,type SolarCanopy,type SolarCanopyOptions} from './solar-canopy';
import type {RoofDesign} from './roof-project';
import type {Footprint} from './polygon';
export type CarportOptions={double:boolean;percent:number;clearance:number;startEnd?:'start'|'end';slopeSign?:1|-1;frame?:'curved';panelOrientation?:'portrait';referenceLength?:number;canopy?:SolarCanopyOptions};
export const defaultCarport:CarportOptions={double:false,percent:Math.tan(6*Math.PI/180)*100,clearance:2.5};
export const isSolarCanopy=(c:CarportOptions|undefined):c is SolarCanopy=>!!c?.canopy;
export const validCarport=(c:CarportOptions)=>c&&(isSolarCanopy(c)?validSolarCanopy(c):c.canopy===undefined&&(c.referenceLength===undefined||Number.isFinite(c.referenceLength)&&c.referenceLength>=MIN_ROOF_SIDE&&c.referenceLength<=MAX_ROOF_SIDE)&&(c.panelOrientation===undefined||c.panelOrientation==='portrait')&&(c.frame===undefined||c.frame==='curved')&&(c.slopeSign===undefined||c.slopeSign===1||c.slopeSign===-1)&&typeof c.double==='boolean'&&(c.startEnd===undefined||c.startEnd==='start'||c.startEnd==='end')&&Number.isFinite(c.percent)&&c.percent>=0&&c.percent<=30&&Number.isFinite(c.clearance)&&c.clearance>=2&&c.clearance<=10);
// Clear slot between the inner panel edges above the shared gutter.
const DOUBLE_CARPORT_GUTTER_OPENING=.2;
export type CarportLayoutResult={arrays:PVArray[];count:number;capped:boolean;rowGap:number;actual:number;recommended:number;shortened:boolean;/** Table runs vetoed by neighbouring-roof winter shadows. */shadowSkipped:number};
export function carportSpan(c:CarportOptions,m:ModuleSpec){
 const vertical=c.panelOrientation==='portrait';
 const columns=vertical?3:5,across=vertical?m.length:m.width,along=vertical?m.width:m.length;
 const slope=c.percent/100,k=1/Math.hypot(1,slope),wing=(columns*across+(columns-1)*m.gap)*k,centerGap=c.double?DOUBLE_CARPORT_GUTTER_OPENING:0;
 return {slope,wing,centerGap,columns,along,totalWidth:c.double?2*wing+centerGap:wing};
}
/** Fit the rectangular outline to full bands. Keep the original run length for future orientation changes. */
export function fitCarportToModules(region:RoofDesign):RoofDesign{
 const {carport,moduleSpec,roof}=region;
 if(!carport||carport.canopy)return region;
 const portrait=region.layoutOptions.portrait;
 const {along,totalWidth}=carportSpan(carport,moduleSpec);
 const referenceLength=carport.referenceLength??(portrait?roof.depth:roof.width);
 const pitch=along+moduleSpec.gap;
 const count=Math.floor((referenceLength+moduleSpec.gap+1e-7)/pitch);
 const occupied=count*pitch-moduleSpec.gap;
 const run=occupied>=MIN_ROOF_SIDE?Math.min(referenceLength,occupied):referenceLength;
 const width=portrait?totalWidth:run,depth=portrait?run:totalWidth;
 if(width===roof.width&&depth===roof.depth&&carport.referenceLength!==undefined)return region;
 return {...region,carport:{...carport,referenceLength},roof:{...roof,width,depth}};
}

export function snapCarportLength(length:number,module:ModuleSpec,carport:CarportOptions=defaultCarport){
 const pitch=carportSpan(carport,module).along+module.gap;
 const lastGap=carport.panelOrientation==='portrait'&&!carport.canopy?module.gap:0;
 const min=Math.ceil((MIN_ROOF_SIDE+lastGap)/pitch),max=Math.floor((MAX_ROOF_SIDE+lastGap)/pitch);
 return Math.max(min,Math.min(max,Math.round((length+lastGap)/pitch)))*pitch-lastGap;
}
/** Keep the chosen bearing and fit the drawn length to whole module pitches. */
export function snapCarportEnd(start:Point,end:Point,module:ModuleSpec,metersPerPixel:number,carport:CarportOptions=defaultCarport):Point{
 const dx=end.x-start.x,dz=end.z-start.z,distance=Math.hypot(dx,dz)*metersPerPixel;
 if(distance<1e-7)return start;
 const scale=snapCarportLength(distance,module,carport)/distance;
 return {x:start.x+dx*scale,z:start.z+dz*scale};
}
export function carportLayout(roof:Footprint,obstacles:Obstacle[],options:{carport:CarportOptions;module?:ModuleSpec;portrait:boolean;edge:number;gap:number;limit?:number;roofYaw?:number;neighborBlocked?:(array:PVArray)=>boolean}):CarportLayoutResult{
 const {carport:c,edge,gap}=options,m=options.module??defaultModule,limit=options.limit??MAX_PROJECT_PANELS;
 if(isSolarCanopy(c))return {...solarCanopyLayout(roof,obstacles,{...options,carport:c}),shadowSkipped:0};
 if(!validCarport(c)||!validModule(m)||m.kind==='lightweight'||![roof.width,roof.depth,edge,gap].every(Number.isFinite)||roof.width<=0||roof.depth<=0||edge<0||gap<0||!Number.isInteger(limit)||limit<0||limit>MAX_PROJECT_PANELS)throw new Error(tx('车棚须使用标准组件，请检查车棚参数'));
 const {slope,wing,centerGap,columns,along,totalWidth}=carportSpan(c,m);
 const turned=!options.portrait,local=(x:number,z:number)=>turned?{x:-z,z:x}:{x,z};
 const d=turned?roof.width:roof.depth,groupCount=columns*(c.double?2:1);
 const arrays:PVArray[]=[];let count=0,shadowSkipped=0;
 const result=(capped=false):CarportLayoutResult=>({arrays,count,capped,rowGap:0,actual:0,recommended:0,shortened:false,shadowSkipped});
 const signs=c.double?[-1,1]:[c.slopeSign??1];
 const wingAt=(x:number,z:number,sign:number,rows:number):PVArray=>{
  const offset=c.double?sign*(wing+centerGap)/2:0,pos=local(x+offset,z);
  return {...initial,...pos,module:{...m,kind:'standard'},id:`carport-${arrays.length+1}`,name:tx('{0}车棚 {1}',c.double?tx('双排'):tx('单排'),arrays.length+1),rows,columns,connectedRows:true,portrait:c.panelOrientation!=='portrait',azimuth:turned?270:180,tilt:0,mounting:'carport',...(c.frame&&!c.double?{carportFrame:c.frame}:{}),surface:{sx:sign*slope,sz:0,height:-3.5+c.clearance+.25+wing*slope/2}};
 };
 for(const x of [0]){
  let run:number[]=[];
  const flush=()=>{if(!run.length)return;const z=(run[0]+run[run.length-1])/2;
   for(const sign of signs)arrays.push(wingAt(x,z,sign,run.length));
   run=[];
  };
  const direction=c.startEnd==='end'?-1:1;
  for(let distance=along/2;distance+along/2<=d+1e-7;distance+=along+m.gap){
   const z=direction*(-d/2+distance);
   const rect={...local(x,z),width:totalWidth,depth:along,yaw:turned?-Math.PI/2:0};
   const blockedByNeighbor=!!options.neighborBlocked&&signs.some(sign=>options.neighborBlocked!(wingAt(x,z,sign,1)));
   if(obstacles.some(o=>overlaps(rect,o))||blockedByNeighbor){flush();if(blockedByNeighbor)shadowSkipped++;continue;}
   if(count+groupCount>limit){flush();return result(true);}
   run.push(z);count+=groupCount;
  }
  flush();
 }
 return result();
}

export function carportBoundary(roof:{width:number;depth:number},carport:CarportOptions|undefined,portrait:boolean){
 return carport&&!carport.canopy ? {...roof,...(portrait?{width:Infinity}:{depth:Infinity})} : roof;
}

/** Constrain carport outline dragging to whole module pitches along length and fixed module span across width. */
export function resizeCarportBounds(
 left:number,right:number,top:number,bottom:number,
 index:number,edge:boolean,
 carport:CarportOptions,module:ModuleSpec,portrait:boolean
){
 const span=carportSpan(carport,module).totalWidth;
 if(portrait){
  const dragTop=edge?index===0:index===0||index===1;
  const dragBottom=edge?index===2:index===2||index===3;
  const length=snapCarportLength(bottom-top,module,carport);
  if(dragTop&&!dragBottom)top=bottom-length;
  else if(dragBottom&&!dragTop)bottom=top+length;
  else{const mid=(top+bottom)/2;top=mid-length/2;bottom=mid+length/2;}
  left=-span/2;right=span/2;
 }else{
  const dragLeft=edge?index===3:index===0||index===3;
  const dragRight=edge?index===1:index===1||index===2;
  const length=snapCarportLength(right-left,module,carport);
  if(dragLeft&&!dragRight)left=right-length;
  else if(dragRight&&!dragLeft)right=left+length;
  else{const mid=(left+right)/2;left=mid-length/2;right=mid+length/2;}
  top=-span/2;bottom=span/2;
 }
 return {left,right,top,bottom};
}

export const carportPortrait=(area:{width:number;depth:number})=>area.depth>=area.width;
