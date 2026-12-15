import {createPortal} from 'react-dom';
import {useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type PointerEvent} from 'react';
import {BaseImageClip} from './base-image-clip';
import type {BaseImage} from './base-image';
import {corners,defaultModule,footprint,geometry,type Point,type PVArray} from './domain';
import {imageToWorld,worldToImage} from './drawing-geometry';
import {gablePlanLines} from './gable-geometry';
import {tx} from './i18n';
import {addManualPanel,manualBox,manualCandidate,manualCandidateBlocked,manualRoofArray,polygonHitsManualBox,removeManualPanels,type ManualCell} from './manual-layout';
import {usePdfPatch} from './pdf-patch';
import {toLocal,toWorld,type RoofDesign} from './roof-project';
import {useDialog} from './use-dialog';
import {isTextEditing} from './use-project-history';
import {Icon} from './workbench-ui';
import './manual-layout-editor.css';

type View={x:number;y:number;width:number;height:number};
const isMac=typeof navigator!=='undefined'&&/Mac|iPhone|iPad|iPod/i.test(navigator.platform||navigator.userAgent);
const panelCount=(arrays:PVArray[])=>arrays.reduce((n,a)=>n+a.rows*a.columns,0);
const panelCapacity=(arrays:PVArray[])=>arrays.reduce((s,a)=>s+a.rows*a.columns*(a.module??defaultModule).power/1000,0);

function Detail({base,view}:{base:BaseImage;view:View}){
 const patch=usePdfPatch(base,view,1400);
 return patch?<image href={patch.url} {...patch.view} pointerEvents="none"/>:null;
}

type Drag={kind:'pan';x:number;y:number;center:Point;scale:number}
 |{kind:'box';x:number;y:number;start:Point;clicked?:ManualCell};

