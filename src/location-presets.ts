import cities from './city-presets.json';
import {defaultSunSettings,type SunSettings} from './sun-position';
import {tx} from './i18n';
export const cityPresets=cities;
/** Match named cities only; a province or an ambiguous address is not a city. */
const aliases=new Map(cities.flatMap(c=>[[c.name,c],[c.full,c]] as const));
const cityNames=new RegExp([...aliases.keys()].sort((a,b)=>b.length-a.length).join('|'),'g');
const municipalities=new Set(cities.filter(c=>c.province===c.name&&c.full!=='吉林市').map(c=>c.province));
const autonomousProvinces:Record<string,string>={内蒙古:'内蒙古自治区',新疆:'新疆维吾尔自治区',广西:'广西壮族自治区',宁夏:'宁夏回族自治区',西藏:'西藏自治区'};
const provinceAliases=new Map<string,string>();
for(const c of cities){
 if(municipalities.has(c.province))continue;
 provinceAliases.set(c.province,c.province);
 provinceAliases.set(autonomousProvinces[c.province]??`${c.province}省`,c.province);
}
const provincePattern=new RegExp([...provinceAliases.keys()].sort((a,b)=>b.length-a.length).join('|'),'g');
export function matchCity(address:string){
 const raw=address.replace(/\s/g,'');
 const foundProvinces=new Set<string>();
 // Replace province prefixes with a delimiter so province tail + city head
 // (e.g. 河南平顶山 -> 南平, 陕西安康 -> 西安, 青海西宁 -> 海西) cannot form a foreign city.
 const stripped=raw.replace(provincePattern,(match,offset:number)=>{
  const tail=raw.slice(offset+match.length);
  const province=provinceAliases.get(match)!;
  if(match===province&&/^(路|街|大道|镇|村|区|县|市|州|自治州|盟|地区|藏族)/.test(tail))return match;
  if(/^(路|街|大道|镇|村)/.test(tail))return match;
  foundProvinces.add(province);
  return '|';
 });
 const matches:{city:typeof cities[number];isFull:boolean;index:number}[]=[];
 for(const m of stripped.matchAll(cityNames)){
  const name=m[0],city=aliases.get(name)!;
  const tail=stripped.slice(m.index+name.length);
  if(/^(路|街|大道|镇|村|省|区|县)/.test(tail))continue;
  if(name==='吉林')continue; // 吉林 alone may be the province. 吉林市 matches the full name above.
  matches.push({city,isFull:name===city.full,index:m.index});
 }
 const pickUnique=(list:typeof matches)=>{
  const unique=[...new Set(list.map(x=>x.city))];
  if(unique.length===1)return unique[0];
  if(unique.length>1){
   const fulls=[...new Set(list.filter(x=>x.isFull).map(x=>x.city))];
   if(fulls.length===1){
    const firstFullIndex=Math.min(...list.filter(x=>x.isFull).map(x=>x.index));
    if(list.every(x=>x.city===fulls[0]||x.index>firstFullIndex))return fulls[0];
   }
  }
  return undefined;
 };
 if(foundProvinces.size===1){
  const [province]=foundProvinces;
  const inProvince=matches.filter(x=>x.city.province===province);
  if(inProvince.length)return pickUnique(inProvince);
 }
 return pickUnique(matches);
}
export function locationFromAddress(value:SunSettings,address:string):SunSettings{
 if(value.locationMode===undefined||value.locationMode==='manual'||value.coordinateSource==='manual')return value;
 const city=matchCity(address);
 if(city)return {...value,latitude:city.latitude,longitude:city.longitude,utcOffset:8,locationMode:'preset',coordinateSource:'preset',locationName:city.name};
 return {...value,locationMode:'unresolved',locationName:undefined};
}
/** Older files may have disabled shadows. Only explicit coordinates/presets can restore calculation. */
export function restoreProjectLocation(value:SunSettings|undefined,address=''):SunSettings{
 const s=value??defaultSunSettings();
 if(s.locationMode!=='ignored')return s.locationMode==='unresolved'?locationFromAddress(s,address):s;
 if(s.coordinateSource==='manual')return {...s,locationMode:'manual'};
 const city=matchCity(address)||((s.coordinateSource==='preset'&&s.locationName)?matchCity(s.locationName):undefined);
 if(city)return {...s,latitude:city.latitude,longitude:city.longitude,locationMode:'preset',coordinateSource:'preset',locationName:city.name,utcOffset:8};
 return {...s,locationMode:'unresolved',coordinateSource:undefined,locationName:undefined};
}
export const locationResolved=(s:SunSettings)=>s.locationMode!=='unresolved'&&s.locationMode!=='ignored';
export const ignoresShadows=(s:SunSettings)=>s.locationMode==='ignored'||s.locationMode==='unresolved';
/** Advisory screening threshold, not a regulatory or city boundary. */
export const LOCATION_DISTANCE_WARNING_KM=200;
export function coordinateDistance(a:{latitude:number;longitude:number},b:{latitude:number;longitude:number}){
 const rad=Math.PI/180,lat=(b.latitude-a.latitude)*rad,lon=(b.longitude-a.longitude)*rad;
 const h=Math.sin(lat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(lon/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}
export function locationMismatch(s:SunSettings,address:string){
 if(!locationResolved(s))return undefined;
 const city=matchCity(address);if(!city)return undefined;
 const distance=coordinateDistance(s,city);
 return distance>LOCATION_DISTANCE_WARNING_KM?{city:city.name,distance,message:tx('经纬度与{0}参考点相距约 {1} km，超过 {2} km 提醒阈值。请核对地点、经纬度顺序和正负号；仍以经纬度计算，不自动覆盖。',city.name,Math.round(distance),LOCATION_DISTANCE_WARNING_KM)}:undefined;
}
export function winterShadowFactor(latitude:number){
 const p=latitude*Math.PI/180;
 return (.707*Math.tan(p)+.4338)/(.707-.4338*Math.tan(p));
}
export function locationNote(s:SunSettings){
 if(!locationResolved(s))return tx('必填：请输入可识别的城市地点，或填写完整经纬度。未收录的地点必须补充经纬度，阴影校核不能跳过。');
 const lon=s.longitude.toFixed(4),lat=s.latitude.toFixed(4);
 return s.locationMode==='preset'?tx('{0}城市预设 · 经度 {1}°，纬度 {2}°。按城市参考坐标计算阴影，项目精确位置可手动修改。',s.locationName,lon,lat):tx('已设经纬度 · 经度 {0}°，纬度 {1}°。',lon,lat);
}
