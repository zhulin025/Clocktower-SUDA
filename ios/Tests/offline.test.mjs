import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Worker as Thread} from 'node:worker_threads';
import {resolveObjectURL} from 'node:buffer';
import {fileURLToPath} from 'node:url';
import {buildSync} from '../Tools/node_modules/esbuild/lib/main.js';
import {loadOfflineCampus,localMatch} from '../Game/public/offline-core.js';
import {openOffline} from '../Game/public/offline.js';
import {Campus} from '../Game/shared/world.js';
import {HZ} from '../Game/shared/rules.js';

const campusURL=new URL('../Game/public/campus.json',import.meta.url);
const workerSource=buildSync({
  entryPoints:[fileURLToPath(new URL('../Game/public/offline-engine.js',import.meta.url))],
  target:'safari16',platform:'browser',format:'iife',bundle:true,minify:true,write:false
}).outputFiles[0].text;
const campus=()=>JSON.parse(readFileSync(campusURL));
const world=new Campus(campus());

function match(mode,size=16,practice=false){
  const replies=[];
  let task=null,now=0,frame,count=0;
  const timer={
    schedule(cb){assert.equal(task,null);return task=cb},
    cancel(cb){assert.equal(task,cb);task=null},
    now:()=>now,
  };
  const game=localMatch(world,text=>{
    const m=JSON.parse(text);
    if(m.type==='frame'){frame=m;count++}else replies.push(m);
  },timer);
  const send=(type,args={})=>game.handle({type,...args});
  send('enter',{mode,size,practice,kind:'quick',difficulty:'easy',name:'<东吴先锋>',fill:false,gun:4});
  return {
    get frame(){return frame}, get count(){return count}, get playing(){return !!task},
    send,replies,act:(cmd,value)=>send('do',{cmd,value}),
    advance(n){for(let i=0;i<n;i++){now+=1000/HZ+.00001;task?.()}},
    dispose:game.dispose
  };
}
for(const [mode,size]of [['control',8],['control',16],['survival',24]]){
  test('offline '+mode+' '+size+' waits for readiness, fills with bots, finishes and restarts',()=>{
    const q=match(mode,size);
    assert.deepEqual(q.replies.map(m=>m.type),['identity','room','play']);
    const [identity,room,boot]=q.replies;
    assert.equal(room.started,true);
    assert.equal(room.host,identity.id);
    assert.equal(room.setup.difficulty,'easy');
    assert.equal(room.setup.fill,true);
    assert.equal(room.roster.length,size);
    assert.equal(room.roster.filter(p=>p.bot).length,size-1);
    assert.equal(room.roster[0].name,'东吴先锋');
    assert.ok(boot.loot.length>0);
    q.advance(1000);
    assert.equal(q.count,0);
    q.send('ready');q.send('ready');
    assert.equal(q.frame.t,0);
    assert.equal(q.count,1);
    if(mode==='survival'){
      assert.equal(q.frame.players[0].air,'plane');
      q.act('jump');q.advance(2);
      assert.equal(q.frame.players[0].air,'dive');
      q.act('jump');q.advance(2);
      assert.equal(q.frame.players[0].air,'chute');
    }else{
      assert.equal(q.frame.players[0].gun,4);
      assert.equal(q.frame.points.length,2);
    }
    q.advance(HZ*340);
    assert.ok(q.frame.done);
    assert.ok(q.frame.players.some(p=>p.kills>0));
    assert.equal(typeof q.frame.me.damage,'number');
    assert.equal(q.playing,false);
    const frames=q.count;
    q.advance(150);assert.equal(q.count,frames);
    q.send('start');
    assert.deepEqual(q.replies.slice(-2).map(m=>m.type),['room','play']);
    q.send('ready');assert.equal(q.frame.t,0);assert.equal(q.frame.done,null);
    q.send('leave');assert.equal(q.replies.at(-1).type,'left');assert.equal(q.playing,false);
  });
}

test('local exploration supports map, driving and paused loadout changes without stale controls',()=>{
  const q=match('explore');
  assert.equal(q.replies[1].setup.fill,false);
  q.send('ready');
  assert.equal(q.frame.players.length,1);
  q.act('warp','park:1');q.act('use');q.advance(2);
  assert.equal(q.frame.players[0].vehicle,1);
  q.send('in',{seq:9,z:1,yaw:0});q.advance(10);
  assert.ok(q.frame.rides.find(r=>r[0]===1)[4]>1);
  q.act('use');q.advance(6); // auto-braking completes before dismount
  assert.ok(!q.frame.players[0].vehicle);
  q.act('warp','mainlibrary');q.advance(2);
  q.send('pause',{value:true});
  const before=q.frame;
  q.send('in',{seq:10,z:1,fire:true});
  q.advance(3000);assert.equal(q.frame,before);
  q.act('loadout',1);
  q.send('pause',{value:false});q.advance(HZ);
  assert.equal(q.frame.players[0].gun,1);
  assert.equal(q.frame.players[0].moving,undefined);
  assert.equal(q.frame.me.seq,9);
  assert.equal(q.frame.me.mag,36);
  assert.ok(Math.abs(q.frame.t-before.t-1)<.001);
  assert.equal(q.count,1+20/2+HZ/2);
  q.dispose();assert.equal(q.playing,false);
});