export function ManualLayoutEditor({roof,base,viewRotation,roofYaw,limit,viewport,shadowPolygons=[],onDone,onClose}:{
 roof:RoofDesign;base?:BaseImage;viewRotation:number;roofYaw:number;limit:number;
 viewport:HTMLElement|null;
 shadowPolygons?:Point[][];
 onDone:(arrays:PVArray[])=>void;onClose:()=>void;
}){
 const canvas=useRef<SVGSVGElement>(null),drag=useRef<Drag|null>(null);
 const clipId=useId();
 const [history,setHistory]=useState<PVArray[][]>([roof.arrays]);
 const [redoStack,setRedoStack]=useState<PVArray[][]>([]);
 const arrays=history.at(-1)!;
 const [mode,setMode]=useState<'add'|'delete'|'pan'>('add');
 const [spaceDown,setSpaceDown]=useState(false);
 const [panning,setPanning]=useState(false);
 const [showShade,setShowShade]=useState(shadowPolygons.length>0);
 const [cursor,setCursor]=useState<{point:Point;free:boolean}>();
 const [selection,setSelection]=useState<{start:Point;end:Point}>();
 const [notice,setNotice]=useState('');
 const [abort,setAbort]=useState(false);
 const [aspect,setAspect]=useState(1);
 const [center,setCenter]=useState<Point>();
 const [scale,setScale]=useState(1);

 const worldToDrawing=(world:Point)=>base?.metersPerPixel?worldToImage(world,base):world;
 const toDrawing=(p:Point)=>worldToDrawing(toWorld(p,roof));
 const toRoof=(p:Point)=>toLocal(base?.metersPerPixel?imageToWorld(p,base):p,roof);
 const origin=toDrawing({x:0,z:0}),yaw=-viewRotation*Math.PI/180;
 const rotation={...origin,yaw};
 const rotate=(p:Point)=>toWorld({x:p.x-origin.x,z:p.z-origin.z},rotation);
 const unrotate=(p:Point)=>{
  const local=toLocal(p,rotation);
  return {x:local.x+origin.x,z:local.z+origin.z};
 };
 const outline=corners({...roof.roof,x:0,z:0,yaw:0});
 const polygon=(points:Point[])=>points.map(toDrawing).map(p=>p.x+','+p.z).join(' ');
 const worldPolygon=(points:Point[])=>points.map(worldToDrawing).map(p=>p.x+','+p.z).join(' ');
 const projected=outline.map(p=>rotate(toDrawing(p))),xs=projected.map(p=>p.x),zs=projected.map(p=>p.z);
 const lowX=Math.min(...xs),highX=Math.max(...xs),lowZ=Math.min(...zs),highZ=Math.max(...zs);
 const fitCenter={x:(lowX+highX)/2,z:(lowZ+highZ)/2};
 const anchor=center??fitCenter;
 const width=Math.max(highX-lowX,(highZ-lowZ)*aspect)*1.16*scale,height=width/aspect;
 const view={x:anchor.x-width/2,y:anchor.z-height/2,width,height};
 const rasterBounds=corners({x:anchor.x,z:anchor.z,width,depth:height,yaw:0}).map(unrotate);
 const rasterX=rasterBounds.map(p=>p.x),rasterZ=rasterBounds.map(p=>p.z);
 const rasterView={x:Math.min(...rasterX),y:Math.min(...rasterZ),
  width:Math.max(...rasterX)-Math.min(...rasterX),height:Math.max(...rasterZ)-Math.min(...rasterZ)};

 const pitchLines=useMemo(()=>roof.pitch?.kind==='gable'?gablePlanLines(roof.roof,roof.pitch):undefined,[roof.roof,roof.pitch]);

 const panels=useMemo(()=>arrays.flatMap(a=>{
  const g=geometry(a),single=geometry({...a,rows:1,columns:1});
  const frame={x:a.x,z:a.z,yaw:g.yaw};
  return g.panels.map((p,i)=>{
   const rect={...toWorld(p,frame),yaw:g.yaw,width:single.width,depth:single.depth};
   return {
    key:a.id+'/'+i,id:a.id,row:Math.floor(i/a.columns),col:i%a.columns,editable:manualRoofArray(a),
    rect,screenCorners:corners(rect).map(pt=>rotate(toDrawing(pt))),
   };
  });
 }),[arrays,base,roof.x,roof.z,roof.yaw,viewRotation]);

 const total=panelCount(arrays),initialTotal=panelCount(roof.arrays),delta=total-initialTotal;
 const capacity=panelCapacity(arrays);
 const lockedCount=useMemo(()=>arrays.reduce((n,a)=>n+(manualRoofArray(a)?0:a.rows*a.columns),0),[arrays]);
 const hasObstacles=roof.obstacles.some(o=>o.kind!=='keepout');
 const hasKeepouts=roof.obstacles.some(o=>o.kind==='keepout');
 const effectiveMode=spaceDown?'pan':mode;
 const preview=cursor&&effectiveMode==='add'?manualCandidate(roof,cursor.free?[]:arrays,cursor.point,roofYaw):undefined;
 const previewBlocked=preview?manualCandidateBlocked(arrays,preview):false;
 const selectedBox=selection?manualBox(selection.start,selection.end):undefined;
 const boxHits=useMemo(()=>selectedBox?panels.filter(p=>p.editable&&polygonHitsManualBox(p.screenCorners,selectedBox)):[],[panels,selectedBox]);
 const hitKeys=useMemo(()=>new Set(boxHits.map(p=>p.key)),[boxHits]);

 const canUndo=history.length>1,canRedo=redoStack.length>0;
 const dirty=history.length>1;

 function close(){if(!dirty)onClose();else setAbort(true);}
 function undo(){
  if(history.length<=1)return;
  const last=history[history.length-1];
  setHistory(h=>h.slice(0,-1));
  setRedoStack(r=>[...r,last]);
  setNotice('');
 }
 function redo(){
  if(!redoStack.length)return;
  const next=redoStack[redoStack.length-1];
  setRedoStack(r=>r.slice(0,-1));
  setHistory(h=>[...h,next]);
  setNotice('');
 }
 function apply(next:PVArray[]){
  setHistory(h=>[...h,next]);
  setRedoStack([]);
  setNotice('');
 }
 function pointer(e:{clientX:number;clientY:number}){
  const matrix=canvas.current?.getScreenCTM();
  if(!matrix)return;
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
  return {x:p.x,z:p.y};
 }
 function zoom(factor:number,focal?:Point){
  setScale(prev=>{
   const next=Math.min(4,Math.max(1/150,prev*factor));
   if(focal&&next!==prev){
    const ratio=next/prev;
    setCenter(c=>{
     const cur=c??fitCenter;
     return {x:focal.x-(focal.x-cur.x)*ratio,z:focal.z-(focal.z-cur.z)*ratio};
    });
   }
   return next;
  });
 }

 const actionsRef=useRef({undo,redo,close,abort,setAbort,switchMode,zoom,fitCenter});
 actionsRef.current={undo,redo,close,abort,setAbort,switchMode,zoom,fitCenter};

 useLayoutEffect(()=>{
  const el=canvas.current;
  if(!el)return;
  const resize=()=>{
   const rect=el.getBoundingClientRect();
   if(rect.width>0&&rect.height>0)setAspect(rect.width/rect.height);
  };
  const observer=new ResizeObserver(resize);
  observer.observe(el);resize();
  return ()=>observer.disconnect();
 },[viewport]);

 useEffect(()=>{
  const el=canvas.current;
  if(!el)return;
  const onWheel=(e:WheelEvent)=>{
   e.preventDefault();
   const matrix=el.getScreenCTM();
   const focal=matrix?new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()):undefined;
   actionsRef.current.zoom(e.deltaY>0?1.16:.86,focal?{x:focal.x,z:focal.y}:undefined);
  };
  el.addEventListener('wheel',onWheel,{passive:false});
  return ()=>el.removeEventListener('wheel',onWheel);
 },[viewport]);

 useEffect(()=>{
  const onKeyDown=(e:KeyboardEvent)=>{
   const a=actionsRef.current;
   if(e.key==='Escape'){
    e.preventDefault();e.stopImmediatePropagation();
    if(a.abort)a.setAbort(false);else a.close();
    return;
   }
   if(a.abort||isTextEditing(e.target))return;
   if((e.ctrlKey||e.metaKey)&&!e.altKey){
    const k=e.key.toLowerCase();
    if(k==='z'){e.preventDefault();if(e.shiftKey)a.redo();else a.undo();return;}
    if(k==='y'){e.preventDefault();a.redo();return;}
   }
   if(e.key===' '&&!e.repeat){
    e.preventDefault();setSpaceDown(true);setCursor(undefined);return;
   }
   if(!e.ctrlKey&&!e.metaKey&&!e.altKey){
    const k=e.key.toLowerCase();
    if(k==='1'||k==='a')a.switchMode('add');
    else if(k==='2'||k==='d')a.switchMode('delete');
    else if(k==='3'||k==='h')a.switchMode('pan');
   }
  };
  const onKeyUp=(e:KeyboardEvent)=>{if(e.key===' ')setSpaceDown(false);};
  const onBlur=()=>setSpaceDown(false);
  window.addEventListener('keydown',onKeyDown,true);
  window.addEventListener('keyup',onKeyUp);
  window.addEventListener('blur',onBlur);
  return ()=>{
   window.removeEventListener('keydown',onKeyDown,true);
   window.removeEventListener('keyup',onKeyUp);
   window.removeEventListener('blur',onBlur);
  };
 },[]);

 function start(e:PointerEvent<SVGSVGElement>){
  if(abort||(e.button!==0&&e.button!==1))return;
  const at=pointer(e);
  if(!at)return;
  if(effectiveMode==='pan'||e.button===1){
   e.preventDefault();
   const px=canvas.current?.getScreenCTM()?.a;
   if(!px)return;
   drag.current={kind:'pan',x:e.clientX,y:e.clientY,center:anchor,scale:px};
   setPanning(true);
   e.currentTarget.setPointerCapture(e.pointerId);
   setCursor(undefined);
  }else if(effectiveMode==='add'){
   if(total>=limit){setNotice(tx('已达项目组件数量上限'));return;}
   const panel=manualCandidate(roof,e.altKey?[]:arrays,toRoof(unrotate(at)),roofYaw);
   if(manualCandidateBlocked(arrays,panel)){setNotice(tx('该位置已有组件'));return;}
   apply(addManualPanel(arrays,panel));
  }else{
   const key=(e.target as SVGElement).getAttribute('data-panel-key');
   const clicked=key?panels.find(p=>p.key===key&&p.editable):undefined;
   if(key&&!clicked){setNotice(tx('固定组件不可在此删除'));}
   drag.current={kind:'box',start:at,x:e.clientX,y:e.clientY,clicked};
   e.currentTarget.setPointerCapture(e.pointerId);
  }
 }
 function moved(e:PointerEvent<SVGSVGElement>){
  if(abort)return;
  const d=drag.current;
  if(d?.kind==='pan'){
   setCenter({x:d.center.x-(e.clientX-d.x)/d.scale,z:d.center.z-(e.clientY-d.y)/d.scale});return;
  }
  const p=pointer(e);
  if(!p)return;
  if(d?.kind==='box')setSelection({start:d.start,end:p});
  else if(effectiveMode==='add')setCursor({point:toRoof(unrotate(p)),free:e.altKey});
 }
 function end(e:PointerEvent<SVGSVGElement>){
  const d=drag.current;
  if(d?.kind==='box'){
   const p=pointer(e);
   const isBox=p&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>4;
   const box=isBox?manualBox(d.start,p):undefined;
   const cells=box?panels.filter(panel=>panel.editable&&polygonHitsManualBox(panel.screenCorners,box))
    :d.clicked?[d.clicked]:[];
   if(cells.length)apply(removeManualPanels(arrays,cells));
  }
  clearDrag();
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
 }
 function clearDrag(){drag.current=null;setPanning(false);setSelection(undefined);}
 function switchMode(next:typeof mode){setMode(next);setNotice('');setCursor(undefined);clearDrag();}

 const modeHint=effectiveMode==='add'
  ?tx('点击画布放置组件 · 按住 Alt 自由放置')
  :effectiveMode==='delete'
   ?tx('单击删单块，或拖框批量删除组件')
   :tx('拖动画布平移 · 滚轮缩放');

 const stageToast=boxHits.length>0
  ?tx('松开删除 {0} 块组件',boxHits.length)
  :notice;

 const stage=<div className="manual-layout-stage" inert={abort}>
  <svg ref={canvas} className="manual-layout-canvas" data-mode={effectiveMode} data-panning={panning||undefined}
   viewBox={[view.x,view.y,view.width,view.height].join(' ')}
   aria-label={tx('手动布置画布')} onPointerDown={start}
   onPointerMove={moved} onPointerUp={end} onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}
   onPointerLeave={()=>setCursor(undefined)}>
   <g transform={viewRotation?'rotate('+viewRotation+' '+origin.x+' '+origin.z+')':undefined}>
    <defs><clipPath id={clipId}><polygon points={polygon(outline)}/></clipPath></defs>
    {base?.metersPerPixel&&!base.blank&&base.visible!==false&&<BaseImageClip crop={base.crop} opacity={base.opacity}><image href={base.url} width={base.width} height={base.height}/>{base.pdfSource&&<Detail base={base} view={rasterView}/>}</BaseImageClip>}
    <polygon points={polygon(outline)} className="manual-roof-outline" pointerEvents="none"/>
    {showShade&&shadowPolygons.length>0&&<g className="manual-shadow-layer" clipPath={`url(#${clipId})`} pointerEvents="none">
     {shadowPolygons.map((pts,i)=><polygon key={'sh'+i} points={worldPolygon(pts)}/>)}
    </g>}
    {pitchLines&&<>
     {pitchLines.ridges.map(([a,b],i)=>{const p1=toDrawing(a),p2=toDrawing(b);return <line key={'r'+i} x1={p1.x} y1={p1.z} x2={p2.x} y2={p2.z} className="manual-ridge" pointerEvents="none"/>;})}
     {pitchLines.gutters.map(([a,b],i)=>{const p1=toDrawing(a),p2=toDrawing(b);return <line key={'g'+i} x1={p1.x} y1={p1.z} x2={p2.x} y2={p2.z} className="manual-gutter" pointerEvents="none"/>;})}
    </>}
    {roof.obstacles.map(o=><polygon key={o.id} points={polygon(corners(o))} className={o.kind==='keepout'?'manual-keepout':'manual-obstacle'} pointerEvents="none"/>)}
    {panels.map(p=><polygon key={p.key} points={polygon(corners(p.rect))} className="manual-panel"
     data-panel-key={p.key}
     data-locked={!p.editable||undefined}
     data-selected={hitKeys.has(p.key)||undefined}
     pointerEvents={effectiveMode==='delete'?'all':'none'}/>)}
    {preview&&<polygon points={polygon(corners(footprint(preview)))} className="manual-preview" data-blocked={previewBlocked||undefined} pointerEvents="none"/>}
   </g>
   {selectedBox&&<rect x={selectedBox.x} y={selectedBox.z} width={selectedBox.width} height={selectedBox.depth} className="manual-selection-box" pointerEvents="none"/>}
  </svg>
  <div className="history-pill history-actions manual-history-pill">
   <button type="button" className="icon-button" disabled={!canUndo} aria-label={tx('撤销')} data-tooltip={isMac?`${tx('撤销')} · ⌘Z`:tx('撤销 · Ctrl+Z')} onClick={undo}><Icon name="reset"/></button>
   <button type="button" className="icon-button" disabled={!canRedo} aria-label={tx('重做')} data-tooltip={isMac?`${tx('重做')} · ⇧⌘Z`:tx('重做 · Ctrl+Shift+Z')} onClick={redo}><Icon name="redo"/></button>
  </div>
  <div className="manual-layout-zoom" role="toolbar" aria-label={tx('缩放视图')}>
   <button type="button" className="icon-button" aria-label={tx('放大')} title={tx('放大')} onClick={()=>zoom(.8)}><Icon name="zoom-in"/></button>
   <button type="button" className="icon-button" aria-label={tx('缩小')} title={tx('缩小')} onClick={()=>zoom(1.25)}><Icon name="zoom-out"/></button>
   <button type="button" className="icon-button" aria-label={tx('适应屋面')} title={tx('适应屋面')} onClick={()=>{setCenter(undefined);setScale(1);}}><Icon name="frame"/></button>
  </div>
  {stageToast&&<div className="manual-stage-toast" role="status">{stageToast}</div>}
 </div>;

 return <>
  <section className="manual-layout-panel" aria-label={tx('手动布置')} inert={abort}>
   <header className="region-context-header manual-layout-header">
    <button type="button" className="icon-button" title={tx('退出手动布置')} aria-label={tx('退出手动布置')} onClick={close}><Icon name="back"/></button>
    <span className="manual-header-title">{tx('手动布置')}</span>
    <span className="region-title" title={roof.name}>{roof.name}</span>
   </header>
   <div className="inspector-content manual-layout-body">
    <section className="manual-section">
     <div className="element-heading"><h2>{tx('操作工具')}</h2></div>
     <div className="seg-track manual-mode-track" role="group" aria-label={tx('手动布置')}>
      <button type="button" className="seg-btn" title={tx('增加组件')} aria-pressed={mode==='add'} onClick={()=>switchMode('add')}><Icon name="plus"/><span>{tx('加板')}</span></button>
      <button type="button" className="seg-btn" title={tx('删除组件')} aria-pressed={mode==='delete'} onClick={()=>switchMode('delete')}><Icon name="trash"/><span>{tx('删板')}</span></button>
      <button type="button" className="seg-btn" title={tx('平移')} aria-pressed={mode==='pan'} onClick={()=>switchMode('pan')}><Icon name="pan"/><span>{tx('平移')}</span></button>
     </div>
     <p className="manual-mode-hint" role="status">{notice||modeHint}</p>
    </section>

    <section className="deliver-overview manual-summary" aria-label={tx('当前区域')}>
     <div className="deliver-hero">
      <strong>{capacity.toFixed(1)}</strong>
      <span>kWp</span>
      {delta!==0&&<span className={`manual-delta ${delta>0?'is-add':'is-remove'}`}>{delta>0?`+${delta}`:String(delta)}</span>}
     </div>
     <div className="deliver-sub">
      {tx('共 {0} 块',total)}
      {lockedCount>0&&<span> · {tx('含 {0} 块固定组件',lockedCount)}</span>}
     </div>
    </section>

    <section className="manual-section">
     <div className="element-heading"><h2>{tx('视图与参考')}</h2></div>
     {shadowPolygons.length>0&&<label className="manual-toggle-row">
      <span>{tx('显示阴影参考')}</span>
      <input type="checkbox" checked={showShade} onChange={e=>setShowShade(e.target.checked)}/>
     </label>}
     <ul className="manual-legend" aria-label={tx('图例')}>
      <li><i className="swatch-panel"/><span>{tx('可编辑组件')}</span></li>
      {lockedCount>0&&<li><i className="swatch-locked"/><span>{tx('固定组件（棚/附属顶）')}</span></li>}
      {hasObstacles&&<li><i className="swatch-obstacle"/><span>{tx('障碍物')}</span></li>}
      {hasKeepouts&&<li><i className="swatch-keepout"/><span>{tx('禁布区')}</span></li>}
      {showShade&&shadowPolygons.length>0&&<li><i className="swatch-shadow"/><span>{tx('阴影参考')}</span></li>}
     </ul>
     <p className="manual-shortcuts">{tx('按住空格平移 · Ctrl+Z 撤销 · Esc 退出')}</p>
    </section>
   </div>
   <footer className="sidebar-footer manual-layout-footer">
    <button type="button" className="manual-cancel-btn" onClick={close}>{tx('取消')}</button>
    <button type="button" className="manual-done-btn" disabled={!dirty} onClick={()=>onDone(arrays)}>{tx('完成')}</button>
   </footer>
  </section>
  {viewport&&createPortal(stage,viewport)}
  {abort&&createPortal(<ManualDiscardDialog onCancel={()=>setAbort(false)} onDiscard={onClose}/>,document.body)}
 </>;
}

