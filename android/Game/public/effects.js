import * as T from 'three';
import {updateSupplies} from './airdrop.js';
import {visibleBetween} from '/shared/world.js';
import {EYE,GUNS,forward,dist,dist3,clamp,random} from '/shared/rules.js';
import {canvas,texFrom,glowTexture} from './surface.js';

function spriteTexture(){
  const c=canvas(256),r=random(931);
  for(let j=0;j<900;j++){
    const a=r()*Math.PI*2,d=Math.sqrt(r())*96,x=128+Math.sin(a)*d,y=128+Math.cos(a)*d;
    const radius=10+r()*23,shade=140+Math.floor(r()*95);
    const grad=c.createRadialGradient(x,y,0,x,y,radius);
    grad.addColorStop(0,'rgba('+shade+','+shade+','+shade+',.27)');grad.addColorStop(1,'rgba(152,152,152,0)');
    c.fillStyle=grad;c.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  return texFrom(c);
}
const colorOf=t=>typeof t==='number'?0xffbb3c:t==='med'?0x67e1a5:t==='armor'?0x62cfff:0xe6ddb4;
function lootModel(type,glow){
  const group=new T.Group();
  const mat=new T.MeshStandardMaterial({color:0x485046,roughness:.65});
  const color=colorOf(type);
  const reflect=new T.MeshBasicMaterial({color});
  function box(x,y,z,w,h,d,m){
    const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);group.add(o);
  }
  box(0,.172,0,.72,.26,.415,mat);box(0,.302,0,.75,.087,.425,mat);
  if(type==='med'){box(0,.354,0,.08,.018,.31,reflect);box(0,.355,0,.31,.018,.08,reflect)}
  else for(const x of [-.235,.235])box(x,.206,0,.058,.295,.447,reflect);
  box(0,.234,.22,.13,.042,.032,reflect);
  const sprite=new T.Sprite(new T.SpriteMaterial({map:glow,color,opacity:.3,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  group.add(sprite);sprite.position.y=.496;sprite.scale.set(1.32,1.21,1);
  return group;
}
export class Effects{
  constructor(scene,world){
    this.world=world;this.supplies=[];this.glints=[];this.targets=[];this.scene=scene;this.glow=glowTexture();this.cloud=spriteTexture();
    this.boxes=new Map;this.kinds=new Map;this.smoke=[];this.traces=[];this.balls=[];this.pending=[];
    this.particle=new T.SphereGeometry(.085,6,4);this.dark=new T.MeshBasicMaterial({color:0x394330});
  }
  reset(loot){
    updateSupplies(this,[]);
    for(const v of [...this.targets,...this.glints])v.visible=false;
    for(const o of this.boxes.values())this.scene.remove(o.mesh);
    this.boxes.clear();
    for(const s of this.smoke)s.g.visible=false;
    for(const t of this.traces)t.visible=false;
    for(const b of this.balls)b.visible=false;
    for(const l of loot)this.add(l);
  }
  add(l){
    if(l.t==='supply'||this.boxes.has(l.id))return;
    const k=colorOf(l.t);if(!this.kinds.has(k))this.kinds.set(k,lootModel(l.t,this.glow));
    const mesh=this.kinds.get(k).clone();mesh.position.copy(l);mesh.visible=false;this.scene.add(mesh);this.boxes.set(l.id,{mesh,l});
  }
  remove(id){
    const v=this.boxes.get(id);if(v)this.scene.remove(v.mesh);
    this.boxes.delete(id);
  }
  trace(e,p,mine,now=performance.now()){
    const point=new T.Vector3(e.tx,e.ty,e.tz),start=new T.Vector3(e.x,e.y-.135,e.z);
    if(mine){start.x+=Math.cos(p.yaw)*.212;start.z+=Math.sin(p.yaw)*.212}
    const length=start.distanceTo(point);if(length<.17)return;
    let line=this.traces.find(a=>!a.visible);
    if(!line){
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.BufferAttribute(new Float32Array(6),3));
      line=new T.Line(geom,new T.LineBasicMaterial({color:0xffdf96,transparent:true,opacity:.84,depthWrite:false}));
      line.frustumCulled=false;
      const hit=new T.Sprite(new T.SpriteMaterial({color:e.hit?0xff8945:0xffde9d,map:this.glow,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
      const source=new T.Sprite(new T.SpriteMaterial({color:0xffc56a,map:this.glow,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
      const fragments=new T.BufferGeometry();
      fragments.setAttribute('position',new T.BufferAttribute(new Float32Array(24),3));
      const specks=new T.Points(fragments,new T.PointsMaterial({size:.026,transparent:true,color:0xffc272,depthWrite:false}));
      specks.frustumCulled=false;
      line.add(hit,source,specks);this.scene.add(line);this.traces.push(line);
    }
    const attr=line.geometry.attributes.position;
    const z=start.clone().lerp(point,Math.min(.84,.64/length));
    attr.setXYZ(0,z.x,z.y,z.z);attr.setXYZ(1,e.tx,e.ty,e.tz);attr.needsUpdate=true;
    const flash=line.children[0];flash.visible=!e.miss;flash.position.copy(point).lerp(start,Math.min(.15,.036/length));flash.scale.setScalar(e.hit?.265:.14);
    flash.material.color.setHex(e.hit?0xff9450:0xffdc93);
    const flare=line.children[1];flare.visible=!mine;flare.position.copy(z);flare.scale.setScalar(.38);
    const cloud=line.children[2],r=random(Math.floor((e.tx+e.tz)*42518));
    cloud.visible=length<120&&!e.hit&&!e.miss;
    if(cloud.visible){
      const xyz=cloud.geometry.attributes.position;
      for(let k=0;k<8;k++)xyz.setXYZ(k,r()-.5,r()*.83-.13,r()-.5);
      xyz.needsUpdate=true;
      cloud.position.copy(flash.position);cloud.scale.setScalar(.08);
    }
    line.visible=true;line.userData.born=now;
  }
  smokeCloud(){
    const g=new T.Group(),rng=random(234);this.scene.add(g);
    for(let i=0;i<27;i++){
      const s=new T.Sprite(new T.SpriteMaterial({map:this.cloud,color:i%2?0xcecfcc:0xe0e1dd,transparent:true,depthWrite:false}));
      s.position.set((rng()-.5)*5,rng()*2.75-.57,(rng()-.5)*5);s.scale.setScalar(4.25+rng()*2.2);s.material.rotation=i;
      g.add(s);
    }
    return {g};
  }
  plate(a){
    const group=new T.Group(),face=new T.Group();
    group.position.set(a.x,a.y,a.z);group.rotation.y=Math.atan2(a.nx,a.nz);
    const paint=c=>new T.MeshBasicMaterial({color:c,side:T.DoubleSide});
    const pole=new T.Mesh(new T.BoxGeometry(.095,a.y,.095),paint(0x273434));
    pole.position.set(0,-a.y/2,-.11);group.add(face,pole);
    for(const [i,c]of [0x102023,0xf3eee0,a.maxArmor?0x147a9b:0xcd4423,0xfdf3d1,0x182121,0xffb434].entries()){
      const disc=new T.Mesh(new T.RingGeometry(a.r*[.94,.85,.58,.42,.215,0][i],a.r*[1,.94,.85,.58,.42,.215][i],64),paint(c));
      face.add(disc);
    }
    group.userData.face=face;this.scene.add(group);return group;
  }
  optics(f,p,t){
    if(f.plates)for(const [i,a]of f.plates.entries()){
      const target=this.targets[i]??=this.plate(a);
      target.visible=true;
      target.userData.face.rotation.x=a.hp?0:-Math.PI*.48;
    }
    let n=0;
    for(const q of f.players){
      if(q.id===p.id||q.out||!q.ads||q.gun!==2||q.down||q.air||q.vehicle)continue;
      const d=dist3(p,q);
      if(d<18||d>GUNS[q.gun].range)continue;
      const dir=forward(q.yaw,q.pitch);
      const dot=(p.x-q.x)*dir.x+(p.y+EYE(p)-q.y-EYE(q))*dir.y+(p.z-q.z)*dir.z;
      if(dot<d*.973||!visibleBetween(this.world,p,q,f.smokes))continue;
      let flare=this.glints[n++];
      if(!flare){
        flare=new T.Sprite(new T.SpriteMaterial({map:this.glow,color:0xffefc3,transparent:true,depthWrite:false,fog:false,blending:T.AdditiveBlending}));
        this.scene.add(flare);this.glints.push(flare);
      }
      flare.position.set(q.x+dir.x*.19,q.y+EYE(q)+dir.y*.19,q.z+dir.z*.19);
      flare.scale.setScalar(Math.min(1.2,.2+d*.0045));flare.visible=true;
      flare.material.opacity=.55+.3*Math.sin(t*5);
    }
    for(;n<this.glints.length;n++)this.glints[n].visible=false;
  }
  update(f,p,t,now){
    this.optics(f,p,t);
    updateSupplies(this,f.cargo,p,t);
    for(const {mesh,l}of this.boxes.values())mesh.visible=dist3(l,p)<66;
    for(const a of this.traces)if(a.visible){
      const ms=now-a.userData.born,z=clamp(1-ms/112,0,1);
      a.visible=ms>=0&&ms<241;a.material.opacity=z*.87;a.children[0].material.opacity=z;
      a.children[1].material.opacity=Math.max(0,1-ms/83);
      const particles=a.children[2];particles.material.opacity=1-ms/241;
      particles.scale.setScalar(.19+ms*.0029);particles.position.y-=ms*.000031;
    }
    while(this.smoke.length<f.smokes.length)this.smoke.push(this.smokeCloud());
    this.smoke.forEach(({g},j)=>{
      const s=f.smokes[j];g.visible=!!s;if(!s)return;
      g.position.copy(s);g.rotation.y=t*.13;
      const age=10-(s.until-t);g.scale.setScalar(clamp(age*1.9,.09,1));g.children.forEach((v,i)=>{
        v.material.opacity=Math.min(1,Math.max(0,(s.until-t)*.67))*.94;v.material.rotation=i+t*(i%2===1?.12:-.09);
      });
    });
    while(this.balls.length<f.grenades.length){
      const o=new T.Mesh(this.particle,this.dark);this.scene.add(o);this.balls.push(o);
    }
    this.balls.forEach((o,j)=>{o.visible=!!f.grenades[j];if(o.visible)o.position.copy(f.grenades[j])});
  }
}
