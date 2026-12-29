import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GUNS,clamp,random} from '../shared/rules.js';
const materials=new Map(),guns=new Map(),figures=new Map();
const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group;g.position.set(x,y,z);parent?.add(g);return g};
function mat(color){
  if(typeof color==='object')return color;
  if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,metalness:.17,roughness:.68}));
  return materials.get(color);
}
function obj(g,geo,m,x,y,z,rx=0,ry=0,rz=0){
  const o=new T.Mesh(geo,mat(m));o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;
}
function box(g,m,x,y,z,w,h,d,rx=0,ry=0,rz=0,bevel=0) {
  return obj(g,bevel?new RoundedBoxGeometry(w,h,d,1,bevel):new T.BoxGeometry(w,h,d),m,x,y,z,rx,ry,rz);
}
function oval(g,m,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
  const geo=new T.SphereGeometry(1,14,10);geo.scale(w,h,d);
  return obj(g,geo,m,x,y,z,rx,ry,rz);
}
function tube(g,m,x,y,z,r,l,rx=Math.PI/2,ry=0,rz=0,r2=r,n=16){
  return obj(g,new T.CylinderGeometry(r,r2,l,n),m,x,y,z,rx,ry,rz);
}
function link(g,m,a,b,w,d=w) {
  const p=new T.Vector3(...a),q=new T.Vector3(...b),v=q.clone().sub(p),mid=p.add(q).multiplyScalar(.5);
  const o=tube(g,m,...mid.toArray(),w,v.length(),0,0,0,d,12);
  o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return o;
}
function camo(team){
  const key='camo'+team;
  if(materials.has(key))return materials.get(key);
  const c=document.createElement('canvas');c.width=c.height=256;
  const ctx=c.getContext('2d'),colors=team===1?['#806a4b','#c8b697','#aa9570','#524b3e','#847850']:['#526346','#383f31','#858a54','#2d3930','#697853'];
  const rand=random(982);
  ctx.fillStyle=colors[0];ctx.fillRect(0,0,256,256);
  for(let i=0;i<230;i++){
    let x=Math.floor(rand()*64)*4,y=Math.floor(rand()*64)*4;ctx.fillStyle=colors[Math.floor(rand()*5)];
    for(let j=0;j<6;j++){ctx.fillRect(x,y,Math.ceil(1+rand()*5)*4,Math.ceil(1+rand()*3)*4);x+=Math.round(rand()*6-3)*4;y+=Math.round(rand()*4-2)*4}
  }
  for(let i=0;i<256;i+=2){ctx.fillStyle='#00000013';ctx.fillRect(0,i,256,1);ctx.fillStyle='#ffffff0c';ctx.fillRect(i,0,1,256)}
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
  const material=new T.MeshStandardMaterial({map:tex,roughness:.98});materials.set(key,material);return material;
}
// Bake a rigid assembly into at most two draw calls without flattening the moving joints.
const plain=new T.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.19});
function bake(g) {
  const bins=new Map();
  for(const m of [...g.children]){
    if(!m.isMesh)continue;
    m.updateMatrix();
    let geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry;
    geo.applyMatrix4(m.matrix);
    const key=m.material.map||m.material.isMeshBasicMaterial||m.material.userData.finish?m.material:plain;
    if(key===plain){
      const count=geo.attributes.position.count,colors=new Float32Array(count*3);
      for(let i=0;i<count;i++)m.material.color.toArray(colors,i*3);
      geo.setAttribute('color',new T.BufferAttribute(colors,3));
    }
    if(!bins.has(key))bins.set(key,[]);bins.get(key).push(geo);
    g.remove(m);
  }
  for(const [key,geos]of bins){
    const m=new T.Mesh(mergeGeometries(geos),key);m.castShadow=m.receiveShadow=true;g.add(m);
    for(const geo of geos)geo.dispose();
  }
  return g;
}
export {obj,group,oval,box,tube,link,bake};
const carbon=0x20282b,steel=0x454e50,iron=0x151a1e,edge=0x636b69,sand=0x8a744e,brass=0xc49a4c,wood=0x8f4826;
const glow=new T.MeshBasicMaterial({color:0xff5440,toneMapped:false});
export function weapon(id,detail=true){
  const key=id+'_'+detail;
  if(guns.has(key))return guns.get(key).clone();
  const g=group(),sniper=id===2,short=id===1,shot=id===3,burst=id===4,pistol=id===5;
  const part=name=>{if(!detail)return g;const m=group(g);m.name=name;return m};
  const mag=!shot?part('mag'):null,slide=part('motion');
  const hand=sniper?sand:shot?wood:short?0x495454:burst?0x205652:0x3f504c;
  const length=[1.01,.78,1.27,1.03,.876,.34][id],start=pistol?-.165:-.35;
  const piece=to=>(x,y,z,w,h,d,c,rx=0)=>box(to,c,x,y,z,w,h,d,rx,0,0,Math.min(.009,w*.18));
  const bevel=piece(g),clip=piece(mag),moving=piece(slide);
  if(pistol){
    moving(0,0,-.182,.048,.067,.235,steel);bevel(0,-.086,-.12,.045,.148,.066,iron,-.23);
    bevel(0,-.05,-.194,.022,.016,.094,steel);tube(g,carbon,0,0,-.29,.019,.077);
    for(let i=0;i<8;i++)moving(0,.002,-.078-i*.006,.051,.049,.003,iron);
    moving(0,.039,-.26,.008,.012,.015,glow);
    for(const s of [-1,1])moving(.016*s,.04,-.096,.012,.014,.035,iron);
    clip(0,-.119,-.111,.033,.115,.054,steel,-.23);
    clip(0,-.161,-.102,.05,.018,.079,carbon,-.23);
  }else{
    if(burst){
      // Integral thumbhole stock, dropped rear magazine and split cheek rest.
      bevel(0,.016,-.184,.092,.092,.358,hand);
      bevel(0,.064,-.138,.087,.029,.256,carbon);
      bevel(0,-.018,-.018,.091,.171,.041,iron,-.03);
      bevel(0,-.059,-.133,.076,.071,.198,hand);
      clip(0,-.149,-.182,.059,.201,.079,0x40535a,-.087);
      clip(0,-.249,-.174,.066,.024,.094,iron,-.087);
      for(const s of [-1,1]){
        bevel(s*.046,.03,-.157,.005,.011,.228,0x79c9b6);
        bevel(s*.046,-.01,-.221,.009,.026,.141,iron);
        for(let j=0;j<4;j++)clip(s*.031,-.172+j*.025,-.178-.002*j,.008,.006,.06,edge,-.086);
      }
    }else{
      tube(g,steel,0,-.006,-.205,.027,.28);
      bevel(0,-.022,-.096,.073,.106,.208,sniper?hand:carbon);
      bevel(0,-.045,-.058,.054,.071,.155,iron,-.2);
      bevel(0,-.026,.002,.071,.145,.02,iron,.07);
      bevel(0,.034,-.117,.073,.023,.193,steel);
      for(let j=0;j<5;j++)bevel(0,-.013,-.213-j*.011,.054,.052,.006,carbon);
    }
    // Receiver and controls
    bevel(0,0,-.414,burst?.092:.078,.111,.302,hand);
    bevel(0,.036,-.43,.084,.06,.305,steel);
    bevel(0,-.068,-.438,.074,.044,.174,iron);
    bevel(0,-.129,-.324,.046,.166,.078,carbon,-.31);
    bevel(0,-.081,-.385,.021,.054,.013,steel,-.13);
    bevel(0,-.114,-.397,.023,.013,.122,carbon);
    bevel(0,-.087,-.443,.023,.061,.014,iron);
    for(const side of [-1,1]){
      bevel(side*.041,.021,-.444,.009,.026,.149,iron);
      moving(side*.047,.02,-.419,.005,.021,.075,edge);
      tube(g,iron,side*.043,-.014,-.329,.012,.015,0,0,1.57);
      bevel(side*.045,-.013,-.356,.012,.013,.052,steel,-.26);
      for(let k=0;k<4;k++)tube(g,edge,side*.042,-.031,-.356-k*.059,.004,.01,0,0,1.57);
    }
    if(!burst&&!shot){
      const ml=sniper?.113:short?.217:.188;
      clip(0,-.117-ml*.18,-.512,.059,ml,short?.059:.083,carbon,short?-.05:.21);
      for(let k=0;k<4;k++)clip(0,-.099-ml*k*.19,-.50-k*.008,.062,.011,short?.062:.088,steel,.21);
      clip(0,-.123-ml*.635,-.534,.067,.023,short?.068:.091,iron,.18);
    }
    if(burst){
      bevel(0,-.129,-.468,.042,.022,.241,hand);
      bevel(0,-.074,-.566,.054,.129,.05,hand,.21);
      for(let j=0;j<3;j++)bevel(-.048,.026,-.321-j*.021,.007,.012,.009,0xa0ffc4);
      bevel(0,-.089,-.623,.073,.042,.161,0x2e4744,.086);
    }
    // Barrel with muzzle brake and vented handguard
    const startGuard=-.548,mid=(startGuard-length+.112)/2,d=length-.66;
    tube(g,iron,0,.011,(-.53-length)/2,shot?.022:.015,length-.53);
    tube(g,steel,0,.011,-length+.052,sniper?.033:.024,.104);
    tube(g,iron,0,.011,-length+.004,sniper?.035:.026,.012);
    if(shot){
      tube(g,steel,0,-.034,-.702,.02,.482);
      moving(0,-.026,-.721,.079,.087,.212,wood);
      for(let j=0;j<9;j++)moving(0,-.026,-.649-.019*j,.081,.089,.005,0x502a1f);
    }else{
      bevel(0,.006,mid,.079,.086,d,hand);
      bevel(0,.04,mid,.065,.029,d+.014,steel);
      for(let s of [-1,1])for(let k=0;k<Math.floor(d/.041);k++)bevel(s*.04,.017,-.577-.041*k,.005,.023,.029,iron);
      if(!sniper&&!short&&!burst){bevel(0,-.077,-.692,.046,.13,.05,iron,.1)}
    }
    if(detail){
      for(let k=0;k<(short?19:shot?17:sniper?30:28);k++)box(g,steel,0,.069,-.285-k*.019,.043,.012,.012);
      for(let j=0;j<5;j++)tube(g,carbon,0,.011,-length+.022+j*.014,sniper?.035:.025,.006);
    }
    if(sniper){
      for(const z of [-.364,-.542])bevel(0,.095,z,.055,.06,.044,iron);
      tube(g,carbon,0,.148,-.445,.044,.42);
      tube(g,iron,0,.148,-.288,.066,.153);tube(g,iron,0,.148,-.653,.061,.131);
      for(const z of [-.21,-.251,-.351,-.551,-.611,-.693])tube(g,steel,0,.148,z,.067,.014);
      tube(g,0x12404a,0,.148,-.201,.054,.009);
      tube(g,steel,0,.209,-.44,.031,.051,0);tube(g,iron,.047,.145,-.44,.026,.076,0,0,1.57);
      link(slide,edge,[.04,.025,-.302],[.097,-.063,-.278],.011);oval(slide,carbon,.1,-.062,-.277,.023,.023,.023);
    }else if(!shot){
      optic(g,id,detail);
    }else{
      obj(g,new T.TorusGeometry(.032,.005,7,24),iron,0,.104,-.307);bevel(0,.075,-.307,.031,.043,.025,iron);
      bevel(0,.067,-.931,.006,.028,.016,glow);
    }
  }
  if(detail){
    finishWeapon(g,id,length,slide);bake(slide);
    if(mag)bake(mag);
  }
  bake(g);guns.set(key,g);return g.clone();
}
export function preview(canvas,gun) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.01,10),stage=group(scene),model=weapon(gun);
  stage.add(model);const bounds=new T.Box3().setFromObject(model);model.position.sub(bounds.getCenter(new T.Vector3()));
  const size=bounds.getSize(new T.Vector3());
  scene.add(new T.HemisphereLight(0xe4f3ff,0xbec3c9,2.85));
  const key=new T.DirectionalLight(0xffe0ba,3);key.position.set(2,3,4);scene.add(key);
  const rim=new T.DirectionalLight(0xa9defb,3.5);rim.position.set(-1,2,-3);scene.add(rim);
  let angle=-1.34,tilt=.1,drag=null,raf;
  canvas.onpointerdown=e=>{drag=e;canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(drag){angle+=(e.clientX-drag.clientX)*.012;tilt=clamp(tilt+(e.clientY-drag.clientY)*.009,-1.2,1.2);drag=e}};
  canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
  function draw(t){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w&&h){
      if(renderer.getSize(new T.Vector2()).x!==w||renderer.getSize(new T.Vector2()).y!==h)renderer.setSize(w,h,false);
      camera.aspect=w/h;camera.position.z=Math.max(size.z*2.75/camera.aspect,size.y*2.85,1.1);camera.updateProjectionMatrix();
      stage.rotation.set(tilt,angle+Math.sin(t*.0008)*.096,-.1,'XYZ');renderer.render(scene,camera);
    }
    raf=requestAnimationFrame(draw);
  }
  draw(0);return ()=>{cancelAnimationFrame(raf);renderer.dispose();renderer.forceContextLoss()};
}
// Diffuse gas around a short central flare. A seeded texture makes fast
// shots reproducible in replays. The point light also lights the front sight.
function muzzle(){
  const n=96,bytes=new Uint8Array(n*n*4),r=random(1972);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n*2-1,v=y/n*2-1,a=Math.atan2(v,u),l=Math.hypot(u,v);
    const beam=Math.max(0,Math.sin(7*a+1.7)+Math.cos(5*a-1.28)*.46)**4;
    const h=Math.exp(-l*l*8.8),bright=clamp(h+(.61+.39*r())*beam*(1-l)**3,0,1);
    const i=(y*n+x)*4;
    bytes[i]=255;bytes[i+1]=118+bright*114;bytes[i+2]=51+bright*132;
    bytes[i+3]=l>=1?0:Math.round(255*clamp(.163*(1-l)+bright*(.49+.51*r()),0,1));
  }
  const tex=new T.DataTexture(bytes,n,n);tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true;
  tex.magFilter=T.LinearFilter;
  return new T.Sprite(new T.SpriteMaterial({map:tex,blending:T.AdditiveBlending,transparent:true,depthWrite:false,depthTest:true}));
}
export class Hands {
  constructor(){
    this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(61,1,.018,6);
    this.scene.add(new T.HemisphereLight(0xe3efff,0xb1a995,1.62));
    const light=new T.DirectionalLight(0xffe9bf,2.05);light.position.set(-2,4,1);this.scene.add(light);this.key=light;
    const fill=new T.DirectionalLight(0xc4e4ff,1.52);fill.position.set(0,3,-3);this.scene.add(fill);
    this.mount=group(this.scene);this.actions=new Map();this.gun=-1;this.wall=0;this.throwAt=-3000;this.recoil=0;this.bob=0;this.aim=0;this.last=0;this.walk=0;
    this.cases=[];
    for(let i=0;i<7;i++){
      const part=group(this.scene);
      tube(part,brass,0,0,0,.008,.034);tube(part,0x644326,0,0,.017,.0058,.0015);
      tube(part,0xeecd69,0,0,-.016,.009,.004);
      bake(part);part.visible=false;this.cases.push({part,start:-4500});
    }
    this.caseIndex=0;this.switch=null;
    this.flash=new T.PointLight(0xffa048,0,1.2);this.mount.add(this.flash);
    this.flare=group(this.mount);
    const fire=new T.MeshBasicMaterial({color:0xffc662,transparent:true,opacity:.54,blending:T.AdditiveBlending,depthWrite:false});
    oval(this.flare,fire,0,0,-.061,.028,.025,.12);
    this.plume=muzzle();this.flare.add(this.plume);this.plume.position.z=-.061;
  }
  equip(id,team){
    if(this.gun===id&&this.team===team)return;
    if(this.item)this.mount.remove(this.item);
    this.gun=id;this.team=team;
    this.item=weapon(id);this.mount.add(this.item);
    if(!this.arms)this.arms=new Map();
    const k=team+'_'+id;
    if(!this.arms.has(k)){
      const grip=group(),support=group(grip),sleeve=camo(team),glove=0x2a302d,pad=0x545849;
      support.name='support';
      const hand=(side,x,y,z)=>{
        const dir=side,a=side>0?grip:support;
        link(a,sleeve,[dir*.36,-.42,.06],[x+dir*.07,y-.066,z+.14],.085,.11);
        link(a,glove,[x+dir*.09,y-.08,z+.16],[x,y,z+.024],.061,.071);
        link(a,carbon,[x+dir*.07,y-.067,z+.147],[x+dir*.058,y-.054,z+.123],.077);
        oval(a,glove,x,y,z,.056,.079,.072,-.57);
        oval(a,pad,x+side*.037,y+.021,z+.021,.024,.054,.052,-.42);
        for(let j=0;j<4;j++){
          const yy=y-.047+j*.029;
          oval(a,glove,x-side*.022,yy,z-.038,.058,.018,.026,0,.2);
          oval(a,pad,x+side*.018,yy,z-.055,.021,.015,.017,0,0,.08);
        }
        oval(a,glove,x-side*.026,y+.057,z-.009,.027,.032,.066,.38,dir*.21);
      };
      hand(1,.024,-.124,id===5?-.103:-.32);
      hand(-1,-.04,id===5?-.13:-.066,id===5?-.157:id===1?-.607:id===3?-.718:-.69);
      bake(support);this.arms.set(k,bake(grip));
    }
    this.item.add(this.arms.get(k));
    this.support=this.item.getObjectByName('support');
    this.magazine=this.item.getObjectByName('mag');
    this.slide=this.item.getObjectByName('motion');
    this.flash.position.set(0,.014,-[1.01,.78,1.27,1.03,.876,.34][id]-.08);this.flare.position.copy(this.flash.position);
    this.lift=.3;
  }
  mechanism(p,t,ms){
    const u=p.action==='reload'?clamp((t-p.start)/Math.max(.02,p.until-p.start),0,1):0;
    const ramp=(a,b,x=u)=>{const v=clamp((x-a)/(b-a),0,1);return v*v*(3-2*v)};
    const lift=ramp(.02,.234)-ramp(.78,.992),pull=ramp(.226,.41)-ramp(.53,.74);
    const hand=ramp(.078,.23)-ramp(.743,.917);
    const since=ms-this.last;
    const lever=p.gun===3||p.gun===2;
    const stroke=lever?ramp(103,236,since)-ramp(243,426,since):ramp(-9,22,since)-ramp(26,77,since);
    const action=Math.max(stroke,ramp(.731,.819)-ramp(.828,.897));
    const pistol=p.gun===5,burst=p.gun===4;
    const lowering=pistol?.168:burst?.267:.238,back=pistol?.047:burst?.023:-.05;
    if(this.magazine){
      this.magazine.position.set(-.085*pull,-lowering*pull,back*pull);
      this.magazine.rotation.z=-.205*pull;
    }
    const feed=p.gun===3?Math.sin(Math.PI*ramp(.11,.74))**2:0;
    this.slide.position.z=action*(lever?.098:pistol?.043:.029);
    this.support.position.set(-.085*pull-.051*Math.sin(hand*Math.PI),
       -(pistol?.042:.108)*hand-lowering*pull-.065*feed,
       hand*[.173,.092,.189,0,.502,.046][p.gun]+back*pull+(p.gun===3?.096*action+.229*feed:0));
    if(!lift)return;
    this.mount.position.x+=(pistol?.023:.086)*lift;
    this.mount.position.y+=(pistol?.138:.237)*lift;
    this.mount.position.z-=(burst?.42:pistol?.102:.283)*lift;
    this.mount.rotation.y+=(pistol?.82:burst?1.06:.93)*lift;
    this.mount.rotation.z-=.98*lift;
    this.mount.rotation.x-=.195*lift+.089*Math.sin(Math.PI*ramp(.68,.803));
  }
  reset(){
    this.switch=null;
    for(const c of this.cases){c.start=-4500;c.part.visible=false}
    this.wall=0;this.aim=0;this.lift=.08;this.recoil=0;this.walk=0;this.bob=0;this.last=-100;this.throwAt=-3000;
  }
  toss(nowMs=performance.now()){this.throwAt=nowMs}
  shoot(nowMs=performance.now()){
    this.recoil=1;this.last=nowMs;
    const c=this.cases[this.caseIndex++%this.cases.length];
    c.start=nowMs;c.lateral=.61+(this.caseIndex%4)*.083;c.height=.8+(this.caseIndex%3)*.19;
    c.center=this.mount.position.clone();c.center.z-=this.gun===5?.19:.398;c.center.x+=.047;
  }
  draw(renderer,p,team,t,dt,zoom,indoors,aspect,nowMs=performance.now()) {
    if(p.air||p.down||p.out)return;
    for(const c of this.cases){
      const dt=(nowMs-c.start)/1000;
      c.part.visible=!!c.center&&dt>=0&&dt<.522;
      if(!c.part.visible)continue;
      c.part.position.copy(c.center);
      c.part.position.x+=dt*c.lateral;
      c.part.position.y+=.03+c.height*dt-4.88*dt*dt;
      c.part.position.z+=.13*dt;
      c.part.rotation.set(dt*19,dt*26,.88-dt*7);
    }
    const since=nowMs-this.throwAt;
    const held=p.action==='heal'||p.action==='revive'?p.action:since<370?'throw':'';
    for(const a of this.actions.values())a.visible=false;
    this.mount.visible=!held;
    if(held){
      const key=held+team;
      if(!this.actions.has(key)){
        const obj=heldAction(held,team);this.actions.set(key,obj);this.scene.add(obj);
      }
      const a=this.actions.get(key);
      a.visible=true;a.position.y=held==='throw'?Math.sin(since/370*Math.PI)*.22-.135:Math.sin(t*12)*.007;
      a.rotation.z=-.063;
      this.camera.aspect=aspect;this.camera.updateProjectionMatrix();renderer.clearDepth();renderer.render(this.scene,this.camera);
      this.lift=.23;return;
    }
    if(this.gun!==-1&&this.gun!==p.gun&&this.team===team){
      if(!this.switch||this.switch.gun!==p.gun)this.switch={start:nowMs,gun:p.gun};
      const u=clamp((nowMs-this.switch.start)/85,0,1);
      if(u<1){
        this.mount.position.y-=.265*u*dt*23;
        this.mount.rotation.z-=dt*4.5;this.aim*=.42;this.flare.visible=false;
        this.camera.aspect=aspect;this.camera.updateProjectionMatrix();
        renderer.clearDepth();renderer.render(this.scene,this.camera);return;
      }
    }
    this.switch=null;
    this.equip(p.gun,team);
    this.key.intensity=indoors?1.44:2.3;
    // Snapshots omit false flags on remote players, including a spectator's target.
    const target=zoom&&!p.action?1:0;
    this.aim+=(target-this.aim)*(1-Math.exp(-dt*18));
    if(zoom&&p.gun===2)return;
    const ads=this.aim,k=1-ads;
    this.walk+=((p.moving&&p.ground!==false?1:0)-this.walk)*(1-Math.exp(-dt*12));
    this.bob+=dt*(p.run?12.5:8.9);
    const sway=Math.sin(this.bob)*this.walk,breath=Math.sin(t*2.08)*.0025;
    const action=p.action==='reload'||p.action==='heal'||p.action==='revive';
    const r=action?Math.sin(Math.PI*clamp((t-p.start)/(p.until-p.start),0,1)):0;
    const hide=action&&p.action!=='reload';
    this.lift+=((hide?.74:0)-this.lift)*(1-Math.exp(-dt*12));
    const run=p.run&&p.moving&&!zoom?1:0;
    this.camera.aspect=aspect;this.camera.fov=aspect<1?79:60;
    this.camera.updateProjectionMatrix();
    const pistol=p.gun===5,scale=Math.min(1,aspect*1.05);
    this.mount.position.set(((.209-(pistol?.028:0))*scale+.014*sway)*k-r*.052+this.lift*.18,-((pistol?.161:.249)+breath+.017*Math.abs(sway)+run*.04)*k-(pistol?.041:p.gun===3?.104:.143)*ads-.091*r-this.lift,
      (pistol?-.332:-.039)+.039*this.recoil-.059*r);
    this.mount.rotation.set(.038*k+GUNS[p.gun].kick*this.recoil*1.9+.34*r-.24*this.lift,.099*k-.34*r-.015*sway*k,(-.03+sway*.025)*k+.57*r+.62*this.lift);
    // Fold the presentation rig in close quarters, never move the reticle
    // or muzzle ray. ADS and the shot itself take precedence over this pose.
    this.wall+=((p.wall||0)-this.wall)*(1-Math.exp(-dt*19));
    const tuck=this.wall*k*(1-r)*(1-this.recoil*.8);
    this.mount.position.y-=tuck*.034;
    this.mount.rotation.x-=tuck*.37;
    this.mount.rotation.y+=tuck*.15;
    this.mechanism(p,t,nowMs);
    const elapsed=nowMs-this.last,flash=elapsed>=0&&elapsed<62;
    this.flash.intensity=flash?.72*Math.exp(-elapsed/37):0;this.flare.visible=flash;
    if(flash){
      this.plume.material.rotation=this.caseIndex*2.4+elapsed*.009;
      this.plume.material.opacity=1-elapsed/64;
      this.plume.scale.setScalar((pistol?.275:.444)*(1+elapsed*.013)*(ads?.69:1));
    }
    this.recoil*=Math.exp(-dt*16);
    renderer.clearDepth();renderer.render(this.scene,this.camera);
  }
}
function makeSoldier(team){
  const col=camo(team),vest=team===1?0x6e5b40:0x424c36,pad=team===1?0x857455:0x575e4b;
  const marker=new T.MeshBasicMaterial({color:team===1?0xffb429:0x43dec6});
  const body=group();
  oval(body,col,0,1.144,0,.255,.36,.171);
  box(body,vest,0,1.249,-.008,.428,.437,.345,0,0,0,.045);
  oval(body,col,0,.914,.008,.21,.165,.146);
  box(body,iron,0,.985,0,.456,.078,.334,0,0,0,.023);
  for(let j=-1;j<=1;j++){
    box(body,pad,j*.126,1.193,-.192,.112,.182,.077,0,0,0,.014);
    box(body,vest,j*.126,1.249,-.235,.119,.044,.026,0,0,0,.008);
    box(body,carbon,j*.126,1.244,-.251,.019,.036,.009);
  }
  box(body,col,0,1.248,.208,.373,.49,.172,.014,0,0,.064);
  box(body,vest,0,1.221,.296,.315,.238,.078,0,0,0,.018);
  for(let j=0;j<4;j++)box(body,pad,0,1.134+j*.053,.335,.29,.021,.008);
  for(const i of [-1,1]){
    box(body,pad,.152*i,1.38,-.137,.084,.195,.102,0,0,-i*.12,.022);
    box(body,carbon,.232*i,.979,.018,.077,.16,.136,.06,0,0,.022);
  }
  link(body,carbon,[.157,1.355,.236],[.181,1.872,.237],.008);
  box(body,marker,0,1.386,-.19,.119,.058,.009);
  box(body,marker,0,1.396,.304,.16,.056,.012);
  // Helmet rim, suspended goggles, balaclava and comms
  oval(body,carbon,0,1.568,0,.131,.175,.145);
  oval(body,col,0,1.712,.012,.17,.148,.192);
  oval(body,vest,0,1.677,-.015,.174,.042,.21);
  box(body,iron,0,1.613,-.127,.247,.103,.09,0,0,0,.026);
  box(body,0x394948,0,1.625,-.163,.22,.066,.03,0,0,0,.014);
  oval(body,0x2a302d,0,1.523,-.088,.094,.095,.085);
  for(let j=0;j<3;j++)box(body,iron,0,1.493+j*.018,-.172,.083,.006,.012);
  for(const i of [-1,1]){
    oval(body,vest,.148*i,1.592,0,.041,.089,.072);
    box(body,pad,.147*i,1.734,.015,.036,.044,.149,0,0,0,.013);
  }
  box(body,carbon,0,1.744,-.166,.096,.09,.065,0,0,0,.01);
  tube(body,iron,0,1.746,-.21,.024,.07);
  link(body,iron,[.16,1.58,0],[.102,1.498,-.187],.009);
  const arms=group();
  for(const i of [-1,1]){
    const a=[.233*i,0,0],b=[i*.316,-.246,-.108],c=i<0?[-.02,-.045,-.547]:[.112,-.063,-.249];
    oval(arms,col,...a,.109,.116,.11);
    link(arms,col,a,b,.081,.099);
    link(arms,marker,[i*.254,-.05,-.022],[i*.273,-.105,-.046],.102,.106);
    oval(arms,pad,...b,.097,.089,.095);
    link(arms,col,b,c,.064,.086);oval(arms,iron,...c,.071,.077,.071);
  }
  const leg=group();
  link(leg,col,[0,0,0],[0,-.375,-.029],.096,.115);
  box(leg,vest,.0,-.235,.013,.223,.176,.19,0,0,0,.032);
  oval(leg,pad,0,-.41,-.068,.104,.12,.088);
  link(leg,col,[0,-.415,-.024],[0,-.78,.001],.071,.094);
  tube(leg,carbon,0,-.736,.004,.089,.169,0);
  box(leg,iron,0,-.833,-.039,.171,.13,.29,0,0,0,.037);
  box(leg,carbon,0,-.884,-.039,.18,.035,.3,0,0,0,.012);
  // Independent shoulder/elbow poses for a freefall and for holding the
  // steering toggles. Do not rotate the rifle stance to fake either pose.
  const dive=group(),grips=group();
  for(const side of [-1,1]){
    for(const mode of [dive,grips]){
      const a=[side*.231,1.403,0];
      const b=mode===dive?[side*.55,1.361,.038]:[side*.427,1.481,-.08];
      const c=mode===dive?[side*.718,1.583,.076]:[side*.352,1.776,-.169];
      oval(mode,col,...a,.105,.123,.11);link(mode,col,a,b,.078,.105);
      const v=m=>a.map((n,i)=>n+(b[i]-n)*m);
      link(mode,marker,v(.26),v(.47),.102,.11);
      oval(mode,pad,...b,.085,.09,.092);link(mode,col,b,c,.061,.083);
      oval(mode,iron,...c,.062,.09,.072);
      if(mode===grips){
        link(mode,brass,[c[0]-.068,c[1]+.017,c[2]],[c[0]+.068,c[1]+.017,c[2]],.017);
        link(mode,vest,[side*.18,.91,.09],[side*.253,1.48,-.06],.023);
        link(mode,carbon,[side*.253,1.48,-.06],c,.02);
      }
    }
  }
  return {body:bake(body),leg:bake(leg),arms:bake(arms),dive:bake(dive),grips:bake(grips)};
}
export function actor(team) {
  if(!figures.has(team))figures.set(team,makeSoldier(team));
  const src=figures.get(team),root=group(),pose=group(root),body=src.body.clone(),arms=src.arms.clone(),legs=[src.leg.clone(),src.leg.clone()];
  const dive=src.dive.clone(),grips=src.grips.clone();
  pose.add(body,arms,...legs,dive,grips);arms.position.set(0,1.403,0);
  let item=null,gun=-1,chute=null;
  const shadow=new T.Mesh(new T.CircleGeometry(.42,19),new T.MeshBasicMaterial({color:0x10130f,transparent:true,opacity:.32,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.018;shadow.scale.y=.68;root.add(shadow);
  let deployed=-100;
  return {root,pose,update(p,t){
    if(gun!==p.gun){
      if(item)arms.remove(item);gun=p.gun;item=weapon(gun,false);item.position.set(.089,.049,.036);item.scale.setScalar(.88);arms.add(item);
    }
    const k=p.crouch?.74:1,m=p.moving?Math.sin(t*(p.run?13:9)+p.x*.08)*.61:0;
    root.position.set(p.x,p.y,p.z);root.rotation.y=-p.yaw;
    const falling=p.air==='dive',sailing=p.air==='chute',breath=Math.sin(t*3.8+p.x*.14);
    dive.visible=falling;grips.visible=sailing;arms.visible=!p.air;
    pose.rotation.x=p.down?-1.42:falling?-1.21+.048*breath:sailing?.041*breath:p.run&&p.moving?-.154:0;
    pose.rotation.z=falling?.113*breath:sailing?.054*breath:0;
    pose.position.y=p.down?.125:falling?.52:Math.abs(m)*.04;
    pose.scale.y=k;
    legs.forEach((v,i)=>{
      const sign=i?1:-1;
      v.position.set(sign*.115,.9,0);
      v.rotation.z=sign*(falling?.365+breath*.042:sailing?.114:0);
      v.rotation.x=falling?-.29+.116*sign*breath:sailing?.31+sign*(.111+breath*.067):sign*m;
    });
    arms.rotation.x=p.action==='reload'?-.57:p.air==='chute'?2.1:p.pitch*.85;
    item.visible=!p.down&&!p.air;
    shadow.visible=!p.air;
    if(sailing&&!chute){chute=parachute();chute.visible=false;root.add(chute)}
    if(chute){
      if(sailing&&(!chute.visible||t<deployed))deployed=t;
      chute.visible=sailing;
      if(sailing){
        const k=clamp((t-deployed)/.29,0,1),open=1-(1-k)**3;
        chute.scale.set(.24+.76*open,.76+.24*open,.4+.6*open);
        chute.position.y=1.4*(1-chute.scale.y);
        chute.rotation.z=pose.rotation.z;chute.rotation.x=pose.rotation.x;
      }
    }
    root.visible=!p.out&&p.air!=='plane';
  }};
}
let canopy;
function parachute(){
  if(canopy)return canopy.clone();
  const g=group(),dark=0x233938,gold=0xeeb53f,panels=[];
  // Inflated airfoil cells. Leading-edge inlets are recessed, the tips
  // droop under line tension and the trailing edge tapers to a sewn seam.
  const point=(x,t,side,bulge=0)=>{
    const s=x*x;
    const z=-1.79+.62*s+t*(3.46-.55*s);
    const y=6.02-1.38*s+.21*Math.sin(Math.PI*t)+.41*t;
    const thickness=(.245+.091*bulge)*Math.sqrt(Math.max(0,1-t))*(1+.38*Math.sin(t*4.8));
    return [x*3.81,y+side*thickness,z];
  };
  const patch=(a,b,c,d,col)=>{
    const xyz=[...a,...b,...c,...a,...c,...d],geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));
    geometry.computeVertexNormals();
    panels.push([geometry,col]);
  };
  const stops=[0,.114,.41,.69,.86,.924,1];
  for(let j=0;j<11;j++){
    const distance=Math.abs(j-5),left=j*2/11-1,right=(j+1)*2/11-1;
    for(let k=0;k<4;k++){
      const a=left+(right-left)*k/4,b=left+(right-left)*(k+1)/4;
      const lo=Math.sin(Math.PI*k/4),hi=Math.sin(Math.PI*(k+1)/4);
      for(const side of [1,-1])for(let n=1;n<stops.length;n++){
        const col=n===5||distance===3?gold:distance===4?0xd3d3ab:n===6||distance===5?dark:distance===0?0x31514c:0x4a675b;
        const ta=stops[n-1],tb=stops[n];
        const pts=[point(a,ta,side,lo),point(a,tb,side,lo),point(b,tb,side,hi),point(b,ta,side,hi)];
        if(side<0)pts.reverse();patch(...pts,col);
      }
    }
    patch(point(left,.04,1),point(right,.04,1),point(right,.04,-1),point(left,.04,-1),0x162c2a);
    for(const x of [left,right])for(let k=1;k<stops.length;k++){
      if(x===left&&j!==0)continue;
      const a=stops[k-1],b=stops[k];
      patch(point(x,a,1),point(x,a,-1),point(x,b,-1),point(x,b,1),dark);
    }
  }
  for(const [geo,col]of panels)obj(g,geo,col,0,0,0);
  for(const side of [-1,1])for(const chord of [.16,.73]){
    const handle=[side*.353,1.78,-.167],split=[side*.808,2.74,chord===.16?-.425:.36];
    link(g,0x383b2d,handle,split,.016);
    for(const k of [1,5,9,11])link(g,0x373930,split,point(side*k/11,chord,-1),.009);
  }
  bake(g);
  const cloth=plain.clone();cloth.side=T.DoubleSide;cloth.metalness=.02;cloth.roughness=.95;
  g.children[0].material=cloth;canopy=g;return canopy.clone();
}
export function fighter(){
  const g=group(),skin=0x809293,dark=0x384247;
  const canopy=new T.MeshStandardMaterial({color:0x305266,roughness:.17,metalness:.43});canopy.userData.finish=true;
  const heat=new T.MeshBasicMaterial({color:0xff9e55}),core=new T.MeshBasicMaterial({color:0xffecd4});
  oval(g,skin,0,.08,-.55,1.03,.91,7.65);
  tube(g,skin,0,.06,-6.32,.86,4.05,Math.PI/2,0,0,.017);
  oval(g,0x1d343c,0,.87,-2.9,.7,.446,2.24);
  oval(g,canopy,0,1,-3.13,.622,.431,1.914);
  oval(g,0x88b0bb,.117,1.394,-3.24,.149,.019,.486);
  oval(g,dark,0,.99,-2.78,.661,.468,.051);
  tube(g,dark,0,.061,-7.71,.306,1.24,Math.PI/2,0,0,.02);
  tube(g,iron,0,.065,-8.54,.034,.54,Math.PI/2,0,0,.009);
  for(const x of [-.25,.25])link(g,dark,[x,.934,1.33],[x,.773,3.58],.041);
  for(const s of [-1,1]){
    oval(g,skin,s*.883,-.14,1.95,.708,.76,4.78);
    tube(g,dark,s*.908,-.149,6.14,.597,1.16);
    tube(g,steel,s*.908,-.149,6.56,.58,.4,Math.PI/2,0,0,.602,26);
    tube(g,carbon,s*.908,-.149,6.72,.52,.15,Math.PI/2,0,0,.55,26);
    tube(g,heat,s*.908,-.149,6.811,.465,.055,Math.PI/2,0,0,.47,26);
    tube(g,core,s*.908,-.149,6.845,.287,.019);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      box(g,carbon,s*.908+.58*Math.cos(a),-.149+.58*Math.sin(a),6.528,.041,.047,.417,0,0,a);
    }
    oval(g,dark,s*1.264,-.206,-1.617,.32,.433,.565);
    for(let j=0;j<5;j++)box(g,steel,s*1.385,-.419+j*.11,-1.86,.09,.042,.284);
    for(let j=0;j<4;j++)box(g,dark,s*1.045,.618,1.92+j*.24,.63,.047,.108);
    const wing=(pts,y,col)=>{
      const shape=new T.Shape(pts.map(([x,z])=>new T.Vector2(x*s,z)));
      const geo=new T.ExtrudeGeometry(shape,{depth:.158,bevelEnabled:false});geo.rotateX(Math.PI*.5);
      obj(g,geo,col,0,y,0);
    };
    wing([[.58,-3.8],[6.68,2.7],[6.63,3.85],[.72,3.28]],.18,skin);
    wing([[.8,3.3],[3.88,6.5],[3.7,7.28],[.83,6.89]],.21,skin);
    wing([[5.6,1.67],[6,2.09],[6,3.76],[5.6,3.73]],.208,0xe1b458);
    wing([[5.15,1.18],[5.3,1.34],[5.3,3.69],[5.15,3.67]],.202,0xe2ddbf);
    wing([[1.34,-2.99],[5.1,1.14],[5.09,1.425],[1.34,-2.75]],.21,0x495962);
    wing([[1.73,2.44],[6.48,2.94],[6.48,3.12],[1.73,2.51]],.211,0x56666c);
    wing([[1.76,2.68],[4.54,2.98],[4.54,3.53],[1.76,3.25]],.206,0x647679);
    oval(g,s<0?new T.MeshBasicMaterial({color:0xff644b}):new T.MeshBasicMaterial({color:0x71ffd6}),s*6.599,.138,3.37,.07,.095,.226);
    for(const z of [3.4,4.86])link(g,0x93a6a2,[s*1.62,.07,z],[s*1.62,.24,z+.37],.036);
    const shape=new T.Shape([new T.Vector2(2,0),new T.Vector2(5.21,3.07),new T.Vector2(6.15,3.07),new T.Vector2(6.1,0)]);
    const tail=new T.ExtrudeGeometry(shape,{depth:.16,bevelEnabled:false});tail.rotateY(-Math.PI*.5);
    obj(g,tail,dark,1.12*s,.31,0,0,0,-s*.235);
    for(const [k,h,span]of [[2.66,.235,1.205],[2.09,.108,1.738]]){
      box(g,k>2.5?0xeeb844:0xced5c8,1.12*s+s*Math.sin(.235)*k-.071,.31+k*Math.cos(.235),6.09-span/2,.195,h,span,0,0,-s*.235);
    }
    box(g,0xa8b4aa,s*4.31,-.215,2.964,.22,.24,2.46);
    tube(g,0x27393b,s*2.9,-.33,1.97,.24,3.8);
    tube(g,skin,s*2.9,-.33,-.29,.241,.92,Math.PI/2,0,0,.016);
  }
  return bake(g);
}


