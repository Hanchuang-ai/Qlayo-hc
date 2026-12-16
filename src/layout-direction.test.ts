import {expect,it} from 'vitest';
import {autoLayout,layoutDirection,resolvedRoofEdge,roofEdgeAzimuth,tableSpacing} from './auto-layout';
import {corners,defaultArrays,defaultModule,detect} from './domain';
import {insidePolygon} from './polygon';
import {geographicYaw,newRoof,roofRect,toWorld,worldArray} from './roof-project';
import {panelOrientation} from './project-statistics';
import {layoutMarker,layoutMarkerBadge} from './layout-direction';
import {reshapeRegion} from './reshape-region';
import {recommendedGap} from './solar';
it('四个朝向的布置、间距、报告法线和画布箭头一致',()=>{
 const r={...newRoof(),yaw:.3};
 for(let direction=0;direction<4;direction++){
 const options={...r.layoutOptions,direction,tilt:20,wallHeight:0,tableRows:1,module:{...defaultModule,kind:'standard' as const},roofYaw:r.yaw};
 const result=autoLayout(r.roof,[],options);expect(result.count).toBeGreaterThan(0);expect(detect(result.arrays,[],r.roof)).toEqual([]);
 const expected=((180+90*direction-r.yaw*180/Math.PI)%360+360)%360;
 for(const a of result.arrays)expect(panelOrientation(worldArray(a,r)).azimuth).toBeCloseTo(expected);
 expect(tableSpacing(options).actual).toBe(recommendedGap(defaultModule.length,20,expected));
 const marker=layoutMarker({...r,layoutOptions:options})!,[x,z,bx,bz]=marker.segments[0];
 expect((Math.atan2(bx-x,-(bz-z))*180/Math.PI+360)%360).toBeCloseTo(expected);
 }
 expect(layoutDirection({portrait:true})).toBe(0);expect(layoutDirection({portrait:false})).toBe(1);
});
it('车棚起排边翻转，标记与起排位置同向',()=>{
 const r={...newRoof(),carport:{double:true,percent:10,clearance:2.5,startEnd:'start' as const}};
 const a=layoutMarker(r)!,b=layoutMarker({...r,carport:{...r.carport,startEnd:'end'}})!;
 expect(a.segments[3][1]).toBe(-r.roof.depth/2);expect(b.segments[3][1]).toBe(r.roof.depth/2);
 expect(a.segments[0][3]).toBeGreaterThan(a.segments[0][1]);expect(b.segments[0][3]).toBeLessThan(b.segments[0][1]);
 expect(layoutMarker({...r,carport:undefined,pitch:{kind:'single',axis:'z',high:1,percent:10,eave:3.5}})).toBeUndefined();
});

it('斜边布置跟随实际多边形边，地理朝向独立于屋面旋转',()=>{
 const outline=[{x:-18,z:-11},{x:18,z:-6},{x:18,z:11},{x:-18,z:11}];
 const roof={width:36,depth:22,outline};
 const r={...newRoof(),x:3,z:4,yaw:.3,northAngle:15,roof};
 const base={...r.layoutOptions,tilt:20,wallHeight:0,tableRows:1,roofYaw:geographicYaw(r)};
 const bearing=Math.atan2(5,36)*180/Math.PI;
 expect(roofEdgeAzimuth(roof,0)).toBeCloseTo(bearing);
 expect(roofEdgeAzimuth({...roof,outline:[outline[1],outline[0],outline[3],outline[2]]},0)).toBeCloseTo(bearing);
 for(const [options,expected] of [
  [{...base,roofEdge:0},(360+bearing-r.yaw*180/Math.PI-r.northAngle)%360],
  [{...base,azimuth:180},180],
 ] as const){
  const {count,arrays}=autoLayout(roof,[],options);
  expect(count).toBeGreaterThan(0);
  expect(detect(arrays,[],roof)).toEqual([]);
  for(const a of arrays){
   const {azimuth}=panelOrientation(worldArray(a,r));
   expect(azimuth).not.toBeNull();
   expect(((azimuth??NaN)-r.northAngle+360)%360).toBeCloseTo(expected);
  }
  expect(tableSpacing(options,roof).actual).toBeCloseTo(recommendedGap(defaultModule.length,20,expected));
  const marker=layoutMarker({...r,layoutOptions:options})!;
  const [x,z,bx,bz]=marker.segments[0];
  expect((Math.atan2(bx-x,-(bz-z))*180/Math.PI-r.northAngle+360)%360).toBeCloseTo(expected);
  if('roofEdge' in options){
   const a=toWorld(outline[0],r),b=toWorld(outline[1],r);
   expect(marker.referenceEdge).toEqual([a.x,a.z,b.x,b.z]);
  }else expect(marker.referenceEdge).toBeUndefined();
 }
});

it('组件朝向标记随屋面尺寸按相同比例缩放',()=>{
 const r={...newRoof(),x:0,z:0,yaw:0,roof:{width:30,depth:20}};
 const a=layoutMarker(r)!,b=layoutMarker({...r,roof:{width:60,depth:40}})!;
 expect(b.outline).toEqual(a.outline!.map(s=>s.map(v=>v*2)));
});

