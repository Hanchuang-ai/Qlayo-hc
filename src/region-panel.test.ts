import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it,vi} from 'vitest';
import {drawingRegionGeometry} from './drawing-region';
import {initialRegionForm} from './region-form';
import {RegionPanel} from './region-panel';
import {newRoof} from './roof-project';

it('shows single-slope fields for both new rectangle and polygon drafts',()=>{
 const roof=initialRegionForm(newRoof(),'single');
 const rect={x:0,z:0,width:12,depth:8,yaw:0};
 const outline=[{x:-6,z:-4},{x:6,z:-2},{x:6,z:4},{x:-6,z:4}];
 const handler=vi.fn();
 for(const draft of [roof,drawingRegionGeometry(roof,rect),drawingRegionGeometry(roof,{...rect,outline})]){
  const html=renderToStaticMarkup(createElement(RegionPanel,{
   region:draft,creatingRegion:true,geometryOnly:true,objectSelection:[],disabled:false,
   onChange:handler,onObjectSelectionChange:handler,onAdd:handler,onDeleteObjects:handler,
   onApplyObjectEdit:handler,onApplyObjectArray:()=>false,onPreviewObjectArray:handler,onUngroupArray:handler,
  }));
  expect(html).toContain('低侧高度');
  expect(html).toContain('aria-label="坡度 %"');
  expect(html).toContain('旋转坡向');
  expect(html).not.toContain('女儿墙高度');
 }
});
