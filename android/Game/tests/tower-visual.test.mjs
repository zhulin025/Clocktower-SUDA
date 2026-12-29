import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {Campus,global} from '../shared/world.js';
import {EYE} from '../shared/rules.js';
import {TOWER} from '../shared/tower.js';
// A mobile build loads its WebView bridge at import time.
globalThis.window=new EventTarget();
const {towerDetail}=await import('../public/tower.js');
const {tiles}=await import('../public/surface.js');
const {Buildings}=await import('../public/buildings.js');
delete globalThis.window;

const world=new Campus(JSON.parse(readFileSync(new URL('../public/campus.json',import.meta.url))));
const tower=world.byId.fangta;
const material=new T.MeshBasicMaterial();

// Build the actual render batch, mocking only the signs and pictures.
function batch(build){
  const old=globalThis.document;
  globalThis.__CLOCK_IMAGES__={'art/hall.jpg':'hall','art/clock.jpg':'clock','art/aerial.jpg':'aerial'};
  globalThis.document={
    createElement:()=>({getContext(){return {canvas:this,scale(){},fillRect(){},strokeRect(){},fillText(){}}}}),
    createElementNS:()=>new EventTarget()
  };
  try{
    const group=build();
    group.updateMatrixWorld(true);
    return group.children.find(m=>m.geometry?.attributes.tileID);
  }finally{
    delete globalThis.__CLOCK_IMAGES__;
    if(old===undefined)delete globalThis.document;
    else globalThis.document=old;
  }
}
const mesh=batch(()=>towerDetail(tower,material));
function point(b,a,x,y,z){
  const p=a.side?global(b,a.sign*z,x,y):global(b,x,a.sign*z,y);
  return new T.Vector3(p.x,p.y,p.z);
}

// A normal depth-only test can't detect z-fighting. Check the set of faces
// covering each sample, including faces just behind the visible surface.
function checkFace(m,p,up,tile){
  const d=new T.Vector3(0,up?1:-1,0);
  const hits=new T.Raycaster(p.clone().addScaledVector(d,-.2),d,0,.212).intersectObject(m,false);
  assert.equal(hits.length,1,'expected one face at '+p.toArray().join(', '));
  assert.ok(Math.abs(hits[0].point.y-p.y)<.00001);
  assert.equal(m.geometry.attributes.tileID.getX(hits[0].face.a),tile);
}

test('each window has only one visible stone sill and one timber soffit, at collision height',()=>{
  const windows=tower.openings.filter(a=>!a.door);
  assert.equal(windows.length,16);
  for(const a of windows)for(const frac of [-.84,.13,.81])for(const depth of [.073,.51,.88]){
    const z=TOWER.inner+depth*(a.reach-TOWER.inner);
    checkFace(mesh,point(tower,a,a.half*frac,a.lo,z),false,tiles.stone);
    checkFace(mesh,point(tower,a,a.half*frac,a.hi,z),true,tiles.white);
  }
});

test('the four lookout windows cover crouched eyes and leave standing sightlines open',()=>{
  const windows=tower.openings.filter(a=>a.deck);
  assert.equal(windows.length,4);
  for(const a of windows)for(const x of [-1.75,.23,1.82])for(const z of [2.48,3.2]){
    const direction=point(tower,a,0,0,1).sub(point(tower,a,0,0,0)).normalize();
    for(const crouch of [false,true]){
      const eye=point(tower,a,x,a.base+EYE({crouch}),z);
      const ray=new T.Raycaster(eye,direction,.058,3);
      const visible=ray.intersectObject(mesh,false);
      const solid=world.ray(eye.x,eye.y,eye.z,direction.x,0,direction.z,3);
      assert.equal(visible.length>0,crouch);
      assert.equal(solid<3,crouch);
    }
  }
});

test('low and regular sills in the two control buildings have no competing plaster or trim cap',()=>{
  const buildings=new Buildings(new T.Scene(),world,material);
  for(const id of ['clocktower','suntang']){
    const it=buildings.entries.find(e=>e.b.id===id);
    const rendered=batch(()=>{buildings.detail(it);return it.detail});
    const windows=it.b.openings.filter(a=>!a.door);
    assert.ok(windows.length);
    for(const a of windows){
      const p=point(it.b,a,a.x+.13,a.base+a.sill,a.edge*a.sign-.06);
      checkFace(rendered,p,false,tiles.stone);
    }
  }
});
