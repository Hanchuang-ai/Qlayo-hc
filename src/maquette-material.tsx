import {createContext,useContext,useEffect,useMemo} from 'react';
import * as THREE from 'three';
export const MaquetteSunContext=createContext({x:-.5,y:.8,z:-.4});
/** Maximum drawn parapet height (m) for the 3D facade preview. User-set parapet heights
 * stay untouched for planning/shading calculations; the drawn shell is capped so the
 * parapet reads as a slim coping instead of a bulky band. */
export const FACADE_PARAPET_MAX=0.42;
export const visualParapetHeight=(wallHeight:number)=>Math.min(Math.max(0,wallHeight),FACADE_PARAPET_MAX);
/** Stable, neutral face shading used only by the design canvas, not delivery rendering.
 * Works for boxes, pitched walls and extruded footprints without changing geometry groups.
 *
 * `facadeHeight` (metres) turns on a clean modern factory facade derived from the supplied
 * aerial reference: warm beige flat metal panels, a dark grey base course with a thin light-blue
 * accent line, white projecting pilasters dividing the bays, one tall continuous ribbon window
 * with dark aluminium frames, and a white fascia/coping edged by a second thin blue accent
 * stripe. Every detail (panel seams, frames, glazing reflections, stripes, drop shadows) is
 * procedural, so geometry, camera and proportions stay untouched. `groundY` is the local-space
 * Y of the ground (0 for flat shells, -3.5 for pitched meshes). The parapet band above the
 * ribbon window is a neutral light grey (mid-tone of the user-marked colours). Pass 0 facadeHeight to keep the
 * plain massing (shading-only / annex solids). Facade mix is roughly 7:2:1 glass:beige:grey with
 * large low-contrast glazing panes,
 * with a pure white coping. White pilasters run only through the glazing band and end on a
 * white sill band of the same width above the beige wall.
 */
