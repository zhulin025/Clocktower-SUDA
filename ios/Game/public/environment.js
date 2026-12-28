import {grounds} from './grounds.js';
import {Trees,district,skyline} from './landscape.js';
import * as T from 'three';
import {canvas,texFrom,glowTexture,tiles as tx,Batch} from './surface.js';
import {galleryLights} from './library.js';
import {Buildings} from './buildings.js';
import {dist,random,TEAM_BOUNDS,BOUNDS,clamp} from '/shared/rules.js';
import {global,local} from '/shared/world.js';

function sky(scene){
  const mesh=new T.Mesh(new T.SphereGeometry(1500,32,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec3 v;
      float hash(vec2 p){
        vec3 p3=fract(vec3(p.xyx)*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),u.x),u.y);
      }
      void main(){
        vec3 d=normalize(v);float h=max(0.,d.y);
        vec3 c=mix(vec3(.597,.701,.687),vec3(.092,.36,.623),pow(min(h*1.35,1.),.64));
        c+=vec3(.119,.103,.092)*smoothstep(0.,.06,h)*(1.-smoothstep(.085,.24,h));
        vec3 sun=normalize(vec3(-.71,.87,.51));float a=clamp(dot(d,sun),0.,1.);
        vec2 u=d.xz/max(.043,h)*1.95;
        float f=noise(u)*.48+noise(u*2.8)*.26+noise(u*5.4)*.135+noise(u*12.)*.069+noise(u*27.)*.035;
        float clouds=smoothstep(.44,.75,f)*smoothstep(.025,.27,h);
        c=mix(c,vec3(1.,.966,.86),clouds*.87);
        c+=vec3(1.,.82,.51)*(.27*pow(a,7.)+.68*pow(a,97.)+1.8*pow(a,1700.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `}));
  mesh.renderOrder=-1000;mesh.frustumCulled=false;scene.add(mesh);return mesh;
}
const palettes={water:0x59878b,grass:0xe4edd2,park:0xd2d8a5,wood:0xbac99c,hardcourt:0xb55541,pitch:0xc7e998,civicplaza:0xd1c3ac};
function poly(q,r,y,c,tile){
  const v=[];
  for(let i=0;i<r.length;i+=2)v.push(new T.Vector2(r[i],r[i+1]));
  const color=new T.Color(c);
  const triangles=T.ShapeUtils.triangulateShape(v,[]),base=q.p.length/3;
  for(const p of v){
    q.p.push(p.x,y,p.y);q.n.push(0,1,0);q.uv.push(p.x/6,p.y/6);q.colors.push(...color.toArray());q.tile.push(tile);
  }
  for(const [a,b,c]of triangles)q.idx.push(base+a,base+c,base+b);
}
function road(q,r,w,y,col,tile=0){
  for(let j=2;j<r.length;j+=2){
    const dx=r[j]-r[j-2],dz=r[j+1]-r[j-1],l=Math.hypot(dx,dz);
    q.plane(r[j-2]+dx/2,y,r[j-1]+dz/2,l+Math.min(w*.31,.82),w,col,tile,Math.atan2(dz,dx));
  }
}
function terrain(scene,world,mat){
  const {data}=world,q=new Batch(),s=new Batch(),rand=random(7645);
  q.plane(-30,-.034,-300,5600,5600,0xe7e2cf,tx.lawn);
  for(const [k,r]of data.areas){
    const y=k==='pitch'?-.008:k==='hardcourt'?-.004:k==='water'?-.005:-.026+rand()*.007;
    poly(q,r,y,palettes[k]||0xd2d6a8,k==='water'||k==='hardcourt'?0:k==='civicplaza'?tx.paver:tx.lawn);
    if(k==='hardcourt'){
      let l=Math.hypot(r[0]-r[2],r[1]-r[3]),d=Math.hypot(r[2]-r[4],r[3]-r[5]);
      const x=(r[0]+r[4])/2,z=(r[1]+r[5])/2,a=Math.atan2(r[3]-r[1],r[2]-r[0]);
      q.plane(x,y+.001,z,l*.89,d*.84,0x47827c,0,a);
      for(const u of [-1,0,1]){
        q.plane(x+Math.cos(a)*u*l*.41,y+.002,z+Math.sin(a)*u*l*.41,.104,d*.767,0xf6e9d1,0,a);
        if(u)q.plane(x-Math.sin(a)*u*d*.38,y+.002,z+Math.cos(a)*u*d*.38,l*.82,.099,0xf6e9d1,0,a);
      }
    }
  }
  road(q,data.creek,9.4,.002,0x568183);
  const lawn=data.areas.find(([k])=>k==='pitch')[1];
  const a=Math.atan2(lawn[5]-lawn[3],lawn[4]-lawn[2]);
  for(let j=0;j<14;j++){
    const t=(j+.5)/14;
    const x=(lawn[0]+lawn[6])*.5*(1-t)+(lawn[2]+lawn[4])*.5*t,z=(lawn[1]+lawn[7])*.5*(1-t)+(lawn[3]+lawn[5])*.5*t;
    q.plane(x,-.006,z,58,7.83,j%2?0xeff1cd:0xe3edae,tx.lawn,a);
  }
  for(const [type,width,r]of data.roads){
    const wide=type<12,w=type===16?Math.min(width,2.5):Math.max(width,2.8);
    road(q,r,w+.44,.003+rand()*.002,0xb1ab95,tx.stone);
    road(q,r,w,.007+rand()*.002,wide?0x9c9e9e:type===16?0xe6dbcc:0xd5d5cd,wide?tx.road:tx.paver);
    if(wide)road(q,r,.075,.012,0xcab678);
  }
  for(const b of world.buildings) {
    for(const [l,t,r,s]of b.arch.rooms){
      const p=global(b,(l+r)/2,(t+s)/2);
      q.plane(p.x,.016,p.z,r-l+2.05,s-t+2.05,0xcecbc2,tx.paver,b.ang);
    }
    for(const dir of [-1,1]){
      const p=global(b,dir>0?0:b.backU,dir*(b.exits[+(dir>0)]+2.46));
      q.plane(p.x,.019,p.z,b.hall?8.8:4.02,b.hall?7.75:5.7,0xe1d7c4,tx.paver,b.ang);
    }
  }
  // Original campus axis from the lawn to the clock and old gate.
  const lin=world.byId.clocktower;
  for(const x of [-29.8,29.8]){
    const p=global(lin,x,87);
    q.plane(p.x,.021,p.z,3.35,120,0xe5dece,tx.paver,lin.ang);
  }
  for(const z of [14,32,141]){
    const p=global(lin,0,z);q.plane(p.x,.022,p.z,62,3.2,0xcac6b8,tx.paver,lin.ang);
  }
  let p=global(lin,0,19.8);q.plane(p.x,.023,p.z,5.7,25,0xd8d2be,tx.paver,lin.ang);
  // Paint the ground in map-layer order. Sub-centimetre depth differences flicker
  // at altitude, particularly on phones with a 16-bit depth buffer.
  const flat=mat.clone();
  flat.onBeforeCompile=mat.onBeforeCompile;flat.depthWrite=false;
  const m=q.mesh(flat);m.renderOrder=-950;m.castShadow=false;scene.add(m);
  const floor=new T.Mesh(new T.PlaneGeometry(5600,5600),new T.MeshBasicMaterial({colorWrite:false}));
  floor.rotation.x=-Math.PI/2;floor.position.y=-.04;floor.renderOrder=-940;scene.add(floor);
}
function props(scene,world,mat){
  const q=new Batch();
  for(const {t,x,y,z,a,w,h,d} of world.props){
    const c=Math.cos(a),s=Math.sin(a);
    const piece=(u,v,k,width,H,depth,col,tile=0)=>q.block(x+u*c-k*s,v,z+u*s+k*c,width,H,depth,col,tile,a);
    if(t==='perimeter'){
      piece(0,.515,0,w,1.03,.295,0xdfd4c3,tx.grey);
      piece(0,1.041,0,w,.166,.38,0xceaf8d,tx.stone);
      piece(0,1.827,0,w,.072,.07,0x354441);
      const n=Math.max(3,Math.floor(w/.275));
      for(let j=0;j<n;j++)piece(-w/2+w*j/n,1.439,0,.039,.765,.037,0x26312b);
      piece(-w/2,1.005,0,.434,2.01,.448,0xf7e9d4,tx.brick);
      piece(-w/2,2.01,0,.529,.166,.53,0xdcc8ad);
    }else if(t==='crate'){
      piece(0,y,0,w,h,d,0x778060,tx.cloth);
      for(const u of [-1,1]){
        piece(w*.425*u,y,0,.1,h+.06,d+.065,0x353c32);
        piece(0,y,d*.403*u,w+.04,h+.08,.1,0x383e34);
        for(const v of [.1,h-.1])piece(0,v,0,w+.085,.09,d+.09,0x444944);
        for(const dir of [-1,1]){
          piece(0,y-.1,dir*d*.509,.52,.193,.023,0xe7b541);
          piece(0,y-.1,dir*(d*.509+.013),.23,.074,.012,0x242525);
        }
      }
    }else if(t==='bags'){
      for(let i=0;i<5;i++)for(let j=-2;j<=2;j++){
        const x=j/5*(w>d?w:d)+i%2*.156;
        piece(w>d?x:0,(i+.5)*h/5,d>w?x:0,w>d?w/5-.02:w,h/5-.015,d>w?d/5-.02:d, i%2?0xc0af8c:0xaca48d,tx.cloth);
      }
    }else if(t==='bench'){
      for(let k=0;k<4;k++)piece(0,.475,k*.16-.235,w,.093,.135,0xcf9e73,tx.wood);
      piece(0,.79,.28,w,.24,.124,0xb38362,tx.wood);
      for(const j of [-1,1])piece(j*w*.35,.245,0,.091,.49,d*.79,0x384344);
    }
  }
  scene.add(q.mesh(mat));
}
function fence(bounds){
  const g=new T.Group(),c=canvas(128,256);
  const grad=c.createLinearGradient(0,0,0,256);grad.addColorStop(0,'#ffffff00');grad.addColorStop(.95,'#ffffff30');grad.addColorStop(1,'#ffffff01');
  c.fillStyle=grad;c.fillRect(0,0,128,256);c.fillStyle='#ffffffbb';c.fillRect(0,214,82,4);c.fillStyle='#ffffff44';c.fillRect(0,231,107,2);
  for(const [x1,z1,x2,z2]of [[bounds.l,bounds.t,bounds.l,bounds.b],[bounds.r,bounds.t,bounds.r,bounds.b],[bounds.l,bounds.t,bounds.r,bounds.t],[bounds.l,bounds.b,bounds.r,bounds.b]]){
    const w=Math.hypot(x2-x1,z2-z1),tex=texFrom(c);tex.wrapS=T.RepeatWrapping;tex.repeat.x=w/3.5;
    const v=new T.Mesh(new T.PlaneGeometry(w,5),new T.MeshBasicMaterial({color:0xffba44,transparent:true,map:tex,depthWrite:false,side:T.DoubleSide}));
    v.position.set((x1+x2)/2,2.5,(z1+z2)/2);v.rotation.y=-Math.atan2(z2-z1,x2-x1);g.add(v);
  }
  return g;
}
export class Environment{
  constructor(scene,w,mat){
    this.scene=scene;this.w=w;
    scene.background=new T.Color(0xe5edec);this.sky=sky(scene);
    this.sun=new T.DirectionalLight(0xffe4c6,2.25);
    this.skyLight=new T.HemisphereLight(0xdceeff,0xcad2c7,1.43);
    scene.add(this.sun,this.sun.target,this.skyLight);
    this.sun.castShadow=true;
    const shadow=this.sun.shadow;
    shadow.mapSize.set(1024,1024);Object.assign(shadow.camera,{left:-57,right:57,top:57,bottom:-57,near:2,far:275});
    shadow.camera.updateProjectionMatrix();shadow.bias=-.00015;shadow.normalBias=.033;
    this.lastShadow={x:1000,z:1000};
    this.light=new T.PointLight(0xffe8bc,0,12,1.65);scene.add(this.light);
    scene.fog=new T.FogExp2(0xcbdad8,.0056);
    terrain(scene,w,mat);props(scene,w,mat);
    this.surrounds=grounds(scene,mat).catch(err=>console.warn('附属设施加载失败',err.message));
    this.trees=new Trees(scene,w);this.district=district(scene,mat);
    this.buildings=new Buildings(scene,w,mat);
    this.teamWall=fence(TEAM_BOUNDS);this.outWall=fence(BOUNDS);scene.add(this.teamWall,this.outWall);
    const geo=new T.CylinderGeometry(1,1,120,160,1,true);
    this.zone=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x55bdff,transparent:true,depthWrite:false,side:T.DoubleSide,opacity:.21}));
    scene.add(this.zone);
    this.points=w.points.map((p,i)=>{
      const g=new T.Group();g.position.set(p.x,p.y+.025,p.z);scene.add(g);
      const m=new T.MeshBasicMaterial({color:0xffb343,side:T.DoubleSide,transparent:true,opacity:.89,depthWrite:false});
      const ring=new T.Mesh(new T.RingGeometry(p.r-.093,p.r,72),m);ring.rotation.x=-Math.PI/2;g.add(ring);
      const disk=new T.Mesh(new T.CircleGeometry(p.r,72),m.clone());disk.material.opacity=.128;disk.rotation.x=-Math.PI/2;g.add(disk);
      return {g,m,disk};
    });
  }
  update(p,frame,mode,high,t,immediate=false){
    const airborne=p.y>38;
    const room=this.w.inside(p.x,p.z);
    if(room&&p.y<room.top) {
      const u=local(room,p.x,p.z),height=room.base+(Math.floor((p.y-room.base+.05)/room.step)+1)*room.step;
      let x=Math.abs(u.x)<room.w*.224?0:Math.sign(u.x)*room.w*.314,z=0;
      if(room.style==='library'){
        let best=Infinity;
        for(const [a,b]of galleryLights(room)){
          const d=(a-u.x)**2+(b-u.z)**2;
          if(d<best){best=d;x=a;z=b}
        }
      }
      const anchor=global(room,x,z,height-.92);
      this.light.position.copy(anchor);this.light.intensity=14;
    }else this.light.intensity=0;
    this.sky.position.copy(p);
    const altitude=clamp((p.y-17)/77,0,1),groundDensity=high?.00465:.00585;
    this.scene.fog.density=groundDensity+(.00158-groundDensity)*altitude*altitude*(3-2*altitude);
    this.sun.castShadow=high&&!airborne;
    if(dist(this.lastShadow,p)>5||immediate){
      const x=Math.floor(p.x/3)*3,z=Math.floor(p.z/3)*3;
      this.sun.position.set(x-76,108,z+61);this.sun.target.position.set(x,0,z);
      this.lastShadow={x,z};
    }
    const team=mode==='control';this.teamWall.visible=team;this.outWall.visible=!team;
    this.points.forEach(({g,m,disk},i)=>{
      g.visible=team;if(!team)return;
      const s=frame?.points[i];
      m.color.setHex(s?.owner===1?0xffbd49:s?.owner===2?0x44ecdc:0xf9e2ab);
      disk.material.color.copy(m.color);disk.material.opacity=.085+Math.sin(t*3)*.04;
    });
    if(p.y>30&&!this.distant)this.distant=skyline(this.scene,this.buildings.mat);
    if(this.distant)this.distant.visible=p.y>16;
    this.zone.visible=!!frame?.zone;
    if(frame?.zone){const {x,z,r}=frame.zone;this.zone.position.set(x,50,z);this.zone.scale.set(r,1,r)}
    if(immediate||!this.last||t-this.last>.125||dist(this.lastP,p)>8){
      this.buildings.update(p,high,immediate);
      for(const mesh of this.district){
        const bounds=mesh.geometry.boundingSphere;
        mesh.visible=dist(bounds.center,p)<this.buildings.range+bounds.radius;
      }
      this.trees.update(p,high);
      this.last=t;this.lastP={x:p.x,z:p.z};
    }
  }
}
