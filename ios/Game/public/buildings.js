import {imageURL,model} from './bundled.js';
import * as T from 'three';
import {towerDetail} from './tower.js';
import {libraryDetail} from './library.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {Batch,tiles as tx,sign,packedNormals,packedColors} from './surface.js';
import {carve,placeGeometry,glassGeometry} from './masonry.js';
import {local,global} from '../shared/world.js';
import {dist,random} from '../shared/rules.js';

const ink=0x302723,walnut=0x654431,ivory=0xe3d3b2,bronze=0x9f8056,black=0x19272b;
function furnish(q,b,o,rand){
  const {u:x,v:z,lo:y,w,h,d}=o;
  const leg=(u,v,height=h)=>q.block(x+u,y+height/2,z+v,.075,height,.075,walnut);
  const wood=(a,b,c,w,h,d)=>q.block(x+a,y+b,z+c,w,h,d,0xd4b494,tx.wood);
  switch(o.t){
    case 'counter':
      q.block(x,y+h/2,z,w,h,d,0x6d8177);
      q.block(x,y+h,z,w+.15,.087,d+.26,0xadb7b7);
      for(const dir of [-1,1])q.block(x+dir*w*.471,y+1.67,z,.05,1.19,.053,0xc3c9c8);
      q.block(x,y+2.22,z,w,.26,d,0x254942);
      for(let j=-1;j<=1;j++){
        q.block(x+j*.62,y+h+.097,z,.55,.124,.517,0xd0d2c9);
        q.block(x+j*.62,y+h+.168,z,.481,.03,.434,j===1?0xc78339:j===-1?0x7fa34e:0xe7deb1);
      }
      break;
    case 'shelf':
      wood(0,h/2,0,w,h,d);
      for(const s of [-1,1]){
        const v=d*.505*s;
        for(let j=0;j<4;j++){
          const a=.08+j*.42;
          q.block(x,y+a+.2,z+v,w-.15,.404,.03,0x231d17);
          for(let k=0;k<11;k++){
            const bh=.22+rand()*.138,dx=(w-.23)/11;
            q.block(x+(k-5)*dx,y+a+bh/2,z+v+s*.04,dx-.012,bh,.11,[0x82503e,0x898573,0x28403a,0xa18a5e,0x455462][Math.floor(rand()*5)]);
          }
          wood(0,a-.015,v,w,.05,.16);
        }
      }
      break;
    case 'pillar':
      q.block(x,y+h/2,z,w,h,d,0xe7dbc6,tx.plaster);
      for(const k of [0,.17,h-.26,h-.09])q.block(x,y+k+.045,z,w+.16,.11,d+.16,walnut);
      q.block(x,y+.55,z,w+.04,.7,d+.04,0x615246,tx.wood);
      break;
    case 'bed':
      wood(0,.18,0,w,.32,d);q.block(x,y+.41,z,w-.055,.21,d-.035,0xc1ccc9);q.block(x+w*.29,y+.55,z,.61,.14,d-.08,0xd9c9aa);break;
    case 'sofa':
      q.block(x,y+.253,z,w,.44,d,0x6e2d26);
      for(let i=-1;i<2;i++)q.block(x+i*w/3,y+.45,z,w/3-.02,.175,d*.9,0x923c31);
      q.block(x,y+.69,z+Math.sign(z)*d*.39,w,.5,d*.25,0x863329);
      for(const u of [-1,1])q.block(x+u*w*.467,y+.56,z,.14,.35,d,0x5e2921);
      break;
    case 'desk':case 'table':
      for(const i of [-1,1])for(const j of [-1,1])leg((w/2-.12)*i,(d/2-.09)*j,h-.065);
      wood(0,h-.05,0,w,.1,d);
      if(o.t==='desk'){
        wood(0,h*.5,.25,w-.18,h*.77,.06);
        q.block(x-.4,y+h+.025,z,.5,.045,.35,0xe0dbc5,0,-.12);
        q.block(x-.43,y+h+.06,z,.48,.02,.33,0x233e3a,0,-.08);
        q.block(x+.56,y+h+.062,z,.148,.125,.148,0xd8ddd2);
        q.block(x+.56,y+h+.127,z,.118,.006,.118,0x613320);
      }else if(b.style==='dining'){
        for(let i=-1;i<=1;i++)for(const s of [-1,1]){
          wood(i*.62,.454,s*.557,.49,.082,.42);
          leg(i*.62,s*.557,.42);
          q.block(x+i*.62,y+h+.023,z+s*.33,.39,.032,.22,0xbabdbb);
        }
      }
      break;
  }
}
function buildingDetail(b,mat){
  const g=new T.Group(),q=new Batch(),rand=random(Math.round(b.L*10));
  g.position.set(b.x,0,b.z);g.rotation.y=-b.ang;
  const L=b.w/2,W=b.d/2,classic=b.id==='clocktower',red=b.id==='suntang',hall=b.hall;
  const surface=classic?tx.grey:b.brick?tx.brick:b.id.startsWith('dorm')?tx.concrete:tx.stone;
  const step=b.step,sillCap=.068,trim=classic?0xaa5342:red?0x8c4430:b.brick?0xb78e6e:0xd6cfb7;
  const lower=classic?0x24504a:red?0x573c2d:0x48534c;
  const wall=(side,x,y,z,w,h,d,c,t=0)=>side?q.block(z,y,x,d,h,w,c,t):q.block(x,y,z,w,h,d,c,t);
  for(const o of b.boxes) {
    if(o.tag==='facade')continue; // Collision only. The GLB supplies the exterior.
    const {t,u:x,v:z,y,w,h,d}=o;
    if(['shell','cap','plinth'].includes(t))continue;
    if(t==='step'){
      q.block(x,y,z,w,h,d,0xc8aa85,tx.wood);q.block(x-w/2,y+h/2-.017,z,.046,.04,d+.02,ivory);
    }else if(t==='base'||t==='slab'){
      q.block(x,t==='base'?o.hi-.048:y,z,w,t==='base'?.16:h,d,0xefe3cd,hall||b.brick?tx.deck:tx.paver);
      if(t==='slab')q.plane(x,y+h/2+.002,z,w,d,0xece0cb,hall||b.brick?tx.deck:tx.paver);
      if(t==='slab')q.quad(x,y-h/2-.006,z,w/2,0,0,0,0,d/2,0xdbd3bc,tx.plaster);
    }else if(t==='roof'){
      q.block(x,y,z,w,h,d,0x938776,tx.rooftile);
      q.quad(x,y-h/2-.003,z,w/2,0,0,0,0,d/2,0xdcd4c1,tx.plaster);
    }else if(t==='wall'||t==='sill'){
      const side=o.tag==='x',edge=side?x:z,at=side?z:x,len=side?d:w;
      // The stone slab below owns the window surface. Keep the wainscot
      // underneath it even at the lower windows of Sun Hall.
      q.block(x,y,z,w,h,d,0xf0e6d4,tx.plaster,0,t!=='sill');
      if(t==='sill'||h>=b.step-.02){
        const ph=Math.min(.825,t==='sill'?h-sillCap:h);
        wall(side,at,o.lo+ph/2,edge,len,ph,.329,lower);
        wall(side,at,o.lo+.065,edge,len,.13,.36,ink);
        wall(side,at,o.lo+ph-.024,edge,len,.053,.363,walnut);
        if(h>=b.step-.02)wall(side,at,o.hi-.369,edge,len,.15,.36,ink);
      }
    }else if(t==='reveal'){
      q.block(x,y,z,w,h,d,0xd8c4a9,tx.stone);
    }else if(t==='approach'&&o.tag==='stone'){
      q.block(x,y,z,w,h,d,0xc6b69d,tx.stone);
    }else if(t==='partition'){
      q.block(x,y,z,w,h,d,0xeae1ce,tx.plaster);
      if(h>b.step-.04){
        q.block(x,o.lo+.435,z,w+.046,.87,d,lower);
        q.block(x,o.lo+.085,z,w+.1,.17,d,ink);
        q.block(x,o.lo+.849,z,w+.083,.072,d,walnut);
      }
    }else if(t==='rail'){
      q.block(x,o.hi,z,.17,.085,d,walnut);
      for(let i=0;i<9;i++)q.block(x,o.lo+h/2,z-d/2+d*i/8,.046,h,.046,black);
    }else if(!['cap','banister'].includes(t))furnish(q,b,o,rand);
  }
  for(const a of [...b.openings,...b.panes]){
    const {side,x,edge,sign:s,door,link,base,sill,head,opening:win}=a;
    const skin=(u,y,v,w,h,d,c,t=0)=>wall(side,x+u,base+y,edge+v*s,w,h,d,c,t);
    const span=link?.18:Math.max(.23,((a.face??s*a.reach)-edge)*s);
    const th=door?.11:.068;
    for(const dir of [-1,1]){
      // Set the jamb 18 mm inside the stone reveal to avoid coplanar faces.
      skin((win/2+th*.5-.018)*dir,(sill+head)/2,span*.5-.1,th,head-sill,span+.24,door||link?walnut:ink);
      if(door){
        skin((win/2+.04)*dir,1.35,span+.015,.075,2.52,.053,0xbd9762);
        skin((win/2+.061)*dir,1.57,span+.036,.072,.44,.04,0xffdd8e);
      }
    }
    skin(0,head+.038,span*.5-.08,win+th*2,.1,span+.24,door||link?walnut:ink);
    if(!link){
      skin(0,door?sill-.032:sill-sillCap/2,span*.5-.07,win+.16,sillCap,span+.25,0xe2d4bf,tx.stone);
      if(door){
        // A flush threshold and a lit interior nameplate do not replace the facade.
        const label=a.court?'露天中庭':(s>0||side)?b.name:b.name+' · 后厅';
        sign(g,label,side?edge-s*.19:x,base+head-.203,side?x:edge-s*.19,
             Math.min(win-.12,2.6),.341,side?s*Math.PI/2:s>0?0:Math.PI,'#193731','#f6de99');
        skin(0,head-.009,-.3,win-.08,.028,.218,0xb3976c);
      }else{
        skin(0,head-.135,-.14,win,.045,.073,walnut);
      }
    }
  }
  for(const {x,base,gap}of b.partitions){
    for(const k of [-1,1])q.block(x,base+1.32,k*gap,.38,2.64,.14,ink);
    q.block(x,base+2.644,0,.39,.16,gap*2+.16,ink);
    if(hall){
      const turning=x>0,level=Math.round((base-b.base)/step)+1;
      for(const s of [-1,1]){
        const label=turning?(level===b.floors?'↓  下楼  '+(level-1)+'F':'↑  楼梯  '+level+'F'):(classic?'校史陈列厅':'数学教研室');
        sign(g,label,x+s*.125,base+2.86,0,1.63,.354,s*Math.PI/2,turning?'#732c21':'#1e4b43');
      }
      for(const s of [-1,1]){
        const u=gap+(W-gap)*.49;
        q.block(x+s*.143,base+1.67,u,.064,1.258,1.09,ink);
        q.block(x+s*.182,base+1.67,u,.033,1.14,.968,ivory);
        q.block(x+s*.207,base+1.923,u,.02,.47,.83,0x5f725e);
        for(let k=0;k<5;k++)q.block(x+s*.205,base+1.256+k*.065,u,.016,.014,k===0?.43:.71,walnut);
      }
    }
  }
  for(let i=0;i<b.floors;i++){
    const y=b.base+i*step,ceil=y+step-.22;
    const lights=hall?[-L*.63,0,L*.67]:b.style==='library'?[]:[0];
    for(const x of lights){
      q.block(x,ceil-.12,0,.076,.26,.076,ink);
      q.block(x,ceil-.27,0,.66,.114,.66,ink);
      q.block(x,ceil-.38,0,.57,.145,.57,0xffe5ac);
      if(hall){
        const mesh=new T.Mesh(new T.BoxGeometry(.535,.143,.535),new T.MeshBasicMaterial({color:0xffedc1}));
        mesh.position.set(x,ceil-.39,0);g.add(mesh);
      }
    }
    if(!hall&&b.floors>1){
      const x=b.ramp.start-1.13;
      if(i<b.floors-1)sign(g,(i+1)+'F    楼梯 ↑',x,y+1.93,-W+.243,1.6,.388,0,'#2c4844','#fcf2da');
      if(i>0)sign(g,(i+1)+'F    下楼 ↓',b.ramp.end+.85,y+1.93,-W+.246,1.6,.388,0,'#743a30','#fcf2da');
    }
    if(hall){
      const x=b.ramp.start-1.16,z=b.ramp.sz;
      if(i<b.floors-1){
        const label='↑ '+(i+2)+'F  楼梯';
        sign(g,label,x,y+1.88,-W+.251,1.635,.391,0,'#284939','#fdf3dc');
      }
      sign(g,b.name+'   '+(i+1)+'F',-L+.29,y+1.923,2.57,1.68,.41,Math.PI/2);
      for(let k=0;k<5;k++)q.block(-L*.62+k*.92,ceil-.106,0,.08,.184,b.d-.44,walnut);
    }
  }
  for(const r of b.stairs){
    for(const edge of [r.front,r.back]){
      q.beam(r.start,r.base+.97,r.end,r.base+step+.97,edge,.093,.145,walnut);
      q.beam(r.start,r.base-.1,r.end,r.base+step-.1,edge,.22,.113,ink);
      if(edge===r.front)q.beam(r.start,r.base+.462,r.end,r.base+step+.462,edge,.829,.066,lower);
      for(let j=0;j<=r.n;j+=2){
        const t=j/r.n;
        q.block(r.start+t*r.run,r.base+.44+t*step,edge,.061,1.04,.064,walnut);
      }
    }
  }
  if(hall||b.style==='dining'||b.style==='library')interior(b,q,g);
  if(b.style==='library')libraryDetail(b,q,g);
  g.add(q.mesh(mat));return g;
}