// Foreground actions share the same camera as the equipped weapon.
function heldAction(type,team){
  const g=group(),cloth=camo(team);
  const glove=0x303535,amber=0xf5b721;
  {
    const medic=type==='heal'||type==='revive';
    link(g,cloth,[-.3,-.44,-.018],[-.137,-.189,-.383],.068,.105);
    oval(g,glove,-.13,-.172,-.41,.077,.096,.086,-.5);
    for(let j=0;j<4;j++)oval(g,carbon,-.059,-.216+j*.033,-.444,.068,.021,.027);
    if(medic){
      box(g,0x416753,-.029,-.121,-.442,.211,.185,.14,0,0,.1,.026);
      box(g,0xe8f3e0,-.029,-.121,-.365,.112,.036,.009);
      box(g,0xe8f3e0,-.029,-.121,-.364,.035,.117,.009);
    }else{
      tube(g,0x576248,-.06,-.123,-.407,.052,.141,0);
      tube(g,amber,-.06,-.084,-.407,.054,.016,0);
      tube(g,steel,-.06,-.042,-.407,.029,.032,0);
    }
  }
  return bake(g);
}

// Seated camouflaged avatar with bent knees and hands on the controls.
const riders=new Map();
export function driver(team,car){
  const key=team+'-'+car;
  if(riders.has(key))return riders.get(key).clone();
  if(!figures.has(team))figures.set(team,makeSoldier(team));
  const root=group(),body=figures.get(team).body.clone(),cloth=camo(team);
  root.add(body);
  const y=car?.62:.88,z=car?.06:.251;
  const tilt=car?.065:-.369;
  body.rotation.x=tilt;
  body.position.set(0,y-.909*Math.cos(tilt),z-.909*Math.sin(tilt));
  body.scale.y=car?.847:.991;
  if(car)body.position.y+=.09;
  const limbs=group(root);
  for(const s of [-1,1]){
    const hip=[s*.128,y,z],knee=car?[.154*s,y-.06,-.26]:[.262*s,.623,-.106];
    const ankle=car?[s*.124,.239,-.39]:[.237*s,.447,.178];
    link(limbs,cloth,hip,knee,.111,.089);oval(limbs,iron,...knee,.101,.105,.114);
    link(limbs,cloth,knee,ankle,.089,.072);
    box(limbs,carbon,ankle[0],ankle[1]-.026,ankle[2]-.029,.128,.123,.231,.128,0,0,.034);
    const shoulder=[s*.214,car?1.024:1.341,car?.115:.085];
    const elbow=[s*(car?.269:.354),car?.887:1.136,car?-.182:-.124];
    const wrist=[s*(car?.122:.347),car?1.077:1.132,car?-.419:-.393];
    link(limbs,cloth,shoulder,elbow,.109,.086);oval(limbs,cloth,...shoulder,.097,.108,.112);
    oval(limbs,iron,...elbow,.084,.09,.091);
    link(limbs,cloth,elbow,wrist,.083,.053);oval(limbs,iron,...wrist,.066,.066,.078);
  }
  bake(limbs);
  if(car)root.position.x=-.368;
  riders.set(key,root);return root.clone();
}

