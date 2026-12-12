import {planLayout,type LayoutJob,type LayoutReply} from './layout-job';

self.onmessage=({data}:MessageEvent<LayoutJob>)=>{
 let reply:LayoutReply;
 try{reply={results:planLayout(data)};}
 catch(error){reply={error:error instanceof Error?error.message:String(error)};}
 self.postMessage(reply);
};
