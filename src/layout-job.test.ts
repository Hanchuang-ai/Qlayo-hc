import {expect,test} from 'vitest';
import {planLayout} from './layout-job';
import {newRoof} from './roof-project';
import {layoutRoof} from './roof-canopy-layout';
import {MAX_PROJECT_PANELS} from './project-limits';

test('worker input preserves the existing layout, ignores shading-only buildings and does not mutate the project',()=>{
 const r=newRoof(),block={...newRoof(),shadingOnly:true,x:1000};
 const job={roofs:[r,block],edges:{edge:.6,ridge:.6}};
 const results=planLayout(structuredClone(job));
 expect([...results.keys()]).toEqual([r.id]);
 expect(results.get(r.id)).toEqual(layoutRoof(r,{...r.layoutOptions,removeIsolated:true,alignment:'center',
  ridgeEdge:.6,module:r.moduleSpec,wallHeight:r.wallHeight,roofYaw:0,limit:MAX_PROJECT_PANELS},[]));
 expect(r.arrays).toEqual([]);
 expect(planLayout({...job,activeId:r.id})).toEqual(results);
});