const glassSight=new T.MeshBasicMaterial({color:0x65bdad,transparent:true,opacity:.093,depthWrite:false,side:T.DoubleSide});
const phosphor=new T.MeshBasicMaterial({color:0x76ffc7,toneMapped:false});
const ember=new T.MeshBasicMaterial({color:0xffad48,toneMapped:false});
function optic(g,id,detail){
  const burst=id===4,short=id===1,dot=burst?phosphor:glow;
  const z=short?-.447:burst?-.461:-.409;
  const bevel=(x,y,w,h,d,c,rz=0,offset=0)=>box(g,c,x,y,z+offset,w,h,d,0,0,rz,.004);
  bevel(0,.082,.103,.022,.129,iron);
  bevel(0,.095,.094,.012,.119,steel);
  if(burst){
    for(let j=0;j<8;j++){
      const t=j*Math.PI/4;
      const x=Math.sin(t)*.053,y=.143+Math.cos(t)*.053;
      bevel(x,y,.054,.012,.098,j===0||j===4?0x3d6562:carbon,-t);
      bevel(x,y,.05,.004,.003,brass,-t,.05);
      if(detail&&j%2)tube(g,iron,x,y,z+.05,.0049,.007,Math.PI/2,0,0,.0049,6);
    }
    for(let i=-1;i<=1;i++){
      bevel(i*.009,.122,.004,.0014,.002,phosphor,0,.039);
      bevel(i*.017,.088,.012,.004,.002,phosphor,0,.066);
    }
    if(detail){
      obj(g,new T.TorusGeometry(.011,.00078,5,26),dot,0,.143,z+.015);
      for(const s of [-1,1])bevel(s*.003,.14,.008,.0015,.002,dot,-s*.62,.014);
    }
  }else if(short){
    for(const h of [-.037,0,.037]){
      obj(g,new T.TorusGeometry(.043,.007,9,32),h===0?steel:iron,0,.143,z+h);
    }
    obj(g,new T.CylinderGeometry(.048,.048,.072,36,1,true),carbon,0,.143,z,Math.PI/2);
    tube(g,steel,.048,.144,z,.015,.018,0,0,Math.PI/2);
    for(let j=0;j<8;j++)tube(g,iron,Math.cos(Math.PI*j/4)*.043,.143+Math.sin(Math.PI*j/4)*.043,z+.039,.0022,.009);
  }else{
    for(const s of [-1,1]){
      bevel(s*.051,.138,.012,.084,.076,carbon);
      bevel(s*.046,.181,.015,.026,.076,carbon,-s*.76);
      bevel(s*.048,.117,.024,.039,.091,steel);
      bevel(s*.055,.159,.008,.027,.078,0x2f4842);
      tube(g,steel,s*.058,.116,z+.006,.018,.024,0,0,1.57);
      tube(g,iron,s*.068,.116,z+.006,.014,.019,0,0,1.57);
      tube(g,0xa9936c,s*.078,.116,z+.006,.007,.002,0,0,1.57);
      for(let k=0;k<2;k++){
        const y=.137+.028*k;
        tube(g,iron,s*.051,y,z+.039,.004,.004,Math.PI/2,0,0,.004,8);
        tube(g,edge,s*.051,y,z+.042,.002,.003,Math.PI/2,0,0,.002,6);
      }
      bevel(s*.046,.186,.022,.003,.004,brass,-s*.76,.039);
      bevel(s*.043,.143,.002,.004,.002,phosphor,0,.041);
    }
    bevel(0,.189,.08,.011,.076,carbon);
    bevel(0,.19,.061,.003,.002,edge,0,.039);
    for(let k=0;k<8;k++)bevel((k-3.5)*.007,.195,.004,.002,.026,iron,0,.011);
    for(let i=0;i<3;i++){
      bevel(-.028+i*.028,.085,.022,.012,.008,carbon,0,.067);
      bevel(-.028+i*.028,.085,.009,.002,.002,i===1?ember:edge,0,.072);
    }
    bevel(.028,.085,.002,.008,.002,edge,0,.072);
  }
  if(detail){
    const geo=short?new T.CircleGeometry(.036,36):new T.PlaneGeometry(.087,.078);
    obj(g,geo,glassSight,0,.143,z);
    if(!burst)oval(g,dot,0,.143,z+.015,.00157,.00157,.00157);
  }
}

