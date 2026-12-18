import {createPortal} from 'react-dom';
import {Fragment,useEffect,type ReactNode} from 'react';
import {footprintArea,signedArea} from './polygon';
import {panelOrientation,projectStatistics} from './project-statistics';
import {defaultModule,type PVArray} from './domain';
import {canopyAreaOnRoof,roofCanopyName} from './roof-canopy';
import {inverterSelection,gridConnection,generation25,flowDiagram,hoursForAddress,INVERTER_RATIO,type VoltageLevel} from './electrical';
import type {RoofDesign} from './roof-project';
import {Icon} from './workbench-ui';
import {useDialog} from './use-dialog';
import {tx} from './i18n';
import './layout-report.css';

type Metrics={count:number;capacity:number;area:number;moduleArea:number};
type RegionMetrics=Metrics&{extra:ReactNode};
type Row=RegionMetrics&{id:string;name:string;type:string;carport:boolean;canopy:boolean;details:{name:string;metrics:RegionMetrics}[]};
export type LayoutReportFormat={
 title:string;className:string;moduleAreaLabel:string;moduleAreaFactor:(a:PVArray)=>number;
 summaryColumn:{label:string;unit:string;value:(m:Metrics)=>string};
 detailColumn:{label:string;className:string;value:(roof:RoofDesign,arrays:PVArray[])=>ReactNode};
 note:string;
};

function summarize(rows:Row[]):Metrics{
 return rows.reduce((total,row)=>({
  count:total.count+row.count,capacity:total.capacity+row.capacity,
  area:total.area+row.area,moduleArea:total.moduleArea+row.moduleArea,
 }),{count:0,capacity:0,area:0,moduleArea:0});
}

/** PVLANE-style numbered section heading with a divider line. */
function Section({num,title}:{num:string;title:string}){
 return <div className="report-section-head"><span className="report-section-num">{num}</span><h2>{title}</h2></div>;
}