function ManualDiscardDialog({onCancel,onDiscard}:{onCancel:()=>void;onDiscard:()=>void}){
 useDialog('.manual-discard-dialog',true,onCancel);
 return <div className="project-dialog-backdrop" onPointerDown={e=>{if(e.target===e.currentTarget)onCancel();}}>
  <section className="project-dialog manual-discard-dialog" role="alertdialog" aria-modal="true" aria-labelledby="manual-discard-title">
   <h2 id="manual-discard-title">{tx('放弃手动调整')}</h2>
   <p>{tx('放弃本次手动调整？')}</p>
   <div>
    <button type="button" autoFocus onClick={onCancel}>{tx('继续编辑')}</button>
    <button type="button" className="danger-action" onClick={onDiscard}>{tx('放弃')}</button>
   </div>
  </section>
 </div>;
}

export function ManualLayoutConfirm({names,onConfirm,onClose}:{names:string[];onConfirm:()=>void;onClose:()=>void}){
 useDialog('.manual-layout-confirm',true,onClose);
 return <div className="project-dialog-backdrop" onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <section className="project-dialog manual-layout-confirm" role="alertdialog" aria-modal="true" aria-labelledby="manual-confirm-title">
   <h2 id="manual-confirm-title">{tx('覆盖手动布置')}</h2>
   <p>{tx('将清除 {0} 的手动布置，是否继续？',names.join('、'))}</p>
   <div>
    <button type="button" onClick={onClose}>{tx('取消')}</button>
    <button type="button" className="primary" autoFocus onClick={onConfirm}>{tx('继续')}</button>
   </div>
  </section>
 </div>;
}