test('offline tower practice starts with Y7, resolves real hits, pauses and supports the pistol in the armory',()=>{
  const q=match('explore',8,true);
  const room=q.replies[1];
  assert.equal(room.setup.rules,'1.2');
  assert.equal(room.setup.practice,true);
  assert.equal(q.replies[2].loot.length,0);
  q.send('ready');
  const [p]=q.frame.players;
  assert.equal(p.y,18.54);
  assert.equal(p.gun,2);
  assert.deepEqual(q.frame.plates.map(t=>t.armor),[0,100,0]);
  q.send('in',{seq:13,ads:true,yaw:p.yaw,pitch:p.pitch,tap:true});
  q.advance(2);
  assert.equal(q.frame.plates[0].hp,58);
  assert.ok(q.frame.events.some(e=>e.plate&&e.d===42&&e.n===42));
  q.send('pause',{value:true});
  const f=q.frame;
  q.act('slot',1);q.advance(300);assert.equal(q.frame,f);
  q.send('pause',{value:false});q.advance(2);
  assert.equal(q.frame.players[0].gun,5);
  assert.equal(q.frame.me.main,2);
  q.act('slot',0);q.advance(2);
  assert.equal(q.frame.players[0].gun,2);
  q.dispose();
});

test('survival cannot inherit practice loadout, pause freezes a live supply parachute',()=>{
  const q=match('survival',24,true);
  const room=q.replies[1];
  assert.equal(room.setup.rules,'1.2');
  assert.ok(!room.setup.practice);
  q.send('ready');
  assert.equal(q.frame.players.length,24);
  assert.equal(q.frame.players[0].gun,5);
  assert.ok(!q.frame.plates);
  q.advance(35*HZ);
  const f=q.frame;
  assert.equal(f.cargo[0].start,35);assert.equal(f.cargo[0].land,52);
  assert.ok(!f.cargo[0].id);
  q.send('pause',{value:true});q.advance(90*HZ);assert.equal(q.frame,f);
  q.send('pause',{value:false});q.advance(17*HZ);
  assert.equal(q.frame.t,52);
  assert.ok(q.frame.events.some(e=>e.type==='drop'&&e.l.t==='supply'));
  q.dispose();
});

test('switching an old network room to the offline world restores the courtyard gates and all floors',()=>{
  const data=campus();
  const classic=new Campus(data,true),live=new Campus(data);
  const old=classic.byId.fangta,b=live.byId.fangta;
  assert.equal(classic.classic,true);
  assert.ok(!old.floors);
  assert.equal(live.classic,false);
  assert.equal(b.floors,5);
  assert.equal(b.stairs.length,8);
  assert.equal(b.openings.filter(o=>o.deck).length,4);
  assert.ok(classic.ray(old.x-old.s*7,1.6,old.z+old.c*7,old.s,0,-old.c,14)<7);
  assert.equal(live.ray(b.x-b.s*7,1.6,b.z+b.c*7,b.s,0,-b.c,3),3);
  assert.ok(!old.floors);
});

// Run the actual Blob passed to Worker in an isolated thread. Neither the
// Worker nor the inline simulation can use the original HTTP resource server.
class LocalWorker{
  constructor(url){
    const blob=resolveObjectURL(url);
    assert.equal(blob.type,'text/javascript');
    const script=`
      import {parentPort,workerData} from 'node:worker_threads';
      globalThis.self={postMessage:m=>parentPort.postMessage(m)};
      globalThis.fetch=async()=>{throw Error('Load failed')};
      parentPort.on('message',data=>self.onmessage({data}));
      await import('data:text/javascript,'+encodeURIComponent(await workerData.text()));
    `;
    this.thread=new Thread(new URL('data:text/javascript,'+encodeURIComponent(script)),{workerData:blob});
    this.thread.on('message',data=>this.onmessage?.({data}));
    this.thread.on('error',e=>this.onerror?.(e));
  }
  postMessage(data){this.thread.postMessage(data)}
  terminate(){this.thread.terminate()}
}
function socketHarness(t,worker,loadCampus,source=workerSource){
  const urls=t.mock.method(URL,'createObjectURL');
  const requests=t.mock.fn(async()=>{throw Error('Load failed')});
  for(const [key,value]of Object.entries({Worker:worker,__CLOCK_WORKER__:source,
    document:Object.assign(new EventTarget(),{hidden:false}),fetch:requests})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  const sock=openOffline(loadCampus),messages=[];
  t.after(()=>{
    sock.close();
    assert.equal(requests.mock.callCount(),0);
    for(const {result:url} of urls.mock.calls)assert.equal(resolveObjectURL(url),undefined);
  });
  const send=(type,fields={})=>sock.send(JSON.stringify({type,...fields}));
  let wake;
  sock.onmessage=({data})=>{messages.push(JSON.parse(data));wake?.()};
  function wait(type,check=()=>true){
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('timeout waiting for '+type)),3500);
      wake=()=>{
        const m=messages.find(m=>m.type===type&&check(m));
        if(m){clearTimeout(timeout);wake=null;resolve(m)}
      };
      wake();
    });
  }
  const hide=hidden=>{document.hidden=hidden;document.dispatchEvent(new Event('visibilitychange'))};
  return {sock,send,wait,hide,messages,urls};
}
for(const [description,Worker,backend]of [
  ['worker',LocalWorker,'worker'],
  ['no Worker',undefined,'inline'],
  ['blocked Worker',class {constructor(){throw Error('Worker blocked')}},'inline'],
  ['failed Worker',class {constructor(){queueMicrotask(()=>this.onerror())}terminate(){}},'inline']
]){
  test(description+' accepts normal game messages and cleans up after leave',async t=>{
    const {sock,send,wait,hide,urls}=socketHarness(t,Worker);
    assert.equal(sock.readyState,1);
    await wait('hello');send('ping',{now:13});assert.equal((await wait('pong')).now,13);
    send('enter',{kind:'quick',mode:'control',size:8});
    await wait('play');assert.equal(sock.backend,backend);
    assert.equal(urls.mock.callCount(),Worker?1:0);
    if(Worker)assert.equal(resolveObjectURL(urls.mock.calls[0].result),undefined);
    sock.setPaused(true);send('ready');
    await wait('frame',f=>f.t===0);
    hide(true);sock.setPaused(false);
    hide(false);
    send('in',{seq:4,x:1,yaw:1});
    const f=await wait('frame',f=>f.me.seq===4);
    assert.ok(f.t>0);
    send('leave');await wait('left');assert.equal(sock.backend,'idle');
    const closed=new Promise(resolve=>sock.onclose=resolve);
    sock.close();assert.equal((await closed).code,1000);assert.equal(sock.readyState,3);
  });
}