it('Core 箭头的圆底最多 28 px，且保持原来的朝向',()=>{
 const marker=layoutMarker(newRoof())!;
 const near=layoutMarkerBadge(marker,.02)!,far=layoutMarkerBadge(marker,1)!;
 expect(near.radius/.02*2).toBeCloseTo(28,8);
 expect(far.radius*2).toBeLessThan(28);
 const [x,z,bx,bz]=near.segments[0],original=marker.segments[0];
 expect(Math.atan2(bz-z,bx-x)).toBeCloseTo(Math.atan2(original[3]-original[1],original[2]-original[0]),8);
});

it('方向圆标随阵列移动，且整个圆标留在 L 形屋面轮廓内',()=>{
 const r=newRoof();
 const array={...defaultArrays()[0],rows:1,columns:1,x:7,z:-2};
 const outline=[{x:-10,z:-10},{x:10,z:-10},{x:10,z:0},{x:0,z:0},{x:0,z:10},{x:-10,z:10}];
 r.roof={width:20,depth:20,outline};
 r.arrays=[array];
 const single=layoutMarkerBadge(layoutMarker(r,true)!,.1)!;
 expect(single.cx).toBeCloseTo(7);
 expect(single.cz).toBeCloseTo(-2);
 r.arrays=[array,{...array,id:'other',x:-2,z:7}];
 const concave=layoutMarkerBadge(layoutMarker(r,true)!,.5)!;
 expect(insidePolygon({x:concave.cx,z:concave.cz},outline)).toBe(true);
 for(let i=0;i<32;i++){
  const angle=i*Math.PI/16;
  expect(insidePolygon({x:concave.cx+concave.radius*Math.cos(angle),z:concave.cz+concave.radius*Math.sin(angle)},outline)).toBe(true);
 }
});

it('L 形屋面的阵列中心贴近内角时，圆标向内移动并保持完整大小',()=>{
 const r=newRoof();
 r.roof={width:40,depth:40,outline:[{x:-20,z:-20},{x:20,z:-20},{x:20,z:0},{x:0,z:0},{x:0,z:20},{x:-20,z:20}]};
 const a={...defaultArrays()[0],rows:1,columns:1};
 r.arrays=[{...a,x:10,z:-10},{...a,id:'other',x:-10,z:9}];
 const unit=.2,marker=layoutMarker(r,true)!,badge=layoutMarkerBadge(marker,unit)!;
 expect(badge.radius*2/unit).toBeCloseTo(28);
 expect(Math.hypot(badge.cx,badge.cz+.5)).toBeLessThan(8);
 expect(Math.hypot(badge.cx,badge.cz+.5)).toBeGreaterThan(1);
});

it('旧项目默认沿边朝向与参考边高亮保持一致，越界索引安全降级',()=>{
 const r=newRoof();
 expect(resolvedRoofEdge(r.layoutOptions,r.roof)).toBe(2);
 const boundary=corners(roofRect(r));
 expect(layoutMarker(r)!.referenceEdge).toEqual([boundary[2].x,boundary[2].z,boundary[3].x,boundary[3].z]);
 const cardinal={...r,layoutOptions:{...r.layoutOptions,azimuth:180,azimuthMode:'auto' as const}};
 expect(resolvedRoofEdge(cardinal.layoutOptions,cardinal.roof)).toBeUndefined();
 expect(layoutMarker(cardinal)!.referenceEdge).toBeUndefined();
 const invalid={...r,layoutOptions:{...r.layoutOptions,roofEdge:99}};
 expect(resolvedRoofEdge(invalid.layoutOptions,invalid.roof)).toBeUndefined();
 expect(layoutMarker(invalid)!.referenceEdge).toBeUndefined();
 expect(roofEdgeAzimuth({...r.roof,outline:boundary},99)).toBe(180);
});

it('重画轮廓或边数变化时转换屋面边朝向，拖动顶点则保留原边索引',()=>{
 const outline=[{x:-15,z:-10},{x:15,z:-7},{x:15,z:10},{x:-15,z:10}];
 const roof={width:30,depth:20,outline};
 const r={...newRoof(),roof,layoutOptions:{...newRoof().layoutOptions,roofEdge:0}};
 const editedOutline=[{x:-15,z:-10},{x:15,z:-6},{x:15,z:10},{x:-15,z:10}];
 const dragged=reshapeRegion([r],r.id,{x:0,z:0,yaw:0,width:30,depth:20,outline:editedOutline})[0];
 expect(dragged.layoutOptions.roofEdge).toBe(0);
 expect(dragged.layoutOptions.azimuth).toBeUndefined();

 const redrawn=reshapeRegion([r],r.id,{x:0,z:0,yaw:0,width:30,depth:20,outline:editedOutline},true)[0];
 expect(redrawn.layoutOptions.roofEdge).toBeUndefined();
 expect(redrawn.layoutOptions.azimuthMode).toBe('manual');
 expect(redrawn.layoutOptions.azimuth).toBeCloseTo(roofEdgeAzimuth(roof,0));

 const southRect={...newRoof(),layoutOptions:{...newRoof().layoutOptions,roofEdge:2}};
 const redrawnSouth=reshapeRegion([southRect],southRect.id,{x:0,z:0,yaw:0,width:24,depth:16},true)[0];
 expect(redrawnSouth.layoutOptions.roofEdge).toBeUndefined();
 expect(redrawnSouth.layoutOptions.azimuth).toBe(180);
 expect(redrawnSouth.layoutOptions.azimuthMode).toBe('auto');
});
