import {expect,test} from 'vitest';
import {detect,footprint,initial,overlaps} from './domain';

test('broad phase preserves exact ordered pairs for rotated, touching and overlapping arrays',()=>{
 const arrays=Array.from({length:180},(_,i)=>({...initial,id:String(i),name:String(i),
  x:(i*37)%29,z:(i*17)%23,rows:1,columns:i%4+1,azimuth:i*13%360}));
 const a=arrays[0];
 arrays.push({...a,id:'duplicate'},{...a,id:'touching',x:a.x+footprint(a).width});
 const rects=arrays.map(footprint),expected:string[][]=[];
 rects.forEach((r,i)=>{for(let j=i+1;j<rects.length;j++)
   if(overlaps(r,rects[j]))expected.push([arrays[i].id,arrays[j].id]);});
 expect(detect(arrays,[],{width:100,depth:100}).filter(x=>x.kind==='array').map(x=>x.ids)).toEqual(expected);
});
