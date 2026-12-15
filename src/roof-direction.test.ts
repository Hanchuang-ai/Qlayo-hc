import {expect,it} from 'vitest';
import {defaultPitch,roofHeight} from './pitched-roof';
import {highEaveSegments,pitchSegments,turnPitch} from './roof-direction';
it('坡向箭头始终从高指向低，四次转向回到原方向',()=>{
 let p={...defaultPitch};
 for(let i=0;i<4;i++){const [x,z,bx,bz]=pitchSegments(30,20,p)[0];expect(roofHeight({width:30,depth:20},p,x,z)).toBeGreaterThan(roofHeight({width:30,depth:20},p,bx,bz));p=turnPitch(p);}
 expect(p).toEqual(defaultPitch);
});
it('双坡屋脊居中，方向与实际坡面一致',()=>{
 const p={...defaultPitch,kind:'gable' as const};
 expect(pitchSegments(30,20,p)).toEqual([[-15,0,15,0]]);
 expect(pitchSegments(30,20,turnPitch(p))).toEqual([[0,-10,0,10]]);
});

it('clips the high eave to actual edges of a polygonal footprint',()=>{
 const pitch={...defaultPitch,axis:'x' as const,high:1 as const};
 const roof={width:20,depth:12,outline:[
  {x:-10,z:-6},{x:10,z:-2},{x:10,z:1},{x:7,z:1},
  {x:7,z:3},{x:10,z:3},{x:10,z:6},{x:-10,z:6},
 ]};
 expect(highEaveSegments(roof,pitch)).toEqual([
  [{x:10,z:-2},{x:10,z:1}],[{x:10,z:3},{x:10,z:6}],
 ]);
 expect(highEaveSegments({width:20,depth:12},{...pitch,axis:'z',high:-1})).toEqual([
  [{x:-10,z:-6},{x:10,z:-6}],
 ]);
});

it('坡向标记随屋面等比例缩放，狭长屋面旋转后仍在边界内',()=>{
 for(const axis of ['x','z'] as const){const p={...defaultPitch,axis};
 const a=pitchSegments(30,20,p),b=pitchSegments(60,40,p);
 expect(b).toEqual(a.map(segment=>segment.map(v=>v*2)));
 for(const [x,z,bx,bz] of pitchSegments(500,2,p)){expect(Math.max(Math.abs(x),Math.abs(bx))).toBeLessThan(250);expect(Math.max(Math.abs(z),Math.abs(bz))).toBeLessThan(1);}
 }
});