const loader=new GLTFLoader();
function compact(geometry,map){
  const {normal,color}=geometry.attributes;
  if(normal.array instanceof Float32Array)geometry.setAttribute('normal',packedNormals(normal.array));
  geometry.setAttribute('color',packedColors(color.array));
  if(!map)geometry.deleteAttribute('uv');
  return geometry;
}
async function modelFor(b) {
  const {scene}=await model(loader,'models/'+b.file);
  scene.updateMatrixWorld(true);
  const bins=new Map();
  // Keep complete original façades in every level of detail.
  scene.traverse(m=>{
    if(!m.isMesh||!m.geometry.attributes.position)return;
    if(b.style==='tower'&&m.name.startsWith('Arched'))return;
    const src=m.geometry,geo=src.index?src.toNonIndexed():src.clone();
    geo.applyMatrix4(m.matrixWorld);placeGeometry(geo,b);
    if(!geo.getAttribute('normal'))geo.computeVertexNormals();
    const material=m.material;
    const count=geo.attributes.position.count;
    const colors=new Float32Array(3*count);
    const c=b.arch.roofColor&&/roof/i.test(material.name)?new T.Color(b.arch.roofColor):material.color||new T.Color(1,1,1);
    for(let j=0;j<count;j++)c.toArray(colors,j*3);
    for(const key of Object.keys(geo.attributes))if(!['position','normal','uv'].includes(key))geo.deleteAttribute(key);
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    if(!geo.attributes.uv)geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2),2));
    const key=material.map||null;
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(geo);
  });
  const g=new T.Group();
  for(const [tex,parts] of bins){
    const material=new T.MeshLambertMaterial({vertexColors:true,map:tex,side:T.DoubleSide});
    const panes=[],geo=carve(mergeGeometries(parts),b.cuts,panes);
    if(panes.length){
      // Retain the original frame colours and UVs through distance changes.
      // Glare fades at close quarters. From the room side the view is clear.
      const tint=new T.MeshLambertMaterial({vertexColors:true,map:tex,transparent:true,depthWrite:false});
      tint.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          diffuseColor.a *= mix(.06,.86,smoothstep(2.0,44.0,length(vViewPosition)));
          #include <opaque_fragment>`);
      };
      const net=new T.Mesh(compact(glassGeometry(panes),tex),tint);
      net.receiveShadow=true;g.add(net);
    }
    if(geo.attributes.position.count){
      const mesh=new T.Mesh(compact(geo,tex),material);mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
    }else{geo.dispose();material.dispose()}
    parts.forEach(x=>x.dispose());
  }
  g.rotation.y=-b.ang;g.position.set(b.x,0,b.z);
  return g;
}
function dispose(g){
  g.traverse(child=>{if(child.isMesh){child.geometry.dispose();if(child.material.isMeshBasicMaterial&&!child.material.map)child.material.dispose()}});
}
// Each GLB owns its maps. The exterior and window meshes can share one.
function disposeExterior(group){
  const maps=new Set();
  group.traverse(child=>{
    if(!child.isMesh)return;
    if(child.material.map)maps.add(child.material.map);
    child.material.dispose();child.geometry.dispose();
  });
  for(const map of maps){map.dispose();map.image?.close?.()}
}
export class Buildings{
  constructor(scene,w,mat){
    this.scene=scene;this.world=w;this.mat=mat;this.entries=[];this.busy=0;this.range=350;
    for(const b of Object.values(w.byId)){
      const it={b};this.entries.push(it);
    }
  }
  useCampus(w){
    // Only the tower shell differs between server generations. Swap that
    // entry without duplicating the scene, renderer or input listeners.
    this.world=w;
    const i=this.entries.findIndex(it=>it.b.id==='fangta'),old=this.entries[i];
    old.retired=true;
    if(old.detail){this.scene.remove(old.detail);dispose(old.detail)}
    if(old.model){this.scene.remove(old.model);disposeExterior(old.model)}
    this.entries[i]={b:w.byId.fangta};
  }
  load(it){
    if(it.promise)return it.promise;
    this.busy++;
    it.promise=modelFor(it.b).then(g=>{
      if(it.retired){disposeExterior(g);return}
      this.scene.add(g);it.model=g;this.switch(it);
    }).catch(err=>{
      it.promise=null;it.retry=performance.now()+8000;
      console.warn('模型加载失败',it.b.id,err.message);
    }).finally(()=>{this.busy--});
    return it.promise;
  }
  switch(it){
    if(it.detail)it.detail.visible=!!it.near;
    if(it.model)it.model.visible=it.dist<this.range;
  }
  async prime(progress){
    const core=this.entries.filter(it=>['clocktower','suntang','getang','weige','gate'].includes(it.b.id));
    let n=0;
    // Only the two capture sites need their interiors before the first frame.
    for(let i=0;i<core.length;i+=2){
      await Promise.all(core.slice(i,i+2).map(async it=>{
        if((it.b.id==='clocktower'||it.b.id==='suntang')&&!it.detail)this.detail(it);
        it.dist=0;it.near=true;
        await this.load(it);
        progress(.55+.35*++n/core.length,'加载'+it.b.name);
      }));
    }
  }
  detail(it){
    it.detail=it.b.style==='tower'?towerDetail(it.b,this.mat):buildingDetail(it.b,this.mat);this.scene.add(it.detail);
  }
  update(p,high,instant=false,optics=0){
    // Ground fog already masks the horizon. Extend it on ascent to preserve
    // the real campus skyline. Only visual meshes are evicted, never collision.
    const altitude=Math.max(0,Math.min(1,(p.y-17)/77));
    this.range=Math.max(optics>.05?500:0,(high?440:350)+410*altitude);
    const now=performance.now();
    for(const it of this.entries){
      const {b}=it;
      const {x,z}=local(b,p.x,p.z);
      const d=Math.hypot(Math.max(0,Math.abs(x+(b.arch.core?.[0]||0))-b.L/2),Math.max(0,Math.abs(z+(b.arch.core?.[1]||0))-b.W/2));
      it.dist=d;
      const radius=(high?66:43)+(b.hall?32:0);
      it.near=b.style==='tower'?d<515:!!(b.floors&&b.id!=='zunshi'&&d<radius&&(p.y<b.h+21||d<24));
    }
    this.entries.sort((a,b)=>a.dist-b.dist);
    let budget=instant?2:1;
    for(const it of this.entries){
      if(it.dist<this.range+30&&!it.promise&&this.busy<2&&(!it.retry||it.retry<=now))this.load(it);
      if(it.near&&!it.detail&&(it.dist<12||budget>0)){
        this.detail(it);budget--;
      }
      // Separate load and eviction thresholds avoid rebuilds on every turn.
      if(it.detail&&!it.near&&it.dist>(it.b.style==='tower'?550:high?125:94)){
        this.scene.remove(it.detail);dispose(it.detail);it.detail=null;
      }
      if(it.model&&it.dist>this.range+90){
        this.scene.remove(it.model);disposeExterior(it.model);it.model=null;it.promise=null;
      }
      this.switch(it);
    }
  }
}

