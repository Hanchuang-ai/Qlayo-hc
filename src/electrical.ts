import type {RoofDesign} from './roof-project';
import {projectStatistics,type GenerationGroup} from './project-statistics';
import {matchCity} from './location-presets';
import {registerProjectExtension} from './project-extras';
import {tx} from './i18n';

/** 接入电压等级：低压 400V / 高压 10kV。 */
export type VoltageLevel='low'|'high';
declare module './project-extras' {interface ProjectExtras {voltageLevel?:VoltageLevel}}
registerProjectExtension({key:'voltageLevel',blank:()=> 'low',read:raw=>raw==='high'?'high':raw==='low'?'low':undefined,open:v=>v==='high'?'high':'low'});
export const voltageLevels:{level:VoltageLevel;label:string;voltage:string;capacities:number[]}[]=[
 {level:'low',label:tx('低压项目'),voltage:'400V',capacities:[40,50,100,110,150]},
 {level:'high',label:tx('高压项目'),voltage:'10kV',capacities:[196,250,300]},
];
export const voltageLabel=(level:VoltageLevel)=>voltageLevels.find(v=>v.level===level)!.label;
/** 逆变器容配比：组件直流总容量 ÷ 逆变器交流额定容量。 */
export const INVERTER_RATIO=1.15;
/** 光伏发电系统效率 PR。 */
export const PR=0.85;
/** 低压单相交流并网点上限 kW。 */
export const LOW_VOLTAGE_POINT_KW=400;
/** 直流容量不超过交流的倍数。 */
export const DC_AC_LIMIT=1.2;

/** 各省份默认年有效发电小时数（可被城市/用户覆盖）。 */
export const provinceHours:Record<string,number>={
 '北京市':1400,'天津市':1400,'河北省':1400,'山西省':1400,'内蒙古自治区':1600,
 '辽宁省':1350,'吉林省':1350,'黑龙江省':1300,
 '上海市':1250,'江苏省':1250,'浙江省':1200,'安徽省':1250,'福建省':1250,'江西省':1150,'山东省':1400,
 '河南省':1300,'湖北省':1150,'湖南省':1100,'广东省':1200,'广西壮族自治区':1200,'海南省':1300,
 '重庆市':950,'四川省':1100,'贵州省':1050,'云南省':1250,'西藏自治区':1600,
 '陕西省':1300,'甘肃省':1400,'青海省':1550,'宁夏回族自治区':1450,'新疆维吾尔自治区':1500,
};
export const defaultProvinceHours=1250;
export const hoursForProvince=(province?:string)=>province?provinceHours[province]??defaultProvinceHours:defaultProvinceHours;
/** 按项目地址匹配城市 → 省份 → 默认年有效发电小时数。 */
export function hoursForAddress(address:string){
 const city=matchCity(address);
 return hoursForProvince((city as {province?:string}|undefined)?.province);
}

/** 求解逆变器组合：总交流容量 ≥ 所需容量且最贴近，台数尽量少。 */
export function sizeInverters(requiredAC:number,sizes:number[]){
 const sorted=[...sizes].sort((a,b)=>a-b);
 const max=sorted[sorted.length-1];
 // 每个规格最多台数按“所需容量/规格 + 2”封顶，避免无界。
 const cap=Math.ceil(requiredAC/max)+2;
 let best:{total:number;count:number;units:Map<number,number>}|undefined;
 // 有界枚举：对每种规格枚举台数（0..cap），取总交流 ≥ 所需且最贴近、台数最少者。
 const enumerate=(i:number,acc:number,units:Map<number,number>,count:number)=>{
  if(i===sorted.length){
   if(acc>=requiredAC&&(!best||acc<best.total||(acc===best.total&&count<best.count)))best={total:acc,count,units:new Map(units)};
   return;
  }
  const size=sorted[i];
  for(let n=0;n<=cap;n++){
   enumerate(i+1,acc+n*size,new Map(units).set(size,n),count+n);
  }
 };
 enumerate(0,0,new Map(),0);
 if(!best)return {units:[],total:0};
 const units=[...best.units.entries()].filter(([,n])=>n>0).sort((a,b)=>b[0]-a[0]).map(([size,count])=>({size,count}));
 return {units,total:best.total};
}

