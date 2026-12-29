import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Round} from '../round.mjs';
import {Campus,visibleBetween,throughSmoke} from '../shared/world.js';
import {GUNS,MAX_RANGE,EYE,forward,damageAt,hitEstimate,resolveHit,scopePower,sightFov,STEP,HEADSHOT_MULTIPLIER,shotDamage} from '../shared/rules.js';
import {trace,shotDirection} from '../shared/ballistics.js';

const world=new Campus(JSON.parse(readFileSync(new URL('../public/campus.json',import.meta.url))));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b);
const round=()=>new Round(world,{mode:'survival',fill:false},[{id:'a'},{id:'b'}],42);
const expected=[
  ['ar',35,100,210,18,6,8],
  ['smg',17,42,85,14,8,10],
  ['sr',120,280,460,42,3,4],
  ['sg',7,15,30,41,3,4],
  ['burst',48,125,245,20,5,7],
  ['pistol',12,28,55,16,7,9]
];

test('six distinct ranges, continuous damage taper, hard maximum and healthy close-range survival',()=>{
  assert.equal(GUNS.length,6);
  assert.equal(MAX_RANGE,460);
  for(const [i,g] of GUNS.entries()){
    const [id,full,mid,max,loss,hits,armored]=expected[i];
    assert.deepEqual([g.id,g.full,g.mid,g.range],[id,full,mid,max]);
    assert.equal(damageAt(g,full),g.damage);
    near(damageAt(g,(full+mid)/2),(g.damage+g.midDamage)/2);
    near(damageAt(g,mid),g.midDamage);
    near(damageAt(g,(mid+max)/2),(g.midDamage+g.endDamage)/2);
    near(damageAt(g,max),g.endDamage);
    assert.deepEqual(hitEstimate(g,1),{damage:loss,hits});
    assert.equal(hitEstimate(g,1,100).hits,armored);
    assert.ok(hits>=3&&armored>hits);
    let prev=Infinity;
    for(let d=0;d<=max;d+=.25){
      const raw=damageAt(g,d);
      assert.ok(raw>0&&raw<=prev,g.id+' '+d);
      prev=raw;
    }
    for(const d of [NaN,Infinity,-1,max+.001])assert.equal(damageAt(g,d),0);
    assert.equal(hitEstimate(g,max+.01,100).hits,0);
  }
  assert.equal(hitEstimate(GUNS[0],100).hits,8);
  assert.equal(hitEstimate(GUNS[0],100,100).hits,10);
  assert.equal(hitEstimate(GUNS[5],50).hits,17);
  assert.equal(hitEstimate(GUNS[5],50,100).hits,23);
});

test('vest consumes durability once per trigger, caps actual HP loss and stops protecting at zero',()=>{
  assert.deepEqual(resolveHit(4.6*9,100),{loss:29,wear:41,blocked:12});
  assert.deepEqual(resolveHit(42,10),{loss:39,wear:10,blocked:3});
  assert.deepEqual(resolveHit(42,0,7),{loss:7,wear:0,blocked:0});
  assert.deepEqual(resolveHit(0,100),{loss:0,wear:0,blocked:0});
  const r=round(),[a,b]=r.players;
  Object.assign(b,{air:'',hp:100,armor:35});
  r.hurt(b,18,a,23);r.hurt(b,18,a,23);
  assert.equal(b.armor,0);assert.equal(b.hp,74);
  assert.equal(r.events.filter(e=>e.broken).length,1);
  r.hurt(b,18,a,23);assert.equal(b.hp,56);
  b.armor=100;r.hurt(b,6);
  assert.equal(b.hp,50);assert.equal(b.armor,100);assert.equal(b.recap,null);
});

