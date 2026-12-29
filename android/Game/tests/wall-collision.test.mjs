import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Campus,global,move,overlaps} from '../shared/world.js';
import {STEP,dist,yawTo,random} from '../shared/rules.js';

const campus=new Campus(JSON.parse(readFileSync(new URL('../public/campus.json',import.meta.url))));
const right={yaw:0,x:1,z:0,run:true};
const walker=(x,z)=>({x,z,y:0,ground:true,vy:0});
function room(...solids){
  const world=Object.assign(Object.create(Campus.prototype),{
    grid:new Map(),boxes:[],props:[],onSite:()=>true
  });
  for(const row of solids)world.box(null,...row);
  return world;
}

// Check the whole cylinder, including the feet and head. The looser spawn
// clearance used for world generation would miss shallow intersections.
function embedded(world,p){
  const top=p.y+(p.crouch?1.25:1.78);
  return world.at(p.x,p.z).find(o=>o.hi>p.y+.00011&&o.lo<top-.00011&&overlaps(o,p.x,p.z,.31499));
}

test('a jump brushing a top-floor table in Jingzheng Hall cannot eject the player through the roof edge',()=>{
  const hall=campus.byId.suntang;
  // The roof underside is only 1.77875 m above the tabletop. Treating a
  // standing player as 2 cm shorter used to push them 6.17 m in one tick.
  const p={...global(hall,5.51,-3.2949,hall.top-.24-1.78),ground:false,vy:0};
  const from={...p},target=global(hall,5.72,-3.44);
  assert.equal(embedded(campus,p),undefined);
  move(campus,p,{x:0,z:1,run:true,yaw:yawTo(p,target)},STEP,'explore');
  assert.ok(dist(from,p)<=7.65*STEP+.001);
  assert.equal(campus.inside(p.x,p.z),hall);
  assert.equal(embedded(campus,p),undefined);
  assert.ok(p.y<from.y,'gravity must continue after a blocked step');
});

test('a sprint cannot squeeze through an acute corner, and reversing still works',()=>{
  const w=room(['wall',0,1.5,0,8,3,.055,.12],['wall',0,1.5,0,8,3,.055,-.12]);
  const p=walker(-3.4,0);
  for(let i=0;i<80;i++){
    move(w,p,{...right,jump:i===14,crouch:i>55},STEP,'explore');
    assert.equal(embedded(w,p),undefined);
    assert.ok(p.x<-2.8);
  }
  const previous=p.x;
  move(w,p,{...right,x:-1},STEP,'explore');
  assert.ok(p.x<previous-.24);
});

test('a longer prediction interval cannot tunnel through a thin partition and sliding remains possible',()=>{
  const w=room(['partition',0,1.65,0,.02,3.3,12]);
  const p=walker(-.62,0);
  move(w,p,right,.24,'explore');
  assert.ok(p.x<=-.325&&p.x>-.33);
  for(let i=0;i<18;i++)move(w,p,{...right,z:1},STEP,'explore');
  assert.ok(p.x<=-.325&&p.z<-3);
  assert.equal(embedded(w,p),undefined);
});

test('a stair under a low ceiling requires crouching and standing is deferred until clear',()=>{
  const w=room(['step',0,.1,0,1,.2,2],['roof',0,2,0,10,.4,10]);
  const p=walker(-1,0);
  move(w,p,right,STEP,'explore');
  assert.ok(p.x>=-1&&p.x<=-.815);
  assert.equal(p.y,0);
  for(let i=0;i<11;i++)move(w,p,{...right,crouch:true},STEP,'explore');
  assert.equal(p.y,.2);
  move(w,p,right,STEP,'explore');
  assert.equal(p.crouch,true);
  assert.equal(embedded(w,p),undefined);
  for(let i=0;i<15;i++)move(w,p,right,STEP,'explore');
  assert.equal(p.y,0);
  assert.equal(p.crouch,false);
});

test('centimetre-rounded client poses recover vertically at floors and ceilings',()=>{
  const w=room(['slab',0,.895,0,14,.22,14],['roof',0,3.986,0,14,.2,14]);
  const p={...walker(0,0),y:1};
  move(w,p,right,STEP,'explore');
  assert.ok(Math.abs(p.y-1.005)<1e-8);
  assert.equal(embedded(w,p),undefined);
  Object.assign(p,{ground:false,vy:0,y:2.11});
  move(w,p,right,STEP,'explore');
  assert.ok(p.y<2.106);
  assert.equal(embedded(w,p),undefined);
  assert.ok(p.x>.5&&p.x<.52);
});

test('seeded walk, sprint, crouch and jump traces across campus leave no residual wall intersections',()=>{
  const rng=random(12643);
  let samples=0;
  for(const b of campus.buildings)for(let f=0;f<b.floors;f++){
    for(let start=0;start<2;start++){
      const p={...global(b,(rng()-.5)*(b.w-.6),(rng()-.5)*(b.d-.6),b.base+f*b.step),ground:true,vy:0};
      if(embedded(campus,p))continue;
      for(let j=0;j<10;j++){
        const yaw=rng()*2*Math.PI,run=rng()<.73,jump=rng()<.3,crouch=!jump&&rng()<.18;
        for(let frame=0;frame<24;frame++){
          const x=p.x,z=p.z;
          move(campus,p,{yaw,run,crouch,jump:frame===0&&jump,x:0,z:1},STEP,'explore');
          assert.ok(Math.hypot(p.x-x,p.z-z)<.264,b.id+' horizontal jump');
          assert.equal(embedded(campus,p),undefined,b.id+' embedded');
          samples++;
        }
      }
    }
  }
  assert.ok(samples>65000);
});
