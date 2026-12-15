import {rotateRoofAtCorner} from './area-tools';
import {roofRect,type RoofDesign} from './roof-project';
import {corners,overlaps} from './domain';
import {useState,useEffect,useLayoutEffect,useRef} from 'react';
import {parseCanvasId} from './canvas-target';
import {ALIGN_EDGES,alignLabel} from './canvas-selection';
import type {AlignEdge} from './area-tools';
import {tx} from './i18n';
/** Asks whether to save the current project before clearing the workspace. */
export function NewProjectDialog({saving,error,onCancel,onDiscard,onSave}:{saving:boolean;error?:string;onCancel:()=>void;onDiscard:()=>void;onSave:()=>void}){
 return <div className="project-dialog-backdrop"><section className="project-dialog" role="dialog" aria-modal="true" aria-labelledby="new-project-title">
  <h2 id="new-project-title">{tx('新建项目')}</h2>
  <p>{tx('新建将清空当前工作区。是否先保存当前项目？')}</p>
  <div><button disabled={saving} onClick={onCancel}>{tx('取消')}</button><button disabled={saving} onClick={onDiscard}>{tx('不保存，新建')}</button><button className="primary" disabled={saving} onClick={onSave}>{saving?tx('保存中…'):tx('保存后新建')}</button></div>
  {error&&<p role="alert">{error}</p>}
 </section></div>;
}
/** Raised only when the user makes an output while layout or shadow checks are unfinished. Warns, never blocks. */
export function ReminderDialog({lines,action,onAction,onContinue,onClose}:{lines:string[];action:string;onAction:()=>void;onContinue:()=>void;onClose:()=>void}){
 const latest=useRef(onClose);latest.current=onClose;
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();latest.current();}};document.addEventListener('keydown',key,true);return()=>document.removeEventListener('keydown',key,true);},[]);
 return <div className="project-dialog-backdrop" onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}><section className="project-dialog reminder-dialog" role="alertdialog" aria-modal="true" aria-labelledby="reminder-title">
  <h2 id="reminder-title">{tx('继续之前')}</h2>
  {lines.map(t=><p key={t}>{t}</p>)}
  <div><button onClick={onContinue}>{tx('仍然继续')}</button><button className="primary" autoFocus onClick={onAction}>{action}</button></div>
 </section></div>;
}
type MenuActions={onRotate?:()=>void;count:number;keyName:string;canPaste:boolean;canPattern?:boolean;onCopy:()=>void;onPaste:()=>void;onPattern:()=>void;onAlign:(edge:AlignEdge)=>void;onDelete:()=>void};
/** Right-click menu on a canvas area or object. On the Area tab both get copy, paste, pattern, align (two or more picked) and delete. */
export function CanvasObjectMenu({menu,canReshape,onEdit,onClose,actions:a}:{menu:{id:string;x:number;y:number};canReshape:boolean;onEdit:(id:string)=>void;onClose:()=>void;actions?:MenuActions}){
 const object=parseCanvasId(menu.id).kind==='object',many=(a?.count??0)>1,run=(f:()=>void)=>()=>{onClose();f();};
 const box=useRef<HTMLDivElement>(null),latest=useRef(onClose);latest.current=onClose;
 // Kept inside the window once its real size is known.
 useLayoutEffect(()=>{const el=box.current;if(!el)return;el.style.left=`${Math.max(8,Math.min(menu.x,window.innerWidth-el.offsetWidth-8))}px`;el.style.top=`${Math.max(8,Math.min(menu.y,window.innerHeight-el.offsetHeight-8))}px`;},[menu,many]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();latest.current();}};document.addEventListener('keydown',key,true);return()=>document.removeEventListener('keydown',key,true);},[]);
 return <div className="canvas-menu-backdrop" onPointerDown={onClose} onContextMenu={e=>{e.preventDefault();onClose();}}>
  <div ref={box} className="canvas-object-menu" role="menu" style={{left:menu.x,top:menu.y}} onPointerDown={e=>e.stopPropagation()}>
   {!menu.id&&a?<button role="menuitem" onClick={run(a.onPaste)}>{tx('粘贴')}<kbd>Ctrl+V</kbd></button>:<>
   <button role="menuitem" disabled={!object&&!canReshape} onClick={()=>onEdit(menu.id)}>{object?tx('修改所选对象'):tx('修改轮廓')}</button>
   {a&&<><hr/>
    <button role="menuitem" onClick={run(a.onCopy)}>{tx('复制')}<kbd>Ctrl+C</kbd></button>
    <button role="menuitem" disabled={!a.canPaste} onClick={run(a.onPaste)}>{tx('粘贴')}<kbd>Ctrl+V</kbd></button>
    {!object&&!many&&a.onRotate&&<button role="menuitem" onClick={run(a.onRotate)}>{tx('旋转…')}</button>}
    <button role="menuitem" disabled={!(a.canPattern??!many)} onClick={run(a.onPattern)}>{tx('阵列…')}</button>
    {many&&<><hr/><p>{tx('对齐到 {0}',a.keyName)}</p>{ALIGN_EDGES.map(edge=><button key={edge} role="menuitem" onClick={run(()=>a.onAlign(edge))}>{alignLabel(edge)}</button>)}</>}
    <hr/><button role="menuitem" className="danger" onClick={run(a.onDelete)}>{object?(many?tx('删除所选 {0} 个对象',a.count):tx('删除对象')):many?tx('删除所选 {0} 个区域',a.count):tx('删除区域')}</button>
   </>}
   </>}
  </div>
 </div>;
}

