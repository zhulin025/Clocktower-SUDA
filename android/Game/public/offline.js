import {loadOfflineCampus,localMatch} from './offline-core.js';

// Preserve the web client's wire format and asynchronous message boundary.
// Only a local match allocates a simulation; the lobby never opens a socket.
export function openOffline(loadCampus=loadOfflineCampus){
  const doc=globalThis.document;
  const source=typeof __CLOCK_WORKER__==='string'?__CLOCK_WORKER__:'';
  let session=null,manualPause=false,preferWorker=!!source&&typeof Worker==='function';
  const paused=()=>manualPause||!!doc?.hidden;
  const active=s=>socket.readyState===1&&s===session;
  const deliver=(data,s=null)=>queueMicrotask(()=>{
    if(socket.readyState===1&&(!s||active(s)))socket.onmessage?.({data});
  });
  const emit=data=>deliver(JSON.stringify(data));

  function releaseURL(s){
    if(!s.workerURL)return;
    URL.revokeObjectURL(s.workerURL);
    s.workerURL=null;
  }
  function disposeWorker(s){
    s.worker?.terminate();
    s.worker=null;
    releaseURL(s);
  }
  function stop(){
    const s=session;
    if(!s)return;
    session=null;
    clearTimeout(s.watchdog);
    disposeWorker(s);
    s.game?.dispose();
    socket.backend='idle';
  }
  function failed(s){
    if(!active(s))return;
    stop();
    emit({type:'expired'});
    emit({type:'error',message:'本机对局加载失败，请返回大厅重试'});
  }
  function begin(s,backend){
    if(!active(s))return;
    clearTimeout(s.watchdog);
    socket.backend=backend;
    s.post({type:'pause',value:paused()});
    s.post(s.enter);
  }
  async function useInline(s){
    if(!active(s)||s.inline)return;
    s.inline=true;
    clearTimeout(s.watchdog);
    disposeWorker(s);
    preferWorker=false;
    s.watchdog=setTimeout(()=>failed(s),10000);
    try{
      const world=await loadCampus();
      if(!active(s))return;
      s.game=localMatch(world,text=>deliver(text,s));
      s.post=m=>s.game.handle(m);
      begin(s,'inline');
    }catch{failed(s)}
  }
  function enter(m){
    if(session)return;
    if(m.kind==='join'){
      emit({type:'error',message:'加入其他玩家的房间请使用局域网联机'});
      return;
    }
    const s=session={enter:{...m,type:'enter'}};
    socket.backend='loading';
    if(!preferWorker){void useInline(s);return}
    try{
      // No request to the lobby origin is needed when the user starts a match.
      s.workerURL=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
      const worker=s.worker=new Worker(s.workerURL);
      const fail=e=>{
        e?.preventDefault?.();
        if(!active(s)||s.worker!==worker)return;
        preferWorker=false;
        // A content policy or unsupported Worker can block startup. Never
        // silently replace an already playing match with a different match.
        if(s.post)failed(s);else void useInline(s);
      };
      worker.onerror=worker.onmessageerror=fail;
      worker.onmessage=({data})=>{
        if(!active(s)||s.worker!==worker)return;
        if(typeof data==='string'){deliver(data,s);return}
        if(!data?.ready){fail();return}
        releaseURL(s);
        s.post=m=>worker.postMessage(m);
        begin(s,'worker');
      };
      s.watchdog=setTimeout(fail,4500);
    }catch{void useInline(s)}
  }
  function syncPause(){session?.post?.({type:'pause',value:paused()})}
  const socket={
    readyState:1,offline:true,backend:'idle',bufferedAmount:0,
    setPaused(value){manualPause=!!value;syncPause()},
    send(data){
      if(socket.readyState!==1)return;
      let m;
      try{m=typeof data==='string'?JSON.parse(data):data}catch{return}
      if(!m||typeof m!=='object')return;
      switch(m.type){
        case 'ping':emit({type:'pong',now:m.now});return;
        case 'resume':emit({type:'expired'});return;
        case 'enter':case 'quick':enter(m);return;
        case 'leave':
          stop();manualPause=false;emit({type:'left'});return;
        default:session?.post?.(m);
      }
    },
    close(code=1000,reason=''){
      if(socket.readyState===3)return;
      socket.readyState=3;
      stop();
      doc?.removeEventListener('visibilitychange',syncPause);
      queueMicrotask(()=>socket.onclose?.({code,reason,wasClean:true}));
    }
  };
  doc?.addEventListener('visibilitychange',syncPause);
  queueMicrotask(()=>{
    if(socket.readyState!==1)return;
    socket.onopen?.();
    emit({type:'hello',lanURL:'',offline:true});
  });
  return socket;
}