export type InverterRow={roof:string;dc:number;requiredAC:number;units:{size:number;count:number}[];ac:number;ratio:number};
/** 各屋顶独立配置后汇总。 */
export function inverterSelection(roofs:RoofDesign[],level:VoltageLevel){
 const sizes=voltageLevels.find(v=>v.level===level)!.capacities;
 const rows=projectStatistics(roofs.filter(r=>!r.shadingOnly)).regions.map(r=>{
  const requiredAC=r.capacity/INVERTER_RATIO;
  const {units,total}=sizeInverters(requiredAC,sizes);
  return {roof:r.name,dc:r.capacity,requiredAC,units,ac:total,ratio:total>0?r.capacity/total:0};
 });
 const total:{dc:number;ac:number;count:number;ratio:number}={dc:rows.reduce((s,r)=>s+r.dc,0),ac:rows.reduce((s,r)=>s+r.ac,0),count:rows.reduce((s,r)=>s+r.units.reduce((a,u)=>a+u.count,0),0),ratio:0};
  total.ratio=total.ac>0?total.dc/total.ac:0;
 return {rows,total};
}

export type GridPoint={name:string;ac:number;cabinets:number;perCabinet:number;dc:number;ratio:number;transformer?:{capacity:number;count:number}};
/** 并网点与箱变：低压每点 ≤ 400 kW、不配箱变；高压配升压箱变。 */
export function gridConnection(totalAC:number,totalDC:number,level:VoltageLevel):GridPoint[]{
 const points=level==='low'?Math.max(1,Math.ceil(totalAC/LOW_VOLTAGE_POINT_KW)):Math.max(1,Math.ceil(totalAC/2000));
 const perPoint=totalAC/points;
 const pointsList:GridPoint[]=[];
 for(let i=0;i<points;i++){
  const cabinets=Math.max(1,Math.ceil(perPoint/LOW_VOLTAGE_POINT_KW));
  const g:GridPoint={name:tx('并网点 {0}',i+1),ac:Number(perPoint.toFixed(1)),cabinets,perCabinet:Number((perPoint/cabinets).toFixed(1)),dc:Number((totalDC/points).toFixed(1)),ratio:Number((totalDC/perPoint).toFixed(2))};
  if(level==='high'){
   const kva=transformerCapacities.find(c=>c>=perPoint)??Math.ceil(perPoint/100)*100;
   g.transformer={capacity:kva,count:1};
  }
  pointsList.push(g);
 }
 return pointsList;
}
export const transformerCapacities=[315,400,500,630,800,1000,1250,1600,2000];

export type GenerationYear={year:number;degradation:number;output:number;cumulative:number};
/** 25 年发电量预测：基础年发电量 = 装机 kWp × 年有效小时数 / 10000（万 kWh），PR 85%，衰减逐年递增。 */
export function generation25(capacityKwp:number,hours:number){
 const base=capacityKwp*hours/10000; // 万 kWh
 const years:GenerationYear[]=[];let cumulative=0;
 for(let n=1;n<=25;n++){
  const deg=n===1?0:(0.010+0.003*(n-2));
  const output=base*(1-deg)*PR;
  cumulative+=output;
  years.push({year:n,degradation:deg,output,cumulative});
 }
 const annual=cumulative/25;
 return {base,years,annual,cumulative};
}

/** 系统流程图（低压/高压）。 */
export function flowDiagram(level:VoltageLevel){
 return level==='low'
  ?[tx('光伏阵列区'),tx('逆变器'),tx('并网柜'),tx('企业配电房'),tx('企业用电设备')]
  :[tx('光伏阵列区'),tx('逆变器'),tx('升压箱变'),tx('并网柜'),tx('电网 / 配电房')];
}

export {projectStatistics,type GenerationGroup};
