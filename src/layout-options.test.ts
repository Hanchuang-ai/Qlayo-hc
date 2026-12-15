import {expect,it} from 'vitest';
import {autoLayout} from './auto-layout';
import {initial} from './domain';
import {removeIsolatedPanels} from './isolated-panels';
import {newRoof} from './roof-project';
import {planShadeZones,roofPlacementIssues} from './roof-shadows';
import {winterRays} from './solar';
import {createRoofOcclusion} from './array-shadows';
import {applyGlobalLayoutSwitches,initialLayoutDefaults,legacyGlobalSwitches} from './project-layout-defaults';

it('aligns both ends by dropping shaded columns without relaxing the module checks',()=>{
 const r={...newRoof(),roof:{width:32,depth:24},wallHeight:1.2};
 const options={...r.layoutOptions,wallHeight:1.2,edge:.3,tableRows:3,tilt:12,shadowLatitude:39.9,module:r.moduleSpec,removeIsolated:true};
 const normal=autoLayout(r.roof,[],options);
 const aligned=autoLayout(r.roof,[],{...options,alignEnds:true});
 expect(normal.arrays.some(a=>a.tableHeightOffset)).toBe(true);
 expect(aligned.count).toBeGreaterThan(0);
 expect(aligned.count).toBeLessThan(normal.count);
 expect(aligned.arrays.every(a=>a.rows===3&&!a.tableHeightOffset)).toBe(true);
 expect(roofPlacementIssues({...r,arrays:aligned.arrays})).toEqual([]);
 const model=createRoofOcclusion(r,winterRays(39.9));
 expect(aligned.arrays.some(a=>model.blocked(a))).toBe(false);
});
it('projects the reference shadow even before modules exist',()=>{
 const r=newRoof(),rays=winterRays(39.9);
 expect(planShadeZones([r],rays).length).toBeGreaterThan(0);
 expect(planShadeZones([{...r,wallHeight:0}],rays)).toEqual([]);
 expect(planShadeZones([r],[])).toEqual([]);
});
it('strict singleton filtering honours the actual module gap and keeps neighbouring singles',()=>{
 const row=(x:number,columns=1)=>({...initial,id:String(x),name:'row',x,z:0,tilt:0,rows:1,columns,azimuth:180,portrait:true,module:{width:1,length:1,power:400,gap:.02}});
 const arrays=[row(0,3),row(2.04),row(4)];
 expect(removeIsolatedPanels(arrays)).toHaveLength(3);
 expect(removeIsolatedPanels(arrays,true)).toEqual(arrays.slice(0,2));
});
it('synchronizes global switches atomically and clears stale alignEnds on lightweight or pitched roofs',()=>{
 const flat=newRoof('平屋面');
 const lightweight={...newRoof('轻质屋面'),moduleSpec:{...flat.moduleSpec,kind:'lightweight' as const},layoutOptions:{...flat.layoutOptions,alignEnds:true}};
 const pitched={...newRoof('坡屋面'),pitch:{kind:'gable' as const,axis:'z' as const,high:1 as const,percent:10,eave:6},layoutOptions:{...flat.layoutOptions,alignEnds:true}};
 const enabled={...initialLayoutDefaults,alignEnds:true,excludeDetachedSingles:true};
 expect(applyGlobalLayoutSwitches(flat,enabled).layoutOptions).toMatchObject({alignEnds:true,excludeDetachedSingles:true});
 expect(applyGlobalLayoutSwitches(lightweight,enabled).layoutOptions.alignEnds).toBeUndefined();
 expect(applyGlobalLayoutSwitches(lightweight,enabled).layoutOptions.excludeDetachedSingles).toBe(true);
 expect(applyGlobalLayoutSwitches(pitched,enabled).layoutOptions.alignEnds).toBeUndefined();
 expect(legacyGlobalSwitches([flat,{...flat,id:'r2',layoutOptions:{...flat.layoutOptions,alignEnds:true}}]).alignEnds).toBe(false);
 expect(legacyGlobalSwitches([{...flat,layoutOptions:{...flat.layoutOptions,alignEnds:true}}]).alignEnds).toBe(true);
});
