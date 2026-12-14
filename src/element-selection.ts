import {type Obstacle,type Point} from './domain';

export type ProjectedPoint={u:number;v:number};
/** Extents of a drag rectangle after the plan view rotation has been applied. */
export type ProjectedBox={u0:number;u1:number;v0:number;v1:number};

/** Rotate two world corners into the screen axes and normalise the drag direction. */
export function projectedBox(a:Point,b:Point,project:(p:Point)=>ProjectedPoint):ProjectedBox{
 const pa=project(a),pb=project(b);
 return {u0:Math.min(pa.u,pb.u),u1:Math.max(pa.u,pb.u),v0:Math.min(pa.v,pb.v),v1:Math.max(pa.v,pb.v)};
}

/**
 * Pick every item whose whole footprint falls inside the box. Items that fail `pickable`
 * (locked elements) are skipped, so a batch action can never sweep them up by accident.
 */
export function pickBoxedIds<T extends {id:string}>(
 items:readonly T[],
 footprint:(item:T)=>readonly Point[],
 box:ProjectedBox,
 project:(p:Point)=>ProjectedPoint,
 pickable:(item:T)=>boolean=()=>true,
):string[]{
 const ids:string[]=[];
 for(const item of items){
  if(!pickable(item))continue;
  const points=footprint(item);
  if(points.length>0&&points.every(p=>{const q=project(p);return q.u>=box.u0&&q.u<=box.u1&&q.v>=box.v0&&q.v<=box.v1;}))ids.push(item.id);
 }
 return ids;
}

/** Locked elements are excluded from box selection and batch removal. */
export const isEditableObstacle=(o:Obstacle)=>!o.locked;

/** Only ids that still exist in the given roof and are editable may be deleted. */
export function deletableObstacleIds(ids:readonly string[],obstacles:readonly Obstacle[]):string[]{
 const byId=new Map(obstacles.map(o=>[o.id,o]));
 const result:string[]=[];
 for(const id of ids){
  const o=byId.get(id);
  if(o&&isEditableObstacle(o)&&!result.includes(id))result.push(id);
 }
 return result;
}
