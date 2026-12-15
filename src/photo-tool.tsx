import {lazy,Suspense} from 'react';
import {registerWorkbenchAddon} from './workbench-addons';
import './photo-project';
import {tx} from './i18n';
const PhotoMatchPanel=lazy(()=>import('./photo-match-panel').then(m=>({default:m.PhotoMatchPanel})));
/** Photo match on the canvas toolbar: pick roof corners on a site photo and show the 3D design in it. */
registerWorkbenchAddon({id:'photo',
 tool:{icon:'site-photo',label:tx('实景匹配'),leading:true,
  tooltip:()=>tx('实景匹配'),
  disabled:({project,running})=>!project.hasRegions||running},
 panel:({project:p,active,setExtra,save,close})=><Suspense fallback={<span role="status">{tx('正在加载实景匹配…')}</span>}><PhotoMatchPanel sunSettings={p.sunSettings} roofs={p.roofs} site={p.roofs} initialId={active.id} base={p.baseImage} overlays={p.imageOverlays} items={p.photoViews} sitePoints={p.sitePoints}
  onSave={(photoViews,sitePoints)=>save({photoViews,sitePoints})} onApply={(views,sites)=>{setExtra('sitePoints',sites);setExtra('photoViews',views);}} onClose={close}/></Suspense>});
