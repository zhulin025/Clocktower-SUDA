import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Campus,global,local,move} from '../shared/world.js';
import {STEP,yawTo,sightFov} from '../shared/rules.js';
import {cameraNear,clipCamera,EYE_GUARD} from '../public/camera.js';
import {geometry} from '../tools/landmark-geometry.mjs';
import {carve} from '../public/masonry.js';

const campus=new Campus(JSON.parse(readFileSync(new URL('../public/campus.json',import.meta.url))));
function fixture(...boxes){
  const w=Object.assign(Object.create(Campus.prototype),{grid:new Map(),boxes:[],props:[],query:{id:0}});
  for(const args of boxes)w.box(null,...args);
  return w;
}
test('entire viewport fits in eye clearance at maximum sprint FOV and on wide screens',()=>{
  for(const aspect of [.5,1,16/9,2532/1170,2400/1080,3.5])for(const base of [65,78,95,98.8])
    for(const power of [1,4,8]){
      const angle=sightFov(base,power);
      const near=cameraNear(angle,aspect),h=near*Math.tan(angle*Math.PI/360);
      assert.ok(near>0&&near<=.058);
      assert.ok(Math.hypot(h*aspect,h,near)<EYE_GUARD);
    }
});
test('network correction, a low ceiling and a camera arm cannot sweep through a solid',()=>{
  const w=fixture(['wall',0,1.5,0,.1,3,6],['roof',-2,1.67,0,3,.12,5]);
  let v={x:.72,y:1.1,z:.5};
  assert.ok(clipCamera(w,-.4,1.1,0,v));
  assert.ok(v.x<=-.05-EYE_GUARD&&v.x>-.4);
  v={x:-2,y:1.82,z:0};
  assert.ok(clipCamera(w,-2,1.08,0,v));
  assert.ok(v.y<1.61-EYE_GUARD&&v.y>1.4);
  const pos={x:.46,y:1.1,z:.5};
  assert.equal(clipCamera(w,.4,1.1,0,pos),false);
  assert.deepEqual(pos,{x:.46,y:1.1,z:.5});
  // Centre ray clears a corner by 5 cm, but a camera corner does not.
  assert.equal(w.ray(-3,1.34,3.05,1,0,0,6),6);
  v={x:3,y:1.34,z:3.05};
  assert.equal(clipCamera(w,-3,1.34,3.05,v,.21),true);
  assert.ok(v.x<=-.26);
  // Precise shot queries stay unpadded after a camera query.
  assert.equal(w.ray(-3,1.34,3.05,1,0,0,6),6);
});
test('the rotated clock tower plinth stops both a sprint and an interpolated camera outside actual stone',()=>{
  const b=campus.byId.clocktower;
  for(const sign of [-1,1]){
    const from=global(b,sign*21.4,0),to=global(b,sign*18,0);
    const p={...from,ground:true,vy:0};
    assert.ok(campus.free(p.x,0,p.z));
    for(let i=0;i<40;i++)move(campus,p,{x:0,z:1,run:true,yaw:yawTo(from,to)},STEP,'explore');
    assert.ok(local(b,p.x,p.z).x*sign>=19.67+.3);
    const position={...to,y:1.61};
    assert.ok(clipCamera(campus,from.x,1.61,from.z,position));
    assert.ok(local(b,position.x,position.z).x*sign>19.67+EYE_GUARD);
  }
});
test('first floor wall sections at standing and crouching eye heights are outside the player walk volume',async()=>{
  let samples=0;const leaks=[];
  for(const b of campus.buildings){
    const g=await geometry(b);carve(g,b.cuts,[]);
    const a=g.attributes.position.array;
    for(const y of [1.08,1.61]){
      for(let t=0;t<a.length;t+=9){
        let x,z;
        for(let n=0;n<9;n+=3){
          const i=t+n,j=t+(n+3)%9;
          if((a[i+1]<y)===(a[j+1]<y))continue;
          const f=(y-a[i+1])/(a[j+1]-a[i+1]);
          const u=a[i]+f*(a[j]-a[i]),v=a[i+2]+f*(a[j+2]-a[i+2]);
          if(x===undefined){x=u;z=v;continue}
          const count=Math.ceil(Math.hypot(u-x,v-z)/.17);
          for(let k=0;k<count;k++){
            const r=(k+.5)/count,pt=global(b,x+(u-x)*r,z+(v-z)*r);
            if(campus.free(pt.x,0,pt.z,.315,y+.17)&&leaks.length<12)
              leaks.push([b.id,y,x+(u-x)*r,z+(v-z)*r]);
            samples++;
          }
        }
      }
    }
    g.dispose();
  }
  assert.deepEqual(leaks,[]);
  assert.ok(samples>100000);
});