test('a broken local map fails visibly and can be retried',async t=>{
  let fail=true;
  const {sock,send,wait}=socketHarness(t,undefined,async()=>{if(fail)throw Error('broken');return loadOfflineCampus()});
  send('quick');await wait('error');assert.equal(sock.backend,'idle');
  fail=false;send('quick');await wait('play');assert.equal(sock.backend,'inline');
});

test('leaving while the map loads cannot start a stale session',async t=>{
  const {sock,send,wait,messages}=socketHarness(t,undefined);
  send('quick');send('leave');await wait('left');
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(!messages.find(m=>m.type==='play'));assert.equal(sock.backend,'idle');
});

test('leaving before Worker startup releases the pending Blob URL',async t=>{
  const {send,urls,wait}=socketHarness(t,class {terminate(){}});
  send('quick');
  const url=urls.mock.calls[0].result;
  assert.ok(resolveObjectURL(url));
  send('leave');await wait('left');
  assert.equal(resolveObjectURL(url),undefined);
});

test('a 24-player survival round starts twice without a working HTTP origin',async t=>{
  const {send,sock,urls,wait,messages}=socketHarness(t,LocalWorker);
  for(let i=0;i<2;i++){
    messages.length=0;
    send('quick',{mode:'survival'});
    await wait('play');
    assert.equal(sock.backend,'worker');
    send('ready');
    const frame=await wait('frame');
    assert.equal(frame.players.length,24);
    assert.equal(frame.players[0].air,'plane');
    send('leave');await wait('left');
  }
  assert.equal(urls.mock.callCount(),2);
});

const release=process.env.CLOCK_IPA||fileURLToPath(new URL('../Release/钟楼行动-iOS-1.2.2.ipa',import.meta.url));
test('the IPA serves the actual 1.2 trial worker with the same hit and armor rules',{skip:!existsSync(release)},async t=>{
  const unpack=asset=>execFileSync('unzip',['-p',release,'Payload/Clocktower.app/Web/'+asset],{encoding:'utf8',maxBuffer:6000000});
  const source=unpack('offline-engine.js'),client=unpack('main.js');
  assert.ok(client.includes('方塔试枪')&&client.includes('护甲抵消')&&client.includes('补给空投'));
  assert.ok(client.includes('爆头')&&client.includes('labHead')&&client.includes('facade'));
  assert.match(unpack('index.html'),/1\.2\.2/);
  assert.deepEqual(JSON.parse(unpack('campus.json')),campus());
  const {send,sock,wait}=socketHarness(t,LocalWorker,undefined,source);
  await wait('hello');
  send('enter',{kind:'quick',mode:'explore',practice:true});
  assert.equal((await wait('room')).setup.rules,'1.2');
  await wait('play');send('ready');
  const start=await wait('frame'),[p]=start.players;
  assert.equal(sock.backend,'worker');
  assert.equal(start.plates.length,3);
  assert.equal(start.plates[1].armor,100);
  assert.deepEqual([p.gun,p.y],[2,18.54]);
  send('in',{seq:1,ads:true,tap:true,yaw:p.yaw,pitch:p.pitch});
  const f=await wait('frame',s=>s.events.some(e=>e.plate));
  assert.equal(f.plates[0].hp,58);
  assert.equal(f.events.find(e=>e.plate).d,42);
  send('leave');await wait('left');
});