export function RoofRotationOverlay({roof,roofs,frame,close,apply}:{roof:RoofDesign;roofs:RoofDesign[];frame:{current:{x:number;z:number;span:number;angle:number}|null};close:()=>void;apply:(next:RoofDesign)=>void}){
 const [pivot,setPivot]=useState<number|null>(null),[value,setValue]=useState('0');
 const degrees=Number(value),valid=pivot!==null&&Number.isFinite(degrees)&&degrees%360!==0;
 const next=valid?rotateRoofAtCorner(roof,pivot,degrees):roof;
 const clash=valid&&roofs.some(r=>r.id!==roof.id&&overlaps(roofRect(next),roofRect(r)));
 const [manual,setManual]=useState(false);
 const [view,setView]=useState(frame.current);
 const svg=useRef<SVGSVGElement>(null);
 const [size,setSize]=useState({width:0,height:0});
 const cancel=useRef(close);cancel.current=close;
 useLayoutEffect(()=>{
  const el=svg.current!;
  const resize=()=>setSize({width:el.clientWidth,height:el.clientHeight});
  const obs=new ResizeObserver(resize);obs.observe(el);resize();
  let last=frame.current,raf=0;
  const tick=()=>{if(frame.current!==last){last=frame.current;setView(last);}raf=requestAnimationFrame(tick);};
  tick();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel.current();}};
  window.addEventListener('keydown',key,true);
  return ()=>{obs.disconnect();cancelAnimationFrame(raf);window.removeEventListener('keydown',key,true);};
 },[frame]);
 const v=view??{x:0,z:0,span:1,angle:0},c=Math.cos(v.angle),s=Math.sin(v.angle),scale=size.height/v.span;
 const screen=({x,z}:{x:number;z:number})=>({x:size.width/2+((x-v.x)*c-(z-v.z)*s)*scale,y:size.height/2+((x-v.x)*s+(z-v.z)*c)*scale});
 const before=corners(roofRect(roof)),after=corners(roofRect(next));
 const anchor=pivot===null?undefined:screen(before[pivot]),center=screen(roof),end=screen(next);
 const path=(ps:typeof before)=>ps.map(screen).map(p=>p.x+','+p.y).join(' ');
 function aim(e:React.PointerEvent<SVGSVGElement>){
  if(!anchor||manual)return;
  const bounds=e.currentTarget.getBoundingClientRect(),dx=e.clientX-bounds.left-anchor.x,dy=e.clientY-bounds.top-anchor.y;
  if(Math.hypot(dx,dy)<10)return;
  const raw=(Math.atan2(dy,dx)-Math.atan2(center.y-anchor.y,center.x-anchor.x))*180/Math.PI;
  const delta=(raw+540)%360-180;
  setValue(String(e.shiftKey?Math.round(delta/15)*15:Math.round(delta*100)/100));
 }
 return <div style={{position:'absolute',inset:0,zIndex:60}} onContextMenu={e=>{e.preventDefault();close();}}>
  <svg ref={svg} width="100%" height="100%" style={{display:'block',cursor:'crosshair',touchAction:'none'}} onPointerMove={aim} onClick={()=>{if(valid)apply(next);}}>
   {anchor&&<>
    <line x1={anchor.x} y1={anchor.y} x2={center.x} y2={center.y} stroke="#64748b" strokeDasharray="4 3"/>
    <line x1={anchor.x} y1={anchor.y} x2={end.x} y2={end.y} stroke="#008675" strokeWidth={2}/>
    <circle cx={end.x} cy={end.y} r={4} fill="#008675"/>
   </>}
   <polygon points={path(before)} fill="#94a3b822" stroke="#64748b" strokeDasharray="5 3"/>
   {valid&&<polygon points={path(after)} fill="#00867520" stroke={clash?'#c2410c':'#008675'} strokeWidth={2}/>}
   {before.map(screen).map(({x,y},i)=>pivot!==null&&pivot!==i?null:<g key={i} role="button" tabIndex={0} aria-label={tx('固定角点')+' '+(i+1)} aria-pressed={i===pivot} transform={'translate('+x+' '+y+')'} style={{cursor:'pointer'}} onClick={e=>{e.stopPropagation();setPivot(i);}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setPivot(i);}}}>
    <circle r={11} fill={pivot===i?'#007665':'white'} stroke="#007665" strokeWidth={2}/><text y={4} textAnchor="middle" fontSize={11} fill={pivot===i?'white':'#164450'}>{i+1}</text>
   </g>)}
  </svg>
  <form style={{position:'absolute',bottom:54,left:'50%',transform:'translateX(-50%)',width:'max-content',maxWidth:'96%',display:'flex',alignItems:'center',justifyContent:'center',gap:6,flexWrap:'wrap',background:'var(--surface,#fff)',padding:8,borderRadius:8,boxShadow:'0 2px 16px #0003',fontSize:13}} onSubmit={e=>{e.preventDefault();if(valid)apply(next);}}>
   {pivot===null?<span>{tx('点击屋面角点固定旋转中心')}</span>:<>
    <button type="button" onClick={()=>{setPivot(null);setManual(false);setValue('0');}}>{tx('重选角点')}</button>
    <label><input aria-label={tx('旋转角度')} style={{width:84}} type="number" step="any" required value={value} onFocus={e=>e.target.select()} onChange={e=>{setManual(true);setValue(e.target.value);}}/> °</label>
    {[-90,90,180].map(n=><button type="button" key={n} onClick={()=>{setManual(true);setValue(String(n));}}>{n}°</button>)}
    <button type="submit" disabled={!valid}>{tx('确认旋转')}</button>
   </>}
   <button type="button" onClick={close}>{tx('取消')} · Esc</button>
   {pivot!==null&&<small style={{color:clash?'#c2410c':undefined}}>{clash?tx('旋转后有区域重叠，请检查'):manual?tx('顺时针为正，逆时针为负'):tx('移动鼠标预览，单击确认')}</small>}
  </form>
 </div>;
}
