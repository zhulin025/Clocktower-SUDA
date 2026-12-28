import test from 'node:test';
import assert from 'node:assert/strict';

const sent=[];
globalThis.window={
  addEventListener(){},
  Clocktower:{seed:()=>'{}',postMessage:s=>sent.push(JSON.parse(s))}
};
const {hostFrom,openLAN}=await import('../Game/public/android.js');
test('the Mac invitation and the address field produce the same LAN endpoint',()=>{
  const host='192.168.1.20:8796';
  assert.deepEqual(hostFrom('http://'+host+'/?room=0A4f3B'),{host,room:'0A4F3B'});
  assert.deepEqual(hostFrom('192.168.1.20'),{host,room:''});
  assert.equal(hostFrom('http://10.1.2.3:8797/').host,'10.1.2.3:8797');
  assert.equal(hostFrom('172.31.44.55:1').host,'172.31.44.55:1');
  assert.equal(sent.length,0);
});
test('unexpected QR contents cannot open public, loopback or arbitrary paths',()=>{
  for(const raw of ['127.0.0.1','https://example.org/','172.32.0.1','192.168.0.1:0',
    '10.1.2.3:90000','10.0.0.256','http://192.168.1.1/?room=XXXXXX',
    'http://10.0.0.1/other','http://10.0.0.1@evil.example/','javascript:alert(1)']){
    assert.equal(hostFrom(raw),null,raw);
  }
});
test('old room callbacks cannot affect a subsequent connection',()=>{
  const received=[];
  const a=openLAN('10.0.0.1:8796');
  a.onmessage=e=>received.push(e.data);
  window.clockReceive({op:'message',id:a.id,text:'hello'});
  a.send('ready');
  a.close();
  const b=openLAN('10.0.0.1:8796');
  b.onmessage=e=>received.push(e.data);
  window.clockReceive({op:'message',id:a.id,text:'stale'});
  window.clockReceive({op:'message',id:b.id,text:'new'});
  assert.deepEqual(received,['hello','new']);
  assert.deepEqual(sent.map(x=>x.op),['connect','send','disconnect','connect']);
  b.close();
});
test('public invitations are restricted to the FPS host and normalized',async()=>{
  const {publicCode,publicOrigin}=await import('../Game/public/android.js');
  assert.equal(publicOrigin,'https://suda.halili.win/fps');
  assert.equal(publicCode(' 0abc43 '),'0ABC43');
  assert.equal(publicCode('https://suda.halili.win/fps/?room=0abc43'),'0ABC43');
  assert.equal(publicCode(publicOrigin+'/?room=FEBA90'),'FEBA90');
  for(const raw of ['https://suda.halili.win/?room=ABCDEF','http://suda.halili.win/fps/?room=ABCDEF',
    'http://10.0.0.1:8796/?room=ABCDEF','https://suda.halili.win.evil/fps/?room=ABCDEF',
    'https://suda.halili.win/fps/?room=ABCDEF&next=1','ZABC12','/play/new','ABCDEF7']){
    assert.equal(publicCode(raw),'',raw);
  }
  assert.equal(hostFrom(publicOrigin+'/?room=FEBA90'),null);
});
test('new public sessions, join and reconnect only pass a code to Android',async()=>{
  const {openPublic}=await import('../Game/public/android.js');
  const at=sent.length;
  const a=openPublic('new');
  window.clockReceive({op:'message',id:a.id,text:'hello'});
  a.close(false);
  const b=openPublic('B0FA13');
  assert.equal(b.backend,'public');
  window.clockReceive({op:'closed',id:a.id,code:1001});
  assert.equal(b.readyState,0);
  b.close();
  assert.deepEqual(sent.slice(at),[
    {op:'connectPublic',id:a.id,room:'new'},
    {op:'disconnect',id:a.id,leaving:false},
    {op:'connectPublic',id:b.id,room:'B0FA13'},
    {op:'disconnect',id:b.id,leaving:true}
  ]);
  for(const x of ['abc123','NEWORD','../../','NEW','AACC11/','wss://evil.example/play/new','host:43']){
    assert.throws(()=>openPublic(x));assert.throws(()=>openLAN(x));
  }
});