export function LayoutReport({name,roofs,pending,onClose,voltageLevel='low',address='',effectImage,reportFormat}:{
 name:string;roofs:RoofDesign[];pending:string[];onClose:()=>void;
 voltageLevel?:VoltageLevel;address?:string;effectImage?:string;reportFormat?:LayoutReportFormat;
}){
 useDialog('.layout-report-dialog',true,onClose);
 // Print/“另存为 PDF” uses document.title as the default file name.
 useEffect(()=>{const previous=document.title;document.title=tx('{0}光伏报告',name.trim()||tx('屋面方案'));return()=>{document.title=previous;};},[name]);
 const activeRoofs=roofs.filter(r=>!r.shadingOnly);
 const regionMetrics=(roof:RoofDesign,arrays:PVArray[],area:number):RegionMetrics=>{
  let count=0,capacity=0,moduleArea=0;
  for(const a of arrays){
   const module=a.module??defaultModule,quantity=a.rows*a.columns;
   count+=quantity;capacity+=quantity*module.power/1000;
   moduleArea+=quantity*module.width*module.length*(reportFormat?.moduleAreaFactor(a)??panelOrientation(a).projection);
  }
  return {count,capacity,area,moduleArea,extra:reportFormat?.detailColumn.value(roof,arrays)};
 };
 const rows=projectStatistics(activeRoofs).regions.map((r,i):Row=>{
  const roof=activeRoofs[i],area=footprintArea(roof.roof);
  const metrics=(id:string|undefined,area:number)=>regionMetrics(roof,roof.arrays.filter(a=>a.canopyZoneId===id),area);
  const zones=roof.canopyZones?.map((zone,i)=>({
   name:roofCanopyName(i),metrics:metrics(zone.id,Math.abs(signedArea(zone.outline))),
   areaOnRoof:canopyAreaOnRoof(zone,roof.roof),
  }))??[];
  const remaining=Math.max(0,area-zones.reduce((sum,z)=>sum+z.areaOnRoof,0));
  const regionArea=remaining+zones.reduce((sum,z)=>sum+z.metrics.area,0);
  return {id:r.id,name:r.name,type:r.type,carport:r.isCarport,canopy:r.isCanopy,
   ...regionMetrics(roof,roof.arrays,regionArea),details:zones.length?[{name:tx('常规布置'),metrics:metrics(undefined,remaining)},...zones]:[]};
 });
 const groups=[
  {label:tx('屋面小计'),rows:rows.filter(r=>!r.carport)},
  {label:tx('车棚小计'),rows:rows.filter(r=>r.carport&&!r.canopy)},
  {label:tx('光伏棚小计'),rows:rows.filter(r=>r.canopy)},
 ].filter(g=>g.rows.length);
 const total=summarize(rows);
 const columns=[
  {key:'area',label:tx('区域面积'),unit:'㎡'},
  {key:'count',label:tx('组件数量'),unit:tx('块')},
  {key:'capacity',label:tx('装机量'),unit:'kWp'},
  {key:'moduleArea',label:reportFormat?.moduleAreaLabel??tx('光伏占用面积'),unit:'㎡'},
 ] as const;
 const summary=reportFormat?.summaryColumn,detail=reportFormat?.detailColumn;
 const format=(value:Metrics,key:keyof Metrics)=>key==='count'?String(value.count):value[key].toFixed(2);
 const cells=(value:Metrics,extra?:ReactNode)=><>
  {columns.map(c=><td key={c.key}>{format(value,c.key)}</td>)}
  {summary&&<td>{summary.value(value)}</td>}
  {detail&&<td className={detail.className}>{extra??'—'}</td>}
 </>;
 // Electrical scheme: inverter auto-sizing, grid point & transformer, generation simulation, flow diagram.
 const level=voltageLevel;
 const inv=inverterSelection(roofs,level);
 const grid=gridConnection(inv.total.ac,inv.total.dc,level);
 const gen=generation25(total.capacity,hoursForAddress(address));
 const flow=flowDiagram(level);
 const modelText=(u:{size:number;count:number}[])=>u.map(x=>`${x.count}×${x.size}kW`).join(' + ');
 const dateStr=new Date().toLocaleDateString('zh-CN');
 const kpis=[
  {label:tx('屋面区域'),value:String(activeRoofs.length),unit:tx('个')},
  {label:tx('光伏组件'),value:String(total.count),unit:tx('块')},
  {label:tx('装机容量'),value:total.capacity.toFixed(2),unit:'kWp'},
  {label:tx('交流侧容量'),value:inv.total.ac.toFixed(2),unit:'kW'},
  {label:tx('光伏占用面积'),value:total.moduleArea.toFixed(2),unit:'㎡'},
  {label:tx('25 年累计发电量'),value:gen.cumulative.toFixed(2),unit:tx('万 kWh')},
  {label:tx('逆变器'),value:String(inv.total.count),unit:`${tx('台')} / ${tx('容配比')} ${inv.total.ratio.toFixed(2)}`},
 ];
 const flowColors=['#3e8e5a','#3b82d6','#d99a2b','#5c6470','#5c6470'];
 return createPortal(<div className="layout-report-backdrop" onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <section className={['layout-report-dialog',reportFormat?.className].filter(Boolean).join(' ')} role="dialog" aria-modal="true" aria-labelledby="layout-report-title">
   <div className="layout-report-actions">
    <button type="button" className="icon-button" title={tx('打印或另存为 PDF')} aria-label={tx('打印或另存为 PDF')} onClick={()=>window.print()}><Icon name="printer"/></button>
    <button type="button" className="icon-button" aria-label={tx('关闭报告')} title={tx('关闭报告')} onClick={onClose}><Icon name="close"/></button>
   </div>
   <article className="layout-report-sheet">
    <header className="layout-report-head">
     <h1 id="layout-report-title">{reportFormat?.title??`${name} · ${tx('装机量报告')}`}</h1>
     <div className="layout-report-meta">
      <span>{dateStr}</span>
      {pending.length>0&&<span role="status" title={pending.join('、')}>{tx('{0} 个区域待更新 · 按上次布置统计',pending.length)}</span>}
     </div>
    </header>

    <section className="report-section report-section-cover report-effect-break">
     <Section num="一" title={tx('三维布置效果')}/>
     <div className="layout-report-effect">{effectImage?<img src={effectImage} alt={tx('三维布置效果')}/>:<span className="layout-report-effect-empty">{tx('三维效果图生成中…')}</span>}</div>
    </section>

    <section className="report-section">
     <Section num="二" title={tx('项目概况与关键指标')}/>
     <div className="layout-report-kpis">
      {kpis.map(k=><div key={k.label} className="layout-report-kpi"><dt>{k.label}</dt><dd>{k.value}<small>{k.unit}</small></dd></div>)}
     </div>
     <p className="layout-report-note">{tx('屋面面积按实际轮廓及坡面展开面积计算；光伏占用面积为组件投影到屋面上的面积合计。数量与装机量按当前布置统计。此报告用于前期方案估算。')}</p>
     <h3 className="report-subhead">{tx('屋面明细与项目合计')}</h3>
     {groups.length?<div className="layout-report-table"><table>
      <thead><tr><th scope="col">{tx('区域名称')}</th>{columns.map(c=><th scope="col" key={c.key}>{c.label}<small>{c.unit}</small></th>)}{summary&&<th scope="col">{summary.label}<small>{summary.unit}</small></th>}{detail&&<th scope="col">{detail.label}</th>}</tr></thead>
      {groups.map(group=><tbody key={group.label}>
       {groups.length>1&&<tr className="layout-report-subtotal"><th scope="row">{group.label}</th>{cells(summarize(group.rows))}</tr>}
       {group.rows.map(r=><Fragment key={r.id}>
        <tr><th scope="row">{r.name}<small>{r.type}</small></th>{cells(r,r.extra)}</tr>
        {r.details.map(item=><tr className="layout-report-detail" key={item.name}><th scope="row">{item.name}</th>{cells(item.metrics,item.metrics.extra)}</tr>)}
       </Fragment>)}
      </tbody>)}
      <tfoot><tr><th scope="row">{tx('合计')}</th>{cells(total)}</tr></tfoot>
     </table></div>:<p>{tx('暂无区域')}</p>}
     {reportFormat&&<p className="layout-report-area-note">{reportFormat.note}</p>}
    </section>

    <section className="report-section report-keep-together">
     <Section num="三" title={tx('光伏系统图')}/>
     <p className="layout-report-note">{level==='low'?tx('本方案为低压（400V）并网，系统拓扑与连接顺序如下：'):tx('本方案为高压（10kV）并网，经升压箱变接入，系统拓扑如下：')}</p>
     <div className="layout-report-flow">{flow.map((step,i)=><span key={i} className="layout-report-flow-node" style={{borderColor:flowColors[i]??'#5c6470'}}>{i+1}. {step}</span>)}</div>
     <p className="layout-report-note">{tx('上图为并网系统示意，仅表示各环节的层级关系与连接顺序；具体接线、设备选型与并网方式以施工图及并网批复为准。')}</p>
    </section>

    <section className="report-section">
     <Section num="四" title={tx('逆变器选型')}/>
     <p className="layout-report-note">{tx('容配比 = 组件直流总容量 ÷ 逆变器交流额定容量，本方案取 {0}；各屋顶独立配置后汇总，接入电压等级 {1}。',INVERTER_RATIO,level==='low'?'400V':'10kV')}</p>
     <div className="layout-report-table"><table>
      <thead><tr><th scope="col">{tx('屋面')}</th><th scope="col">{tx('直流容量 kWp')}</th><th scope="col">{tx('所需交流 kW')}</th><th scope="col">{tx('选用型号')}</th><th scope="col">{tx('台数')}</th><th scope="col">{tx('配置交流 kW')}</th><th scope="col">{tx('实际容配比')}</th></tr></thead>
      <tbody>{inv.rows.map(r=><tr key={r.roof}><th scope="row">{r.roof}</th><td>{r.dc.toFixed(2)}</td><td>{r.requiredAC.toFixed(2)}</td><td>{modelText(r.units)}</td><td>{r.units.reduce((a,u)=>a+u.count,0)}</td><td>{r.ac.toFixed(2)}</td><td>{r.ratio.toFixed(2)}</td></tr>)}</tbody>
      <tfoot><tr><th scope="row">{tx('合计')}</th><td>{inv.total.dc.toFixed(2)}</td><td>{(inv.total.dc/INVERTER_RATIO).toFixed(2)}</td><td>{level==='low'?'400V':'10kV'}</td><td>{inv.total.count}</td><td>{inv.total.ac.toFixed(2)}</td><td>{inv.total.ratio.toFixed(2)}</td></tr></tfoot>
     </table></div>
    </section>

    <section className="report-section report-keep-with-table">
     <div className="report-block">
     <Section num="五" title={tx('并网点与箱变')}/>
     <p className="layout-report-note">{level==='low'?tx('低压并网 · 单相交流不超过 400 kW，每个并网点可挂多台并网柜，不配置箱变，直接经并网柜接入企业配电房；直流容量不超过交流 1.2 倍。'):tx('高压并网 · 经升压箱变接入，每台箱变容量按并网点交流容量就近取标准档位；直流容量不超过交流 1.2 倍。')}</p>
     <div className="layout-report-table"><table>
      <thead><tr><th scope="col">{tx('并网点')}</th><th scope="col">{tx('交流 kW')}</th><th scope="col">{tx('并网柜')}</th><th scope="col">{tx('单柜 kW')}</th>{level==='high'&&<th scope="col">{tx('箱变 kVA')}</th>}<th scope="col">{tx('直流 kWp')}</th></tr></thead>
      <tbody>{grid.map(g=><tr key={g.name}><th scope="row">{g.name}</th><td>{g.ac.toFixed(1)}</td><td>{g.cabinets} {tx('台')}</td><td>{g.perCabinet.toFixed(1)}</td>{level==='high'&&<td>{g.transformer?.capacity??'—'}</td>}<td>{g.dc.toFixed(1)}</td></tr>)}</tbody>
     </table></div>
     </div>
    </section>

    <section className="report-section report-keep-with-table">
     <Section num="六" title={tx('25 年发电量预测')}/>
     <p className="layout-report-note">{tx('基础年发电量 {0} 万 kWh（＝第 1 年理论发电量，不衰减）；自第 2 年起首年衰减率 1.0%，此后每年递增 0.3%，各年再乘发电效率 PR 85.0%。',gen.base.toFixed(2))}</p>
     <div className="layout-report-table"><table>
      <thead><tr><th scope="col">{tx('年份')}</th><th scope="col">{tx('当年发电量 万kWh')}</th><th scope="col">{tx('累计发电量 万kWh')}</th></tr></thead>
      <tbody>{gen.years.filter(y=>y.year<=5||[10,15,20,25].includes(y.year)).map(y=><tr key={y.year} className={[5,10,15,20,25].includes(y.year)?'report-key-year':undefined}><th scope="row">{tx('第 {0} 年',y.year)}{[5,10,15,20,25].includes(y.year)?' *':''}</th><td>{y.output.toFixed(2)}</td><td>{y.cumulative.toFixed(2)}</td></tr>)}</tbody>
      <tfoot><tr><th scope="row">{tx('25 年累计 / 年均')}</th><td>{gen.annual.toFixed(2)}</td><td>{gen.cumulative.toFixed(2)}</td></tr></tfoot>
     </table></div>
    </section>
   </article>
  </section>
 </div>,document.body);
}
