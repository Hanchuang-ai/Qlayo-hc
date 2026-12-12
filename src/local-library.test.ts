import {expect,test} from 'vitest';
import {visibleProjects} from './recent-projects';

test('the ninth project stays in the library after collapsing the recent list',()=>{
 const items=Array.from({length:9},(_,i)=>({id:String(i),name:String(i),address:'',capacity:0,regions:0,updatedAt:9-i}));
 expect(visibleProjects(items,false)).toHaveLength(8);
 expect(visibleProjects(items,true)[8]?.name).toBe('8');
});
