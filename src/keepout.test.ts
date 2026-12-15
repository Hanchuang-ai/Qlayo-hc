import {it,expect} from 'vitest';
import {autoLayout} from './auto-layout';
import {detect,footprint,overlaps,type Obstacle} from './domain';
import {shadowZones} from './shadow-zones';
import {defaultPitch} from './pitched-roof';
import {newRoof} from './roof-project';
import {drawingObjectGeometry} from './drawing-object';
import {parseWorkspace} from './workspace-file';
const roof={width:30,depth:20};
const zone:Obstacle={id:'keepout',name:'禁布区 1',kind:'keepout',x:0,z:0,width:8,depth:8,yaw:.3,height:0};
const options={portrait:true,tilt:20,edge:.5,gap:1,maxColumns:18};
for(const pitch of [undefined,defaultPitch])it(`禁布区阻止自动布置，模式 ${pitch?.kind??'flat'}`,()=>{
 const r=autoLayout(roof,[zone],{...options,pitch});expect(r.count).toBeGreaterThan(0);
 expect(r.arrays.every(a=>!overlaps(footprint(a),zone))).toBe(true);
 expect(detect(r.arrays,[zone],roof)).toEqual([]);
});
it('禁布区没有阴影，但已有阵列进入时报告冲突',()=>{
 expect(shadowZones(roof,[zone],0)).toEqual(shadowZones(roof,[],0));
 const a=autoLayout(roof,[],{...options,pitch:defaultPitch}).arrays.find(a=>overlaps(footprint(a),zone))!;
 expect(a).toBeDefined();expect(detect([a],[zone],roof).some(i=>i.ids.includes(zone.id))).toBe(true);
});
it('项目保存重载保留零高度禁布区，拒绝未知类别',()=>{
 const r=newRoof();r.obstacles=[zone];
 const p={version:3,name:'测试',roofs:[r],activeId:r.id,solarHour:9,backgroundColor:'#ffffff',groundColor:'#ffffff'};
 expect(parseWorkspace(JSON.stringify(p)).roofs[0].obstacles[0]).toEqual(zone);
 expect(()=>parseWorkspace(JSON.stringify({...p,roofs:[{...r,obstacles:[{...zone,kind:'unknown'}]}]}))).toThrow();
});

it('round-trips a drawn concave keepout and lays out panels in its open corner',()=>{
 const r={...newRoof(),roof};
 const outline=[{x:-4,z:-4},{x:4,z:-4},{x:4,z:-2},{x:-2,z:-2},{x:-2,z:4},{x:-4,z:4}];
 const drawn=drawingObjectGeometry(r,zone,{x:0,z:0,yaw:0,width:8,depth:8,outline});
 r.obstacles=[drawn];
 const project={version:3,name:'Keepout',roofs:[r],activeId:r.id,solarHour:9,backgroundColor:'#ffffff',groundColor:'#ffffff'};
 const [restored]=parseWorkspace(JSON.stringify(project)).roofs[0].obstacles;
 expect(restored).toEqual(drawn);
 expect(restored.outline).toEqual(outline);

 const settings={...options,tilt:0,gap:0,edge:0,wallHeight:0,tableRows:1,maxColumns:1,
  spacingMode:'manual' as const,rowGap:0,module:{width:1,length:1,gap:0,power:500}};
 const result=autoLayout(roof,[restored],settings);
 expect(detect(result.arrays,[restored],roof)).toEqual([]);
 expect(result.arrays.some(a=>a.x>0&&a.x<3&&a.z>0&&a.z<3)).toBe(true);
 expect(result.count).toBeGreaterThan(autoLayout(roof,[{...restored,outline:undefined}],settings).count);
});