const pictures=new Map();
function artTexture(id){
  if(pictures.has(id))return pictures.get(id);
  const t=new T.TextureLoader().load(imageURL('art/'+id+'.jpg'));t.colorSpace=T.SRGBColorSpace;
  const m=new T.MeshBasicMaterial({map:t,color:0xdcd7cc});
  pictures.set(id,m);return m;
}
function interior(b,q,g) {
  const W=b.d/2,L=b.w/2,step=b.step;
  const theme=b.style==='clock'?['东吴大学堂','校史展厅','钟楼回廊']:b.style==='math'?['精正讲堂','数学教室','学术交流厅','自习室']:b.style==='dining'?['校园餐厅','风味餐厅']:['阅览室','研究室','藏书室','书画室','报告厅'];
  const picture=(pic,x,y,z,w,h,angle)=>{
    const side=Math.abs(Math.sin(angle))>.9,k=Math.sin(angle);
    q.block(x,y,z,side?.072:w+.177,h+.15,side?w+.177:.072,ink);
    q.block(x+k*.041,y,z+.038*Math.cos(angle),side?.04:w+.102,h+.088,side?w+.102:.04,ivory);
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),artTexture(pic));
    panel.position.set(x+k*.066,y,z+.066*Math.cos(angle));panel.rotation.y=angle;g.add(panel);
  };
  for(let floor=0;floor<b.floors;floor++){
    const y=b.base+step*floor;
    for(const dir of [-1,1]){
      // Framed archival campus photographs, lit transoms and wood wainscoting.
      const v=dir*(W-.433);
      for(let j=-3;j<=3;j++){
        const x=(j+.5)*b.w/9;
        if(Math.abs(x)>L-2)continue;
        q.block(x,y+.466,v,.053,.724,.061,walnut);
      }
      q.block(0,y+step-.358,v,b.w-.414,.125,.139,0x573e2f);
      q.block(0,y+step-.263,v,b.w-.414,.041,.176,0xb3966c);
    }
    for(const p of b.partitions){
      if(p.base!==y)continue;
      const s=p.x>0?-1:1,x=p.x+s*.181;
      const frameW=Math.min(2.85,W*.51),frameH=Math.min(frameW*.59,step*.355);
      picture(p.x<0?'clock':'hall',x,y+1.69,-(W+1.4)/2,frameW,frameH,s*Math.PI/2);
    }
    if(b.style==='math'||b.style==='clock'){
      const x=-L+.48;
      q.block(x,y+1.77,-3.44,.08,1.67,3.68,walnut);
      q.block(x+.054,y+1.77,-3.44,.045,1.49,3.53,0x29483a);
      q.block(x+.1,y+1.015,-3.44,.16,.041,3.64,ivory);
      sign(g,theme[floor]||b.name,x+.086,y+1.77,-3.44,2.51,.677,Math.PI/2,'#29483a','#e7dfca');
      for(const s of [-1,1]){
        const px=b.ramp.start-1.28,pz=b.ramp.sz;
        if(s===1&&floor<b.floors-1){
          // A direction sign visible from the center, perpendicular to the stair flight.
          const z=Math.min(-1.82,pz+.8);
          q.block(px,y+step-.495,z,.12,.42,1.86,ink);
          sign(g,'楼梯   ↑ '+(floor+2)+'F',px-.064,y+step-.497,z,1.78,.355,-Math.PI/2,'#963e2a','#fff6dd');
        }
      }
    }
  }
  if(b.style==='dining'){
    let counter=0;
    for(const a of b.boxes)if(a.t==='counter'){
      const label=['家常小炒','香米套餐','江南面点','鲜蔬窗口'][counter++%4];
      sign(g,label,a.u,a.lo+2.22,a.v+a.d/2+.015,1.42,.245,0,'#254942','#ffe8b0');
    }
  }
}