const tags=new Map();
function finishWeapon(g,id,len,slide){
  const marking=[0xd4a762,0xa0b2b0,0xce9f5b,0xa87240,0x7edbbd,0xd6b564][id];
  const strip=(x,y,z,w,h,d,c,a=0)=>box(id===5&&y>=0?slide:g,c,x,y,z,w,h,d,a);
  const circle=(x,y,z,r,w,c,n=16)=>tube(g,c,x,y,z,r,w,0,0,Math.PI/2,r,n);
  if(id===5){
    for(let j=0;j<6;j++)strip(-.024,.002,-.225-j*.007,.003,.044,.003,edge,.22);
    for(const s of [-1,1]){
      strip(s*.016,.043,-.078,.005,.004,.004,phosphor);
      for(let j=0;j<6;j++)strip(s*.023,-.067-.014*j,-.116+.003*j,.005,.005,.048,steel,-.23);
      circle(s*.025,-.039,-.17,.006,.004,brass);
    }
    strip(0,.033,-.193,.024,.002,.047,iron);return;
  }
  for(const side of [-1,1]){
    const x=(id===4?.047:.042)*side;
    for(const z of [-.301,-.364,-.526]){
      circle(x,.043,z,.0066,.006,iron,12);circle(x+side*.002,.043,z,.0042,.005,edge,6);
      circle(x+side*.004,.043,z,.0026,.005,carbon,6);
    }
    strip(x,.057,-.429,.003,.004,.216,marking);
    for(let j=0;j<6;j++)strip(x+side*.001,.03,-.515+j*.011,.004,.007,.006,steel,.37);
    for(let j=0;j<4;j++)strip(x,-.026,-.312+j*.01,.006,.016,.003,edge,.25);
    // Paired trapezoid ventilation slots, with a metal rim and a black inset.
    for(let j=0;j<(id===1?2:id===4?4:7)&&id!==3;j++){
      const z=-.58-j*.038;
      strip(side*.041,.023,z,.008,.015,.029,edge,.17);
      strip(side*.045,.023,z,.003,.011,.024,blackSteel,.17);
      circle(side*.041,-.006,z,.004,.005,iron);
    }
    if(id!==3)strip(side*.036,.055,-.597,.004,.004,.071,marking);
  }
  for(let j=0;j<16;j++){
    const z=-.318+j*.008;
    strip(0,.058,z,.057,.01,.005,j%2?0x536064:steel);
  }
  for(const side of [-1,1]){
    strip(side*.026,.047,-.235,.004,.006,.119,marking);
    strip(side*.027,.04,-.236,.005,.005,.134,iron);
    circle(side*.044,.022,-.299,.015,.019,steel,20);
    circle(side*.053,.022,-.299,.01,.009,iron,20);
  }
  // Instrument markings are original decals. Geometry-only test canvases
  // can omit this optional map, as can the low-detail third-person rig.
  if(typeof document==='object'){
    if(!tags.has(id)){
      const c=document.createElement('canvas');c.width=384;c.height=96;
      const ctx=c.getContext('2d');
      if(ctx.fillText){
        ctx.fillStyle='#222a2b';ctx.fillRect(0,0,c.width,c.height);
        ctx.fillStyle='#ffd48c';ctx.font='bold 52px "PingFang SC",sans-serif';ctx.fillText(GUNS[id].title,16,58);
        ctx.fillStyle='#bdcac5';ctx.font='bold 22px monospace';ctx.fillText('TCZ    /    1900     +   0'+(id+1),19,87);
        for(let j=0;j<16;j++)ctx.fillRect(261+7*j,20,1+(j%4),32+j%3*7);
        const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
        tags.set(id,new T.MeshBasicMaterial({map}));
      }
    }
    if(tags.has(id)){
      obj(g,new T.PlaneGeometry(.099,.026),tags.get(id),id===4?-.052:-.048,.004,-.42,0,-Math.PI/2);
      if(id!==2)obj(g,new T.PlaneGeometry(.046,.012),tags.get(id),0,.065,-.231,-Math.PI/2);
    }
  }
  for(const z of [-len+.113,-len+.128])tube(g,marking,0,.011,z,.021,.004);
  if(id===2){
    for(const z of [-.273,-.607]){
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12;
        box(g,i%4?iron:marking,Math.cos(a)*.067,.148+Math.sin(a)*.067,z,.004,.004,.013,0,0,a);
      }
    }
  }
}
const blackSteel=0x11181a;