// A test line in clear air isolates the real Round.shoot from campus cover.
// No random misses. The stepped world and all actual cover are tested separately.
function line(i,d,armor=0,bot=false){
  const r=round(),[p,q]=r.players;
  for(const a of [p,q])Object.assign(a,{x:0,y:73,z:0,air:'',ground:true,shield:0,yaw:0,pitch:0,ads:true});
  Object.assign(p,{gun:i,mag:GUNS[i].mag,bot});Object.assign(q,{z:-d,armor});
  p.pitch=Math.atan2(-EYE(q)*.3,d);
  r.rand=()=>.5;
  return {r,p,q};
}
test('arsenal hit counts match real server shots, including broken armor, burst and all nine pellets',()=>{
  for(const [i,g] of GUNS.entries())for(const d of g.pellets?[1.65]:[2,g.full,g.mid,g.range])
  for(const armor of [0,35,100]){
    const {r,p,q}=line(i,d,armor);
    const stats=hitEstimate(g,d,armor);
    for(let n=1;n<=stats.hits;n++){
      assert.ok(q.alive);
      if(!p.mag)p.mag=g.mag;
      r.time=p.fireAt;
      r.shoot(p);
      assert.equal(r.events.filter(e=>e.type==='hit').length,n,g.id+' at '+d);
      if(n===1)assert.equal(q.hp,100-stats.damage);
    }
    assert.equal(q.hp,0);
    assert.equal(p.damage,100);
    assert.equal(p.longest,Math.round(d));
    assert.equal(r.personal(q).recap.hits,stats.hits);
    assert.equal(r.personal(q).recap.g,i);
    assert.equal(r.personal(q).recap.loss,100);
    assert.equal(r.personal(q).recap.d,Math.round(d));
  }
});
test('AI and player get the same 1.85× headshot, with normal damage everywhere else',()=>{
  assert.equal(HEADSHOT_MULTIPLIER,1.85);
  for(const bot of [true,false])for(const crouch of [true,false])for(const part of [.22,.48,.70,1]){
    const {r,p,q}=line(2,27,0,bot);q.crouch=crouch;
    p.pitch=Math.atan2(EYE(q)*part-EYE(p),27);
    r.shoot(p);
    const head=part===1,damage=head?78:42,hit=r.events.find(e=>e.type==='hit');
    assert.equal(q.hp,100-damage);
    assert.equal(p.damage,damage);
    assert.equal(hit.n,damage);
    assert.equal(hit.head,head);
    r.shoot(p);assert.equal(q.hp,100-damage,'no second shot inside the same cycle');
    r.time=p.fireAt;r.shoot(p);assert.equal(q.hp,head?0:16);
    if(head){
      assert.equal(r.events.find(e=>e.type==='kill').head,true);
      assert.equal(r.personal(q).recap.head,true);
      assert.equal(p.damage,100);
    }
  }
});
test('head multipliers apply to raw distance damage before the vest and never bypass the cap',()=>{
  for(const [i,g] of GUNS.entries()){
    const count=g.pellets||1;
    assert.ok(shotDamage(g,1,count,count)<100);
    for(const armor of [0,100]){
      const d=g.pellets?1.5:g.full;
      const stats=hitEstimate(g,d,armor,count,count);
      const {r,p,q}=line(i,d,armor);
      p.pitch=0;
      for(let n=0;n<stats.hits;n++){
        assert.ok(q.alive);
        r.time=p.fireAt;r.shoot(p);
        if(!n)assert.equal(q.hp,100-stats.damage);
      }
      assert.equal(q.hp,0);
      assert.equal(hitEstimate(g,g.range+.1,armor,count,count).hits,0);
    }
    if(g.pellets)continue;
    for(const d of [g.full,g.mid,g.range,g.range+.01]){
      const {r,p,q}=line(i,d,100);
      p.pitch=0;r.shoot(p);
      const raw=Math.round(damageAt(g,d)*1.85),blocked=Math.round(raw*.30);
      assert.equal(q.hp,100-raw+blocked);
      assert.equal(q.armor,100-raw);
      assert.equal(r.events.some(e=>e.type==='hit'&&e.head),d<=g.range);
    }
  }
  const {r,p,q}=line(2,155);
  p.pitch=0;r.shoot(p);
  assert.equal(q.hp,25,'at 155 m multiply the raw 40.6875 before rounding');
  r.time=p.fireAt;p.pitch=Math.atan2(-.5,155);r.shoot(p);
  assert.equal(r.events.find(e=>e.type==='kill').head,false,'an earlier headshot cannot promote a body finish');
});
test('mixed S8 pellets earn the head bonus individually and round once per victim',()=>{
  const {r,p,q}=line(3,3,100);
  p.pitch=Math.atan2(1.39-EYE(p),3);
  const parts=Array.from({length:9},(_,i)=>{
    const ray=trace(r.world,{...p,y:p.y+EYE(p)},shotDirection(p,GUNS[3],i,r.rand),30,[q]);
    assert.equal(ray.victim,q);
    return ray.head;
  });
  assert.equal(parts.filter(Boolean).length,2);
  r.shoot(p);
  const hits=r.events.filter(e=>e.type==='hit');
  assert.equal(hits.length,1);
  assert.equal(hits[0].head,true);
  // (7 + 2 × 1.85) × 4.6 rounds to 49 raw damage, 15 absorbed.
  assert.equal(hitEstimate(GUNS[3],3,100,9,2).damage,34);
  assert.equal(q.armor,51);assert.equal(hits[0].blocked,15);assert.equal(q.hp,66);
});
test('the closest surface determines head or body, with cover, plates and spawn shields taking priority',()=>{
  const {r,p,q}=line(2,27);
  const eye={x:0,y:p.y+EYE(p),z:0},dir=forward(0,0);
  const nearer={...q,z:-12,y:q.y+.5};
  for(const order of [[q,nearer],[nearer,q]]){
    const t=trace(r.world,eye,dir,460,order);
    assert.equal(t.victim,nearer);assert.equal(t.head,false);
  }
  const plate={...eye,z:-8,nx:0,nz:1,r:.7,hp:100};
  const t=trace(r.world,eye,dir,460,[q],[plate]);
  assert.equal(t.victim,plate);assert.equal(t.head,false);
  const blocked=trace({ray:()=>8},eye,dir,460,[q]);
  assert.equal(blocked.victim,null);assert.equal(blocked.head,false);
  const below=trace(r.world,{x:q.x,z:q.z,y:q.y-2},{x:0,y:1,z:0},460,[q]);
  assert.equal(below.victim,q);assert.equal(below.head,false);
  const above=trace(r.world,{x:q.x,z:q.z,y:q.y+5},{x:0,y:-1,z:0},460,[q]);
  assert.equal(above.victim,q);assert.equal(above.head,true);
  p.pitch=0;q.shield=2;r.shoot(p);
  assert.equal(q.hp,100);assert.ok(!r.events.some(e=>e.type==='hit'));
});
test('a leaning pose cannot expose a player through a thin wall',()=>{
  const {r,q}=line(2,15);
  // Head projects towards the shooter through a 6 cm wall 34 cm from the axis.
  Object.assign(q,{moving:true,run:true,yaw:Math.PI});
  const eye={x:0,y:q.y+1.64,z:0},dir=forward(0);
  assert.equal(trace(r.world,eye,dir,460,[q]).head,true);
  const wall={ray:(x,y,z,dx,dy,dz,limit)=>Math.min(limit,((dz<0?q.z+.40:q.z+.34)-z)/dz)};
  const blocked=trace(wall,eye,dir,460,[q]);
  assert.equal(blocked.victim,null);assert.equal(blocked.head,false);
});
test('team down events preserve the actual location and distance of the final hit',()=>{
  const r=new Round(world,{mode:'control',fill:false},['a','b','c','d'].map(id=>({id})),42);
  const [a,b]=r.players;
  Object.assign(a,{x:0,y:73,z:0,yaw:0,pitch:0,ads:true,gun:2,mag:6});
  Object.assign(b,{x:0,y:73,z:-24,shield:0,armor:0,hp:60});
  r.rand=()=>.5;r.shoot(a);
  const down=r.events.find(e=>e.type==='down');
  assert.equal(down.head,true);assert.equal(down.d,24);
});
test('aim ray cannot reach beyond the cap, through cover or into protected players',()=>{
  for(const [i,g] of GUNS.entries()){
    const {r,p,q}=line(i,g.range+.02);
    r.shoot(p);
    assert.equal(q.hp,100,g.title);
    assert.equal(p.mag,g.mag-1);
    assert.ok(r.events.find(e=>e.type==='shot').miss);
  }
  const {r,p,q}=line(0,19);
  q.shield=1;r.shoot(p);
  assert.equal(q.hp,100);
  q.shield=0;r.time=2;
  const origin={x:0,y:p.y+EYE(p),z:0},dir=forward(p.yaw,p.pitch);
  const blocked=trace({ray:()=>9},origin,dir,55,[q]);
  assert.equal(blocked.victim,null);assert.equal(blocked.len,9);
  const second={...q,id:'c',z:-12};
  assert.equal(trace(r.world,origin,dir,55,[q,second]).victim,second);
  assert.equal(trace(r.world,origin,dir,55,[second,q]).victim,second);
  assert.equal(trace({ray:()=>100}, {x:0,y:7,z:0},{x:0,y:-1,z:0},100).len,7);
  q.z=-54;q.y-=14;
  const downhill=forward(0,Math.atan2(-14,54));
  assert.equal(trace(r.world,origin,downhill,55,[q]).victim,null);
  near(trace(r.world,origin,downhill,460,[q]).distance,Math.hypot(54,14));
});
test('the 4× and 8× optics magnify the projection correctly across camera preferences',()=>{
  for(const normal of [55,72,87,98]){
    for(const [low,x] of [[true,4],[false,8]]){
      assert.equal(scopePower(2,low),x);
      const fov=sightFov(normal,x);
      near(Math.tan(normal*Math.PI/360)/Math.tan(fov*Math.PI/360),x);
    }
  }
  assert.equal(scopePower(5,true),1.4);
  const offset=v=>Math.abs(shotDirection({yaw:0,pitch:0,ground:true,ads:true,...v},GUNS[2],0,()=>1).y);
  assert.ok(offset({crouch:true})<offset({}));
  assert.ok(offset({})<offset({moving:true}));
  assert.ok(offset({moving:true})<offset({ads:false}));
  assert.ok(offset({})<offset({ground:false}));
});
test('smoke masks the rangefinder, bot sight and glints, without becoming hard cover',()=>{
  const {r,p,q}=line(2,40),clouds=[{x:1,y:74,z:-19}];
  const start={x:p.x,y:p.y+EYE(p),z:p.z},dir=forward(0,p.pitch);
  assert.equal(visibleBetween(r.world,p,q),true);
  assert.equal(visibleBetween(r.world,p,q,clouds),false);
  assert.equal(throughSmoke(start,dir,40,clouds),true);
  assert.equal(throughSmoke(start,dir,13,clouds),false);
  assert.equal(throughSmoke(start,dir,40,[{...clouds[0],x:7}]),false);
  r.smokes=clouds;r.shoot(p);assert.equal(q.hp,58);
});
test('the white ring points to the next destination while the zone is holding still',()=>{
  const r=round();
  for(const [wait,during,end] of [[12,63,100],[106,144,180],[185,216,240],[248,286,295]]){
    r.time=wait;r.shrink();const a=r.zone;
    assert.equal(a.closing,false);assert.ok(a.next.r<a.r);
    r.time=during;r.shrink();assert.equal(r.zone.closing,true);
    assert.deepEqual(a.next,r.zone.next);
    r.time=end;r.shrink();
    for(const k of ['x','z','r'])near(r.zone[k],a.next[k]);
  }
});
test('firing cadence is enforced at the 30 Hz simulation tick and burst does not require three taps',()=>{
  for(const [i,g] of GUNS.entries()){
    const {r,p}=line(i,2);
    p.pitch=1.2;
    for(let t=0;t<30;t++){
      r.time=STEP*t;
      if(!g.burst||t===0||p.volley)r.shoot(p);
    }
    const n=g.mag-p.mag;
    if(g.burst)assert.equal(n,3);
    else assert.ok(Math.abs(n-1/g.delay)<=1,g.id+' fired '+n);
  }
});
