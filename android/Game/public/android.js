// Native capabilities are restricted to this App's bundled game page.
const native=window.Clocktower;
const pending=new Map();
let serial=0;
const tell=(op,values={})=>native?.postMessage(JSON.stringify({op,...values}));
export const bridge={
  seed:JSON.parse(native?.seed()||'{}'), report:(phase,detail='')=>tell('report',{phase,detail:String(detail).slice(0,180)}),
  save:(key,value)=>tell('save',{key,json:JSON.stringify(value)}),
  scan:()=>tell('scan'),copy:value=>tell('copy',{value}),
  sound:()=>tell('sound'), vibrate:()=>tell('tap'),
  onScan:null,onActive:null,onInactive:null
};
window.clockReceive=m=>{
  if(m.op==='scan')return bridge.onScan?.(m.value,m.error);
  if(m.op==='active')return bridge.onActive?.();
  if(m.op==='inactive')return bridge.onInactive?.();
  const s=pending.get(m.id);if(!s)return;
  if(m.op==='open'){s.readyState=1;s.onopen?.()}
  if(m.op==='message'){s.readyState=1;s.onmessage?.({data:m.text})}
  if(m.op==='closed'){
    pending.delete(s.id);s.readyState=3;
    s.onclose?.({code:m.code||1006,reason:m.reason});
  }
};
// A scanned code can never set a public hostname or navigate the WebView.
export function hostFrom(text){
  const raw=String(text||'').trim();
  const m=raw.match(/^(?:http:\/\/)?(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?\/?(?:\?room=([a-f\d]{6}))?$/i);
  if(!m)return null;
  const octets=m[1].split('.').map(Number),[a,b]=octets,port=Number(m[2]||8796);
  if(!(a===10||a===192&&b===168||a===172&&b>=16&&b<=31)||octets.some(x=>x>255)||port<1||port>65535)return null;
  return {host:octets.join('.')+':'+port,room:m[3]?.toUpperCase()||''};
}
export const publicOrigin='https://suda.halili.win/fps';
export function publicCode(text){
  const raw=String(text||'').trim();
  const m=raw.match(/^(?:https:\/\/suda\.halili\.win\/fps\/?\?room=)?([a-f\d]{6})$/i);
  return m?.[1].toUpperCase()||'';
}
export function openLAN(host){
  if(hostFrom(host)?.host!==host||!host)throw Error('无效的局域网地址');
  return channel('connect',{host},'lan');
}
export function openPublic(room){
  if(room!=='new'&&!/^[A-F0-9]{6}$/.test(room))throw Error('无效的公网房间码');
  return channel('connectPublic',{room},'public');
}
function channel(op,params,backend){
  const s={id:++serial,readyState:0,offline:false,backend,
    send(text){if(this.readyState===1)tell('send',{id:this.id,text})},
    close(leaving=true){if(this.readyState===3)return;pending.delete(this.id);this.readyState=3;tell('disconnect',{id:this.id,leaving})}
  };
  pending.set(s.id,s);tell(op,{id:s.id,...params});return s;
}
window.addEventListener('error',e=>bridge.report('scriptError',e.message||'加载错误'));
window.addEventListener('unhandledrejection',e=>bridge.report('rejection',e.reason?.message||String(e.reason)));
