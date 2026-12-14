import {describe,expect,it} from 'vitest';
import {corners,type Obstacle,type Point} from './domain';
import {deletableObstacleIds,isEditableObstacle,pickBoxedIds,projectedBox,type ProjectedPoint} from './element-selection';

const obstacle=(id:string,x:number,z:number,locked=false):Obstacle=>({id,name:id,x,z,width:2,depth:2,yaw:0,height:1,...(locked?{locked:true}:{})});
const rotate=(deg:number)=>{const r=deg*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return (p:Point):ProjectedPoint=>({u:p.x*c-p.z*s,v:p.x*s+p.z*c});};
const footprint=(o:Obstacle)=>corners(o);

describe('element box selection',()=>{
 it('picks only elements fully inside the dragged rectangle',()=>{
  const items=[obstacle('a',0,0),obstacle('b',8,0),obstacle('c',0,8)];
  const project=rotate(0);
  const box=projectedBox({x:-2,z:-2},{x:2,z:2},project);
  expect(pickBoxedIds(items,footprint,box,project)).toEqual(['a']);
 });

 it('honours the plan rotation when matching the screen rectangle',()=>{
  const items=[obstacle('a',0,0),obstacle('b',0,8)];
  const project=rotate(90);
  // After a 90° rotation the element at z=8 projects to u=-8; only the origin is in the box.
  const box=projectedBox({x:-2,z:-2},{x:2,z:2},project);
  expect(pickBoxedIds(items,footprint,box,project)).toEqual(['a']);
 });

 it('skips locked elements even when they are inside the rectangle',()=>{
  const items=[obstacle('a',0,0,true),obstacle('b',8,0)];
  const project=rotate(0);
  const box=projectedBox({x:-20,z:-20},{x:20,z:20},project);
  expect(pickBoxedIds(items,footprint,box,project,isEditableObstacle)).toEqual(['b']);
 });

 it('rejects elements that are only partly inside',()=>{
  const items=[obstacle('a',0,0)];
  const project=rotate(0);
  const box=projectedBox({x:0,z:0},{x:2,z:2},project);
  expect(pickBoxedIds(items,footprint,box,project)).toEqual([]);
 });
});

describe('deletableObstacleIds',()=>{
 const items=[obstacle('a',0,0),obstacle('b',1,1,true)];
 it('drops unknown, duplicate and locked ids',()=>{
  expect(deletableObstacleIds(['a','b','a','missing'],items)).toEqual(['a']);
 });
 it('deletes nothing when the selection is all locked',()=>{
  expect(deletableObstacleIds(['b'],items)).toEqual([]);
 });
});