export function MaquetteWallMaterial({doubleSide=false,shading=false,opacity=1,facadeHeight=0,groundY=0}:{
 doubleSide?:boolean;shading?:boolean;opacity?:number;facadeHeight?:number;groundY?:number;
}) {
 const sun=useContext(MaquetteSunContext);
 const material=useMemo(()=>{
  const m=new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,side:doubleSide?THREE.DoubleSide:THREE.FrontSide,transparent:opacity<1,opacity});
  m.onBeforeCompile=shader=>{
   shader.uniforms.studySun={value:new THREE.Vector3(sun.x,sun.y,sun.z).normalize()};
   shader.uniforms.studyLight={value:new THREE.Color(shading?'#aeb6c0':'#dededb')};
   shader.uniforms.studyDark={value:new THREE.Color(shading?'#7d8692':'#a2a4a2')};
   shader.uniforms.studyTop={value:new THREE.Color(shading?'#c5ccd4':'#fafbf9')};
   shader.uniforms.studyWallHeight={value:facadeHeight};
   shader.uniforms.studyGroundY={value:groundY};
   // Facade palette (sRGB hex → linear working colour space, output converted back on screen).
   shader.uniforms.studyClad={value:new THREE.Color('#e7e0d2')};
   shader.uniforms.studyCladShade={value:new THREE.Color('#c1b9aa')};
   shader.uniforms.studyBase={value:new THREE.Color('#4a4c4f')};
   shader.uniforms.studyBaseShade={value:new THREE.Color('#333538')};
   shader.uniforms.studyPilaster={value:new THREE.Color('#f5f4f0')};
   shader.uniforms.studyPilasterShade={value:new THREE.Color('#d3d1ca')};
   shader.uniforms.studyFascia={value:new THREE.Color('#ffffff')};
   shader.uniforms.studyFasciaShade={value:new THREE.Color('#e4e7e9')};
   shader.uniforms.studyStripe={value:new THREE.Color('#79aed8')};
   shader.uniforms.studyStripeShade={value:new THREE.Color('#5689b4')};
   shader.uniforms.studyGlassSky={value:new THREE.Color('#a8c1d5')};
   shader.uniforms.studyGlassDeep={value:new THREE.Color('#53758f')};
   shader.uniforms.studyFrame={value:new THREE.Color('#454f58')};
   shader.uniforms.studyFrameShade={value:new THREE.Color('#333b42')};
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vStudyNormal;\nvarying vec3 vLocalNormal;\nvarying vec3 vLocalPos;\nvarying float vLocalY;').replace('void main() {','void main() {\nvStudyNormal=mat3(modelMatrix)*normal;\nvLocalNormal=normal;\nvLocalPos=position;\nvLocalY=position.y;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vStudyNormal;\nvarying vec3 vLocalNormal;\nvarying vec3 vLocalPos;\nvarying float vLocalY;\nuniform vec3 studySun;\nuniform vec3 studyLight;\nuniform vec3 studyDark;\nuniform vec3 studyTop;\nuniform float studyWallHeight;\nuniform float studyGroundY;\nuniform vec3 studyClad;\nuniform vec3 studyCladShade;\nuniform vec3 studyBase;\nuniform vec3 studyBaseShade;\nuniform vec3 studyPilaster;\nuniform vec3 studyPilasterShade;\nuniform vec3 studyFascia;\nuniform vec3 studyFasciaShade;\nuniform vec3 studyStripe;\nuniform vec3 studyStripeShade;\nuniform vec3 studyGlassSky;\nuniform vec3 studyGlassDeep;\nuniform vec3 studyFrame;\nuniform vec3 studyFrameShade;\nfloat studyJoint(float coord,float period,float halfWidth){\n float d=abs(fract(coord/period+0.5)-0.5)*period;\n float aa=max(fwidth(coord),1e-4);\n return 1.0-smoothstep(halfWidth,halfWidth+aa*1.4,d);\n}\nfloat studyGrain(vec2 p,float scale){\n p=floor(p*scale);\n return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);\n}').replace('#include <color_fragment>',`#include <color_fragment>
    vec3 studyNormal=normalize(vStudyNormal);
    #ifdef DOUBLE_SIDED
     studyNormal*=gl_FrontFacing?1.0:-1.0;
    #endif
    float studyExposure=clamp(0.5+0.5*dot(studyNormal,studySun),0.0,1.0);
    vec3 studyColor=mix(studyDark,studyLight,studyExposure);
    studyColor=mix(studyColor,studyTop,smoothstep(0.55,0.95,studyNormal.y));
    diffuseColor.rgb=studyColor;
    if(studyWallHeight>0.0){
      vec3 localN=normalize(vLocalNormal);
      float isWall=1.0-smoothstep(0.30,0.60,abs(localN.y));
      float H=studyWallHeight;
      float y=vLocalY-studyGroundY;
      vec3 tangent=(abs(localN.y)<0.5)?normalize(cross(localN,vec3(0.0,1.0,0.0))):vec3(1.0,0.0,0.0);
      float u=dot(vLocalPos,tangent);
      float fy=max(fwidth(y),1e-4);
      float fu=max(fwidth(u),1e-4);
      // Sun/sky ramps for the palette families.
      vec3 clad=mix(studyCladShade,studyClad,studyExposure);
      vec3 baseC=mix(studyBaseShade,studyBase,studyExposure);
      vec3 pilaster=mix(studyPilasterShade,studyPilaster,studyExposure);
      vec3 fascia=mix(studyFasciaShade,studyFascia,studyExposure);
      vec3 stripe=mix(studyStripeShade,studyStripe,studyExposure);
      vec3 frame=mix(studyFrameShade,studyFrame,studyExposure);
      // Warm beige flat panels: fine grain, faint 1.2 m x 1.2 m panel seams.
      clad*=0.985+0.03*studyGrain(vec2(u,y),20.0);
      clad*=mix(1.0,0.965,max(studyJoint(u,1.2,0.004),studyJoint(y,1.2,0.004)));
      baseC*=0.96+0.06*studyGrain(vec2(u,y),12.0);
      baseC*=mix(1.0,0.90,studyJoint(u,1.2,0.005));
      pilaster*=0.99+0.02*studyGrain(vec2(u,y),20.0);
      // Elevation zones (normalised to wall height).
      float baseY=H*0.06;
      float w0=H*0.26,w1=H*0.96;
      float fasciaY=H*0.96;
      float baseLine0=H*0.06,baseLine1=H*0.071;
      vec3 wall=clad;
      // Dark grey base course with a thin light-blue accent line along its top.
      float base=1.0-smoothstep(baseY-fy,baseY+fy,y);
      wall=mix(wall,baseC,base);
      float baseLine=smoothstep(baseLine0-fy,baseLine0+fy,y)*(1.0-smoothstep(baseLine1-fy,baseLine1+fy,y));
      wall=mix(wall,stripe,baseLine*0.95);
      // White projecting pilasters every 6.0 m (0.45 m wide): light face, edge highlight and side shadows.
      float mp=abs(fract(u/6.0+0.5)-0.5)*6.0;
      float pierZone=smoothstep(w0-fy,w0+fy,y);
      float pier=clamp((1.0-smoothstep(0.225-fu,0.225+fu,mp))*pierZone,0.0,1.0);
      float pierAO=(1.0-smoothstep(0.225,0.42,mp))*(1.0-pier)*pierZone;
      wall=mix(wall,pilaster,pier);
      float pierEdge=(1.0-smoothstep(0.012,0.012+fu*1.5,abs(mp-0.225)))*pierZone;
      wall=mix(wall,pilaster*1.04,pierEdge*0.6);
      wall*=1.0-0.07*pierAO;
      // Tall continuous ribbon window with dark aluminium frame, mullions and transom.
      float wMask=smoothstep(w0-fy,w0+fy,y)*(1.0-smoothstep(w1-fy,w1+fy,y));
      float wOpen=wMask*(1.0-pier);
      float wFrameEdge=smoothstep(0.225-fu,0.225+fu,mp)*(1.0-smoothstep(0.255-fu,0.255+fu,mp));
      float wTopRail=smoothstep(w1-0.035-fy,w1-0.035+fy,y)*(1.0-smoothstep(w1-fy,w1+fy,y));
      float mullD=abs(mp-3.0);
      float wMull=(1.0-smoothstep(0.012,0.012+fu*1.6,mullD))*wOpen;
      float trD=abs(y-(w0+(w1-w0)*0.5));
      float wTrans=(1.0-smoothstep(0.009,0.009+fy*1.6,trD))*wOpen;
      float wFrame=clamp(wFrameEdge*wMask+wTopRail*(1.0-pier)+wMull+wTrans,0.0,1.0);
      // Dark tinted glazing: sky reflection gradient, soft sheen and pane-to-pane variation.
      float gyN=clamp((y-w0)/(w1-w0),0.0,1.0);
      float sheen=0.5+0.5*sin((u*0.30+y*0.55)*1.4);
      float paneVar=studyGrain(vec2(floor(u/2.75),floor((y-w0)/1.38)),1.0);
      float gl=clamp(0.07+0.22*studyExposure+0.33*gyN+0.06*sheen+0.08*(paneVar-0.5),0.0,1.0);
      vec3 glass=mix(studyGlassDeep,studyGlassSky,gl);
      float paneMask=clamp(wOpen*(1.0-wFrameEdge),0.0,1.0);
      wall=mix(wall,glass,paneMask*0.97);
      vec3 softFrame=mix(frame,glass,0.30);
      wall=mix(wall,softFrame,wFrame);
      // White horizontal band, as wide as the pilasters, separating glazing from the beige wall.
      float sillBand=smoothstep(w0-0.45-fy,w0-0.45+fy,y)*(1.0-smoothstep(w0-fy,w0+fy,y));
      wall=mix(wall,pilaster,sillBand);
      // Soft sill shadow under the ribbon window.
      float sillW=smoothstep(w0-0.45-H*0.04,w0-0.45,y)*(1.0-smoothstep(w0-0.45-fy,w0-0.45+fy,y));
      wall*=1.0-0.15*sillW;
      // Light grey parapet band: everything above the ribbon window (fascia + wall) is one tone.
      float parapetMask=smoothstep(w1-fy,w1+fy,y);
      wall=mix(wall,fascia,parapetMask);
      float topSeam=smoothstep(H*0.992-fy,H*0.992+fy,y);
      wall=mix(wall,frame*0.85,topSeam*0.75);
      // Subtle contact shading near the ground.
      wall*=1.0-0.07*(1.0-smoothstep(0.0,0.25*H,y));
      diffuseColor.rgb=mix(diffuseColor.rgb,wall,isWall);
    }
   `);
  };
  m.customProgramCacheKey=()=>shading?'pvlane-sun-maquette-shading-v17':'pvlane-sun-maquette-v17';
  return m;
 },[doubleSide,shading,sun.x,sun.y,sun.z,facadeHeight,groundY]);
 useEffect(()=>()=>material.dispose(),[material]);
 return <primitive object={material} attach="material"/>;
}
