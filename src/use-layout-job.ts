import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {language,tx} from './i18n';
import type {LayoutJob,LayoutReply,LayoutResult} from './layout-job';

function createWorker(){
 try{
  return new Worker(new URL('./layout.worker.ts',import.meta.url),{type:'module',name:'qlayo-layout-'+language});
 }catch{return undefined;}
}

export function useLayoutJob(snapshot:object,inWorkspace:boolean,onLayoutTab:boolean,setMessage:(text:string)=>void){
 const worker=useRef<Worker|undefined>(undefined);
 const busy=useRef(false);
 const revision=useRef(0);
 const abortActive=useRef<(()=>void)|undefined>(undefined);
 const [layoutBusy,setBusy]=useState(false);
 useLayoutEffect(()=>{
  revision.current++;
  // Cancel an in-flight worker immediately so the user can re-run without waiting for a stale large job.
  abortActive.current?.();
 },[snapshot,inWorkspace]);
 // Start loading the geometry module while the user inspects the layout settings.
 useEffect(()=>{
  if(!inWorkspace||!onLayoutTab||worker.current)return;
  const w=createWorker();
  if(!w)return;
  worker.current=w;
  w.onerror=()=>{w.terminate();if(worker.current===w)worker.current=undefined;};
 },[inWorkspace,onLayoutTab]);
 useLayoutEffect(()=>()=>{
  revision.current++;
  abortActive.current?.();
  worker.current?.terminate();
  worker.current=undefined;
 },[]);

 // There is only one in-flight job. Keep the worker warm for subsequent updates.
 async function calculate(job:LayoutJob){
  const w=worker.current??=createWorker();
  if(w){
   const reply=await new Promise<LayoutReply|'aborted'|undefined>(resolve=>{
    let settled=false;
    const finish=(value:LayoutReply|'aborted'|undefined)=>{
     if(settled)return;
     settled=true;
     abortActive.current=undefined;
     w.onmessage=w.onerror=w.onmessageerror=null;
     resolve(value);
    };
    abortActive.current=()=>{
     w.terminate();
     if(worker.current===w)worker.current=undefined;
     finish('aborted');
    };
    w.onmessage=({data}:MessageEvent<LayoutReply>)=>finish(data);
    w.onerror=w.onmessageerror=()=>finish(undefined);
    try{w.postMessage(job);}catch{finish(undefined);}
   });
   if(reply==='aborted')return undefined;
   if(reply){
    if('error' in reply)throw new Error(reply.error);
    return reply.results;
   }
   w.terminate();
   worker.current=undefined;
  }
  // Local files or a restricted webview can block worker startup.
  return (await import('./layout-job')).planLayout(job);
 }

 async function startLayout(action:(run:(job:LayoutJob)=>Promise<Map<string,LayoutResult>|undefined>)=>Promise<void>){
  if(busy.current)return;
  busy.current=true;
  const version=revision.current;
  setBusy(true);
  setMessage(tx('布置中…'));
  try{
   await action(async job=>{
    let results;
    try{results=await calculate(job);}
    catch(error){if(version===revision.current)throw error;}
    if(version!==revision.current){
     setMessage(tx('项目已变更，请重新布置'));
     return;
    }
    return results;
   });
  }finally{busy.current=false;setBusy(false);}
 }
 return {layoutBusy,startLayout};
}
