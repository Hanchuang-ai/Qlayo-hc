import './location-presets.css';
import {useEffect,useMemo,useRef,useState} from 'react';
import {daylightMinutes,nearestDaylight,timeLabel,sunPosition,validSunSettings,type SunSettings} from './sun-position';
import {locationResolved,locationMismatch} from './location-presets';
import provinceData from './district-data.json';
import {Icon} from './workbench-ui';
import {IconPlayerPauseFilled,IconPlayerPlayFilled} from '@tabler/icons-react';
import {tx} from './i18n';
type Props={value:SunSettings;onChange:(s:SunSettings)=>void};
type DistrictRow={name:string;adcode:string;latitude:number|null;longitude:number|null};
type CityRow={city:string;adcode:string;latitude:number|null;longitude:number|null;districts:DistrictRow[]};
type ProvinceRow={province:string;adcode:string;latitude:number|null;longitude:number|null;cities:CityRow[]};
export function SunLocation({value,onChange,address='',onDraftChange}:Props&{address?:string;onDraftChange?:(editing:boolean)=>void}){
 const [editing,setEditingState]=useState(false),[lon,setLon]=useState(''),[lat,setLat]=useState('');
 const cityReference=useRef<HTMLDetailsElement>(null);
 const setEditing=(next:boolean)=>{setEditingState(next);onDraftChange?.(next);};
 const resolved=locationResolved(value);
 const mismatch=locationMismatch(value,address);
 const start=()=>{setLon(resolved?String(value.longitude):'');setLat(resolved?String(value.latitude):'');setEditing(true);};
 const ready=lon.trim()!==''&&lat.trim()!==''&&Number.isFinite(Number(lon))&&Number.isFinite(Number(lat))&&Math.abs(Number(lon))<=180&&Math.abs(Number(lat))<=90;
 const status=resolved?tx('经度 {0}° · 纬度 {1}°',value.longitude.toFixed(4),value.latitude.toFixed(4)):
  address.trim()?tx('未识别城市，请填写经纬度。'):tx('请输入城市或填写经纬度。');
 // 三级级联：省 → 市 → 区县
 const [prov,setProv]=useState(''),[cityName,setCityName]=useState(''),[distName,setDistName]=useState('');
 const provinceRows=useMemo(()=>(provinceData as ProvinceRow[]),[]);
 const provRow=provinceRows.find(p=>p.province===prov);
 const cityRow=provRow?.cities.find(c=>c.city===cityName);
 const distRow=cityRow?.districts.find(d=>d.name===distName);
 const pickCity=()=>{
  const row=distRow??cityRow??provRow;
  if(!row||row.latitude==null||row.longitude==null)return;
  const details=cityReference.current;
  if(details){details.open=false;details.querySelector('summary')?.focus({preventScroll:true});}
  setEditing(false);
  onChange({...value,longitude:row.longitude,latitude:row.latitude,utcOffset:8,locationMode:'preset',coordinateSource:'preset',locationName:distName||cityName||prov});
 };
 const pickable=(distRow??cityRow??provRow)&&(distRow??cityRow??provRow)!.latitude!=null;
 return <div className="location-choice">
  <div className="start-location-summary">
   <p role="status">{status}</p>
   {!editing&&<button type="button" className="start-location-edit" onClick={start}><Icon name="site"/>{resolved?tx('修改经纬度'):tx('填写经纬度')}</button>}
  </div>
  {mismatch&&<p className="location-warning" role="alert">{mismatch.message}</p>}
  {editing&&<div className="start-coordinate-editor">
   <div className="settings-fields">
    <label>{tx('经度 °')}<input data-1p-ignore autoFocus type="number" min="-180" max="180" step="any" value={lon} onChange={e=>setLon(e.target.value)}/></label>
    <label>{tx('纬度 °')}<input data-1p-ignore type="number" min="-90" max="90" step="any" value={lat} onChange={e=>setLat(e.target.value)}/></label>
   </div>
   <div className="start-coordinate-actions">
    <button type="button" className="icon-button" aria-label={tx('取消填写')} title={tx('取消填写')} onClick={()=>setEditing(false)}><Icon name="close"/></button>
    <button type="button" className="icon-button" disabled={!ready} aria-label={tx('应用经纬度')} title={tx('应用经纬度')} onClick={()=>{onChange({...value,longitude:Number(lon),latitude:Number(lat),locationMode:'manual',coordinateSource:'manual',locationName:undefined});setEditing(false);}}><Icon name="check"/></button>
   </div>
   {!ready&&lon.trim()!==''&&lat.trim()!==''&&<p className="location-warning" role="alert">{Math.abs(Number(lat))>90&&Math.abs(Number(lon))<=90?tx('纬度超过 ±90°，可能将经度、纬度填反了。'):tx('请完整填写经纬度；经度须在 ±180°、纬度须在 ±90° 以内。')}</p>}
  </div>}
  <details ref={cityReference} className="settings-secondary"><summary>{tx('城市坐标参考')}</summary>
   <div className="city-reference city-cascade">
    <select aria-label={tx('省份')} value={prov} onChange={e=>{setProv(e.target.value);setCityName('');setDistName('');}}><option value="">{tx('选择省/自治区/直辖市')}</option>{provinceRows.map(p=><option key={p.adcode} value={p.province}>{p.province}</option>)}</select>
    <select aria-label={tx('城市')} value={cityName} disabled={!provRow} onChange={e=>{setCityName(e.target.value);setDistName('');}}><option value="">{tx('选择城市')}</option>{provRow?.cities.map(c=><option key={c.adcode} value={c.city}>{c.city}</option>)}</select>
    <select aria-label={tx('区县')} value={distName} disabled={!cityRow||!cityRow.districts.length} onChange={e=>setDistName(e.target.value)}><option value="">{tx('选择区县（可选）')}</option>{cityRow?.districts.map(d=><option key={d.adcode} value={d.name}>{d.name}</option>)}</select>
    <button type="button" disabled={!pickable} onClick={pickCity}>{tx('采用')}</button>
    {(()=>{const sel=distRow??cityRow??provRow;if(!sel)return null;return sel.latitude==null?<p className="cascade-coord">{tx('该地区暂无坐标，请手动填写经纬度。')}</p>:<p className="cascade-coord">{tx('经度 {0}° · 纬度 {1}°',sel.longitude!.toFixed(2),sel.latitude!.toFixed(2))}</p>;})()}
   </div>
   <p className="settings-note">{tx('坐标来源：民政部/国家统计局行政区划，城市参考点坐标。')}</p></details>
 </div>;
}
export function SunDateTime({value,onChange,previewTime,onPreview}:Props&{
 previewTime:string|null;onPreview:(time:string|null)=>void;
}){
 const {date,latitude,longitude,utcOffset,timeZone}=value;
 const minutes=useMemo(()=>daylightMinutes({date,latitude,longitude,utcOffset,timeZone}),[date,latitude,longitude,utcOffset,timeZone]);
 const [playing,setPlaying]=useState(false);
 const timer=useRef<number|undefined>(undefined);
 const drag=useRef<{pointer:number;time?:string}|null>(null);
 const last=minutes.length-1,time=previewTime??value.time;
 const index=nearestDaylight(minutes,time);
 const sun=sunPosition({...value,time});
 const update=useRef({value,onChange});
 update.current={value,onChange};

 useEffect(()=>()=>{
  window.clearInterval(timer.current);
  onPreview(null);
 },[onPreview]);

 const stop=()=>{
  window.clearInterval(timer.current);
  timer.current=undefined;
  setPlaying(false);
  onPreview(null);
 };
 const commitTime=(next:string)=>{
  stop();
  const latest=update.current;
  if(next!==latest.value.time)latest.onChange({...latest.value,time:next});
 };
 const finishScrub=useRef(commitTime);
 finishScrub.current=commitTime;
 useEffect(()=>{
  const finish=(event:PointerEvent)=>{
   if(drag.current?.pointer!==event.pointerId)return;
   const selected=drag.current.time;
   drag.current=null;
   if(selected)finishScrub.current(selected);
  };
  window.addEventListener('pointerup',finish);
  window.addEventListener('pointercancel',finish);
  return ()=>{
   window.removeEventListener('pointerup',finish);
   window.removeEventListener('pointercancel',finish);
  };
 },[]);
 const changeDate=(nextDate:string)=>{
  const next={...value,date:nextDate};
  if(!validSunSettings(next))return;
  stop();
  const daylight=daylightMinutes(next);
  if(daylight.length)next.time=timeLabel(daylight[nearestDaylight(daylight,time)]);
  onChange(next);
 };
 const play=()=>{
  if(playing){commitTime(time);return;}
  if(last<=0)return;
  const start=index===last?0:index,started=performance.now();
  const timeAt=(i:number)=>timeLabel(minutes[i]);
  setPlaying(true);
  onPreview(timeAt(start));
  timer.current=window.setInterval(()=>{
   const next=Math.min(last,start+Math.floor((performance.now()-started)*last/18000));
   if(next===last)commitTime(timeAt(last));
   else onPreview(timeAt(next));
  },90);
 };
 const playbackLabel=playing?tx('暂停阴影'):tx('播放阴影');
 return <div className="sun-controls">
  <label className="sun-date">{tx('光照日期')}<input aria-label={tx('光照日期')} type="date" min="1900-01-01" max="2100-12-31" value={date} onChange={e=>changeDate(e.target.value)}/></label>
  <div className="sun-time-title"><span>{tx('当地时间')}</span><output>{time}</output></div>
  <div className="sun-timeline">
   <button type="button" className="icon-button sun-play" aria-label={playbackLabel} title={playbackLabel} disabled={last<=0} onClick={play}>
    {playing?<IconPlayerPauseFilled className="ui-icon" aria-hidden="true"/>:<IconPlayerPlayFilled className="ui-icon" aria-hidden="true"/>}
   </button>
   <input type="range" aria-label={tx('光照时间')} aria-valuetext={last>=0?timeLabel(minutes[index]):undefined} min={0} max={Math.max(last,0)} step={1}
    value={index} disabled={last<=0}
    onPointerDown={e=>{stop();drag.current={pointer:e.pointerId};}}
    onChange={e=>{
     const next=timeLabel(minutes[e.target.valueAsNumber]);
     if(drag.current){drag.current.time=next;onPreview(next);}
     else commitTime(next);
    }}/>
   {last>=0&&<div className="sun-time-edges"><span>{timeLabel(minutes[0])}</span><span>{timeLabel(minutes[last])}</span></div>}
  </div>
  <p className="sun-readout" role="status" aria-live={playing?'off':'polite'}>{!locationResolved(value)?tx('地点未确定 · 光照仅为示意'):sun.daylight?tx('太阳高度 {0}° · 方位 {1}°',sun.elevation.toFixed(1),sun.azimuth.toFixed(1)):tx('太阳在地平线以下 · 无直射光')}</p>
 </div>;
}
